// Farmyard life round the barn's buildings (S309-S325): shared by chicken planet and the big ship's chicken farm board.
// Sets up pens (coop.js), grain fields (fields.js), training/jobs (jobs.js) and the soldiers' patrol (patrol.js) as an add-on on a landing site.
import { createCoop } from './coop.js';
import { createFields } from './fields.js';
import { createJobs } from './jobs.js';
import { createPatrol } from './patrol.js';
import { placedOf } from '../../core/storage.js';
import { inFrame } from './placed.js';
import { SHAPES } from '../farm-buildings.js';

const DOOR = 60;

export function createFarmyard(scene, s, game) {
  const coop = createCoop(s, game);
  const go = (spot, then, node) => s.walker.goTo(spot, () => {
    if (!then()) return s.feel.shake(node);
    s.cargo.refresh();
    game.keep();
  });
  const fields = createFields(scene, s, game, coop);
  s.standFor = node => coop.standFor(node);
  s.placed.onTap('pen', ({ node }) => go(coop.gate(node.entry), () => true, node));
  const jobs = createJobs(scene, s, game, coop), patrol = s.patrol = createPatrol(s, game, coop);
  s.placed.onTap('school', ({ node }) => go(coop.door(node.entry), () => true, node));
  const onBuilding = (kind, pt, thing) => (thing?.kind === kind ? thing.node.entry : placedOf(s.station).find(b => b.kind === kind
    && Math.abs(inFrame(b, pt.x, pt.z).x) < SHAPES[kind].w / 2 && Math.abs(inFrame(b, pt.x, pt.z).z) < SHAPES[kind].d / 2 + DOOR));
  const fieldsDrop = s.dropAt, held = () => s.save.chickens.find(c => c.id === s.save.hands?.who);
  s.dropAt = (pt, thing) => {
    const school = s.save.hands?.who && onBuilding('school', pt, thing), barn = s.save.hands?.who && onBuilding('barn', pt, thing);
    if (school) return { kind: 'school', fits: () => !held().schooled, move: () => coop.toSchool(school) };
    if (barn) return { kind: 'barn', fits: () => jobs.wants(held()), move: () => jobs.take(barn) };
    return fieldsDrop?.(pt, thing) ?? null;
  };
  return {
    coop,
    fields,
    jobs,
    patrol,
    update(dtMs) {
      coop.update(dtMs);
      patrol.update(dtMs);
      jobs.update(dtMs);
      fields.update(dtMs);
    },
  };
}
