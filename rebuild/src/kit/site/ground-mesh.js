// A place's ground drawn exactly as made in Blender (S397, S410): the landscape's own triangles, split on the game's 60 squares
// (tools/blender/export-ground.py), each in its material's colour, flat shaded like the model. The ground is drawn in chunks of
// TUNING.terrain.chunk squares; a square the shovel has cut (cutOf(si, sj) gives { top, rim, colour }) leaves its piece of the model
// out and is drawn sunk flat to its layer, with dirt walls up to the ground beside it; refresh(squares) redraws only the chunks
// those squares are in.
// Squares are named by their middle: si = x / 60, sj = z / 60 (game units, the farm's grid lines on the half squares).
import { plain } from '../paint.js';
import { TUNING } from './tuning.js';

const C = TUNING.terrain.chunk;
const rgb = hex => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16) / 255);

// The file's bytes as { count, corners (Float32Array, 9 a triangle), colours (Uint8Array, 3 a triangle), never, si, sj }: read once
// for the same bytes (every visit draws the same model), so its chunks are made once too.
const read = new WeakMap();
export function readGround(buffer) {
  if (!read.has(buffer)) read.set(buffer, parse(buffer));
  return read.get(buffer);
}
function parse(buffer) {
  const view = new DataView(buffer), magic = String.fromCharCode(...new Uint8Array(buffer, 0, 4));
  if (magic !== 'GND1') throw Error(`not a ground file (${magic})`);
  const count = view.getInt32(4, true), out = { count, corners: new Float32Array(9 * count), colours: new Uint8Array(3 * count),
    never: new Uint8Array(count), si: new Int16Array(count), sj: new Int16Array(count) };
  for (let t = 0, at = 8; t < count; t++, at += 44) {
    for (let k = 0; k < 9; k++) out.corners[9 * t + k] = view.getFloat32(at + 4 * k, true);
    for (let k = 0; k < 3; k++) out.colours[3 * t + k] = view.getUint8(at + 36 + k);
    out.never[t] = view.getUint8(at + 39);
    out.si[t] = view.getInt16(at + 40, true);
    out.sj[t] = view.getInt16(at + 42, true);
  }
  return out;
}

// The bytes of a ground file: for tests and tools. tris: [{ corners: [9 numbers], colour: [r, g, b], never, si, sj }].
export function packGround(tris) {
  const buffer = new ArrayBuffer(8 + 44 * tris.length), view = new DataView(buffer);
  [...'GND1'].forEach((c, i) => view.setUint8(i, c.charCodeAt(0)));
  view.setInt32(4, tris.length, true);
  tris.forEach((t, n) => {
    const at = 8 + 44 * n;
    t.corners.forEach((v, k) => view.setFloat32(at + 4 * k, v, true));
    t.colour.forEach((v, k) => view.setUint8(at + 36 + k, v));
    view.setUint8(at + 39, t.never ? 1 : 0);
    view.setInt16(at + 40, t.si, true);
    view.setInt16(at + 42, t.sj, true);
  });
  return buffer;
}

const chunkKey = (si, sj) => `${Math.floor(si / C)},${Math.floor(sj / C)}`;

// One chunk's arrays: its triangles that are not in a cut square, then a sunk block for each cut square in it. cuts: its cut
// squares ('si,sj' to { top, rim, colour }); cutAt(si, sj): any square's cut or null (for the walls beside it).
export function chunkArrays(ground, tris, cuts, size, cutAt = () => null) {
  const positions = [], colors = [];
  for (const t of tris) {
    if (cuts.has(`${ground.si[t]},${ground.sj[t]}`)) continue;
    const c = ground.corners;
    for (const k of [0, 1, 2]) positions.push(c[9 * t + 3 * k], c[9 * t + 3 * k + 1], c[9 * t + 3 * k + 2]); // (Blender's turn faces up here)
    for (let k = 0; k < 3; k++) colors.push(ground.colours[3 * t] / 255, ground.colours[3 * t + 1] / 255, ground.colours[3 * t + 2] / 255, 1);
  }
  for (const [key, cut] of cuts) block(positions, colors, key.split(',').map(Number), cut, size, cutAt);
  return { positions, colors };
}

