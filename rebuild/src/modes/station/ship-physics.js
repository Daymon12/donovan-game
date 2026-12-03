// The starter shuttle's solids and walkable surfaces follow it when it moves or turns in the station.
import { HEIGHT } from '../../kit/person.js';
import { BAY, SHELL } from '../../kit/ship/hangar.js';
import { TUNING } from './tuning.js';

const tail = -BAY.d, ceiling = BAY.floor + BAY.h, half = BAY.w / 2;
const k = TUNING.ship.cell / 40;
const rect = (inner, edge, back, front) => (x, z) => Math.abs(x) >= inner && Math.abs(x) <= edge && z >= back && z <= front;
const center = (edge, back, front) => rect(-1, edge, back, front);

function bothSides(points) {
  return (x, z) => {
    const signs = points.map(([a, b], i) => {
      const [c, d] = points[(i + 1) % points.length];
      return (c - a) * (z - b) - (d - b) * (Math.abs(x) - a);
    });
    return signs.every(v => v >= 0) || signs.every(v => v <= 0);
  };
}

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
  shape(rect(half, SHELL.podEdge, tail - 0.1, SHELL.podFront), ceiling + 3);
  shape(rect(half, half + 3, SHELL.podFront, 0.1), ceiling + 1.5);
  shape(center(half, tail, 0.1), ceiling + 3, { bottom: ceiling - 1, roof: true });
  shape(center(half + 0.2, -0.01, 3), ceiling + 0.2);
  shape((x, z) => z >= 0.6 && z <= 70 && Math.abs(x) <= 18 - 4 * (z - 0.6) / 69.4, (_, z) => 8 + 4 * (z - 0.6) / 69.4);
  shape(rect(11.5, 17, 12, 64), 19);
  shape(bothSides(SHELL.wing), 4);
  shape(bothSides(SHELL.fin), ceiling + 12, { bottom: 4 });

  const glass = SHELL.canopy, angle = () => glass.open * ship.canopy.amount;
  const glassY = (_, z) => glass.y + (z - glass.z) * Math.tan(angle());
  shape((x, z) => Math.abs(x) < 14 && z >= glass.z && z <= glass.z + glass.length * Math.cos(angle()),
    (x, z) => glassY(x, z) + 1.5, { bottom: (x, z) => glassY(x, z) - 1.5, roof: true });

  const { roofFoot: foot, roofCrown: crown, roofBase, roofTop } = SHELL;
  shape(center(foot.half, foot.back, foot.front), (x, z) => {
    const rise = Math.min(1, (foot.half - Math.abs(x)) / (foot.half - crown.half),
      (z - foot.back) / (crown.back - foot.back), (foot.front - z) / (foot.front - crown.front));
    return ceiling + roofBase + (roofTop - roofBase) * rise;
  }, { bottom: ceiling, roof: true });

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
  if (s.scaffold) {
    const D = TUNING.scaffold;
    for (const side of [-1, 1]) course.push(s.layout.local('ship', [side * (D.outer + 22), D.front + 15]));
  }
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
