// Chickens' jobs on a landing site (S323, S324): shared by chicken planet and the big ship's chicken farm board. A schooled chicken
// let go on the barn is offered military (army helmet) or farmer (straw hat); farmers harvest ripe hay, fetch water, look after the eggs, and
// take chicks to school. On the big ship's board (s.edge) a pen gives a farmer by itself (hire); there it fetches
// hay and water from the barn in one go, round what stands in between, and it leaves the chicks in their pen.
import { modelRoot } from '../paint.js';
import { makePad } from '../pad.js';
import { makeHen } from '../hen.js';
import { outOfFrame, inFrame } from './placed.js';
import { SHAPES } from '../farm-buildings.js';
import { letChickenRoam } from '../../core/home.js';
import { cropsOf, ripe, reap } from '../../core/crops.js';
import { placedOf } from '../../core/storage.js';
import { pennedIn, insidePen } from './coop.js';
import { TUNING } from './tuning.js';

const J = TUNING.jobs, L = TUNING.life, P = SHAPES.pen;
const wants = c => !!c?.schooled && !c.soldier && !c.farmer; // (schooled, and without a job yet)
export const JOBS = Object.freeze({ military: 'soldier', farmer: 'farmer' });

export function createJobs(scene, s, game, coop) {
  const { save, station, followers } = s;
  let pads = [], waiting = null, clock = 0;
  const grid = () => s.plan?.grid ?? s.turf;
  const close = () => { pads.forEach(p => p.dispose()); pads = []; waiting = null; };
  const held = () => save.chickens.find(c => c.id === save.hands?.who) ?? null;
  const showPads = (at, c) => Object.keys(JOBS).map((job, i) => {
    const pad = modelRoot('job-spot', scene), spot = outOfFrame(at, (i - 0.5) * J.gap, -SHAPES.barn.d / 2 - J.out);
    pad.parent = s.root ?? null;
    makePad(scene, pad, J.pad);
    pad.position.set(spot.x, 0, spot.z);
    const model = Object.assign(makeHen(scene, { color: c.color, age: 1, [JOBS[job]]: true }), { kind: null, parent: pad });
    model.scaling.setAll(J.model);
    model.rotation.y = (at.turn ?? 0) + Math.PI;
    return Object.assign(pad, { kind: 'job', job });
  });
  const api = {
    choices: () => pads,
    wants,
    take(at) {
      const c = held(), door = outOfFrame(at, 0, -SHAPES.barn.d / 2 - 14);
      if (!wants(c) || !letChickenRoam(save, door, { station })) return false;
      close();
      followers.add(c.id, door);
      waiting = c.id;
      pads = showPads(at, c);
      return true;
    },
    choose(job) {
      const c = save.chickens.find(h => h.id === waiting);
      if (!c?.roam) return false;
      c[JOBS[job]] = true;
      if (c.home && coop.pens().some(p => p.id === c.home)) c.roam.pen = c.home;
      close();
      game.sound?.cluck?.();
      game.keep();
      return true;
    },
    close,
  };
  s.actions.on('job', { tap: ({ node }) => (api.choose(node.job) ? s.cargo.refresh() : s.feel.shake(node)) });

  const busy = new Set();
  const nearestRipe = from => {
    const g = grid();
    if (!g) return null;
    return Object.keys(cropsOf(station)).filter(k => ripe(cropsOf(station)[k]))
      .map(key => { const [i, j] = key.split(',').map(Number); return { key, at: g.middle(i, j) }; })
      .filter(({ at }) => s.stays?.(from, at) ?? true)
      .sort((a, b) => Math.hypot(a.at.x - from.x, a.at.z - from.z) - Math.hypot(b.at.x - from.x, b.at.z - from.z))[0] ?? null;
  };
  const pailAt = pen => outOfFrame(pen, P.pail.x - 20, P.pail.z);
  const troughAt = pen => outOfFrame(pen, P.trough.x, P.trough.z - 22);
  // In front of a barn on this station (on the ship board or planet), where hay and water are stocked.
  const near = (pen, b) => !s.still?.(b.x, b.z) && (s.stays?.(pen, b) ?? true); // (can it go there from its pen?)
  const barnDoor = pen => {
    const barn = placedOf(station).find(b => b.kind === 'barn' && near(pen, b));
    return barn ? outOfFrame(barn, 0, -SHAPES.barn.d / 2 - 14) : null;
  };
  const supplies = (c, pen, how) => {
    const low = L.sips * J.low, { out, in: inside } = how.gate, brisk = L.trotPace * 2.4;
    if ((pen.food ?? 0) >= low && (pen.water ?? 0) >= low) return false;
    const door = barnDoor(pen) ?? outOfFrame(pen, P.coop.x, P.coop.z - P.coop.d / 2 - 10);
    how.route(c, [...how.via(door), door], () => {
      how.route(c, [...(insidePen(pen, door) ? [] : [out, inside]), troughAt(pen)], () => {
        pen.food = L.sips;
        coop.show(pen);
        how.route(c, [pailAt(pen)], () => {
          pen.water = L.sips;
          coop.show(pen);
          game.keep();
          how.rest();
        }, brisk);
      }, brisk);
    }, brisk);
    return true;
  };
  // To the nest now and then while eggs are in it, to turn them.
  const tended = new Map();
  const tend = (c, pen, how) => {
    if (!pen.eggs?.length || clock - (tended.get(pen.id) ?? -Infinity) < J.tendMs) return false;
    const nest = outOfFrame(pen, P.nest.x, P.nest.z), by = outOfFrame(pen, P.nest.x, P.nest.z - J.beside);
    tended.set(pen.id, clock);
    how.route(c, [...how.via(by), by], () => {
      const node = followers.node(c.id);
      node.rotation.y = Math.atan2(nest.x - by.x, nest.z - by.z);
      node.peck();
      how.rest(L.ms.tend);
    });
    return true;
  };
  // A pen on the board with none gets its farmer: the oldest hand of those that are nothing yet, when another is left to lay.
  const hire = () => {
    for (const pen of s.edge?.() ? coop.pens() : []) {
      const all = pennedIn(save, pen), free = all.filter(c => (c.age ?? 1) >= 1 && !c.roam.inside && !c.soldier && !c.farmer && !c.crew);
      if (all.some(c => c.farmer) || free.length < 2) continue;
      free.sort((a, b) => (b.xp ?? 0) - (a.xp ?? 0))[0].farmer = true;
      game.sound?.cluck?.();
      game.keep();
    }
  };
  const hay = (c, pen, how) => {
    const crop = (pen.food ?? 0) < L.sips * J.low && nearestRipe(followers.node(c.id).position);
    if (!crop) return false;
    how.route(c, [...how.via(crop.at), crop.at], () => {
      if (!reap(station, crop.key)) return how.rest();
      how.route(c, [...(coop.pens().includes(pen) ? [how.gate.out, how.gate.in] : []), troughAt(pen)], () => {
        pen.food = L.sips;
        coop.show(pen);
        game.keep();
        how.rest();
      });
    });
    return true;
  };
  const water = (c, pen, how) => {
    if ((pen.water ?? 0) >= L.sips * J.low) return false;
    const bank = s.ground?.bankNear?.(how.gate.out);
    if (!bank) return false;
    how.route(c, [...how.via(bank), bank], () => how.route(c, [how.gate.out, how.gate.in, pailAt(pen)], () => {
      pen.water = L.sips;
      coop.show(pen);
      game.keep();
      how.rest();
    }));
    return true;
  };
  const school = (c, pen, how) => {
    const to = placedOf(station).find(b => b.kind === 'school' && near(pen, b));
    const chick = to && pennedIn(save, pen).find(h => !h.schooled && !h.farmer && !h.roam.inside && !busy.has(h.id) && followers.has(h.id));
    if (!chick) return false;
    busy.add(chick.id);
    const at = followers.node(chick.id).position, door = outOfFrame(to, 0, -SHAPES.school.d / 2 - 14);
    how.route(c, [...how.via(at), { x: at.x, z: at.z }], () => {
      busy.delete(chick.id);
      if (!followers.has(chick.id) || chick.roam?.pen !== pen.id) return how.rest();
      followers.remove(chick.id);
      chick.roam.inside = { id: to.id, ms: L.schoolMs, by: c.id };
      how.route(c, [how.gate.in, how.gate.out, door], () => {
        delete chick.roam.inside.by;
        game.keep();
        how.rest();
      });
    });
    return true;
  };
  // (refill food/water first so hens never starve and stop laying; barn supplies work on both board and planet)
  coop.chores = (c, pen, how) => !!c.farmer && (s.edge ? [supplies, tend] : [hay, water, supplies, tend, school]).some(chore => chore(c, pen, how));
  api.update = dtMs => {
    if (Math.floor((clock + dtMs) / J.hireMs) > Math.floor(clock / J.hireMs)) hire();
    clock += dtMs;
    // (the one taking a chick to school was stopped on its way: the chick is back in its pen)
    for (const c of save.chickens) if (c.roam?.inside?.by && c.roam.station === station.id && !followers.sent(c.roam.inside.by)) delete c.roam.inside;
  };
  return api;
}

export const atBarnDoor = (barn, p) => {
  const f = inFrame(barn, p.x, p.z);
  return Math.abs(f.x) < SHAPES.barn.w / 2 && f.z < -SHAPES.barn.d / 2;
};
