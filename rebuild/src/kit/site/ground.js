// Painted ground on a landing site (S243, S244, S246): a place with a grid (a planet's land: size, square(x, z), middle(i, j),
// base(i, j), paintable(i, j), span, wet(i, j), lowAt(x, z)) can be painted square by square; every square is drawn as its layer.
// brush(point) paints the square there in his shovel's tip colour; stroke(colour) is a stroke of the shovel the Force carries (S255,
// lift.js): the square under it shows the colour first, and moving on paints the squares on its way;
// edgeNear(point) is where a fence snaps: the edge between two colours nearest it, metal when it touches grey (S245).
// dirt(box) says whether every square under a floor box ({ x, z, w, d }) is dirt: tan or dark brown, the yard's, the zombie area's or
// painted so (S298, G31: buildings are built only on dirt). createGround(scene, s, grid) gives it; dirtUnder(s, box) asks a place,
// and footCells(s, at, w, d) cuts a footprint into the placement grid's squares (S130), each bad where it is blocked or not dirt.
import { modelRoot, place } from '../paint.js';
import { PAINT } from '../tools.js';
import { cutTo, paintOf, paintSquare, shovelTip } from '../../core/ground.js';
import { TUNING } from './tuning.js';

const G = TUNING.ground, BELOW = -1; // (every square's column starts a little under the ground)
export const DIRT = Object.freeze(['tan', 'brown']);
// A place with no land (the station's floor) is all floor: dirt is asked only where there is ground.
export const dirtUnder = (s, box) => !s.ground || s.ground.dirt(box);

// The squares a footprint w × d with its middle at `at` takes, about the grid's size each, bad where blocked or not on dirt.
export function footCells(s, at, w, d, size = TUNING.grid.size) {
  const across = Math.max(1, Math.round(w / size)), along = Math.max(1, Math.round(d / size)), cw = w / across, cd = d / along, cells = [];
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < along; j++) {
      const x = at.x - w / 2 + (i + 0.5) * cw, z = at.z - d / 2 + (j + 0.5) * cd, cell = { x, z, w: cw, d: cd };
      cells.push({ ...cell, bad: s.blockers.blocked(x, z) || !dirtUnder(s, cell) });
    }
  }
  return cells;
}

// The ground's layers (S373): every square of the grid's span (grid.span: { i0, i1, j0, j1 }, but the stream's, grid.wet(i, j)) is a
// column as high as its colour's layer, so the ground steps down from the grass to the dark brown to the tan, its sides showing:
// a grass square is dark brown dirt with a turf of grass on top. One drawn box a colour, a place in it for every square.
function drawLayers(scene, root, grid, colour) {
  const L = G.layers, S = grid.size, M = BABYLON.Matrix, { i0, i1, j0, j1 } = grid.span, squares = [], slot = new Map();
  for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) if (!grid.wet(i, j)) slot.set(`${i},${j}`, squares.push({ i, j }) - 1);
  const gone = M.Scaling(0, 0, 0);
  const block = ({ i, j }, from, to) => {
    const at = grid.middle(i, j);
    return M.Scaling(S, to - from, S).multiply(M.Translation(at.x, (from + to) / 2, at.z));
  };
  // What each drawn colour shows of a square in colour c: { tan, brown, grey, green } each a block or nothing.
  const parts = (sq, c) => ({
    tan: c === 'tan' ? block(sq, BELOW, L.tan) : gone,
    brown: c === 'brown' || c === 'green' ? block(sq, BELOW, c === 'green' ? L.green - G.turf : L.brown) : gone,
    grey: c === 'grey' ? block(sq, BELOW, L.grey) : gone,
    green: c === 'green' ? block(sq, L.green - G.turf, L.green) : gone,
  });
  const meshes = Object.fromEntries(Object.keys(PAINT).map(c => {
    const mesh = place(BABYLON.MeshBuilder.CreateBox(`ground-${c}`, { size: 1 }, scene), root.material(PAINT[c], { shine: 0 }), root);
    mesh.isPickable = false;
    mesh.thinInstanceAdd(squares.map(sq => parts(sq, colour(sq.i, sq.j))[c]));
    return [c, mesh];
  }));
  return {
    meshes,
    // Square i, j is drawn in colour c now.
    set(i, j, c) {
      const k = slot.get(`${i},${j}`);
      if (k === undefined) return;
      const shown = parts(squares[k], c);
      for (const name of Object.keys(meshes)) meshes[name].thinInstanceSetMatrixAt(k, shown[name]);
    },
  };
}

// The squares on the straight way from a to b, a included, b not (so a fast stroke leaves no gaps).
const way = (a, b) => {
  const n = Math.max(Math.abs(b.i - a.i), Math.abs(b.j - a.j)), out = [];
  for (let k = 0; k < n; k++) out.push({ i: Math.round(a.i + (b.i - a.i) * k / n), j: Math.round(a.j + (b.j - a.j) * k / n) });
  return out;
};

