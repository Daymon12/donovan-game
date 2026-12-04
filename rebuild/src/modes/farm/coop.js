// Chicken planet's pens make chickens (S316-S318, S320): a pen built from the barn takes care of its chickens as a whole, with its
// own little coop, water pail and food trough, and nothing more to build. A chicken carried to a pen goes in through its gate and
// lives there (saved as roaming the dock with roam.pen: the pen's id). The old farm's rules (src/chickenfarm.js updateHen, think,
// finish): each gets hungry and thirsty as time goes; hungry it walks to the trough and eats while there is food, thirsty to the
// pail; grown, fed and ready, it goes into the coop and lays an egg there; an egg hatches into a chick at the coop door, and a chick
// grows up into a hen; between times it wanders about inside the fence. Chicks stay in the pen (S321): no penned chicken ever walks
// out by itself. The pen's model shows how full its trough and pail are and its eggs. lifeStep and wants are the rules alone (tests
// call them); createCoop(s, game) runs them on the planet and gives { update(dtMs), putIn(pen), pens() }.
import { inFrame, outOfFrame } from '../../kit/site/placed.js';
import { SHAPES } from '../../kit/farm-buildings.js';
import { HEN_COLORS } from '../../kit/hen.js';
import { placedOf } from '../../core/storage.js';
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

export function createCoop(s, game, rand = Math.random) {
  const { save, station, followers } = s, until = new Map();
  let time = 0;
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
  const think = (c, pen) => {
    const doing = wants(c, pen);
    if (doing) return followers.sendTo(c.id, outOfFrame(pen, ...Object.values(STAND[doing]())), () => arrive(c, pen, doing));
    const spot = wanderSpot(rand);
    followers.sendTo(c.id, outOfFrame(pen, spot.x, spot.z), () => until.set(c.id, time + L.rest[0] + rand() * (L.rest[1] - L.rest[0])));
  };
  // A chick hatches at the coop door, stays in the pen and grows up there.
  const hatch = pen => {
    station.hatched = (station.hatched ?? 0) + 1;
    const id = `${station.id}-chick-${station.hatched}`, door = STAND.coop(), at = outOfFrame(pen, door.x, door.z - 10);
    save.chickens.push({ id, color: Math.floor(rand() * HEN_COLORS.length), xp: 0, age: 0, soldier: false, farmer: false,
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
  return {
    pens,
    show, // (the pen's trough, pail and eggs drawn as they are)
    // What he carries (a chicken) goes into pen through its gate (true when it did); he must be near enough to it.
    putIn(pen) {
      const c = save.chickens.find(h => h.id === save.hands?.who), inside = outOfFrame(pen, 0, -P.d / 2 + 30);
      if (!c || pennedIn(save, pen).length >= L.perPen || !letChickenRoam(save, inside, { station })) return false;
      Object.assign(c, { hunger: c.hunger ?? 0, thirst: c.thirst ?? 0, eggy: c.eggy ?? 0 });
      c.roam.pen = pen.id;
      followers.add(c.id, inside);
      until.set(c.id, 0);
      game.keep();
      return true;
    },
    // Where he stands to put a chicken in: just outside its gate.
    gate: pen => outOfFrame(pen, 0, -P.d / 2 - L.reach),
    update(dtMs) {
      time += dtMs;
      const ids = pens().map(p => p.id); // (a pen that is gone, wrecked: its chickens are free)
      save.chickens.filter(c => c.roam?.pen && c.roam.station === station.id && !ids.includes(c.roam.pen)).forEach(c => delete c.roam.pen);
      for (const pen of pens()) {
        eggs(pen, dtMs);
        for (const c of pennedIn(save, pen)) live(c, pen, dtMs);
      }
    },
  };
}
