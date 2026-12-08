// Painted ground on a landing site (S243, S244, S246): a place with a grid (a planet's land: size, square(x, z), middle(i, j),
// base(i, j), paintable(i, j)) can be painted square by square; the painted squares are drawn flat over the land in their colour.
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

const G = TUNING.ground;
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

export function createGround(scene, s, grid) {
  const { save, station } = s, root = modelRoot('painted-ground', scene), S = grid.size;
  const looks = {};
  const look = colour => (looks[colour] ??= Object.assign(root.material(PAINT[colour], { shine: 0 }), { zOffset: G.over }));
  const drawn = new Map();
  const draw = (key, colour) => {
    drawn.get(key)?.dispose();
    const [i, j] = key.split(',').map(Number), at = grid.middle(i, j);
    const tile = BABYLON.MeshBuilder.CreateGround('paint', { width: S, height: S }, scene);
    drawn.set(key, Object.assign(place(tile, look(colour), root, at.x, G.y, at.z), { isPickable: false }));
  };
  Object.entries(paintOf(station)).forEach(([key, colour]) => draw(key, colour));
  const colour = (i, j) => paintOf(station)[`${i},${j}`] ?? grid.base(i, j);
  // A dirt tip cuts one layer down, grass and grey lay over (cutTo, the ground's layers).
  const paint = ({ i, j }, tip) => {
    const to = cutTo(colour(i, j), tip);
    if (!to || !grid.paintable(i, j) || !paintSquare(save, station, `${i},${j}`, to)) return false;
    draw(`${i},${j}`, to);
    return true;
  };
  // The square a stroke would paint next, shown in its colour a little above the painted ones (S255).
  const preview = Object.assign(place(BABYLON.MeshBuilder.CreateGround('paint-preview', { width: S, height: S }, scene), null, root, 0, G.preview, 0),
    { isPickable: false });
  preview.setEnabled(false);
  const show = (sq, tip) => {
    if (!sq || !grid.paintable(sq.i, sq.j)) return preview.setEnabled(false);
    const at = grid.middle(sq.i, sq.j), to = cutTo(colour(sq.i, sq.j), tip);
    if (!to) return preview.setEnabled(false);
    preview.material = look(to);
    preview.position.set(at.x, G.preview, at.z);
    preview.setEnabled(true);
  };
  // The squares on the straight way from a to b, a included, b not (so a fast stroke leaves no gaps).
  const way = (a, b) => {
    const n = Math.max(Math.abs(b.i - a.i), Math.abs(b.j - a.j)), out = [];
    for (let k = 0; k < n; k++) out.push({ i: Math.round(a.i + (b.i - a.i) * k / n), j: Math.round(a.j + (b.j - a.j) * k / n) });
    return out;
  };
  return {
    size: S,
    middle: grid.middle,
    nodes: () => [...drawn.values()],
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
    stroke(tip) {
      let at = null, first = null, moved = false, still = 0, armed = false;
      return {
        over(point, dtMs = 16) {
          const sq = grid.square(point.x, point.z), same = at && sq.i === at.i && sq.j === at.j;
          first ??= sq;
          if (!armed) {
            still = same ? still + dtMs : 0;
            armed = still >= G.still && (sq.i !== first.i || sq.j !== first.j);
          } else if (!same) {
            way(at, sq).forEach(c => paint(c, tip));
            moved = true;
          }
          at = sq;
          show(sq, tip);
        },
        end() {
          if (moved && at) paint(at, tip);
          show(null);
        },
      };
    },
    // Every square under box ({ x, z, w, d }, its edges a hair in) is dirt.
    dirt(box) {
      const a = grid.square(box.x - box.w / 2 + 1, box.z + box.d / 2 - 1), b = grid.square(box.x + box.w / 2 - 1, box.z - box.d / 2 + 1);
      for (let i = a.i; i <= b.i; i++) for (let j = a.j; j <= b.j; j++) if (!DIRT.includes(colour(i, j))) return false;
      return true;
    },
    // The edge between two colours nearest point, within reach of it: { x, z, turn, metal }, or null.
    edgeNear(point) {
      const { i, j } = grid.square(point.x, point.z), m = grid.middle(i, j), dx = point.x - m.x, dz = point.z - m.z;
      const across = Math.abs(dx) >= Math.abs(dz); // (the nearer side: left or right, else back or front)
      const step = across ? Math.sign(dx) || 1 : Math.sign(dz) || 1;
      const next = across ? colour(i + step, j) : colour(i, j - step); // (squares count towards the front: back is j - 1)
      const edge = across ? { x: m.x + step * S / 2, z: m.z, turn: Math.PI / 2 } : { x: m.x, z: m.z + step * S / 2, turn: 0 };
      const off = Math.hypot(point.x - edge.x, point.z - edge.z);
      if (off > G.snap || next === colour(i, j)) return null;
      return { ...edge, metal: next === 'grey' || colour(i, j) === 'grey' };
    },
  };
}
