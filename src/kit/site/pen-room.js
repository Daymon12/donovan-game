// Room for a pen from a save made when pens were smaller (S316): at the first look at it (its `roomy` mark, the size it was last given room
// for, is not today's), a pen whose fence now would stand on something, on growing hay or off the board's land moves the least it can to
// stand clear, turned as it is, and its chickens go with it; one that is clear, or has nowhere clear within reach, stays. roomFor(s, pen,
// crops) gives the spot, or null; makeRoom(s, pen, crops) moves it there and marks it: true when it moved, null while the board it stands
// on is not out yet. (crops: the middles of the squares hay grows on)
import { PARKING_IDS } from './layout.js';
import { inFrame } from './placed.js';
import { dirtUnder } from './ground.js';
import { SHAPES } from '../farm-buildings.js';
import { TUNING } from './tuning.js';

const T = TUNING.penRoom, P = SHAPES.pen;
const SIZE = `${P.w} x ${P.d}`;
export const hasRoom = pen => pen.roomy === SIZE;
const inside = (pen, p, out = 0) => {
  const q = inFrame(pen, p.x, p.z);
  return Math.abs(q.x) < P.w / 2 + out && Math.abs(q.z) < P.d / 2 + out;
};

// Every spot within reach on a grid of steps, the nearest first.
const around = (() => {
  const n = Math.floor(T.reach / T.step), out = [];
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) out.push({ x: i * T.step, z: j * T.step });
  return out.filter(p => Math.hypot(p.x, p.z) <= T.reach).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
})();

// Which ground round pen is free, looked at once in squares of T.cell: gives (at, w, d) => is all of that box free? (counted up from one
// corner, so a box is four sums however big it is). land: only where the board has land, not on its rim nor over a hole in it.
function freeGround(s, pen, land) {
  const c = T.cell, n = Math.ceil((T.reach + Math.max(P.w, P.d) / 2 + T.gap) / c) + 1, size = 2 * n + 1, bad = new Uint32Array((size + 1) ** 2);
  const taken = (x, z) => s.blockers.blocked(x, z) || !dirtUnder(s, { x, z, w: T.look, d: T.look }) || (land && s.ground.colourAt({ x, z }) === null)
    || (!!s.onBoard?.(pen.x, pen.z) && !(s.onBoard(x, z) && s.hasFloor({ x, z })));
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      const one = taken(pen.x + (i - n) * c, pen.z + (j - n) * c) ? 1 : 0;
      bad[(i + 1) * (size + 1) + j + 1] = one + bad[i * (size + 1) + j + 1] + bad[(i + 1) * (size + 1) + j] - bad[i * (size + 1) + j];
    }
  }
  const sum = (i, j) => bad[i * (size + 1) + j];
  return (at, w, d) => {
    // (every square the box touches)
    const [i0, i1] = [-1, 1].map(k => Math.round((at.x - pen.x + k * w / 2) / c) + n);
    const [j0, j1] = [-1, 1].map(k => Math.round((at.z - pen.z + k * d / 2) / c) + n);
    return sum(i1 + 1, j1 + 1) - sum(i0, j1 + 1) - sum(i1 + 1, j0) + sum(i0, j0) === 0;
  };
}

export function roomFor(s, pen, crops = []) {
  const across = Math.abs(Math.sin(pen.turn ?? 0)) > 0.5, w = (across ? P.d : P.w) + T.gap * 2, d = (across ? P.w : P.d) + T.gap * 2;
  // (the ship's and the vehicles' own spots are kept free too, though nothing solid stands there while they are away)
  const spots = !s.layout || s.onBoard?.(pen.x, pen.z) ? [] : [s.layout.box('ship'), ...PARKING_IDS.map(id => s.layout.parkingSpot(id))];
  const on = (at, o) => Math.abs(at.x - o.x) < (w + o.w) / 2 && Math.abs(at.z - o.z) < (d + o.d) / 2;
  const hay = crops.filter(p => !inside(pen, p)); // (what grows inside it already may stay there)
  const find = land => {
    const free = freeGround(s, pen, land);
    return around.find(p => {
      const at = { x: pen.x + p.x, z: pen.z + p.z, turn: pen.turn };
      return free(at, w, d) && !spots.some(o => on(at, o)) && !hay.some(one => inside(at, one, T.gap));
    });
  };
  const onLand = !!s.ground?.board && s.ground.colourAt(pen) !== null, by = s.placed.without(pen, () => (onLand && find(true)) || find(false));
  return by ? { x: pen.x + by.x, z: pen.z + by.z } : null;
}

export function makeRoom(s, pen, crops) {
  if (s.hasFloor?.(pen) === false) return null;
  const to = roomFor(s, pen, crops);
  pen.roomy = SIZE;
  if (!to || (to.x === pen.x && to.z === pen.z)) return false;
  s.placed.stand(pen, to);
  return true;
}
