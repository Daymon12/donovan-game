// The station's floors: two decks, each with the boards and the helipad down its stairs, as squares seen from above that
// tools/blender/export-station.py read from the model. In the walker's units, the top boards' floor at 0 (the kit sets things down there).
// He walks, rolls or flies off the top deck's edge down onto a board's floor; only he does, no animal or vehicle. Where there is no floor
// below (round the outside, and all along while the boards are away) everybody is stopped, though the other deck lies under it; only up in
// build mode he goes over what stands there, and out past an edge as far as over() lets him.
// createFloors(header, K, lofty) (K: metres in one unit; lofty(): is he up in build mode) gives { blockers, at(level, x, z) ({ y, solid } or
// null), base (metres), toUnits([x, y, z] in metres), levelOf(y), nearest(level, x, z) (the closest clear spot there, { x, y, z }, or null),
// gone(fn) (fn(x, z): is the top deck's floor away there, as the boards put away), shipAt(level) (the small ship
// stands on that deck's helipad: its own floor is there, not on the other's), inShip(level, x, z) (is the small ship over it),
// rides({ feet(x, z), passing(), carried(node) }) (for vehicles: the floor's height where none is said; is he let through all; and the floor a
// vehicle's node stands on: null for no vehicle, undefined for one that stops nobody), roofed(level, x, z) (under the cabin's or the tower's roof) }.
import { STEP, createBlockers } from '../../kit/collide.js';
import { TUNING } from './tuning.js';

const LEVELS = ['lower', 'upper'];

function unroll(runs, size) {
  const all = new Int32Array(size);
  let n = 0;
  for (let i = 0; i < runs.length; i += 2) n = all.fill(runs[i], n, n + runs[i + 1]) && n + runs[i + 1];
  return all;
}

// The small ship's floor, which goes with it from deck to deck: at(level, i, j) is the squares' value there, in the floors' own numbers.
function createShipFloor(ship, none) {
  const map = unroll(ship.floor, ship.cols * ship.rows), [di, dj, dy] = ship.down;
  let level = 'upper';
  return { on(deck) { level = deck; },
    at(deck, i, j) {
      if (deck !== level) return none;
      const low = deck === 'lower', a = i - ship.i - (low ? di : 0), b = j - ship.j - (low ? dj : 0);
      const v = a >= 0 && a < ship.cols && b >= 0 && b < ship.rows ? map[b * ship.cols + a] : none;
      return v === none || !low ? v : v + dy;
    } };
}

// Between the top deck's edge and a board is a slit with no floor, or only what hangs under the edge: a square of it gives how many squares on
// the board begins (a Map).
function slitsOf(map, { cols, rows, none, solid }, most, deep) {
  const slits = new Map(), floor = v => v !== undefined && v !== none && v < solid / 2;
  for (let i = 0; i < cols; i++) for (let j = 1; j < rows; j++) {
    if (floor(map[j * cols + i]) || !floor(map[(j - 1) * cols + i])) continue;
    let to = j;
    while (to < rows && !floor(map[to * cols + i])) to++;
    if (to >= rows || to - j > most || !floor(map[to * cols + i])) continue;
    const step = map[to * cols + i] - map[(j - 1) * cols + i], down = step < 0; // (the board is the lower one)
    if (Math.abs(step) < deep) continue; // (a post on the deck)
    for (let k = j; k < to; k++) slits.set(k * cols + i, down ? to - k : j - 1 - k);
  }
  return slits;
}

