// Where everything stands in the station (S122): the pen, the changing room, the co-op dock and the ship, each at a spot
// and turned a quarter-turn at a time. The station's saved layout (core/home.js) holds what the player moved; anything
// not moved stands where tuning.js puts it. Everything that depends on where a building is (the ship's slot row, the pen's
// fence and chickens, the dock gate, what is solid) asks here, so moving one moves them all. Turns are quarter-turns, so
// every footprint stays upright.
import { TUNING } from './tuning.js';
import { RULES } from '../../core/rules.js';
import { deckFixed } from './deck.js';

export const IDS = Object.freeze(['pen', 'changing-room', 'dock', 'ship']);
const QUARTER = Math.PI / 2;
const cos = t => Math.round(Math.cos(t)), sin = t => Math.round(Math.sin(t)); // (exact for quarter-turns)

// Where slot i of n is in the ship's own frame: on an arc round its back (S132), as close together as the pads are wide but never
// spread past `span` round the tail. theta is how far round from straight behind.
const SPAN = 2.6;
// r: the arc's radius from the ship's middle, which is beyond the end of its cargo ramp (a longer ship has a bigger one).
function ringAt(i, n, extra = 0, r = TUNING.slots.r) {
  const step = Math.min(TUNING.slots.gap / r, SPAN / Math.max(1, n - 1)), theta = (i - (n - 1) / 2) * step;
  return { x: (r + extra) * Math.sin(theta), z: -(r + extra) * Math.cos(theta) };
}
const radiusFor = length => Math.max(TUNING.slots.r, length / 2 + TUNING.slots.ramp + TUNING.slots.pad / 2 + 10);

// The size of each one's footprint on the floor, in its own frame (x across, z along), at turn 0, and where its middle is
// from its origin: the room it takes up, for keeping them apart. The ship's includes its arc of slots behind it.
function footprint(id, slots = 4, r = TUNING.slots.r, ship = { w: 120, h: 120 }) {
  if (id === 'pen') return { w: TUNING.pen.width, d: TUNING.pen.depth, ox: 0, oz: 0 };
  if (id === 'dock') return { w: TUNING.dock.size, d: TUNING.dock.size, ox: 0, oz: 0 };
  if (id === 'changing-room') return { w: 110, d: 100, ox: 0, oz: 0 };
  const half = TUNING.slots.pad / 2, bodyX = ship.w / 2, bodyZ = ship.h / 2, J = TUNING.jeep,
    spotMid = -(r + half + J.spotGap + J.spotD / 2), pts = Array.from({ length: slots }, (_, i) => ringAt(i, slots, 0, r));
  const xs = [-bodyX, bodyX, -J.spotW / 2, J.spotW / 2, ...pts.flatMap(p => [p.x - half, p.x + half])];
  const zs = [bodyZ, spotMid - J.spotD / 2, ...pts.flatMap(p => [p.z - half, p.z + half])]; // (the ship, circles, the jeep's square)
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return { w: x1 - x0, d: z1 - z0, ox: (x0 + x1) / 2, oz: (z0 + z1) / 2 };
}

