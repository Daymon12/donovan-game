// The land a capsule's board may have (S707): grass over the whole board, in layers he can dig down through a square at a time: grass,
// dark brown dirt, then tan. What was dug is the capsule's own (core/ground.js landOf: station.land while it is open). It has the same
// face as a map's ground (terrain-ground.js), so digging, fences and buildings ask it the same way. createTurf(scene, s, { origin, size,
// y, squares() }) (origin: the middle of its back edge; size: a square; y: the board's floor; squares(): { across, deep } now) gives
// { ground (that face, or null with no land), top(x, z) (how high it is there, or null off it), refresh(), grow(k) (0 sunk to 1 out) }.
import { plain } from '../paint.js';
import { landOf, layerAt, digLand, paintLand, shovelTip, LAYERS } from '../../core/ground.js';
import { edgeOf } from './ground.js';
import { TUNING } from './tuning.js';

const L = TUNING.ground.layers, T = TUNING.turf;
const TOP = { tan: T.base + L.tan, brown: T.base + L.brown, green: T.base + L.green }; // (each layer's height over the board)
const BANDS = [['tan', 0, TOP.tan], ['brown', TOP.tan, TOP.brown], ['green', TOP.brown, TOP.green]];
const rgb = hex => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16) / 255);
const PAINT = Object.fromEntries(Object.entries(T.paint).map(([name, hex]) => [name, rgb(hex)]));

// The squares as a mesh's arrays: each one's flat top, and a wall up to every neighbour that stands higher, banded by layer. at(i, j):
// its layer, or null off the land; box(i, j): { x0, x1, z0, z1 }.
export function turfArrays({ across, deep }, at, box) {
  const positions = [], colors = [], high = (i, j) => TOP[at(i, j)] ?? 0;
  const quad = (spots, look, k) => {
    const [a, b, c, d] = spots;
    for (const p of [a, c, b, a, d, c]) { positions.push(...p); colors.push(...look.map(v => Math.min(1, v * k)), 1); }
  };
  for (let i = -across / 2 - 1; i <= across / 2; i++) {
    for (let j = -1; j <= deep; j++) {
      const layer = at(i, j), h = high(i, j), { x0, x1, z0, z1 } = box(i, j);
      if (layer) quad([[x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0]], PAINT[layer], (i + j) % 2 ? 1 : T.checker);
      const sides = [[0, 1, [x1, z0], [x0, z0]], [0, -1, [x0, z1], [x1, z1]], [-1, 0, [x0, z0], [x0, z1]], [1, 0, [x1, z1], [x1, z0]]];
      for (const [di, dj, [ax, az], [bx, bz]] of sides) {
        const up = high(i + di, j + dj);
        for (const [name, low, top] of BANDS) {
          const from = Math.max(low, h), to = Math.min(top, up);
          if (to > from) quad([[ax, to, az], [bx, to, bz], [bx, from, bz], [ax, from, az]], PAINT[name], di ? 0.75 : 0.85);
        }
      }
    }
  }
  return { positions, colors };
}

export function createTurf(scene, s, { origin, size, y, squares, parent = null }) {
  const { save, station } = s, node = new BABYLON.TransformNode('turf', scene), mesh = new BABYLON.Mesh('turf-ground', scene);
  node.parent = parent;
  const look = plain(scene, '#ffffff', { shine: 0 });
  Object.assign(mesh, { material: look, parent: node, isGround: true }); // (a tap on it walks him there)
  node.position.y = y;
  node.setEnabled(false);
  let drawn = false;
  const square = (x, z) => ({ i: Math.floor((x - origin.x) / size), j: Math.floor((origin.z - z) / size) });
  const middle = (i, j) => ({ x: origin.x + (i + 0.5) * size, z: origin.z - (j + 0.5) * size });
  const on = (i, j) => { const { across, deep } = squares(); return i >= -across / 2 && i < across / 2 && j >= 0 && j < deep; };
  const layer = (i, j) => (landOf(station) && on(i, j) ? layerAt(station, `${i},${j}`) : null);
  const colourAt = ({ x, z }) => { const q = square(x, z); return layer(q.i, q.j); };
  const top = (x, z) => { const at = colourAt({ x, z }); return at ? y + TOP[at] : null; };
  const box = (i, j) => { const m = middle(i, j), h = size / 2; return { x0: m.x - h, x1: m.x + h, z0: m.z - h, z1: m.z + h }; };
  const api = {
    node, top, size, squareOf: ({ x, z }) => square(x, z), middle, canDig: on,
    refresh() {
      drawn = !!landOf(station);
      if (!drawn) return;
      const { positions, colors } = turfArrays(squares(), layer, box), indices = positions.filter((_, n) => n % 3 === 0).map((_, n) => n), normals = [];
      BABYLON.VertexData.ComputeNormals?.(positions, indices, normals);
      Object.assign(new BABYLON.VertexData(), { positions, colors, indices, normals }).applyToMesh(mesh, true);
    },
    grow(k) {
      node.setEnabled(k > 0 && drawn);
      node.scaling.y = Math.max(0.001, k);
    },
    digBlank(point) {
      const { i, j } = square(point.x, point.z);
      if (!on(i, j)) return false;
      if (!landOf(station)) {
        station.land = { cuts: {}, sparse: true };
        api.refresh();
        api.grow(1);
        s.ground = face;
      }
      return face.brush(point);
    },
    paint(point, targetLayer) {
      const { i, j } = square(point.x, point.z);
      if (!on(i, j)) return false;
      if (!landOf(station)) {
        if (targetLayer === 'blank') return false;
        station.land = { cuts: {}, sparse: true };
        s.ground = face;
      }
      if (!paintLand(save, station, `${i},${j}`, targetLayer)) return false;
      api.refresh();
      api.grow(1);
      return true;
    },
    get ground() { return landOf(station) ? face : null; },
  };
  const grid = { size, square, middle };
  const face = {
    size, middle, colourAt, canRemoveTan: true,
    paint: (point, targetLayer) => api.paint(point, targetLayer),
    squareOf: ({ x, z }) => square(x, z),
    heightAt: (x, z) => top(x, z) ?? s.heightAt(x, z),
    canDig: on,
    brush(point) { // (one layer down where he points)
      const { i, j } = square(point.x, point.z);
      if (!on(i, j) || !digLand(save, station, `${i},${j}`, shovelTip(save))) return false;
      api.refresh();
      return true;
    },
    // A fence goes only between two layers of the land (S662), or a layer and the bare board, never along the board's own edge.
    edgeNear(point) {
      const edge = edgeOf(grid, layer, point);
      if (!edge) return null;
      const dx = edge.turn ? size / 2 : 0, dz = edge.turn ? 0 : size / 2;
      return [1, -1].every(k => {
        const { i, j } = square(edge.x + k * dx, edge.z + k * dz);
        return on(i, j);
      }) ? edge : null;
    },
    board: true, // (the board he builds on: what he moves there is set down on any of it)
    // A building's box stands on the land only where it is all dug to tan (G31); off the land it is all floor.
    dirt: ({ x, z, w, d }) => [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].every(([u, v]) =>
      [null, LAYERS.at(-1)].includes(colourAt({ x: x + u * w / 2, z: z + v * d / 2 }))),
  };
  return api;
}
