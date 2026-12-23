/** The one material of every prop: vertex colours, a tint per instance, night glow, wind, fade, sun shadows, and haze. */
import { MeshLambertMaterial } from 'three';
import type { Uniforms } from './units';

/** `extraVertex` can move the vertices of a special model (the people use it for their limbs). */
export function propMaterial(uniforms: Uniforms, extra: { pars?: string; vertex?: string; normal?: string; color?: string } = {}) {
  const m = new MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: uniforms.uTime, uDay: uniforms.uDay, uFogColor: uniforms.uFogColor, uFogNear: uniforms.uFogNear, uFogFar: uniforms.uFogFar });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 mat;\nuniform float uTime;\nvarying float vGlow;\nvarying float vFade;\n${extra.pars ?? ''}`)
      .replace(
        '#include <color_vertex>',
        /* glsl */ `
        vec4 tintC = vec4(1.0);
        #ifdef USE_BATCHING_COLOR
          tintC = getBatchingColor(getIndirectIndex(gl_DrawID));
        #elif defined(USE_INSTANCING_COLOR)
          tintC = vec4(instanceColor.rgb, 1.0);
        #endif
        vColor = vec4(color * mix(vec3(1.0), tintC.rgb, mat.y), 1.0);
        vGlow = mat.x;
        vFade = 1.0 - tintC.a;
        ${extra.color ?? ''}`
      )
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${extra.normal ?? ''}`)
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        ${extra.vertex ?? ''}
        #ifdef USE_BATCHING
          vec3 root = batchingMatrix[3].xyz;
          float gust = sin(uTime * 1.4 + root.x * 0.13 + root.z * 0.17) + 0.4 * sin(uTime * 3.1 + root.x * 0.7);
          transformed.xz += vec2(1.0, 0.6) * gust * mat.z * position.y * 0.012;
        #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;\nvarying float vFade;\nuniform float uDay;\nuniform vec3 uFogColor;\nuniform float uFogNear;\nuniform float uFogFar;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vGlow * (1.0 - uDay * 0.88);')
      .replace(
        '#include <fog_fragment>',
        /* glsl */ `
        vec3 pale = mix(vec3(0.1, 0.12, 0.17), vec3(0.74, 0.76, 0.78), uDay) * (0.75 + 0.5 * dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11)));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, pale, vFade * 0.8);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, smoothstep(uFogNear, uFogFar, length(vViewPosition)));`
      );
  };
  // Two materials with different vertex code must not share one program.
  m.customProgramCacheKey = () => `prop:${Object.values(extra).join('').length}`;
  return m;
}
