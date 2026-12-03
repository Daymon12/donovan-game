// Where everything stands in the station (S122): the pen, the changing room, the co-op dock and the ship, each at a spot
// and turned a quarter-turn at a time. The station's saved layout (core/home.js) holds what the player moved; anything
// not moved stands where tuning.js puts it. Everything that depends on where a building is (the ship's slot row, the pen's
// fence and chickens, the dock gate, what is solid) asks here, so moving one moves them all. Turns are quarter-turns, so
// every footprint stays upright.
import { TUNING } from './tuning.js';
import { RULES } from '../../core/rules.js';
import { CRATES_PER_SIDE } from '../../core/shuttle.js';
import { BAY } from '../ship/hangar.js';

export const IDS = Object.freeze(['pen', 'changing-room', 'dock', 'ship']);
const QUARTER = Math.PI / 2;
const cos = t => Math.round(Math.cos(t)), sin = t => Math.round(Math.sin(t)); // (exact for quarter-turns)
export const PARKING_IDS = ['station-jeep-parking', 'station-trailer-parking'];
const { jeep: JEEP, trailerParking: TRAILER } = TUNING;
const jeepMid = h => -(h / 2 + TUNING.slots.ramp + JEEP.spotGap + JEEP.spotD / 2);
const parkingDims = id => id === PARKING_IDS[0] ? { w: JEEP.spotW, d: JEEP.spotD } : { w: TRAILER.w, d: TRAILER.d };
const parkingDefault = (id, h) => ({ x: 0, z: jeepMid(h) - (id === PARKING_IDS[0] ? 0 : JEEP.spotD / 2 + JEEP.spotGap + TRAILER.d / 2), turn: 0 });
const contains = (box, point, margin) => Math.abs(point.x - box.x) <= box.w / 2 + margin && Math.abs(point.z - box.z) <= box.d / 2 + margin;
const overlaps = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.z - b.z) < (a.d + b.d) / 2;

// Where slot i is in the ship's own frame (S132, S142): the circles stand on either side of the jeep's parking square, which is
// directly behind the cargo opening. Each starter shuttle row mirrors the berths on its own side of the hull.
function slotAt(i, h, rows, out = 0) {
  const { gap, pad } = TUNING.slots, side = i % 2 === 0 ? -1 : 1, index = Math.floor(i / 2);
  const col = Math.floor(index / rows), row = index % rows;
  return { x: side * (TUNING.jeep.spotW / 2 + 12 + pad / 2 + col * gap + out), z: -(h / 2 + 36 + row * gap) };
}

// The size of each one's footprint on the floor, in its own frame (x across, z along), at turn 0, and where its middle is
// from its origin: the room it takes up, for keeping them apart. The ship's includes its circles and the jeep's square behind it.
function footprint(id, slots, ship, scaffold) {
  if (id === 'pen') return { w: TUNING.pen.width, d: TUNING.pen.depth, ox: 0, oz: 0 };
  if (id === 'dock') return { w: TUNING.dock.size, d: TUNING.dock.size, ox: 0, oz: 0 };
  if (id === 'changing-room') return { w: 110, d: 100, ox: 0, oz: 0 };
  const half = TUNING.slots.pad / 2, bodyX = ship.w / 2, bodyZ = ship.h / 2, J = TUNING.jeep;
  const spotMid = -(bodyZ + TUNING.slots.ramp + J.spotGap + J.spotD / 2);
  const pts = Array.from({ length: slots }, (_, i) => slotAt(i, ship.h, scaffold ? CRATES_PER_SIDE : 3));
  const xs = [-bodyX, bodyX, -J.spotW / 2, J.spotW / 2, ...pts.flatMap(p => [p.x - half, p.x + half])];
  const zs = [bodyZ, spotMid - J.spotD / 2, ...pts.flatMap(p => [p.z - half, p.z + half])]; // (the ship, circles, the jeep's square)
  if (scaffold) {
    const D = TUNING.scaffold;
    xs.push(-D.outer - 46, D.outer + 2); // clearance to approach the ladder
    zs.push(D.front + 2);
  }
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return { w: x1 - x0, d: z1 - z0, ox: (x0 + x1) / 2, oz: (z0 + z1) / 2 };
}

