// A map's land as points (S397, S405): a grid of points every `step` units, read from a file the Blender export writes
// (tools/blender/export-map.py), each with its height and what the ground is: tan, brown, grass, rock or water, and whether it
// is no-cut. Cutting lowers points one layer at a time (grass, then brown, then tan) and recolours them; rock, water, no-cut
// points and points with no ground never change. Building reads the same points (tan only, flat, never no-cut: G31), and so
// does planting (brown only: G33). Only what was cut is kept: { point index: layers cut }, the place's own, saved with it.
import { cutTo } from '../../core/ground.js';
import { TUNING } from './tuning.js';

export const KIND = Object.freeze({ tan: 0, brown: 1, green: 2, rock: 3, water: 4, none: 255 });
export const NOCUT = 8;
const NAMES = ['tan', 'brown', 'green', 'rock', 'water'];
const LAYERS = ['green', 'brown', 'tan'];
const T = TUNING.ground.layers;
// How far a point sinks when a layer is cut off it: from grass to brown, then from brown to tan.
const DROP = { green: T.green - T.brown, brown: T.brown - T.tan };

// The file's bytes as a map: { cols, rows, x0, z0, step, heights (Float32Array), kinds (Uint8Array), cut (Uint8Array) }.
export function readMap(buffer) {
  const view = new DataView(buffer);
  const magic = String.fromCharCode(...new Uint8Array(buffer, 0, 4));
  if (magic !== 'MAP1') throw Error(`not a map file (${magic})`);
  const cols = view.getInt32(4, true), rows = view.getInt32(8, true), n = cols * rows;
  const map = { cols, rows, x0: view.getFloat32(12, true), z0: view.getFloat32(16, true), step: view.getFloat32(20, true) };
  map.heights = new Float32Array(n);
  for (let p = 0; p < n; p++) map.heights[p] = view.getInt16(24 + 2 * p, true) / 10;
  map.kinds = new Uint8Array(buffer.slice(24 + 2 * n, 24 + 3 * n));
  map.cut = new Uint8Array(n);
  return map;
}

// The bytes of a map file (the export's format): for tests and tools.
export function packMap({ cols, rows, x0, z0, step, heights, kinds }) {
  const n = cols * rows, buffer = new ArrayBuffer(24 + 3 * n), view = new DataView(buffer);
  [...'MAP1'].forEach((c, i) => view.setUint8(i, c.charCodeAt(0)));
  view.setInt32(4, cols, true);
  view.setInt32(8, rows, true);
  [x0, z0, step].forEach((v, i) => view.setFloat32(12 + 4 * i, v, true));
  for (let p = 0; p < n; p++) view.setInt16(24 + 2 * p, Math.round(heights[p] * 10), true);
  new Uint8Array(buffer, 24 + 2 * n, n).set(kinds);
  return buffer;
}

const kindOf = (map, p) => map.kinds[p] & ~NOCUT;
// What point p shows now: 'tan', 'brown', 'green', 'rock', 'water', or null for no ground.
export function surfaceAt(map, p) {
  const kind = kindOf(map, p);
  if (kind >= NAMES.length) return null;
  const at = LAYERS.indexOf(NAMES[kind]);
  return at < 0 ? NAMES[kind] : LAYERS[Math.min(LAYERS.length - 1, at + map.cut[p])];
}

export const noCut = (map, p) => (map.kinds[p] & NOCUT) !== 0 || kindOf(map, p) >= NAMES.length || LAYERS.indexOf(NAMES[kindOf(map, p)]) < 0;

// Point p's height now: the map's, less every layer cut off it.
export function pointHeight(map, p) {
  let h = map.heights[p];
  const from = LAYERS.indexOf(NAMES[kindOf(map, p)]);
  for (let k = 0; k < map.cut[p]; k++) h -= DROP[LAYERS[from + k]] ?? 0;
  return h;
}

// The point nearest (x, z), or -1 off the map.
export function pointNear(map, x, z) {
  const i = Math.round((x - map.x0) / map.step), j = Math.round((z - map.z0) / map.step);
  return i < 0 || j < 0 || i >= map.cols || j >= map.rows ? -1 : j * map.cols + i;
}

