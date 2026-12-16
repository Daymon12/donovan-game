// Chicken planet's farmyard (S309-S325): the life round the barn's buildings, set up on the landing site once it stands. The pens make
// chickens (coop.js); a tap on a pen walks him to its gate. Chickens move only with the Force (S418): one let go on a pen goes in
// (S316), on the school it learns the gate there (S321), on the barn it is given a job (S324); the fields grow hay (fields.js).
// createFarmyard(scene, s, game) gives { coop, fields, update(dtMs) } (an add-on: the site runs it each frame).
import { createCoop } from './coop.js';
import { createFields } from './fields.js';
import { createJobs } from './jobs.js';
import { fillTrough } from '../../core/crops.js';
import { TUNING } from './tuning.js';
import { placedOf } from '../../core/storage.js';
import { inFrame } from '../../kit/site/placed.js';
import { SHAPES } from '../../kit/farm-buildings.js';

const DOOR = 60; // (how far before a building's door a chicken let go still counts as on it)

export function createFarmyard(scene, s, game) {
  const coop = createCoop(s, game);
  // He walks to spot, then does then(): done (saved, redrawn), or refused (the thing shakes).
  const go = (spot, then, node) => s.walker.goTo(spot, () => {
    if (!then()) return s.feel.shake(node);
    s.cargo.refresh();
    game.keep();
  });
  const fields = createFields(scene, s, game, coop);
  // With a hay bundle he fills its trough (S314); with nothing he just walks there.
  const atPen = pen => {
    if (s.save.hands?.item === 'hay') return fillTrough(s.save, s.station, pen, TUNING.life.sips) && !coop.show(pen);
    return !s.save.hands;
  };
  s.standFor = node => coop.standFor(node); // (a penned chicken is taken from outside its gate)
  s.placed.onTap('pen', ({ node }) => go(coop.gate(node.entry), () => atPen(node.entry), node));
  const jobs = createJobs(scene, s, game, coop);
  s.placed.onTap('school', ({ node }) => go(coop.door(node.entry), () => !s.save.hands, node));
  // A chicken the Force lets go on the school (or before its door) goes in to learn the pen's gate (S321); on the barn, it is given
  // its job there (S324).
  const onBuilding = (kind, pt, thing) => (thing?.kind === kind ? thing.node.entry : placedOf(s.station).find(b => b.kind === kind
    && Math.abs(inFrame(b, pt.x, pt.z).x) < SHAPES[kind].w / 2 && Math.abs(inFrame(b, pt.x, pt.z).z) < SHAPES[kind].d / 2 + DOOR));
  const fieldsDrop = s.dropAt;
  s.dropAt = (pt, thing) => {
    const school = s.save.hands?.who && onBuilding('school', pt, thing), barn = s.save.hands?.who && onBuilding('barn', pt, thing);
    if (school) return { kind: 'school', move: () => coop.toSchool(school) };
    if (barn) return { kind: 'barn', move: () => jobs.take(barn) };
    return fieldsDrop(pt, thing);
  };
  return {
    coop,
    fields,
    jobs,
    update(dtMs) {
      coop.update(dtMs);
      fields.update(dtMs);
    },
  };
}
