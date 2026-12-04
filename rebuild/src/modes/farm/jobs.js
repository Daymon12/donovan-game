// Chickens' jobs on chicken planet (S323, S324; the chicken group's 'job', core/groups.js): a schooled chicken carried to the barn is
// given a job there: two white spots show in front of its door, a chicken in an army helmet (military) and one in a straw hat
// (farmer); a tap on one and the chicken has that job and its hat, and goes back to its pen's ground. A chicken that is not schooled,
// or has a job already, is refused with a shake. Farmers do the chores for their pen (S323): with the trough low and ripe hay
// standing they cut it and carry it into the trough; with the pail low they fetch water from the stream; and they carry the pen's
// chicks to the school, one at a time. createJobs(scene, s, game, coop) gives { offer(barn), choices(), choose(job), close }.
import { modelRoot } from '../../kit/paint.js';
import { makePad } from '../../kit/pad.js';
import { makeHen } from '../../kit/hen.js';
import { outOfFrame, inFrame } from '../../kit/site/placed.js';
import { SHAPES } from '../../kit/farm-buildings.js';
import { letChickenRoam } from '../../core/home.js';
import { cropsOf, ripe, reap } from '../../core/crops.js';
import { placedOf } from '../../core/storage.js';
import { pennedIn } from './coop.js';
import { TUNING } from './tuning.js';

const J = TUNING.jobs, L = TUNING.life, P = SHAPES.pen;
export const JOBS = Object.freeze({ military: 'soldier', farmer: 'farmer' }); // (each job and the chicken's mark of it, in the save)

export function createJobs(scene, s, game, coop) {
  const { save, station, followers } = s;
  let pads = [], barn = null;
  const close = () => { pads.forEach(p => p.dispose()); pads = []; barn = null; };
  const held = () => save.chickens.find(c => c.id === save.hands?.who) ?? null;
  const api = {
    choices: () => pads,
    // The chicken he carries, schooled and with no job yet, is offered its jobs in front of barn's door (S324): true when shown.
    offer(at) {
      const c = held();
      close();
      if (!c?.schooled || c.soldier || c.farmer) return false;
      barn = at;
      pads = Object.keys(JOBS).map((job, i) => {
        const pad = modelRoot('job-spot', scene), spot = outOfFrame(at, (i - 0.5) * J.gap, -SHAPES.barn.d / 2 - J.out);
        makePad(scene, pad, J.pad);
        pad.position.set(spot.x, 0, spot.z);
        const model = Object.assign(makeHen(scene, { color: c.color, age: 1, [JOBS[job]]: true }), { kind: null, parent: pad });
        model.scaling.setAll(J.model);
        model.rotation.y = (at.turn ?? 0) + Math.PI;
        return Object.assign(pad, { kind: 'job', job });
      });
      return true;
    },
    // The chicken he carries takes this job and its hat, and is set down at the barn's door (S323, S324).
    choose(job) {
      const c = held(), door = barn && outOfFrame(barn, 0, -SHAPES.barn.d / 2 - 14);
      if (!c || !door || !letChickenRoam(save, door, { station })) return false;
      c[JOBS[job]] = true;
      if (c.home && coop.pens().some(p => p.id === c.home)) c.roam.pen = c.home;
      followers.add(c.id, door);
      close();
      game.sound?.cluck?.();
      game.keep();
      return true;
    },
    close,
  };
  s.actions.on('job', { tap: ({ node }) => (api.choose(node.job) ? s.cargo.refresh() : s.feel.shake(node)) });

  // A farmer's chores for its pen (S323), each a walk: true when it set off on one.
  const busy = new Set(); // (chicks already being fetched)
  const nearestRipe = from => Object.keys(cropsOf(station)).filter(k => ripe(cropsOf(station)[k]))
    .map(key => { const [i, j] = key.split(',').map(Number); return { key, at: s.plan.grid.middle(i, j) }; })
    .sort((a, b) => Math.hypot(a.at.x - from.x, a.at.z - from.z) - Math.hypot(b.at.x - from.x, b.at.z - from.z))[0] ?? null;
  const pailAt = pen => outOfFrame(pen, P.pail.x - 20, P.pail.z);
  const troughAt = pen => outOfFrame(pen, P.trough.x, P.trough.z - 22);
  const hay = (c, pen, how) => {
    const crop = (pen.food ?? 0) < L.sips * J.low && nearestRipe(followers.node(c.id).position);
    if (!crop) return false;
    how.route(c, [...how.via(crop.at), crop.at], () => {
      if (!reap(station, crop.key)) return how.rest(); // (gone from the field at its next redraw)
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
    const from = followers.node(c.id).position, bank = { x: s.plan.stream.right + J.bank, z: Math.max(Math.min(from.z, s.plan.yard.back), s.plan.yard.front) };
    how.route(c, [...how.via(bank), bank], () => how.route(c, [how.gate.out, how.gate.in, pailAt(pen)], () => {
      pen.water = L.sips;
      coop.show(pen);
      game.keep();
      how.rest();
    }));
    return true;
  };
  const school = (c, pen, how) => {
    const to = placedOf(station).find(b => b.kind === 'school');
    const chick = to && pennedIn(save, pen).find(h => !h.schooled && !h.roam.inside && !busy.has(h.id) && followers.has(h.id));
    if (!chick) return false;
    busy.add(chick.id);
    const at = followers.node(chick.id).position, door = outOfFrame(to, 0, -SHAPES.school.d / 2 - 14);
    how.route(c, [...how.via(at), { x: at.x, z: at.z }], () => {
      busy.delete(chick.id);
      if (!followers.has(chick.id) || chick.roam?.pen !== pen.id) return how.rest();
      followers.remove(chick.id); // (in the farmer's wings)
      chick.roam.inside = { id: to.id, ms: L.schoolMs, by: c.id };
      how.route(c, [how.gate.in, how.gate.out, door], () => {
        delete chick.roam.inside.by; // (in at the school's door: it studies, S321)
        game.keep();
        how.rest();
      });
    });
    return true;
  };
  coop.chores = (c, pen, how) => !!c.farmer && (hay(c, pen, how) || water(c, pen, how) || school(c, pen, how));
  return api;
}

// Whether a point is in front of a barn's door, where jobs are given (for tests).
export const atBarnDoor = (barn, p) => {
  const f = inFrame(barn, p.x, p.z);
  return Math.abs(f.x) < SHAPES.barn.w / 2 && f.z < -SHAPES.barn.d / 2;
};
