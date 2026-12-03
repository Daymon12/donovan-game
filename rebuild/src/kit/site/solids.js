// What is solid in the station (S104) and the way through it, using the kit's collision (kit/collide.js): the room's
// edge, the ship, the changing booth (open front), the pen fence (a gap on the side facing the room), the dock fence (its
// gate is solid until it slides open), and a crate on a floor spot or lying loose (S110). Fences are low, so a player on
// the jetpack flies over them. Everything follows where each building stands and how it is turned (layout.js, S122): a solid
// reads the layout each time it is asked. The pen has no way in but its gap, so penRoute gives the waypoints that take a
// walker through it. Numbers are in tuning.js.
import { createBlockers } from '../collide.js';
import { RULES } from '../../core/rules.js';
import { GATE } from './dock.js';
import { createLayout } from './layout.js';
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

// A crate on each floor spot is solid while the spot holds one, and so is each loose crate on the open floor: he cannot
// walk into one, only round it (or jet over).
function crateSolids(add, getSlots, getLoose, L) {
  const { crateR } = TUNING.spots;
  getSlots().forEach((_, i) => add({ ...L.spotAt(i), r: crateR, h: T.crateH, open: () => !getSlots()[i] }));
  const crates = () => getLoose().filter(c => !c.single); // (a log or a loose piece lies flat: he steps over it)
  for (let i = 0; i < RULES.looseAtFirst; i++) {
    add({ get x() { return crates()[i]?.x ?? 0; }, get z() { return crates()[i]?.z ?? 0; }, r: crateR, h: T.crateH, open: () => !crates()[i] });
  }
}

// getGate(): the dock's sliding gate (dock.js), asked each step so the gate's solid follows it opening. getSlots() and
// getLoose(): what is on each floor spot and on the open floor, asked each step too. L: where each building stands.
// solids: what else stands on this site's floor (a planet's trees, rocks and water, S213), each as kit/collide.js takes it.
export function stationBlockers(getGate = () => null, getSlots = () => [], getLoose = () => [], L = createLayout(), starter = false, solids = []) {
  const { minX, maxX, minZ, maxZ } = L.bounds, m = T.margin;
  const blockers = createBlockers({ minX: minX + m, maxX: maxX - m, minZ: minZ + m, maxZ: maxZ - m });
  const add = solid => blockers.add(solid);
  if (!starter) add({ get x() { return L.get('ship').x; }, get z() { return L.get('ship').z; }, r: T.ship.r, h: T.ship.h });
  if (L.has('changing-room')) boothSides(add, L);
  if (L.has('pen')) penSides(add, L);
  if (L.has('dock')) dockSides(add, getGate, L);
  solids.forEach(add);
  crateSolids(add, getSlots, getLoose, L);
  return blockers;
}

const inBox = (p, b) => Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2;
export const inPen = (point, layout) => layout.has('pen') && inBox(point, layout.box('pen'));

// Look for a clear retreat, starting directly away from the source of the scare.
export function escapePoint(at, from, reach, clear) {
  const away = Math.atan2(at.x - from.x, at.z - from.z);
  return [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, Math.PI].map(turn => ({
    x: at.x + Math.sin(away + turn) * reach,
    z: at.z + Math.cos(away + turn) * reach,
  })).find(clear);
}

// The waypoints from one spot to another: through the pen's gap when one of them is in the pen and the other is not.
export function penRoute(from, to, L = createLayout()) {
  const pen = L.get('pen'), dir = L.across('pen'), half = TUNING.pen.width / 2;
  const at = d => ({ x: pen.x + dir.x * d, z: pen.z + dir.z * d });
  if (!L.has('pen')) return [];
  const inside = at(half - 40), outside = at(half + 40), mine = L.box('pen');
  if (inBox(from, mine) === inBox(to, mine)) return [];
  return inBox(from, mine) ? [inside, outside] : [outside, inside];
}

// Where to stand to use a pad (put a crate on a spot, take one off): in front of it, not on it.
export const standBy = (point, stand) => ({ x: point.x, z: point.z - stand });