// shipSize(): how wide and long the ship is on the floor (its model's size), which sets its footprint and how far behind it the
// arc of slots starts.
export function createLayout(station = {}, slotCount = () => 4, shipSize = () => ({ w: 286, h: 308 })) {
  const base = {
    pen: { x: TUNING.pen.x, z: TUNING.pen.z, turn: 0 },
    'changing-room': { x: TUNING.changing.x, z: TUNING.changing.z, turn: 0 },
    dock: { x: TUNING.dock.x, z: TUNING.dock.z, turn: TUNING.dock.turn },
    ship: { x: TUNING.ship.x, z: TUNING.ship.z, turn: 0 },
  };
  const L = {
    get: id => ({ ...base[id], ...(station.layout?.[id] || {}) }),
    // A point in building id's own frame (x across, z along) as a spot on the floor.
    local(id, [lx, lz], pose = L.get(id)) {
      const { x, z, turn } = pose, c = cos(turn), s = sin(turn);
      return { x: x + lx * c + lz * s, z: z - lx * s + lz * c };
    },
    // Which way building id's local +x runs on the floor (the pen's open side faces it).
    across(id) {
      const { turn } = L.get(id);
      return { x: cos(turn), z: -sin(turn) };
    },
    // A spot on the floor in building id's own frame (x across, z along): the other way round from local().
    inFrame(id, point) {
      const { x, z, turn } = L.get(id), dx = point.x - x, dz = point.z - z, c = cos(turn), s = sin(turn);
      return { x: dx * c - dz * s, z: dx * s + dz * c };
    },
    // The spot where he stands to climb in at the ship's front, and whether a spot is at its back half (where the bay is).
    shipNose: () => L.local('ship', [0, TUNING.ship.nose]),
    atShipBack: point => L.inFrame('ship', point).z < 0,
    // Slot i of the ship's row of n, on the floor, and the spot in front of the ship where he stands to climb in.
    slotRadius: () => radiusFor(shipSize().h),
    // The jeep's parking square behind the ship, past its circles, as { x, z, w, d, turn } on the floor: w and d are as it lies on
    // the floor (they swap when the ship is turned a quarter), turn is the way a jeep parked there faces (toward the ship).
    jeepSpot() {
      const J = TUNING.jeep, { turn } = L.get('ship'), mid = L.local('ship', [0, -(L.slotRadius() + TUNING.slots.pad / 2 + J.spotGap + J.spotD / 2)]);
      const odd = sin(turn) !== 0;
      return { x: mid.x, z: mid.z, w: odd ? J.spotD : J.spotW, d: odd ? J.spotW : J.spotD, turn };
    },
    // Where the jeep goes to climb into the ship: the foot of the ramp, the top of it at the tail, and inside the bay, as spots
    // on the floor (the ramp is as long as TUNING.slots.ramp leaves it).
    rampPoint: which => {
      const tail = -shipSize().h / 2, ramp = TUNING.slots.ramp;
      const z = { foot: tail - ramp + 4, hinge: tail, inside: tail + 60, approach: tail - ramp - 60 }[which];
      return L.local('ship', [0, z]);
    },
    // (pose: where the ship is held in the air, so the circles can follow it as it moves)
    slot: (i, n, pose = L.get('ship')) => { const p = ringAt(i, n, 0, L.slotRadius()); return L.local('ship', [p.x, p.z], pose); },
    // Where he stands to use slot i: in front of it (toward the front of the ship), not on it.
    slotStand: (i, n, stand) => { const p = ringAt(i, n, stand, L.slotRadius()); return L.local('ship', [p.x, p.z]); },
    // Behind the ship's tail beyond its slots: where he comes out when he climbs out, and where the hens walk home from.
    shipFront: () => { const p = ringAt(0, 1, TUNING.slots.stand + TUNING.slots.pad / 2, L.slotRadius()); return L.local('ship', [p.x, p.z]); },
    // The floor a building takes up as an upright box, when it stands at `at` ({ x, z, turn }): { x, z, w, d }.
    box(id, at = L.get(id)) {
      const f = footprint(id, slotCount(), L.slotRadius(), shipSize()), odd = sin(at.turn) !== 0, c = cos(at.turn), s = sin(at.turn);
      return {
        x: at.x + f.ox * c + f.oz * s, z: at.z - f.ox * s + f.oz * c,
        w: odd ? f.d : f.w, d: odd ? f.w : f.d,
      };
    },
    // Can building id stand at `at`? Inside the room and clear of every other building and the floor spots.
    fits: (id, at) => L.clear(id, L.box(id, at)),
    // Is the floor box `mine` ({ x, z, w, d }) free for building id: inside the room and clear of the other buildings?
    clear(id, mine) {
      const { width, depth } = TUNING.room, m = TUNING.solid.margin;
      const apart = (a, b) => Math.abs(a.x - b.x) >= (a.w + b.w) / 2 + 16 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2 + 16;
      if (Math.abs(mine.x) + mine.w / 2 > width / 2 - m || Math.abs(mine.z) + mine.d / 2 > depth / 2 - m) return false;
      const { x, z, cols, gap, pad } = TUNING.spots, rows = Math.ceil(RULES.stationSpotsAtFirst / cols);
      const spots = { x: x + ((cols - 1) * gap) / 2, z: z - ((rows - 1) * gap) / 2, w: (cols - 1) * gap + pad, d: (rows - 1) * gap + pad };
      const others = [...deckFixed(), ...IDS.filter(other => other !== id).map(other => L.box(other))];
      return apart(mine, spots) && others.every(other => apart(mine, other));
    },
    // The squares of the placement grid for building id if it stood at `at` (S130): exactly the floor it would take up, cut into
    // squares about `size` wide, each bad where the floor under it is not free.
    cells(id, at, size = TUNING.grid.size) {
      const mine = L.box(id, at), cells = [];
      const across = Math.max(1, Math.round(mine.w / size)), along = Math.max(1, Math.round(mine.d / size));
      const w = mine.w / across, d = mine.d / along;
      for (let i = 0; i < across; i++) {
        for (let j = 0; j < along; j++) {
          const x = mine.x - mine.w / 2 + (i + 0.5) * w, z = mine.z - mine.d / 2 + (j + 0.5) * d;
          cells.push({ x, z, w, d, bad: !L.clear(id, { x, z, w, d }) });
        }
      }
      return cells;
    },
    // Puts a node where building id stands (its height is the node's own).
    apply(id, node) {
      const { x, z, turn } = L.get(id);
      node.position.x = x;
      node.position.z = z;
      node.rotation.y = turn;
    },
    // Turns a building a quarter-turn (the rotate emblem): the next turn for `turn`.
    quarter: turn => ((Math.round(turn / QUARTER) + 1) % 4) * QUARTER,
  };
  return L;
}
