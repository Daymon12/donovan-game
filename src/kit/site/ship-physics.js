// The small blue ship's solids and walkable surfaces follow it when it moves or turns in the station.
import { HEIGHT } from '../person.js';
import { BAY, SHELL } from '../ship/blue-ship.js';
import { TUNING } from './tuning.js';

const tail = -BAY.d, ceiling = BAY.floor + BAY.h, half = BAY.w / 2;
const k = TUNING.ship.cell / 40;
const rect = (inner, edge, back, front) => (x, z) => Math.abs(x) >= inner && Math.abs(x) <= edge && z >= back && z <= front;
const center = (edge, back, front) => rect(-1, edge, back, front);

export function addShuttleCollision(blockers, s) {
  const { ship, layout } = s;
  const local = (x, z) => {
    const p = layout.inFrame('ship', { x, z });
    return [p.x / k, p.z / k];
  };
  const world = value => ship.position.y + value * k;
  const loftHeight = fn => (x, z) => world(fn(...local(x, z)));
  const shape = (inside, top, { bottom = null, roof = false, open = null } = {}) => {
    const contains = (x, z) => inside(...local(x, z));
    const absent = () => !!s.shipFloating || !!open?.();
    const h = loftHeight(typeof top === 'function' ? top : () => top);
    const underside = bottom === null ? undefined : loftHeight(typeof bottom === 'function' ? bottom : () => bottom);
    blockers.add({ contains, open: absent, h, ceiling: underside, y0: roof ? (x, z) => underside(x, z) - HEIGHT + 0.01 : undefined });
    blockers.surface({ contains, open: absent, top: h, under: true });
  };
  // The hold's walls and roof, the body ahead of it, the nose, the canopy and the four jets.
  const { wall, shoulder, roof, bulkhead, collar, nose, canopy: glass, jet } = SHELL;
  shape(rect(half, wall, tail, collar.from), shoulder);
  shape(center(half, tail, collar.from), roof, { bottom: ceiling - 1, roof: true });
  shape(center(half + 0.2, ...bulkhead), ceiling + 0.2);
  shape(center(collar.half, collar.from, collar.to), collar.top);
  shape(center(nose.half, collar.to, nose.to), nose.top);
  shape(center(glass.half, glass.from, glass.to), glass.top, { bottom: glass.bottom, open: () => ship.canopy.amount > 0 });
  for (const [back, front] of [jet.ahead, jet.aft]) shape(rect(jet.from, jet.to, back, front), jet.top);

  const doorOpen = () => ship.bay.amount >= 0.96;
  shape(center(half, tail - 1, tail + 1), ceiling, { open: doorOpen });
  const inHold = center(half, tail, 0), onRamp = center(half, tail - TUNING.slots.ramp / k, tail + 0.1);
  blockers.surface({ contains: (x, z) => inHold(...local(x, z)), top: () => world(BAY.floor), open: () => !!s.shipFloating });
  const rampFoot = tail - TUNING.slots.ramp / k;
  blockers.surface({
    contains: (x, z) => onRamp(...local(x, z)),
    top: (x, z) => Math.max(0, world(BAY.hinge) * Math.min(1, (local(x, z)[1] - rampFoot) / (tail - rampFoot))),
    open: () => s.shipFloating || !doorOpen(),
  });
}

// Slot taps can send the player round a wing or pod before bringing them to a cargo circle.
export function cargoWaypoints(s, from, to) {
  if (s.ship.parts.length) return [];
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const clear = (a, b) => {
    const steps = Math.ceil(distance(a, b) / 9);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (s.blockers.blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
    }
    return true;
  };
  if (clear(from, to)) return [];
  const course = [-1, 1].flatMap(side => [[92, 25], [92, -48], [51, tail - 7]].map(([x, z]) => s.layout.local('ship', [side * x * k, z * k])));
  const points = [from, to, ...course];
  const routes = points.map(() => ({ cost: Infinity, via: [] }));
  routes[0].cost = 0;
  const unsettled = new Set(points.keys());
  while (unsettled.size) {
    const cost = i => routes[i].cost;
    const next = [...unsettled].sort((a, b) => cost(a) - cost(b))[0];
    if (next === 1 || !Number.isFinite(cost(next))) return routes[1].via;
    unsettled.delete(next);
    for (const i of unsettled) {
      const newCost = cost(next) + distance(points[next], points[i]);
      if (newCost < cost(i) && clear(points[next], points[i])) {
        routes[i] = { cost: newCost, via: next ? [...routes[next].via, points[next]] : [] };
      }
    }
  }
  return [];
}