// The station's floor: the room's edge, where everything must stay.
export const roomBounds = () => {
  const { width, depth } = TUNING.room;
  return { minX: -width / 2, maxX: width / 2, minZ: -depth / 2, maxZ: depth / 2 };
};

// shipSize(): how wide and long the ship is on the floor (its model's size), which sets its footprint and how far behind it the
// arc of slots starts. site: what this landing site has built (S213), { ids: the buildings that stand there, bounds: the edge
// of its floor, spots: whether it has floor spots to store crates on, spotsAt: where the first one is (S217) }; the station has them
// all, in its room.
export function createLayout(station = {}, slotCount = () => RULES.shipSlotsDefault,
  shipSize = () => ({ w: 286, h: 2 * BAY.d * TUNING.ship.cell / 40 }),
  jeepDepth = () => TUNING.hold.jeepDepth, hasScaffold = () => true, { ids = IDS, bounds = roomBounds(), spots = true, spotsAt = TUNING.spots } = {}) {
  const m = TUNING.solid.margin;
  const within = box => box.x - box.w / 2 >= bounds.minX + m && box.x + box.w / 2 <= bounds.maxX - m
    && box.z - box.d / 2 >= bounds.minZ + m && box.z + box.d / 2 <= bounds.maxZ - m;
  const base = {
    pen: { x: TUNING.pen.x, z: TUNING.pen.z, turn: 0 },
    'changing-room': { x: TUNING.changing.x, z: TUNING.changing.z, turn: 0 },
    dock: { x: TUNING.dock.x, z: TUNING.dock.z, turn: TUNING.dock.turn },
    ship: { x: TUNING.ship.x, z: TUNING.ship.z, turn: 0 },
  };
  const parkingBox = (id, at) => {
    const { w, d } = parkingDims(id), odd = sin(at.turn) !== 0;
    return { ...at, w: odd ? d : w, d: odd ? w : d };
  };
  const cargoAt = (i, out) => slotAt(i, shipSize().h, hasScaffold() ? CRATES_PER_SIDE : 3, out);
  const shipParking = id => {
    const ship = L.get('ship'), local = parkingDefault(id, shipSize().h);
    return parkingBox(id, { ...L.local('ship', [local.x, local.z], ship), turn: L.snapTurn(ship.turn) });
  };
  const L = {
    ids,
    bounds,
    has: id => ids.includes(id),
    // Floor spot i (the station's slots, S52; a planet's dock has them too, S217): rows of them running away from the ship.
    spotAt: i => ({ x: spotsAt.x + (i % TUNING.spots.cols) * TUNING.spots.gap, z: spotsAt.z - Math.floor(i / TUNING.spots.cols) * TUNING.spots.gap }),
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
    // The jeep's parking square directly behind the cargo opening, past the end of the ramp, as { x, z, w, d, turn } on the floor: w
    // and d are as it lies on the floor (they swap when the ship is turned a quarter), turn is the way a jeep parked there faces.
    jeepSpot(where = 'square') {
      return where === 'station' ? L.parkingSpot(PARKING_IDS[0]) : shipParking(PARKING_IDS[0]);
    },
    trailerSpot: (where = 'ship') => where === 'station' ? L.parkingSpot(PARKING_IDS[1]) : shipParking(PARKING_IDS[1]),
    parkingSpot: id => parkingBox(id, station.layout?.[id] ?? (id === PARKING_IDS[0] ? TUNING.stationParking : TRAILER)),
    parkingBox,
    parkingFits(id, at) {
      const mine = parkingBox(id, at);
      if (!within(mine)) return false;
      const other = PARKING_IDS.find(key => key !== id), { w, h } = shipSize();
      const ship = L.get('ship'), odd = sin(ship.turn) !== 0;
      const body = { ...ship, w: odd ? h : w, d: odd ? w : h };
      const ramp = L.local('ship', [0, -(h + TUNING.slots.ramp) / 2]);
      const rampW = BAY.w * TUNING.ship.cell / 40, rampD = TUNING.slots.ramp;
      const cargo = (p, size) => ({ ...p, w: size, d: size });
      const slots = Array.from({ length: slotCount() }, (_, i) => cargo(L.slot(i), TUNING.slots.pad));
      const floor = Array.from({ length: (spots && RULES.stationSpotsAtFirst) || 0 }, (_, i) => cargo(L.spotAt(i), TUNING.spots.pad));
      const occupied = [L.parkingSpot(other), L.jeepSpot(), L.trailerSpot(), body,
        { ...ramp, w: odd ? rampD : rampW, d: odd ? rampW : rampD }, ...slots, ...floor, ...ids.filter(id => id !== 'ship').map(id => L.box(id))];
      return occupied.every(box => !overlaps(mine, box));
    },
    // Is this spot on the jeep's parking square (a little generously, for fingers)?
    inJeepSquare(point, margin = 14, where = 'square') {
      return contains(L.jeepSpot(where), point, margin);
    },
    inTrailerSquare: (point, margin = 0, where = 'ship') => contains(L.trailerSpot(where), point, margin),
    // Where the jeep goes to climb into the ship: the foot of the ramp, the top of it at the tail, and inside the bay, as spots
    // on the floor (the ramp is as long as TUNING.slots.ramp leaves it).
    rampPoint: which => {
      const tail = -shipSize().h / 2, ramp = TUNING.slots.ramp;
      const z = { foot: tail - ramp, hinge: tail, inside: tail + jeepDepth(), approach: tail - ramp - 60 }[which];
      return L.local('ship', [0, z]);
    },
    // Slot i of the ship's slots, on the floor (pose: where the ship is held in the air, so the circles follow it), and the spot
    // beside it, to its own side, where he stands to use it.
    slot: (i, n, pose = L.get('ship')) => { const p = cargoAt(i); return L.local('ship', [p.x, p.z], pose); },
    // Slot i's spot in the ship's own frame (the loading animation starts a crate there).
    slotLocal: i => cargoAt(i),
    slotStand: (i, n, stand) => { const p = cargoAt(i, stand); return L.local('ship', [p.x, p.z]); },
    // Behind the jeep's square: where he comes out when he climbs out of the ship, and where the hens walk home from.
    shipFront: () => L.local('ship', [0, -(shipSize().h / 2 + TUNING.slots.ramp + TUNING.jeep.spotGap + TUNING.jeep.spotD + 40)]),
    // The floor a building takes up as an upright box, when it stands at `at` ({ x, z, turn }): { x, z, w, d }.
    box(id, at = L.get(id)) {
      const f = footprint(id, slotCount(), shipSize(), hasScaffold()), odd = sin(at.turn) !== 0, c = cos(at.turn), s = sin(at.turn);
      return {
        x: at.x + f.ox * c + f.oz * s, z: at.z - f.ox * s + f.oz * c,
        w: odd ? f.d : f.w, d: odd ? f.w : f.d,
      };
    },
    // Can building id stand at `at`? Inside the room and clear of every other building and the floor spots.
    fits: (id, at) => L.clear(id, L.box(id, at)),
    // Is the floor box `mine` ({ x, z, w, d }) free for building id: inside the room and clear of the other buildings?
    clear(id, mine) {
      const apart = (a, b) => Math.abs(a.x - b.x) >= (a.w + b.w) / 2 + 16 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2 + 16;
      if (!within(mine)) return false;
      const { x, z } = spotsAt, { cols, gap, pad } = TUNING.spots, rows = Math.ceil(RULES.stationSpotsAtFirst / cols);
      const floorSpots = spots && { x: x + ((cols - 1) * gap) / 2, z: z - ((rows - 1) * gap) / 2, w: (cols - 1) * gap + pad, d: (rows - 1) * gap + pad };
      const others = [L.jeepSpot('station'), L.trailerSpot('station'), ...ids.filter(other => other !== id).map(other => L.box(other))];
      return (!floorSpots || apart(mine, floorSpots)) && others.every(other => apart(mine, other));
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
    snapTurn: turn => Math.round(turn / QUARTER) * QUARTER,
    quarter: turn => ((Math.round(turn / QUARTER) + 1) % 4) * QUARTER,
  };
  return L;
}