// A stroke of the shovel over grid's squares (S255): over(point, dtMs) each frame, where the shovel floats: show(square) shows the
// square under it; once it has been carried off its first square and held still a moment (G.still), moving on paints every
// square on its way (it is lifted out of the backpack, so the way to where it starts paints nothing); end() paints the last one
// when it moved at all, and show(null) hides the preview. Used by the painted squares here and the map's ground (terrain-ground.js).
export function strokeOf(grid, paint, show) {
  let at = null, first = null, moved = false, still = 0, armed = false;
  return {
    over(point, dtMs = 16) {
      const sq = grid.square(point.x, point.z), same = at && sq.i === at.i && sq.j === at.j;
      first ??= sq;
      if (!armed) {
        still = same ? still + dtMs : 0;
        armed = still >= G.still && (sq.i !== first.i || sq.j !== first.j);
      } else if (!same) {
        way(at, sq).forEach(paint);
        moved = true;
      }
      at = sq;
      show(sq);
    },
    end() {
      if (moved && at) paint(at);
      show(null);
    },
  };
}

export function createGround(scene, s, grid) {
  const { save, station } = s, root = modelRoot('painted-ground', scene), S = grid.size, L = G.layers;
  const looks = {};
  const look = colour => (looks[colour] ??= root.material(PAINT[colour], { shine: 0 }));
  const colour = (i, j) => paintOf(station)[`${i},${j}`] ?? grid.base(i, j);
  const layers = drawLayers(scene, root, grid, colour);
  // A dirt tip cuts one layer down, grass and grey lay over (cutTo, the ground's layers).
  const paint = ({ i, j }, tip) => {
    const to = cutTo(colour(i, j), tip);
    if (!to || !grid.paintable(i, j) || !paintSquare(save, station, `${i},${j}`, to)) return false;
    layers.set(i, j, to);
    return true;
  };
  const inSpan = ({ i, j }) => i >= grid.span.i0 && i < grid.span.i1 && j >= grid.span.j0 && j < grid.span.j1;
  // How high the ground is at x, z: its square's layer; the stream's bed and off the grid, the land's own (grid.lowAt).
  const heightAt = (x, z) => {
    const sq = grid.square(x, z);
    return inSpan(sq) && !grid.wet(sq.i, sq.j) ? L[colour(sq.i, sq.j)] : grid.lowAt(x, z);
  };
  // The square a stroke would paint next, shown in its colour a little above the painted ones (S255).
  const preview = Object.assign(place(BABYLON.MeshBuilder.CreateGround('paint-preview', { width: S, height: S }, scene), null, root, 0, 0, 0),
    { isPickable: false });
  preview.setEnabled(false);
  const show = (sq, tip) => {
    if (!sq || !grid.paintable(sq.i, sq.j)) return preview.setEnabled(false);
    const at = grid.middle(sq.i, sq.j), to = cutTo(colour(sq.i, sq.j), tip);
    if (!to) return preview.setEnabled(false);
    preview.material = look(to);
    preview.position.set(at.x, Math.max(L[to], L[colour(sq.i, sq.j)]) + G.preview, at.z);
    preview.setEnabled(true);
  };
  return {
    size: S,
    middle: grid.middle,
    nodes: () => Object.values(layers.meshes),
    heightAt,
    // The ground as a floor he walks on (kit/collide.js surface): up and down its layers' steps.
    surface: { x: 0, z: 0, w: 1, d: 1, top: heightAt, contains: () => true, under: true },
    colourAt(point) {
      const { i, j } = grid.square(point.x, point.z);
      return colour(i, j);
    },
    // Paints the square under point with the shovel's tip; false under a tree or rock, or when it is that colour already.
    brush(point) {
      return paint(grid.square(point.x, point.z), shovelTip(save));
    },
    // A stroke of the shovel in colour tip (S255): over(point, dtMs) each frame, where the shovel floats: the square under it shows the
    // colour; once it has been carried off its first square and held still a moment (G.still), moving on paints every square on its way
    // (it is lifted out of the backpack, so the way to where it starts paints nothing); end() paints the last one when it moved at
    // all, and the preview goes.
    stroke: tip => strokeOf(grid, sq => paint(sq, tip), sq => show(sq, tip)),
    // Every square under box ({ x, z, w, d }, its edges a hair in) is dirt.
    dirt(box) {
      const a = grid.square(box.x - box.w / 2 + 1, box.z + box.d / 2 - 1), b = grid.square(box.x + box.w / 2 - 1, box.z - box.d / 2 + 1);
      for (let i = a.i; i <= b.i; i++) for (let j = a.j; j <= b.j; j++) if (!DIRT.includes(colour(i, j))) return false;
      return true;
    },
    // The edge between two colours nearest point, within reach of it: { x, z, turn, metal }, or null.
    edgeNear: point => edgeOf(grid, colour, point),
  };
}

// The edge between two colours (colour(i, j) of grid's squares) nearest point, within reach of it: { x, z, turn, metal }, or null.
export function edgeOf(grid, colour, point) {
  const { i, j } = grid.square(point.x, point.z), m = grid.middle(i, j), dx = point.x - m.x, dz = point.z - m.z, S = grid.size;
  const across = Math.abs(dx) >= Math.abs(dz); // (the nearer side: left or right, else back or front)
  const step = across ? Math.sign(dx) || 1 : Math.sign(dz) || 1;
  const next = across ? colour(i + step, j) : colour(i, j - step); // (squares count towards the front: back is j - 1)
  const edge = across ? { x: m.x + step * S / 2, z: m.z, turn: Math.PI / 2 } : { x: m.x, z: m.z + step * S / 2, turn: 0 };
  const off = Math.hypot(point.x - edge.x, point.z - edge.z);
  if (off > G.snap || next === colour(i, j)) return null;
  return { ...edge, metal: next === 'grey' || colour(i, j) === 'grey' };
}
