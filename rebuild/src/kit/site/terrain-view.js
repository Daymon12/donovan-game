// Draws a map's points (terrain.js, S405) as ground: chunks of TUNING.terrain.chunk points across, each one mesh whose points
// stand at their height in their ground's colour (each point a little lighter or darker, so the ground is not flat paint).
// After a cut, refresh(points) redraws only the chunks those points are in. Points with no ground leave a hole.
import { plain } from '../paint.js';
import { PAINT } from '../tools.js';
import { TUNING } from './tuning.js';
import { pointHeight, surfaceAt } from './terrain.js';

const T = TUNING.terrain;
const rgb = hex => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16) / 255);
const COLOURS = { tan: rgb(PAINT.tan), brown: rgb(PAINT.brown), green: rgb(PAINT.green), rock: rgb(T.rock), water: rgb(T.water) };

// The same small light-or-dark step for a point every time it is drawn.
export const shadeOf = p => 1 + T.shade * (((Math.imul(p + 1, 2654435761) >>> 0) % 1000) / 500 - 1);

// One chunk's arrays: { positions, colors, indices } for points i0..i1, j0..j1 (inclusive, sharing their edges with the next).
export function chunkArrays(map, i0, j0, i1, j1) {
  const positions = [], colors = [], indices = [], at = new Map();
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const p = j * map.cols + i, surface = surfaceAt(map, p);
      if (!surface) continue;
      at.set(p, positions.length / 3);
      positions.push(map.x0 + i * map.step, pointHeight(map, p), map.z0 + j * map.step);
      const k = shadeOf(p);
      colors.push(...COLOURS[surface].map(c => Math.min(1, c * k)), 1);
    }
  }
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const a = at.get(j * map.cols + i), b = at.get(j * map.cols + i + 1);
      const c = at.get((j + 1) * map.cols + i), d = at.get((j + 1) * map.cols + i + 1);
      if ([a, b, c, d].some(v => v === undefined)) continue;
      indices.push(a, b, c, b, d, c); // (wound to face up in Babylon's left-handed space)
    }
  }
  return { positions, colors, indices };
}

// The chunks (as [ci, cj]) point p is drawn in: one, or up to four on a chunk's edge.
export function chunksOf(map, p) {
  const i = p % map.cols, j = Math.floor(p / map.cols), out = [];
  const is = [Math.floor(i / T.chunk)], js = [Math.floor(j / T.chunk)];
  if (i % T.chunk === 0 && i > 0) is.push(i / T.chunk - 1);
  if (j % T.chunk === 0 && j > 0) js.push(j / T.chunk - 1);
  for (const ci of is) for (const cj of js) if (ci * T.chunk < map.cols - 1 && cj * T.chunk < map.rows - 1) out.push([ci, cj]);
  return out;
}

export function createTerrainView(scene, map, { parent = null } = {}) {
  const material = plain(scene, '#ffffff', { shine: 0 }), meshes = new Map();
  const draw = (ci, cj) => {
    const key = `${ci},${cj}`, i0 = ci * T.chunk, j0 = cj * T.chunk;
    meshes.get(key)?.dispose();
    const arrays = chunkArrays(map, i0, j0, Math.min(map.cols - 1, i0 + T.chunk), Math.min(map.rows - 1, j0 + T.chunk));
    if (!arrays.indices.length) return meshes.delete(key);
    const mesh = new BABYLON.Mesh(`terrain-${key}`, scene), normals = [];
    BABYLON.VertexData.ComputeNormals(arrays.positions, arrays.indices, normals);
    Object.assign(new BABYLON.VertexData(), arrays, { normals }).applyToMesh(mesh);
    Object.assign(mesh, { material, parent, isTerrain: true, isGround: true }); // (a tap on it walks him there)
    meshes.set(key, mesh);
  };
  for (let cj = 0; cj * T.chunk < map.rows - 1; cj++) for (let ci = 0; ci * T.chunk < map.cols - 1; ci++) draw(ci, cj);
  return {
    meshes,
    refresh(points) {
      const keys = new Set(points.flatMap(p => chunksOf(map, p).map(c => c.join(','))));
      for (const key of keys) draw(...key.split(',').map(Number));
    },
    dispose() {
      meshes.forEach(m => m.dispose());
      meshes.clear();
      material.dispose();
    },
  };
}
