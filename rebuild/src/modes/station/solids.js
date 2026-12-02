// What is solid in the station (S104) and the way through it, using the kit's collision (kit/collide.js): the room's
// edge, the ship, the changing booth (open front), the pen fence (a gap on the side facing the room) and the dock fence
// (its gate is solid until it slides open), and a crate on a floor spot (S110). Fences are low, so a player on the jetpack flies over them. The pen has no
// way in but its gap, so penRoute gives the waypoints that take a walker through it. Numbers are in tuning.js.
import { createBlockers } from '../../kit/collide.js';
import { RULES } from '../../core/rules.js';
import { GATE } from './dock.js';
import { TUNING } from './tuning.js';

const T = TUNING.solid;

// A box given in a room's own frame (x right, z forward, centre and size) turned by a quarter turn and scaled onto the floor.
function onFloor(at, turn, [x, z, w, d], k, h) {
  const s = Math.round(Math.sin(turn)), c = Math.round(Math.cos(turn)), swap = s !== 0;
  return { x: at.x + (x * c + z * s) * k, z: at.z + (-x * s + z * c) * k, w: (swap ? d : w) * k, d: (swap ? w : d) * k, h };
}

function penSides(add) {
  const { x, z, width: w, depth: d } = TUNING.pen, t = T.fence, gap = T.penGap, side = (d - gap) / 2;
  add({ x, z: z - d / 2, w, d: t, h: T.fenceH });
  add({ x, z: z + d / 2, w, d: t, h: T.fenceH });
  add({ x: x - w / 2, z, w: t, d, h: T.fenceH });
  for (const sign of [-1, 1]) add({ x: x + w / 2, z: z + sign * (gap + side) / 2, w: t, d: side, h: T.fenceH }); // (the gap faces the room)
}

function dockSides(add, getGate) {
  const { x, z, size, turn } = TUNING.dock, at = { x, z }, { half: H, width: G } = GATE, k = size / (H * 2), t = T.fence / k;
  for (const box of [[0, H, H * 2, t], [-H, 0, t, H * 2], [H, 0, t, H * 2], [-(H + G) / 2, -H, H - G, t], [(H + G) / 2, -H, H - G, t]]) {
    add(onFloor(at, turn, box, k, T.fenceH));
  }
  add({ ...onFloor(at, turn, [0, -H, G * 2, t], k, T.fenceH), open: () => (getGate()?.open ?? 0) >= 0.7 });
}

function boothSides(add) {
  const { x, z } = TUNING.changing, at = { x, z };
  for (const box of [[0, 40, 100, 8], [-50, 0, 8, 80], [50, 0, 8, 80]]) add(onFloor(at, 0, box, 1, T.boothH));
}

// A crate on each floor spot is solid while the spot holds one, and so is each loose crate on the open floor: he cannot
// walk into one, only round it (or jet over).
function crateSolids(add, getSlots, getLoose) {
  const { x, z, cols, gap, crateR } = TUNING.spots;
  getSlots().forEach((_, i) => add({ x: x + (i % cols) * gap, z: z - Math.floor(i / cols) * gap, r: crateR, h: T.crateH, open: () => !getSlots()[i] }));
  for (let i = 0; i < RULES.looseAtFirst; i++) {
    add({ get x() { return getLoose()[i]?.x ?? 0; }, get z() { return getLoose()[i]?.z ?? 0; }, r: crateR, h: T.crateH, open: () => !getLoose()[i] });
  }
}

// getGate(): the dock's sliding gate (dock.js), asked each step so the gate's solid follows it opening. getSlots() and
// getLoose(): what is on each floor spot and on the open floor, asked each step too.
export function stationBlockers(getGate = () => null, getSlots = () => [], getLoose = () => []) {
  const { width, depth } = TUNING.room, m = T.margin;
  const blockers = createBlockers({ minX: -width / 2 + m, maxX: width / 2 - m, minZ: -depth / 2 + m, maxZ: depth / 2 - m });
  const add = solid => blockers.add(solid);
  add({ x: TUNING.ship.x, z: TUNING.ship.z, r: T.ship.r, h: T.ship.h });
  boothSides(add);
  penSides(add);
  dockSides(add, getGate);
  crateSolids(add, getSlots, getLoose);
  return blockers;
}

const inPen = p => Math.abs(p.x - TUNING.pen.x) < TUNING.pen.width / 2 && Math.abs(p.z - TUNING.pen.z) < TUNING.pen.depth / 2;

// The waypoints from one spot to another: through the pen's gap when one of them is in the pen and the other is not.
export function penRoute(from, to) {
  const { x, z, width } = TUNING.pen, outside = { x: x + width / 2 + 40, z }, inside = { x: x + width / 2 - 40, z };
  if (inPen(from) === inPen(to)) return [];
  return inPen(from) ? [inside, outside] : [outside, inside];
}

// Where to stand to use a pad (put a crate on a spot, take one off, take one from a ship slot): in front of it, not on it.
export const standBy = (point, stand) => ({ x: point.x, z: point.z - stand });