// A cut square: its top, flat at cut.top, and on each side whose neighbour stands higher (uncut: up to this square's rim, the
// ground's height before the cut; cut less deep: up to its top) a wall of dirt from here up to there, its sides a little darker.
function block(positions, colors, [si, sj], { top, rim, colour }, size, cutAt) {
  const h = size / 2, x0 = si * size - h, x1 = si * size + h, z0 = sj * size - h, z1 = sj * size + h, look = rgb(colour);
  const quad = (a, b, c, d, k) => {
    for (const p of [a, c, b, a, d, c]) positions.push(...p); // (wound to face out in Babylon's left-handed space)
    for (let n = 0; n < 6; n++) colors.push(...look.map(v => v * k), 1);
  };
  quad([x0, top, z0], [x0, top, z1], [x1, top, z1], [x1, top, z0], 1);
  const sides = [[0, -1, [x1, z0], [x0, z0]], [0, 1, [x0, z1], [x1, z1]], [-1, 0, [x0, z0], [x0, z1]], [1, 0, [x1, z1], [x1, z0]]];
  for (const [di, dj, [ax, az], [bx, bz]] of sides) {
    const up = cutAt(si + di, sj + dj)?.top ?? rim;
    if (up > top + 0.01) quad([ax, up, az], [bx, up, bz], [bx, top, bz], [ax, top, az], di ? 0.7 : 0.8);
  }
}

// The ground's chunks, made once for a ground and kept with it: each chunk's triangles, its squares, and (once drawn uncut) its
// arrays, typed so a big map stays small on an iPad.
function chunksOf(ground) {
  if (ground.chunks) return ground.chunks;
  ground.chunks = new Map();
  for (let t = 0; t < ground.count; t++) {
    const key = chunkKey(ground.si[t], ground.sj[t]);
    if (!ground.chunks.has(key)) ground.chunks.set(key, { tris: [], squares: new Set(), plain: null });
    ground.chunks.get(key).tris.push(t);
    ground.chunks.get(key).squares.add(`${ground.si[t]},${ground.sj[t]}`);
  }
  return ground.chunks;
}

// Arrays ready to draw (typed, with normals and indices) from plain positions and colours.
function ready({ positions, colors }) {
  const n = positions.length / 3, out = { positions: Float32Array.from(positions), colors: Float32Array.from(colors),
    indices: Uint32Array.from({ length: n }, (_, i) => i), normals: new Float32Array(3 * n) };
  BABYLON.VertexData.ComputeNormals(out.positions, out.indices, out.normals);
  return out;
}

// Draws ground; cutOf(si, sj) says how a cut square looks now ({ top, rim, colour }) or null; size is the squares' size (60).
export function createGroundMesh(scene, ground, { cutOf = () => null, size = 60, parent = null } = {}) {
  const material = plain(scene, '#ffffff', { shine: 0 }), chunks = chunksOf(ground), meshes = new Map();
  material.backFaceCulling = false; // (a modelled cliff face may point either way: both sides are drawn)
  const draw = key => {
    meshes.get(key)?.dispose();
    const chunk = chunks.get(key), cuts = new Map();
    for (const sq of chunk.squares) {
      const cut = cutOf(...sq.split(',').map(Number));
      if (cut) cuts.set(sq, cut);
    }
    const arrays = cuts.size ? ready(chunkArrays(ground, chunk.tris, cuts, size, cutOf))
      : (chunk.plain ??= ready(chunkArrays(ground, chunk.tris, cuts, size))); // (uncut: the same every visit, made once)
    const mesh = new BABYLON.Mesh(`ground-${key}`, scene);
    Object.assign(new BABYLON.VertexData(), arrays).applyToMesh(mesh);
    Object.assign(mesh, { material, parent, isGround: true }); // (a tap on it walks him there)
    meshes.set(key, mesh);
  };
  chunks.forEach((_, key) => draw(key));
  return {
    meshes,
    // Squares ([si, sj] each) changed: their chunks are drawn again.
    refresh(squares) {
      new Set(squares.map(([si, sj]) => chunkKey(si, sj))).forEach(key => chunks.has(key) && draw(key));
    },
    dispose() {
      meshes.forEach(m => m.dispose());
      meshes.clear();
      material.dispose();
    },
  };
}
