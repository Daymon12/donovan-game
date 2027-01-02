// Farmyard pens and chicken life (S316-S318, S320-S322): shared by chicken planet and the big ship's chicken farm board.
// A pen takes care of its chickens with its coop, nest (nest.js), water pail and food trough. Chicks stay in the pen until schooled; schooled
// chickens wander fenced ground (or the board, which is bounded like a pen so they never walk onto the ship).
import { inFrame, outOfFrame } from './placed.js';
import { SHAPES } from '../farm-buildings.js';
import { placedOf, fencesOf } from '../../core/storage.js';
import { cropsOf } from '../../core/crops.js';
import { fencedGround } from './fenced.js';
import { createNests } from './nest.js';
import { hasRoom, makeRoom } from './pen-room.js';
import { letChickenRoam } from '../../core/home.js';
import { chickenRank } from '../../core/chickens.js';
import { TUNING } from './tuning.js';

const L = TUNING.life, P = SHAPES.pen;
export const pensOf = station => placedOf(station).filter(b => b.kind === 'pen');
export const pennedIn = (save, pen) => save.chickens.filter(c => c.at === 'station' && c.roam?.pen === pen.id);
// Whether a point on the land is inside pen's fence.
export const insidePen = (pen, at) => {
  const p = inFrame(pen, at.x, at.z);
  return Math.abs(p.x) < P.w / 2 && Math.abs(p.z) < P.d / 2;
};
// The way round a pen from one point outside it to another (each a pen's corner, a little out): [] when the straight way misses it.
export function roundPen(pen, from, to, out = L.reach) {
  const a = inFrame(pen, from.x, from.z), b = inFrame(pen, to.x, to.z), w = P.w / 2 + out / 2, d = P.d / 2 + out / 2;
  const hits = (p, q) => {
    let t0 = 0, t1 = 1;
    for (const [o, v, lim] of [[p.x, q.x - p.x, w], [p.z, q.z - p.z, d]]) {
      if (Math.abs(v) < 1e-9) { if (Math.abs(o) >= lim) return false; continue; }
      const [u0, u1] = [(-lim - o) / v, (lim - o) / v].sort((m, n) => m - n);
      t0 = Math.max(t0, u0);
      t1 = Math.min(t1, u1);
    }
    return t0 < t1;
  };
  if (Math.abs(a.x) < w && Math.abs(a.z) < d || Math.abs(b.x) < w && Math.abs(b.z) < d || !hits(a, b)) return [];
  const W = w + out / 2, D = d + out / 2, corners = [[-W, -D], [W, -D], [W, D], [-W, D]].map(([x, z]) => ({ x, z }));
  const len = path => path.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z) : 0), 0);
  const ways = corners.flatMap((c, i) => [[c], [c, corners[(i + 1) % 4]], [c, corners[(i + 3) % 4]]])
    .filter(mid => [a, ...mid, b].every((p, i, all) => !i || !hits(all[i - 1], p)));
  const best = ways.sort((m, n) => len([a, ...m, b]) - len([a, ...n, b]))[0] ?? [];
  return best.map(p => outOfFrame(pen, p.x, p.z));
}
const grown = c => (c.age ?? 1) >= 1;

// One step of a chicken's life: hungrier, thirstier, older; grown and fed, readier to lay. Gives 'grown' the step a chick grows up.
export function lifeStep(c, dtMs) {
  const s = dtMs / 1000, was = grown(c);
  c.hunger = Math.min(1, (c.hunger ?? 0) + s * L.hunger);
  c.thirst = Math.min(1, (c.thirst ?? 0) + s * L.thirst);
  if (!was) {
    c.age = Math.min(1, (c.age ?? 0) + dtMs / L.growMs);
    return grown(c) ? 'grown' : null;
  }
  if (c.hunger < L.sad && c.thirst < L.sad) c.eggy = Math.min(1, (c.eggy ?? 0) + s * L.eggy * (chickenRank(c) >= 2 ? 2 : 1));
  return null;
}

// What a penned chicken goes to do next: 'food', 'water', 'nest' (to lay) or null (wander), by what the pen has.
export function wants(c, pen) {
  if ((c.hunger ?? 0) > L.wants && (pen.food ?? 0) > 0) return 'food';
  if ((c.thirst ?? 0) > L.wants && (pen.water ?? 0) > 0) return 'water';
  const fed = (c.hunger ?? 0) < L.sad && (c.thirst ?? 0) < L.sad;
  if (grown(c) && !c.farmer && fed && (c.eggy ?? 0) > L.lay) return 'nest';
  return null;
}

