// Chicken planet's pens make chickens (S316-S318, S320): a pen built from the barn takes care of its chickens as a whole, with its
// own little coop, water pail and food trough, and nothing more to build. A chicken carried to a pen goes in through its gate and
// lives there (saved as roaming the dock with roam.pen: the pen's id).
// The rules: each gets hungry and thirsty as time goes; hungry it walks to the trough and eats while there is food, thirsty to the
// pail; grown, fed and ready, it goes into the coop and lays an egg there; an egg hatches into a chick at the coop door, and a chick
// grows up into a hen; between times it wanders about inside the fence. Chicks stay in the pen (S321): no penned chicken ever walks
// out by itself. The pen's model shows how full its trough and pail are and its eggs. lifeStep and wants are the rules alone (tests
// call them); createCoop(s, game) runs them on the planet and gives { update(dtMs), putIn(pen), pens() }.
import { inFrame, outOfFrame } from '../../kit/site/placed.js';
import { SHAPES } from '../../kit/farm-buildings.js';
import { HEN_COLORS } from '../../kit/hen.js';
import { placedOf, fencesOf } from '../../core/storage.js';
import { fencedGround } from './fenced.js';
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
  const hits = (p, q) => { // (does the straight line p to q cross the pen, a little wider all round?)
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

// One step of a chicken's life: hungrier, thirstier, older; grown and fed, readier to lay (twice as fast from rank 2, the old glasses).
// Gives 'grown' the step a chick grows up.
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

// What a penned chicken goes to do next: 'food', 'water', 'coop' (to lay) or null (wander), by what the pen has.
export function wants(c, pen) {
  if ((c.hunger ?? 0) > L.wants && (pen.food ?? 0) > 0) return 'food';
  if ((c.thirst ?? 0) > L.wants && (pen.water ?? 0) > 0) return 'water';
  const fed = (c.hunger ?? 0) < L.sad && (c.thirst ?? 0) < L.sad;
  if (grown(c) && fed && (c.eggy ?? 0) > L.lay && (pen.eggs ?? []).length < L.eggs) return 'coop';
  return null;
}

// Where in the pen's own frame a chicken stands to do each thing.
const STAND = {
  food: () => ({ x: P.trough.x, z: P.trough.z - 22 }),
  water: () => ({ x: P.pail.x - 20, z: P.pail.z }),
  coop: () => ({ x: P.coop.x, z: P.coop.z - P.coop.d / 2 - 6 }),
};
// A spot inside the fence, clear of the coop and the rails.
function wanderSpot(rand) {
  const m = 22, C = P.coop;
  for (let i = 0; i < 8; i++) {
    const x = -P.w / 2 + m + rand() * (P.w - 2 * m), z = -P.d / 2 + m + rand() * (P.d - 2 * m);
    if (Math.abs(x - C.x) > C.w / 2 + 12 || z < C.z - C.d / 2 - 12) return { x, z };
  }
  return { x: 0, z: -P.d / 4 };
}

// Just inside and just outside a pen's gate; before a building's door (its front, -z).
const gateOf = pen => ({ in: outOfFrame(pen, 0, -P.d / 2 + 24), out: outOfFrame(pen, 0, -P.d / 2 - 24) });
const doorOf = (b, more = 0) => outOfFrame(b, 0, -SHAPES[b.kind].d / 2 - 14 - more);

export function createCoop(s, game, rand = Math.random) {
  const { save, station, followers } = s, until = new Map();
  let time = 0, chores = null;
  const pens = () => pensOf(station);
  const nodeOf = pen => s.placed.nodes().find(n => n.entry === pen);
  const show = pen => {
    const node = nodeOf(pen);
    node?.setFood?.((pen.food ?? 0) / L.sips);
    node?.setWater?.((pen.water ?? 0) / L.sips);
    node?.setEggs?.((pen.eggs ?? []).length);
  };
  // Got there: it eats, drinks or lays, and stands a while doing it.
  const arrive = (c, pen, doing) => {
    if (doing === 'food' && pen.food > 0) {
      pen.food -= 1;
      c.hunger = 0;
    }
    if (doing === 'water' && pen.water > 0) {
      pen.water -= 1;
      c.thirst = 0;
    }
    if (doing === 'coop' && (pen.eggs ??= []).length < L.eggs) {
      pen.eggs.push(L.eggMs);
      c.eggy = 0;
      game.sound?.bawk?.(0.22);
    }
    until.set(c.id, time + (L.ms[doing] ?? 0));
    show(pen);
    game.keep();
  };
  // Walks c over each point in turn, then().
  const route = (c, points, then) => {
    const [next, ...rest] = points, from = followers.node(c.id)?.position;
    const round = from ? pens().flatMap(pen => roundPen(pen, from, next)) : []; // (round any pen in the way, never through it)
    if (round.length) return route(c, [...round, ...points], then);
    followers.sendTo(c.id, next, () => (rest.length ? route(c, rest, then) : then()));
  };
  const rest = c => until.set(c.id, time + L.rest[0] + rand() * (L.rest[1] - L.rest[0]));
  // The ground a schooled chicken may wander from pen's gate (S322), worked out again now and then (fences come and go).
  const grounds = new Map();
  const groundOf = pen => {
    const known = grounds.get(pen.id);
    if (known && time - known.at < L.groundMs) return known;
    const out = s.plan.grid.square(gateOf(pen).out.x, gateOf(pen).out.z);
    const found = { ...fencedGround(s.plan.grid, fencesOf(station), out, L.fenced), at: time };
    grounds.set(pen.id, found);
    return found;
  };
  const think = (c, pen) => {
    const at = followers.node(c.id).position, home = insidePen(pen, at), gate = gateOf(pen);
    const via = to => (insidePen(pen, to) === home ? [] : home ? [gate.in, gate.out] : [gate.out, gate.in]); // (through the gate)
    const doing = wants(c, pen);
    if (doing) {
      const to = outOfFrame(pen, ...Object.values(STAND[doing]()));
      return route(c, [...via(to), to], () => arrive(c, pen, doing));
    }
    if (chores?.(c, pen, { route, via, gate, rest: () => rest(c) })) return; // (a farmer's chores, S323: jobs.js)
    const ground = c.schooled ? groundOf(pen) : null;
    if (!c.schooled || (!ground.enclosed && (c.soldier || c.farmer))) { // (a chick stays in the pen, S321; one with a job does not run off)
      const spot = wanderSpot(rand), to = outOfFrame(pen, spot.x, spot.z);
      return route(c, [...via(to), to], () => rest(c));
    }
    if (!ground.enclosed) { // (out of the gate onto open ground: it runs off, free, S322)
      return route(c, [...(home ? [gate.in] : []), gate.out], () => {
        delete c.roam.pen; // (out of the gate it is free: off it runs)
        followers.sendTo(c.id, outOfFrame(pen, (rand() - 0.5) * L.runOff, -P.d / 2 - L.runOff), null, { pace: TUNING.life.runPace });
        game.keep();
      });
    }
    const sq = ground.squares[Math.floor(rand() * ground.squares.length)], mid = s.plan.grid.middle(sq.i, sq.j), size = s.plan.grid.size;
    const to = { x: mid.x + (rand() - 0.5) * size * 0.6, z: mid.z + (rand() - 0.5) * size * 0.6 };
    route(c, [...via(to), to], () => rest(c));
  };
  // Schooling (S321): a chicken carried to the school studies inside a while, then comes out knowing the pen's gate.
  const study = (c, dtMs) => {
    if (c.roam.inside.by) return; // (being carried there by a farmer, S323)
    if ((c.roam.inside.ms -= dtMs) > 0) return;
    const school = placedOf(station).find(b => b.id === c.roam.inside.id), door = school ? doorOf(school) : c.roam;
    delete c.roam.inside;
    c.schooled = true;
    followers.add(c.id, door);
    until.set(c.id, 0);
    game.sound?.cluck?.();
    game.keep();
  };
  // A chick hatches at the coop door, stays in the pen and grows up there.
  const hatch = pen => {
    station.hatched = (station.hatched ?? 0) + 1;
    const id = `${station.id}-chick-${station.hatched}`, door = STAND.coop(), at = outOfFrame(pen, door.x, door.z - 10);
    save.chickens.push({ id, color: Math.floor(rand() * HEN_COLORS.length), xp: 0, age: 0, soldier: false, farmer: false, home: pen.id,
      at: 'station', roam: { station: station.id, x: at.x, z: at.z, pen: pen.id } });
    followers.add(id, at);
    game.sound?.cluck?.();
  };
  const eggs = (pen, dtMs) => {
    if (!pen.eggs?.length) return;
    pen.eggs = pen.eggs.map(ms => ms - dtMs);
    const ready = pen.eggs.filter(ms => ms <= 0).length;
    if (!ready) return;
    pen.eggs = pen.eggs.filter(ms => ms > 0);
    for (let i = 0; i < ready && pennedIn(save, pen).length < L.perPen; i++) hatch(pen);
    show(pen);
    game.keep();
  };
  const live = (c, pen, dtMs) => {
    if (c.roam.inside) return; // (at school)
    if (!followers.has(c.id)) followers.add(c.id, c.roam);
    if (lifeStep(c, dtMs) === 'grown') { // (drawn again as a grown hen where it stands)
      const at = { x: followers.node(c.id).position.x, z: followers.node(c.id).position.z };
      followers.remove(c.id);
      followers.add(c.id, at);
    }
    if (!followers.sent(c.id) && (until.get(c.id) ?? 0) <= time) think(c, pen);
  };
  s.placed.onRefresh(() => pens().forEach(show));
  pens().forEach(show);
  // Chicken c lives in pen from now on (its home too).
  const settle = (c, pen) => {
    Object.assign(c, { hunger: c.hunger ?? 0, thirst: c.thirst ?? 0, eggy: c.eggy ?? 0 });
    delete c.roam.leader;
    c.roam.pen = c.home = pen.id;
    until.set(c.id, 0);
  };
  const room = pen => pennedIn(save, pen).length < L.perPen;
  // For the flocks (kit/site/flock.js): the pen a spot is inside of, and a walking chicken going to live in it while it has room.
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
    // What a chicken with a job does before anything else (jobs.js): chores(c, pen, how) gives true when it set off on one.
    set chores(f) { chores = f; },
    route,
    show, // (the pen's trough, pail and eggs drawn as they are)
    // What he carries (a chicken) goes into pen through its gate (true when it did); he must be near enough to it.
    putIn(pen) {
      const c = save.chickens.find(h => h.id === save.hands?.who), inside = outOfFrame(pen, 0, -P.d / 2 + 30);
      if (!c || !room(pen) || !letChickenRoam(save, inside, { station })) return false;
      settle(c, pen);
      followers.add(c.id, inside);
      game.keep();
      return true;
    },
    // Where he stands to put a chicken in: just outside its gate.
    gate: pen => outOfFrame(pen, 0, -P.d / 2 - L.reach),
    // Where he stands to take a chicken into a building (the school, the barn): before its door.
    door: building => doorOf(building, L.reach),
    // The chicken he carries goes into the school to learn the pen's gate (S321): true when it did. One schooled already is refused.
    // Where he stands to take chicken c (a node) out of a pen while he is outside it: just outside its gate (null: walk to it).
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
      const ids = pens().map(p => p.id); // (a pen that is gone, wrecked: its chickens are free)
      save.chickens.filter(c => c.roam?.pen && c.roam.station === station.id && !ids.includes(c.roam.pen)).forEach(c => delete c.roam.pen);
      save.chickens.filter(c => c.roam?.inside && c.roam.station === station.id).forEach(c => study(c, dtMs));
      for (const pen of pens()) {
        eggs(pen, dtMs);
        for (const c of pennedIn(save, pen)) live(c, pen, dtMs);
      }
    },
  };
}
