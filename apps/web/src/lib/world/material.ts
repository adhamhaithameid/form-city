/**
 * The one material of every prop. It is physically based: roughness and metal come from the model, and the sky lights it.
 * It adds a tint per instance, grain, night glow, wind, light through leaves, fade, and haze.
 */
import { DoubleSide, MeshStandardMaterial, ShaderChunk } from 'three';
import { GLSL_PROP, GLSL_SURFACE } from './surface';
import { GLSL_COMMON, type Uniforms } from './units';

// Outside the shadow map there are no shadows. At its edge they fade, so none appears at once while you walk.
ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment.replaceAll(
  'return mix( 1.0, shadow, shadowIntensity );',
  'vec2 toEdge = abs( shadowCoord.xy * 2.0 - 1.0 );\n\t\t\treturn mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.84, 0.98, max( toEdge.x, toEdge.y ) ) ) );'
);

export const FINISH = /* glsl */ `
  vec3 pale = mix(vec3(0.16, 0.19, 0.26), vec3(0.76, 0.78, 0.8), uDay) * (0.72 + 0.5 * dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11)));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, pale, vFade * 0.78);
  gl_FragColor.rgb = fogged(gl_FragColor.rgb, vWorldP, uFogColor, uFogNear, uFogFar);`;

/** The uniforms that the shared shader code reads. */
export const shared = (u: Uniforms) => ({ uNoise: u.uNoise, uTime: u.uTime, uDay: u.uDay, uFogColor: u.uFogColor, uSkyTop: u.uSkyTop, uLightDir: u.uLightDir, uFogNear: u.uFogNear, uFogFar: u.uFogFar, uCloud: u.uCloud, uWet: u.uWet, uSnow: u.uSnow, uPrint: u.uPrint, uPost: u.uPost, uPick: u.uPick });

/** `extra` can move the vertices of a special model (the people use it for their limbs). */
export function propMaterial(uniforms: Uniforms, extra: { pars?: string; vertex?: string; normal?: string; color?: string } = {}) {
  const m = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, shadowSide: DoubleSide });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared(uniforms));
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 mat;\nattribute vec3 surf;\n${extra.color ? '' : 'attribute vec4 aTint;'}\nuniform float uTime;\nvarying float vGlow;\nvarying float vFade;\nvarying vec3 vObj;\nvarying vec3 vObjN;\nvarying vec3 vWorldP;\nflat varying vec3 vSurf;\n${extra.pars ?? ''}`)
      .replace(
        '#include <color_vertex>',
        /* glsl */ `
        vec4 tintC = vec4(1.0);
        ${extra.color ? '' : 'tintC = aTint;'}
        vColor = vec4(color * mix(vec3(1.0), tintC.rgb, mat.y), 1.0);
        vGlow = mat.x;
        vFade = 1.0 - tintC.a;
        vSurf = surf;
        ${extra.color ?? ''}`
      )
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${extra.normal ?? ''}\nvObjN = objectNormal;`)
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vObj = position;
        ${extra.vertex ?? ''}
        #ifdef USE_INSTANCING
          // The grain keeps its real size when a part is stretched.
          vObj *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vec3 root = instanceMatrix[3].xyz;
          float gust = sin(uTime * 1.4 + root.x * 0.13 + root.z * 0.17) + 0.4 * sin(uTime * 3.1 + root.x * 0.7 + position.x * 2.0);
          transformed.xz += vec2(1.0, 0.6) * gust * mat.z * position.y * 0.011;
        #endif`
      )
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorldP = (inverse(viewMatrix) * mvPosition).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying float vGlow;\nvarying float vFade;\nvarying vec3 vObj;\nvarying vec3 vObjN;\nvarying vec3 vWorldP;\nflat varying vec3 vSurf;\nuniform float uTime;\nuniform float uFogNear;\nuniform float uFogFar;\nuniform float uSnow;\nuniform float uPrint;\n${GLSL_COMMON}\n${GLSL_SURFACE}\n${GLSL_PROP}`
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        vec3 sColor = vColor.rgb;
        float sRough = vSurf.x, sBump = 0.0;
        float sNear = 1.0 - smoothstep(14.0, 60.0, length(vViewPosition));
        int sKind = int(vSurf.z + 0.5);
        if (sNear > 0.0 || sKind == 3 || sKind == 12) grain(sKind, vObj, vObjN, sNear, sColor, sRough, sBump);
        if (uSnow > 0.0 && sKind != 8) {
          float lies = uSnow * smoothstep(0.55, 0.85, normalize(vObjN).y + 0.35 * (vnoise(vWorldP.xz * 3.0) - 0.5));
          sColor = mix(sColor, vec3(0.93, 0.95, 0.98), lies * 0.92);
          sRough = mix(sRough, 0.85, lies);
        }
        sColor = mix(sColor, mix(sColor, vec3(0.94), 0.45), uPrint);
        diffuseColor.rgb = pow(max(sColor, 0.0), vec3(2.2));`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(sRough, 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <normal_fragment_maps>', `
        #ifndef FLAT_SHADED
          if (sKind == 4) normal = normalize(vNormal); // a leaf is lit the same from both sides
        #endif
        if (sBump != 0.0) normal = pressed(normal, -vViewPosition, sBump);`)
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        totalEmissiveRadiance += diffuseColor.rgb * vGlow * (1.0 - uDay * 0.93) * 1.6;
        if (sKind == 4) {
          // Light comes through a leaf from behind.
          float through = max(dot(normalize(vWorldP - cameraPosition), normalize(uLightDir)), 0.0);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.1, 1.25, 0.5) * uDay * (0.05 + 0.3 * pow(through, 3.0));
        }`
      )
      .replace('#include <fog_fragment>', FINISH);
  };
  // Two materials with different vertex code must not share one program.
  m.customProgramCacheKey = () => `prop:${Object.values(extra).join('').length}`;
  return m;
}
