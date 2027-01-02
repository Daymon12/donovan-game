// What every landing site's ground shares (S243, S244, S255, S298): the ground itself is the place's map (terrain-ground.js);
// here is what asks it. dirtUnder(s, box) says whether a floor box ({ x, z, w, d }) may take a building (G31: on a map, flat tan);
// footCells(s, at, w, d) cuts a footprint into the placement grid's squares (S130), each bad where it is blocked or not for
// building; strokeOf(grid, paint, show) is a digging stroke; edgeOf(grid, colour, point) is where
// a fence snaps: the edge between two colours of ground nearest it (grid.box, when it has one: a square's own edges, where not all are one size).
import { TUNING } from './tuning.js';

const G = TUNING.ground;
export const DIRT = Object.freeze(['tan', 'brown']);
// A place with no land (the station's floor) is all floor: building is asked only where there is ground.
export const dirtUnder = (s, box) => !s.ground || !!s.ground.board || s.ground.dirt(box);

// The squares a footprint w × d with its middle at `at` takes, about the grid's size each, bad where blocked or not for building.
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

// The squares on the straight way from a to b, a included, b not (so a fast stroke leaves no gaps).
const way = (a, b) => {
  const n = Math.max(Math.abs(b.i - a.i), Math.abs(b.j - a.j)), out = [];
  for (let k = 0; k < n; k++) out.push({ i: Math.round(a.i + (b.i - a.i) * k / n), j: Math.round(a.j + (b.j - a.j) * k / n) });
  return out;
};

// A digging stroke over grid's squares (S255): over(point, dtMs) each frame, where it digs: show(square) shows the
// square under it; once it has been carried off its first square and held still a moment (G.still), moving on cuts every
// square on its way (it is lifted out of the backpack, so the way to where it starts cuts nothing); end() cuts the last one
// when it moved at all, and show(null) hides the preview.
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

// The edge between two colours (colour(i, j) of grid's squares) nearest point, within reach of it: { x, z, turn }, or null.
export function edgeOf(grid, colour, point) {
  const { i, j } = grid.square(point.x, point.z), m = grid.middle(i, j), dx = point.x - m.x, dz = point.z - m.z, S = grid.size;
  const across = Math.abs(dx) >= Math.abs(dz); // (the nearer side: left or right, else back or front)
  const step = across ? Math.sign(dx) || 1 : Math.sign(dz) || 1;
  const next = across ? colour(i + step, j) : colour(i, j - step); // (squares count towards the front: back is j - 1)
  const b = grid.box?.(i, j) ?? { x0: m.x - S / 2, x1: m.x + S / 2, z0: m.z - S / 2, z1: m.z + S / 2 };
  const edge = across ? { x: step > 0 ? b.x1 : b.x0, z: m.z, turn: Math.PI / 2 } : { x: m.x, z: step > 0 ? b.z1 : b.z0, turn: 0 };
  const off = Math.hypot(point.x - edge.x, point.z - edge.z);
  return off > G.snap || next === colour(i, j) ? null : edge;
}
