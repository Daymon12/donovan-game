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

// The size of each one's footprint on the floor, in its own frame (x across, z along), at turn 0, and where its middle is
// from its origin: the room it takes up, for keeping them apart. The ship's includes its row of slots in front of it.
function footprint(id, slots = 4) {
  if (id === 'pen') return { w: TUNING.pen.width, d: TUNING.pen.depth, ox: 0, oz: 0 };
  if (id === 'dock') return { w: TUNING.dock.size, d: TUNING.dock.size, ox: 0, oz: 0 };
  if (id === 'changing-room') return { w: 110, d: 100, ox: 0, oz: 0 };
  const row = Math.max(150, slots * TUNING.slots.gap + 60), near = TUNING.slots.z - TUNING.slots.pad / 2, far = 60;
  return { w: row, d: far - near, ox: 0, oz: (far + near) / 2 };
}

export function createLayout(station = {}, slotCount = () => 4) {
  const base = {
    pen: { x: TUNING.pen.x, z: TUNING.pen.z, turn: 0 },
    'changing-room': { x: TUNING.changing.x, z: TUNING.changing.z, turn: 0 },
    dock: { x: TUNING.dock.x, z: TUNING.dock.z, turn: TUNING.dock.turn },
    ship: { x: TUNING.ship.x, z: TUNING.ship.z, turn: 0 },
  };
  const L = {
    get: id => ({ ...base[id], ...(station.layout?.[id] || {}) }),
    // A point in building id's own frame (x across, z along) as a spot on the floor.
    local(id, [lx, lz]) {
      const { x, z, turn } = L.get(id), c = cos(turn), s = sin(turn);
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
    slot: (i, n) => L.local('ship', [(i - (n - 1) / 2) * TUNING.slots.gap, TUNING.slots.z]),
    // Where he stands to use slot i: in front of it (toward the front of the ship), not on it.
    slotStand: (i, n, stand) => L.local('ship', [(i - (n - 1) / 2) * TUNING.slots.gap, TUNING.slots.z - stand]),
    shipFront: () => L.local('ship', [0, TUNING.slots.z - TUNING.slots.pad]),
    // The floor a building takes up as an upright box, when it stands at `at` ({ x, z, turn }): { x, z, w, d }.
    box(id, at = L.get(id)) {
      const f = footprint(id, slotCount()), odd = sin(at.turn) !== 0, c = cos(at.turn), s = sin(at.turn);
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
    // The squares of the placement grid for building id if it stood at `at` (S130): every square under its footprint
    // (bad where the floor there is not free) and a ring of free squares round it. Squares are `size` wide, on the world's grid.
    cells(id, at, size = TUNING.grid.size) {
      const mine = L.box(id, at), cells = [];
      const first = (mid, len) => Math.floor((mid - len / 2) / size) - 1, last = (mid, len) => Math.ceil((mid + len / 2) / size) + 1;
      for (let col = first(mine.x, mine.w); col < last(mine.x, mine.w); col++) {
        for (let row = first(mine.z, mine.d); row < last(mine.z, mine.d); row++) {
          const x = (col + 0.5) * size, z = (row + 0.5) * size;
          const under = Math.abs(x - mine.x) < mine.w / 2 && Math.abs(z - mine.z) < mine.d / 2;
          cells.push({ x, z, bad: under && !L.clear(id, { x, z, w: size, d: size }) });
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
