// Where what the Force holds would stand if it were set down at a spot: up in build mode the crosshair is drawn from this (loft-mark.js)
// and a click asks it first (loft-aim.js), so what shows and what happens are one. createLanding(s, game, held) gives land(pt):
// { at: { x, z }, turn, cells, ok }: at, where it will really stand (its parking space, a storage, a ship's circle when it goes there),
// and the squares it takes there, { x, z, w, d, bad } round at, in the frame turned by turn; bad: what is there keeps it from going;
// round: a living thing, which has a ring.
// land.of(node, pt) is the same for a thing still standing there, moved along with what it holds (squad.js). into: it would go into something.
// held is lift.js's: what it holds now, and its own rules for each.
import { SIZE as JEEP } from '../jeep.js';
import { looseCrates } from '../../core/home.js';
import { RULES } from '../../core/rules.js';
import { floatingRide } from './ridden.js';
import { TUNING } from './tuning.js';

const SMALL = 30; // (the square of a log, a rock, a chicken or a capsule)
const quarter = turn => Math.round(turn / (Math.PI / 2)) * (Math.PI / 2);

// A box w x d cut into squares about size each, round its middle.
export function cut(w, d, size = TUNING.grid.size) {
  const across = Math.max(1, Math.round(w / size)), along = Math.max(1, Math.round(d / size)), cw = w / across, cd = d / along;
  return Array.from({ length: across * along }, (_, n) => ({ x: ((n % across) + 0.5) * cw - w / 2,
    z: (Math.floor(n / across) + 0.5) * cd - d / 2, w: cw, d: cd }));
}

// Red says why, or when no one square is to blame, all of it is red; and one red square is enough to keep it from going.
const judged = (at, turn, cells, ok) => {
  const bad = cells.some(c => c.bad);
  return { at: { x: at.x, z: at.z }, turn, cells: ok || bad ? cells : cells.map(c => ({ ...c, bad: true })), ok: ok && !bad };
};

export function landingBox(at, turn, w, d, { blocked = () => false, ok = true } = {}) {
  const c = Math.cos(turn), t = Math.sin(turn);
  return judged(at, turn, cut(w, d).map(q => ({ ...q, bad: !!blocked(at.x + q.x * c + q.z * t, at.z - q.x * t + q.z * c) })), ok);
}

export function createLanding(s, { save }, held) {
  const blocked = (x, z) => s.blockers.blocked(x, z), round = pt => ({ x: Math.round(pt.x), z: Math.round(pt.z) });
  // (squares given where they are on the floor: made round at)
  const placed = (at, cells, ok) => judged(at, 0, cells.map(c => ({ ...c, x: c.x - at.x, z: c.z - at.z })), ok);
  const vehicle = (pt, kit, [w, d]) => {
    const at = kit.landing(pt);
    if (!at) return landingBox(pt, kit.node.rotation.y, w, d, { blocked, ok: false });
    return landingBox(at, at.turn, w, d, at.snaps ? {} : { blocked });
  };
  const jeep = pt => {
    const { jeep: node, park, roomAt } = s.jeepKit, where = park.snapTarget(pt);
    const at = where ? s.layout.jeepSpot(where) : null, turn = node.rotation.y;
    if (at) return landingBox(at, at.turn, JEEP.w, JEEP.l);
    return landingBox(pt, turn, JEEP.w, JEEP.l, { blocked, ok: !blocked(pt.x, pt.z) && roomAt(pt.x, pt.z, turn) });
  };
  const building = (pt, { id, node, keeper }) => {
    const at = { ...round(pt), turn: quarter(node.rotation.y) };
    return placed(at, held.squares(at, { id, node, keeper }), keeper ? keeper.fits(node, at, at.turn) : held.buildingFits(at));
  };
  // A log, a crate, a chicken, a capsule: it stands there, or goes into what is there.
  const cargo = pt => {
    const bundle = Math.sqrt(Math.max(0, (save.hands.single ? save.hands.count ?? 1 : 1) - 1)) * TUNING.bundle.gap * 2;
    const spread = held.capsuleCells(pt), to = held.where(pt), size = save.hands.single || save.hands.who ? SMALL + bundle : TUNING.crate.r * 2;
    if (spread && (!to || to.kind === 'deploy')) return placed(pt, spread, !!to);
    const room = to?.kind !== 'floor' || save.hands.single || save.hands.who
      || (s.inspection.canPlace(pt) && looseCrates(s.station) < RULES.looseAtFirst);
    const box = landingBox(to?.at ?? pt, 0, size, size, { ok: !!to && room && (to.fits?.() ?? true) });
    const round = !!save.hands.who || (save.hands.item === 'chicken' && !!save.hands.single);
    return { ...box, cells: round ? [{ x: 0, z: 0, w: size, d: size, bad: !box.ok, round }] : box.cells, into: !!to && to.kind !== 'floor' };
  };
  const land = pt => {
    const { floater, parking } = held, ride = floatingRide(s);
    if (floater) return floater.landing?.(pt) ?? landingBox(pt, 0, SMALL, SMALL);
    if (parking.active) return parking.landing(pt);
    if (s.trailer.floating) return vehicle(pt, s.trailer, s.trailer.size);
    if (ride) return vehicle(pt, ride, ride.size);
    if (held.jeep) return jeep(pt);
    if (held.building) return building(pt, held.building);
    return save.hands ? cargo(pt) : landingBox(pt, 0, SMALL, SMALL, { ok: false });
  };
  // (a loose thing is asked about as if it were the one in the Force's hands)
  const loose = (thing, pt) => {
    const was = save.hands, { x, z, ...hands } = thing;
    save.hands = hands;
    const at = cargo(pt);
    save.hands = was;
    return at;
  };
  land.of = (node, pt) => {
    const { kind } = node, thing = Number.isInteger(node.loose) && s.station.floor.loose[node.loose];
    if (thing) return loose(thing, pt);
    if (kind === 'chicken') return loose({ item: 'chicken', count: 1, who: node.who }, pt);
    if (kind === 'crop') return s.floaters.crop.landingOf(node, pt);
    if (kind === 'jeep') return jeep(pt);
    if (['trailer', 'tractor', 'cruiser'].includes(kind)) return vehicle(pt, s[kind], s[kind].size);
    return building(pt, { id: kind, node, keeper: kind === 'storage' ? s.storages : s.placed });
  };
  return land;
}
