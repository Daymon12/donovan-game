// Room for a pen from a save made when pens were smaller (S316): at the first look at it (no `roomy` mark yet), a pen whose fence now
// would stand on something, on growing hay or off the board's land moves the least it can to stand clear, turned as it is, and its
// chickens go with it; one that is clear, or has nowhere clear within reach, stays. roomFor(s, pen, crops) gives the spot, or null;
// makeRoom(s, pen, crops) moves it there and marks it: true when it moved, null while the board it stands on is not out yet.
// (crops: the middles of the squares hay grows on)
import { inFrame } from './placed.js';
import { footCells } from './ground.js';
import { SHAPES } from '../farm-buildings.js';
import { TUNING } from './tuning.js';

const T = TUNING.penRoom, P = SHAPES.pen;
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

// (land: only where the board has land, not on its rim nor over a hole in it)
function clearAt(s, at, hay, land) {
  const across = Math.abs(Math.sin(at.turn ?? 0)) > 0.5, w = (across ? P.d : P.w) + T.gap * 2, d = (across ? P.w : P.d) + T.gap * 2;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: at.x + i * w / 2, z: at.z + j * d / 2 }));
  if (s.onBoard?.(at.x, at.z) && !corners.every(c => s.onBoard(c.x, c.z) && s.hasFloor(c))) return false;
  if (land && !corners.every(c => s.ground.colourAt(c) !== null)) return false;
  return !hay.some(p => inside(at, p, T.gap)) && !footCells(s, at, w, d, T.cell).some(c => c.bad || (land && s.ground.colourAt(c) === null));
}

export function roomFor(s, pen, crops = []) {
  const hay = crops.filter(p => !inside(pen, p)); // (what grows inside it already may stay there)
  const find = land => around.find(p => clearAt(s, { x: pen.x + p.x, z: pen.z + p.z, turn: pen.turn }, hay, land));
  const onLand = !!s.ground?.board && s.ground.colourAt(pen) !== null, by = s.placed.without(pen, () => (onLand && find(true)) || find(false));
  return by ? { x: pen.x + by.x, z: pen.z + by.z } : null;
}

export function makeRoom(s, pen, crops) {
  if (s.hasFloor?.(pen) === false) return null;
  const to = roomFor(s, pen, crops);
  pen.roomy = true;
  if (!to || (to.x === pen.x && to.z === pen.z)) return false;
  s.placed.stand(pen, to);
  return true;
}
