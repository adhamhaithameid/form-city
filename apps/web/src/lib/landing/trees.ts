/**
 * Tree crowns. Each is one merged geometry with vertex colours: dark underneath and light on top, so a tree has
 * form even at night. The instance colour tints the crown (green, or autumn). The trunk is a separate mesh.
 * The shapes are fixed numbers, so every tree of a kind is the same model, and no random call is made.
 */
import { BufferAttribute, BufferGeometry, ConeGeometry, IcosahedronGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** A number in [0, 1) from a point in space. The same point always gives the same number. */
const spot = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Colour the vertices: `lo` at the bottom of the shape, `hi` at the top. */
function shade(g: BufferGeometry, lo: number, hi: number, tone: [number, number, number] = [1, 1, 1]) {
  g.deleteAttribute('uv');
  const pos = g.attributes.position;
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    min = Math.min(min, pos.getY(i));
    max = Math.max(max, pos.getY(i));
  }
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = lo + (hi - lo) * ((pos.getY(i) - min) / Math.max(1e-6, max - min));
    col.set([tone[0] * k, tone[1] * k, tone[2] * k], i * 3);
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}

/** A rounded lump of leaves: an icosphere with its points pushed in and out. */
function lump(r: number, x: number, y: number, z: number, squash = 0.85) {
  const g = new IcosahedronGeometry(r, 0); // 20 faces: there are thousands of trees, and the crowns are most of what is drawn
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const k = 1 + (spot(px * 5, py * 5, pz * 5) - 0.5) * 0.24; // the same point is moved the same way, so the lump has no cracks
    pos.setXYZ(i, px * k, py * k * squash, pz * k);
  }
  g.translate(x, y, z);
  g.computeVertexNormals();
  return g;
}

/** The crown of a broadleaf tree: four lumps. Its base is at the origin, and it is about 1.6 tall. */
export function broadleaf() {
  const crown = [
    lump(0.78, 0, 0.62, 0, 0.9),
    lump(0.55, 0.45, 0.38, 0.18),
    lump(0.5, -0.42, 0.42, -0.2),
    lump(0.46, 0.05, 1.05, -0.1)
  ].map((g) => shade(g, 0.55, 1.15));
  return mergeGeometries(crown.map((g) => (g.index ? g.toNonIndexed() : g)))!;
}

/** A pine: three tiers of cone, each smaller than the one under it. Its base is at the origin, and it is about 2.2 tall. */
export function pine() {
  const tiers = [
    new ConeGeometry(0.82, 1.15, 9).translate(0, 0.575, 0),
    new ConeGeometry(0.64, 1.0, 9).translate(0, 1.2, 0),
    new ConeGeometry(0.44, 0.95, 9).translate(0, 1.72, 0)
  ].map((g) => shade(g, 0.5, 1.1));
  return mergeGeometries(tiers.map((g) => (g.index ? g.toNonIndexed() : g)))!;
}
