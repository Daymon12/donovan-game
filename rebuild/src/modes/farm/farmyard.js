// Chicken planet's farmyard (S309-S325): the life round the barn's buildings, set up on the landing site once it stands. The pens make
// chickens (coop.js); a tap on a pen with a chicken in his arms walks him to its gate and the chicken goes in (S316), with empty arms
// he walks to the gate; a chicken carried to the school learns the gate there (S321); the fields grow hay (fields.js).
// createFarmyard(scene, s, game) gives { coop, fields, update(dtMs) } (an add-on: the site runs it each frame).
import { createCoop } from './coop.js';
import { createFields } from './fields.js';
import { createJobs } from './jobs.js';
import { fillTrough } from '../../core/crops.js';
import { TUNING } from './tuning.js';

export function createFarmyard(scene, s, game) {
  const coop = createCoop(s, game);
  // He walks to spot, then does then(): done (saved, redrawn), or refused (the thing shakes).
  const go = (spot, then, node) => s.walker.goTo(spot, () => {
    if (!then()) return s.feel.shake(node);
    s.cargo.refresh();
    game.keep();
  });
  const fields = createFields(scene, s, game, coop);
  // With a chicken he puts it in; with a hay bundle he fills its trough (S314); with nothing he just walks there.
  const atPen = pen => {
    if (s.save.hands?.who) return coop.putIn(pen);
    if (s.save.hands?.item === 'hay') return fillTrough(s.save, s.station, pen, TUNING.life.sips) && !coop.show(pen);
    return !s.save.hands;
  };
  s.standFor = node => coop.standFor(node); // (a penned chicken is taken from outside its gate)
  s.placed.onTap('pen', ({ node }) => go(coop.gate(node.entry), () => atPen(node.entry), node));
  // A chicken carried to the school goes in to learn the pen's gate (S321).
  // A schooled chicken carried to the barn is given its job there (S324); with no chicken the barn opens its spots.
  const jobs = createJobs(scene, s, game, coop);
  s.placed.onTap('barn', ({ node }) => !!s.save.hands?.who && (go(coop.door(node.entry), () => jobs.offer(node.entry), node), true));
  s.placed.onTap('school', ({ node }) => go(coop.door(node.entry), () => (s.save.hands?.who ? coop.toSchool(node.entry) : !s.save.hands), node));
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