const STAND = {
  food: () => ({ x: P.trough.x, z: P.trough.z - 22 }),
  water: () => ({ x: P.pail.x - 20, z: P.pail.z }),
  nest: () => ({ x: P.nest.x, z: P.nest.z }),
};
// Whether a spot in a pen's own frame is in its coop, its nest, its trough or its pail, or closer to them than a chicken's room.
const taken = p => [P.coop, P.nest, { ...P.trough, w: 56, d: 26 }, { ...P.pail, w: 22, d: 22 }]
  .some(o => Math.abs(p.x - o.x) <= o.w / 2 + 12 && Math.abs(p.z - o.z) <= o.d / 2 + 12);
export function wanderSpot(rand) {
  const m = 22;
  for (let n = 0; n < 20; n++) {
    const p = { x: (rand() - 0.5) * (P.w - m * 2), z: (rand() - 0.5) * (P.d - m * 2) };
    if (!taken(p)) return p;
  }
  return { x: 0, z: -20 };
}
const gateOf = pen => ({ in: outOfFrame(pen, 0, -P.d / 2 + 20), out: outOfFrame(pen, 0, -P.d / 2 - 20) });
const doorOf = (b, out = 14) => outOfFrame(b, 0, -SHAPES[b.kind].d / 2 - out);
const squareOf = (grid, pt) => (grid.square ? grid.square(pt.x, pt.z) : grid.squareOf(pt));

