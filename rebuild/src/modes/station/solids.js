// What is solid in the station (S104) and the way through it, using the kit's collision (kit/collide.js): the room's
// edge, the ship, the changing booth (open front), the pen fence (a gap on the side facing the room), the dock fence (its
// gate is solid until it slides open), and a crate on a floor spot or lying loose (S110). Fences are low, so a player on
// the jetpack flies over them. Everything follows where each building stands and how it is turned (layout.js, S122): a solid
// reads the layout each time it is asked. The pen has no way in but its gap, so penRoute gives the waypoints that take a
// walker through it. Numbers are in tuning.js.
import { createBlockers } from '../../kit/collide.js';
import { RULES } from '../../core/rules.js';
import { GATE } from './dock.js';
import { createLayout } from './layout.js';
import { deckSurface, deckRails } from './deck.js';
import { TUNING } from './tuning.js';

const T = TUNING.solid;
const sin = t => Math.round(Math.sin(t));

// A box given in a building's own frame (x across, z along, centre and size, scaled by k), as a solid that always stands
// where that building stands now.
function inBuilding(L, id, [lx, lz, w, d], { k = 1, h, open = null, top }) {
  const odd = () => sin(L.get(id).turn) !== 0;
  return {
    get x() { return L.local(id, [lx * k, lz * k]).x; },
    get z() { return L.local(id, [lx * k, lz * k]).z; },
    get w() { return (odd() ? d : w) * k; },
    get d() { return (odd() ? w : d) * k; },
    h,
    top,
    open,
  };
}

function penSides(add, L) {
  const { width: w, depth: d } = TUNING.pen, t = T.fence, gap = T.penGap, side = (d - gap) / 2, solid = box => add(inBuilding(L, 'pen', box, { h: T.fenceH }));
  solid([0, -d / 2, w, t]);
  solid([0, d / 2, w, t]);
  solid([-w / 2, 0, t, d]);
  for (const sign of [-1, 1]) solid([w / 2, (sign * (gap + side)) / 2, t, side]); // (the gap faces the room)
}

function dockSides(add, getGate, L) {
  const { size } = TUNING.dock, { half: H, width: G } = GATE, k = size / (H * 2), t = T.fence / k;
  const solid = (box, open = null) => add(inBuilding(L, 'dock', box, { k, h: T.fenceH, open }));
  for (const box of [[0, H, H * 2, t], [-H, 0, t, H * 2], [H, 0, t, H * 2], [-(H + G) / 2, -H, H - G, t], [(H + G) / 2, -H, H - G, t]]) solid(box);
  solid([0, -H, G * 2, t], () => (getGate()?.open ?? 0) >= 0.7);
}

function boothSides(add, L) {
  for (const box of [[0, 40, 100, 8], [-50, 0, 8, 80], [50, 0, 8, 80]]) add(inBuilding(L, 'changing-room', box, { h: T.boothH }));
}

// The landing pad under the ship and the flight of stairs up to it from its tail (S125): surfaces that turn with the ship.
function padSurfaces(blockers, L) {
  const { half, h, stairs } = TUNING.pad, foot = -half - stairs.len;
  blockers.surface(inBuilding(L, 'ship', [0, 0, half * 2, half * 2], { top: h }));
  const along = p => Math.min(1, Math.max(0, (L.alongOf('ship', p) - foot) / stairs.len));
  blockers.surface(inBuilding(L, 'ship', [0, foot + stairs.len / 2, stairs.w, stairs.len], { top: (x, z) => h * along({ x, z }) }));
}

// The deck's floor, its railing (it only stops what is up at the deck, so it can be flown over) and its legs.
function deckSolids(blockers) {
  const { y, rail, leg, w, d, z } = TUNING.deck;
  blockers.surface(deckSurface());
  for (const r of deckRails().rails) blockers.add({ ...r, h: y + rail, y0: y - 10 });
  for (const s of [-1, 1]) blockers.add({ x: (s * w) / 2, z: z - d / 2 + 4, r: leg, h: y });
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
// getLoose(): what is on each floor spot and on the open floor, asked each step too. L: where each building stands.
export function stationBlockers(getGate = () => null, getSlots = () => [], getLoose = () => [], L = createLayout()) {
  const { width, depth } = TUNING.room, m = T.margin;
  const blockers = createBlockers({ minX: -width / 2 + m, maxX: width / 2 - m, minZ: -depth / 2 + m, maxZ: depth / 2 - m });
  const add = solid => blockers.add(solid);
  add({ get x() { return L.get('ship').x; }, get z() { return L.get('ship').z; }, r: T.ship.r, h: TUNING.pad.h + T.ship.h });
  padSurfaces(blockers, L);
  deckSolids(blockers);
  boothSides(add, L);
  penSides(add, L);
  dockSides(add, getGate, L);
  crateSolids(add, getSlots, getLoose);
  return blockers;
}

const inBox = (p, b) => Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2;

// The waypoints from one spot to another: through the pen's gap when one of them is in the pen and the other is not.
export function penRoute(from, to, L = createLayout()) {
  const pen = L.get('pen'), dir = L.across('pen'), half = TUNING.pen.width / 2;
  const at = d => ({ x: pen.x + dir.x * d, z: pen.z + dir.z * d });
  const inside = at(half - 40), outside = at(half + 40), mine = L.box('pen');
  if (inBox(from, mine) === inBox(to, mine)) return [];
  return inBox(from, mine) ? [inside, outside] : [outside, inside];
}

// The way up to the ship's landing pad (S125): a spot on the pad or the stairs is reached by the foot of the stairs, from
// anywhere that is not already on them.
export function padRoute(from, to, L = createLayout()) {
  const { half, stairs } = TUNING.pad, at = p => L.inFrame('ship', p);
  const onPad = p => Math.abs(at(p).x) <= half && Math.abs(at(p).z) <= half;
  const onStairs = p => Math.abs(at(p).x) <= stairs.w / 2 && at(p).z <= -half && at(p).z >= -half - stairs.len;
  if ((!onPad(to) && !onStairs(to)) || onPad(from) || onStairs(from)) return [];
  return [L.local('ship', [0, -half - stairs.len + 6]), ...(onPad(to) ? [L.local('ship', [0, -half + 6])] : [])];
}

// Where to stand to use a pad (put a crate on a spot, take one off): in front of it, not on it.
export const standBy = (point, stand) => ({ x: point.x, z: point.z - stand });