export function createFloors({ floors: f, ship }, K, lofty = () => false) {
  const maps = Object.fromEntries(LEVELS.map(name => [name, unroll(f[name], f.cols * f.rows)]));
  const parked = createShipFloor(ship, f.none), slits = slitsOf(maps.upper, f, TUNING.slit, TUNING.edge * 100);
  const height = v => (v > f.solid / 2 ? v - f.solid : v) / 100;
  const lowest = name => maps[name].reduce((low, v) => (v === f.none ? low : Math.min(low, height(v))), Infinity);
  const base = lowest('upper'), up = y => (y - base) / K, between = -60; // (between: under the top deck's floors)
  let away = () => false, feet = () => 0, passing = () => false;
  const at = (level, x, z) => {
    if (level === 'upper' && away(x, z)) return null;
    const i = Math.floor((x * K - f.x) / f.square), j = Math.floor((z * K - f.z) / f.square);
    const own = parked.at(level, i, j), v = own !== f.none ? own : i >= 0 && i < f.cols && j >= 0 && j < f.rows ? maps[level][j * f.cols + i] : f.none;
    const on = level === 'upper' && own === f.none && i >= 0 && i < f.cols && slits.get(j * f.cols + i);
    if (!on && v !== f.none) return { y: up(height(v)), solid: v > f.solid / 2 };
    return !on || away(x, z + on * f.square / K) ? null : { y: up(height(maps.upper[(j + on) * f.cols + i])), solid: false, slit: true };
  };
  const levelOf = y => (y > between ? 'upper' : 'lower');
  let carried = () => null;
  const inner = createBlockers(null, { ground: up(lowest('lower')) - TUNING.drop / K });
  for (const level of LEVELS) {
    const top = (x, z) => at(level, x, z).y, [low, high] = level === 'upper' ? [between, Infinity] : [-Infinity, between];
    inner.surface({ contains: (x, z) => !!at(level, x, z), top, under: true });
    inner.add({ contains: (x, z) => !!at(level, x, z)?.solid, y0: low, h: (x, z) => (lofty() ? top(x, z) + TUNING.stands / K : high) });
  }
  const roofed = (level, x, z) => level === 'upper' && TUNING.roofs.some(r => x * K > r.x[0] && x * K < r.x[1] && z * K > r.z[0] && z * K < r.z[1]);
  // (the side of a deck, from a board lower than it: only the stairs go up. Not a solid: a spot up the stairs is one to walk to)
  const side = (x, z, y) => (at(levelOf(y), x, z)?.y ?? y) > y + STEP;
  const edge = (x, z, y) => !at(levelOf(y), x, z);
  let here = () => 0, his = () => false;
  // (a vehicle stands on its own deck: solid is the kit's, its height from the floor)
  const onDeck = solid => {
    const own = Object.create(solid), foot = () => carried(solid.node);
    return Object.defineProperties(own, {
      open: { value: () => !!solid.open?.() || foot() === undefined },
      h: { value: (x, z) => (typeof solid.h === 'function' ? solid.h(x, z) : solid.h) + (foot() ?? 0) },
      y0: { value: (x, z) => (foot() == null ? (typeof solid.y0 === 'function' ? solid.y0(x, z) : solid.y0) : foot() - TUNING.stands / K) },
    });
  };
  const blockers = { ...inner,
    add(solid) { inner.add(solid.node ? onDeck(solid) : solid); return solid; },
    blocked: (x, z, y = feet(x, z), solidOnly = false) => !passing() && (
      edge(x, z, y) || (at(levelOf(y), x, z).slit && !his(x, z)) || inner.blocked(x, z, y, solidOnly) || (!solidOnly && side(x, z, y))),
    rollDrop: TUNING.rollDrop / K, // (he rolls off onto a board too, kit/walker.js)
    bottomless: (x, z) => edge(x, z, here()),
    // (the bottom deck's is lower than it is, so nobody builds down there)
    ceilingAt(x, z, y, tall) {
      const level = levelOf(y), floor = at(level, x, z)?.y ?? y, room = level === 'lower' ? TUNING.low : roofed(level, x, z) ? TUNING.room : Infinity;
      return Math.min(inner.ceilingAt(x, z, y, tall), y + tall <= floor + room / K ? floor + room / K : Infinity);
    } };
  const nearest = (level, x, z) => {
    for (let r = 0; r <= TUNING.far; r += f.square) {
      const n = r ? Math.ceil(r / f.square * 6) : 1;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, px = x + Math.sin(a) * r / K, pz = z + Math.cos(a) * r / K, q = at(level, px, pz);
        if (q && !q.solid && !roofed(level, px, pz) && !inner.blocked(px, pz, q.y)) return { x: px, y: q.y, z: pz };
      }
    }
    return null;
  };
  // (who: his node, so that what has no floor is asked for the deck he is on)
  return { blockers, at, base, toUnits: ([x, y, z]) => ({ x: x / K, y: up(y), z: z / K }), levelOf, nearest, roofed,
    shipAt: parked.on,
    inShip: (level, x, z) => parked.at(level, Math.floor((x * K - f.x) / f.square), Math.floor((z * K - f.z) / f.square)) !== f.none,
    rides(vehicles) { ({ feet, passing, carried } = vehicles); },
    gone(fn) { away = fn; },
    // (his(x, z): is it his own next step, on foot)
    follow(who, riding = () => false) {
      here = () => who.position.y;
      his = (x, z) => !riding() && Math.hypot(x - who.position.x, z - who.position.z) < 1 / K;
    } };
}