export function createCoop(s, game, { rand = Math.random } = {}) {
  const { save, station, followers } = s, until = new Map();
  let time = 0, chores = null;
  const pens = () => pensOf(station);
  const grid = () => s.plan?.grid ?? s.turf;
  const modelOf = pen => s.placed.nodes().find(n => n.entry === pen);
  // How many more it can hold: soldiers out on patrol take no room in it.
  const left = pen => Math.max(0, L.perPen - pennedIn(save, pen).filter(c => !s.patrol?.has(c)).length);
  const retire = pen => {
    const list = pennedIn(save, pen).filter(c => grown(c) && !c.farmer && !s.patrol?.has(c));
    const old = list.find(c => !c.soldier && !c.crew) ?? list[0];
    if (!old) return;
    followers.remove(old.id);
    const i = save.chickens.indexOf(old);
    if (i >= 0) save.chickens.splice(i, 1);
  };
  const nests = createNests(s, game, { modelOf: pen => modelOf(pen) ?? null, room: left, retire, rand }), sitting = new Map(); // (who sits in each nest)
  const show = pen => {
    const model = modelOf(pen);
    if (!model) return;
    model.setFood((pen.food ?? 0) / L.sips);
    model.setWater((pen.water ?? 0) / L.sips);
    nests.show(pen);
  };
  const arrive = (c, pen, what) => {
    if (what === 'food' && (pen.food ?? 0) > 0) { c.hunger = 0; pen.food = Math.max(0, pen.food - 1); }
    if (what === 'water' && (pen.water ?? 0) > 0) { c.thirst = 0; pen.water = Math.max(0, pen.water - 1); }
    if (what === 'nest') { c.eggy = 0; nests.lay(pen, c.id); }
    show(pen);
    until.set(c.id, time + L.ms[what]);
    game.keep();
  };
  // By these points to the last: at a trot, but strolling about at a walk; a chick slower.
  const route = (c, points, then, pace = L.trotPace) => {
    if (!points.length) return then();
    const [next, ...rest] = points, from = followers.node(c.id)?.position;
    if (from && s.stays && !s.stays(from, next)) return rest.length ? route(c, rest, then, pace) : then();
    const round = from ? pens().flatMap(pen => roundPen(pen, from, next)) : [];
    if (round.length) return route(c, [...round, ...points], then, pace);
    followers.sendTo(c.id, next, () => (rest.length ? route(c, rest, then, pace) : then()), { pace: pace * (c.age < 1 ? TUNING.hen.chick : 1) });
  };
  const rest = (c, ms = L.rest[0] + rand() * (L.rest[1] - L.rest[0])) => until.set(c.id, time + ms);
  const grounds = new Map();
  const groundOf = pen => {
    const known = grounds.get(pen.id);
    if (known && time - known.at < L.groundMs) return known;
    const g = grid();
    if (!g) return { enclosed: false, squares: [], at: time };
    const out = squareOf(g, gateOf(pen).out);
    const found = { ...fencedGround(g, fencesOf(station), out, L.fenced), at: time };
    grounds.set(pen.id, found);
    return found;
  };
  // A few steps toward a spot of the pen at a time (all the way, where they would end in the coop or a trough).
  const nearer = (pen, at, spot) => {
    const from = at && inFrame(pen, at.x, at.z), d = from ? Math.hypot(spot.x - from.x, spot.z - from.z) : 0;
    if (d <= L.stroll) return spot;
    const few = { x: from.x + (spot.x - from.x) * L.stroll / d, z: from.z + (spot.z - from.z) * L.stroll / d };
    return taken(few) ? spot : few;
  };
  const think = (c, pen) => {
    const at = followers.node(c.id).position, home = insidePen(pen, at), gate = gateOf(pen);
    const via = to => (insidePen(pen, to) === home ? [] : home ? [gate.in, gate.out] : [gate.out, gate.in]);
    const doing = wants(c, pen), who = sitting.get(pen.id);
    followers.node(c.id).sitting = false;
    if (who === c.id) sitting.delete(pen.id);
    // (farmer prioritizes refilling low food/water before eating; one hen at a time in the nest with no room limit)
    const lowSupplies = c.farmer && ((pen.food ?? 0) < L.sips * TUNING.jobs.low || (pen.water ?? 0) < L.sips * TUNING.jobs.low);
    if (lowSupplies && chores?.(c, pen, { route, via, gate, rest: ms => rest(c, ms) })) return;
    const waits = doing === 'nest' && !!(who && who !== c.id && followers.has(who));
    if (doing && !waits) {
      if (doing === 'nest') sitting.set(pen.id, c.id);
      const to = outOfFrame(pen, ...Object.values(STAND[doing]()));
      return route(c, [...via(to), to], () => arrive(c, pen, doing));
    }
    if (chores?.(c, pen, { route, via, gate, rest: ms => rest(c, ms) })) return;
    const ground = c.schooled ? groundOf(pen) : null;
    if (!c.schooled || (!ground.enclosed && (c.soldier || c.farmer))) {
      const spot = nearer(pen, home ? at : null, wanderSpot(rand)), to = outOfFrame(pen, spot.x, spot.z);
      return route(c, [...via(to), to], () => rest(c), L.walkPace);
    }
    if (!ground.enclosed) {
      return route(c, [...(home ? [gate.in] : []), gate.out], () => {
        delete c.roam.pen;
        followers.sendTo(c.id, outOfFrame(pen, (rand() - 0.5) * L.runOff, -P.d / 2 - L.runOff), null, { pace: L.runPace });
        game.keep();
      });
    }
    const g = grid(), sq = ground.squares[Math.floor(rand() * ground.squares.length)], mid = g.middle(sq.i, sq.j), size = g.size;
    const to = { x: mid.x + (rand() - 0.5) * size * 0.6, z: mid.z + (rand() - 0.5) * size * 0.6 };
    route(c, [...via(to), to], () => rest(c), L.walkPace);
  };
  const study = (c, dtMs) => {
    if (c.roam.inside.by) return;
    const school = placedOf(station).find(b => b.id === c.roam.inside.id), { x, z } = school ?? c.roam;
    if (s.still?.(x, z)) return;
    if ((c.roam.inside.ms -= dtMs) > 0) return;
    const door = school ? doorOf(school) : c.roam;
    delete c.roam.inside;
    c.schooled = true;
    followers.add(c.id, door);
    until.set(c.id, 0);
    game.sound?.cluck?.();
    game.keep();
  };
  // A pen from when pens were smaller finds its room once (pen-room.js), its chickens with it; none is left inside its coop or trough.
  const settleIn = pen => {
    const was = { x: pen.x, z: pen.z }, g = grid(), middles = g ? Object.keys(cropsOf(station)).map(k => g.middle(...k.split(',').map(Number))) : [];
    const moved = makeRoom(s, pen, middles);
    if (moved === null) return;
    for (const c of pennedIn(save, pen).filter(one => !one.roam.inside)) {
      const at = followers.node(c.id)?.position ?? c.roam, home = inFrame({ ...pen, ...was }, at.x, at.z);
      if (Math.abs(home.x) >= P.w / 2 || Math.abs(home.z) >= P.d / 2 || (!moved && !taken(home))) continue;
      const spot = taken(home) ? wanderSpot(rand) : home, to = outOfFrame(pen, spot.x, spot.z);
      Object.assign(c.roam, to);
      if (!followers.has(c.id)) continue;
      followers.remove(c.id);
      followers.add(c.id, to);
    }
    game.keep();
  };
  const live = (c, pen, dtMs) => {
    if (c.roam.inside) return;
    if (!followers.has(c.id)) followers.add(c.id, c.roam);
    if (s.patrol?.has(c)) return; // (patrol.js guides it)
    if (lifeStep(c, dtMs) === 'grown') {
      const at = { x: followers.node(c.id).position.x, z: followers.node(c.id).position.z };
      followers.remove(c.id);
      followers.add(c.id, at);
    }
    if (!followers.sent(c.id) && (until.get(c.id) ?? 0) <= time) think(c, pen);
  };
  s.placed.onRefresh(() => pens().forEach(show));
  pens().forEach(show);
  const settle = (c, pen) => {
    Object.assign(c, { hunger: c.hunger ?? 0, thirst: c.thirst ?? 0, eggy: c.eggy ?? 0 });
    delete c.roam.leader;
    c.roam.pen = c.home = pen.id;
    until.set(c.id, 0);
  };
  const room = pen => left(pen) > 0;
  s.pens = {
    at: point => pens().find(p => insidePen(p, point)) ?? null,
    enter(who, pen) {
      const c = save.chickens.find(h => h.id === who);
      if (!c?.roam || !room(pen)) return false;
      settle(c, pen);
      return true;
    },
  };
  return {
    pens,
    set chores(f) { chores = f; },
    route, show,
    room,
    putIn(pen) {
      const c = save.chickens.find(h => h.id === save.hands?.who), inside = outOfFrame(pen, 0, -P.d / 2 + 30);
      if (!c || !room(pen) || !letChickenRoam(save, inside, { station })) return false;
      settle(c, pen);
      followers.add(c.id, inside);
      game.keep();
      return true;
    },
    leave: (c, pen) => route(c, [gateOf(pen).in, gateOf(pen).out], () => {}),
    gate: pen => outOfFrame(pen, 0, -P.d / 2 - L.reach),
    door: building => doorOf(building, L.reach),
    standFor(node) {
      const c = save.chickens.find(h => h.id === node.who), pen = c?.roam?.pen && pens().find(p => p.id === c.roam.pen);
      return pen && insidePen(pen, node.position) && !insidePen(pen, s.player.position) ? gateOf(pen).out : null;
    },
    toSchool(school) {
      const c = save.chickens.find(h => h.id === save.hands?.who);
      if (!c || c.schooled || !letChickenRoam(save, doorOf(school), { station })) return false;
      c.roam.inside = { id: school.id, ms: L.schoolMs };
      if (c.home && pens().some(p => p.id === c.home)) c.roam.pen = c.home;
      game.keep();
      return true;
    },
    ground: groundOf,
    update(dtMs) {
      time += dtMs;
      pens().filter(p => !hasRoom(p) && !s.placed.holds(p)).forEach(settleIn);
      const ids = pens().map(p => p.id);
      save.chickens.filter(c => c.roam?.pen && c.roam.station === station.id && !ids.includes(c.roam.pen)).forEach(c => delete c.roam.pen);
      save.chickens.filter(c => c.roam?.inside && c.roam.station === station.id).forEach(c => study(c, dtMs));
      nests.rise(dtMs);
      for (const pen of pens()) {
        if (s.still?.(pen.x, pen.z)) { // (on a stopped board: no time passes)
          for (const c of pennedIn(save, pen)) if (until.has(c.id)) until.set(c.id, until.get(c.id) + dtMs);
          continue;
        }
        nests.update(pen, dtMs, id => until.set(id, time + L.ms.born));
        for (const c of pennedIn(save, pen)) live(c, pen, dtMs);
      }
    },
  };
}