// The ground's height at (x, z), smoothed between the four points round it (0 off the map).
export function heightAt(map, x, z) {
  const fx = (x - map.x0) / map.step, fz = (z - map.z0) / map.step;
  const i = Math.max(0, Math.min(map.cols - 2, Math.floor(fx))), j = Math.max(0, Math.min(map.rows - 2, Math.floor(fz)));
  if (fx < 0 || fz < 0 || fx > map.cols - 1 || fz > map.rows - 1) return 0;
  const u = fx - i, v = fz - j, p = j * map.cols + i, h = q => pointHeight(map, q);
  const near = h(p) * (1 - u) + h(p + 1) * u, far = h(p + map.cols) * (1 - u) + h(p + map.cols + 1) * u;
  return near * (1 - v) + far * v;
}

// How steep the ground is at (x, z): the most it rises per unit across the four points round it (0 off the map). A cliff's face is
// far steeper than a slope or a cut's step.
export function steepAt(map, x, z) {
  const i = Math.floor((x - map.x0) / map.step), j = Math.floor((z - map.z0) / map.step);
  if (i < 0 || j < 0 || i >= map.cols - 1 || j >= map.rows - 1) return 0;
  const p = j * map.cols + i, h = q => pointHeight(map, q), c = map.cols;
  return Math.max(Math.abs(h(p + 1) - h(p)), Math.abs(h(p + c + 1) - h(p + c)), Math.abs(h(p + c) - h(p)), Math.abs(h(p + c + 1) - h(p + 1))) / map.step;
}

// Every point inside or on the edge of the shape (a list of [x, z] corners, any turn), as indices.
export function pointsIn(map, corners) {
  const xs = corners.map(c => c[0]), zs = corners.map(c => c[1]), e = map.step * 1e-3, out = [];
  const i0 = Math.max(0, Math.ceil((Math.min(...xs) - e - map.x0) / map.step));
  const i1 = Math.min(map.cols - 1, Math.floor((Math.max(...xs) + e - map.x0) / map.step));
  const j0 = Math.max(0, Math.ceil((Math.min(...zs) - e - map.z0) / map.step));
  const j1 = Math.min(map.rows - 1, Math.floor((Math.max(...zs) + e - map.z0) / map.step));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) if (inside(corners, map.x0 + i * map.step, map.z0 + j * map.step, e)) out.push(j * map.cols + i);
  }
  return out;
}

// Is (x, z) inside the shape or within e of its edge?
function inside(corners, x, z, e) {
  let sign = 0;
  for (let k = 0; k < corners.length; k++) {
    const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % corners.length];
    const len = Math.hypot(bx - ax, bz - az) || 1, side = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / len;
    if (Math.abs(side) <= e) continue;
    if (sign && Math.sign(side) !== sign) return false;
    sign = Math.sign(side);
  }
  return true;
}

// The shape's points go one layer down, never past tip's layer ('brown' or 'tan'). Returns the points that changed.
export function cutShape(map, corners, tip) {
  const changed = [];
  for (const p of pointsIn(map, corners)) {
    if (noCut(map, p)) continue;
    const now = surfaceAt(map, p), next = cutTo(now, tip);
    if (LAYERS.indexOf(next) !== LAYERS.indexOf(now) + 1) continue;
    map.cut[p] += 1;
    changed.push(p);
  }
  return changed;
}

// The cuts to save ({ point: layers cut }), and putting saved cuts back on a freshly read map.
export function cutsOf(map) {
  const out = {};
  map.cut.forEach((c, p) => { if (c) out[p] = c; });
  return out;
}
export function applyCuts(map, saved = {}) {
  for (const [p, c] of Object.entries(saved)) if (Number(p) < map.cut.length && !noCut(map, Number(p))) map.cut[Number(p)] = c;
}

// May a building stand on the shape? Every point in it is tan, none is no-cut, and they are flat (G31, S404).
export function canBuild(map, corners) {
  const points = pointsIn(map, corners);
  if (!points.length || points.some(p => noCut(map, p) || surfaceAt(map, p) !== 'tan')) return false;
  const hs = points.map(p => pointHeight(map, p));
  return Math.max(...hs) - Math.min(...hs) <= TUNING.terrain.flat;
}

// May a seed go in at (x, z)? Only on brown that is not no-cut (G33, S404).
export function canPlant(map, x, z) {
  const p = pointNear(map, x, z);
  return p >= 0 && !noCut(map, p) && surfaceAt(map, p) === 'brown';
}
