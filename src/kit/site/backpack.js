// His backpack (S236): a tap on him with empty hands (S364) opens RULES.backpackRings white rings round him, which go where he goes,
// each holding a capsule (his person slots, S479) or nothing. A tap on a ring shakes it; a long press lifts its capsule with the Force
// (lift.js), to set it down on the ground. Another tap on him shuts it, and it shuts while he drives or flies (S257). The backpack is
// the save's (core/backpack.js), so it goes with him everywhere. createBackpack(scene, s, game) gives it.
import { modelRoot } from '../paint.js';
import { makePad } from '../pad.js';
import { makeCargoItem } from '../crate.js';
import { backpackOf } from '../../core/backpack.js';
import { TUNING } from './tuning.js';
import { ridden } from './ridden.js';

const B = TUNING.backpack;

export function createBackpack(scene, s, game) {
  const { save } = game;
  let rings = [];
  const close = () => { rings.forEach(r => r.dispose()); rings = []; };
  // Each ring's capsule, drawn again whenever what it holds changes.
  const sync = () => rings.forEach((ring, i) => {
    const held = backpackOf(save)[i];
    if (ring.holding === held) return;
    ring.capsule?.dispose();
    ring.capsule = held ? Object.assign(makeCargoItem(scene, held.item, held), { parent: ring, kind: null }) : null;
    ring.capsule?.scaling.setAll(B.model);
    ring.holding = held;
    ring.occupied = !!held;
  });
  const follow = () => rings.forEach((ring, i) => {
    const a = ((i + 0.5) / rings.length) * Math.PI * 2, p = s.player.position; // (none hidden right behind him)
    ring.position.set(p.x + Math.sin(a) * B.r, p.y, p.z + Math.cos(a) * B.r); // (round his feet, whatever floor he is on)
  });
  function open() {
    close();
    rings = backpackOf(save).map((_, i) => {
      const ring = modelRoot('backpack-ring', scene);
      makePad(scene, ring, B.pad);
      return Object.assign(ring, { kind: 'backpack-ring', ring: i });
    });
    follow();
    sync();
  }
  return {
    get open() { return rings.length > 0; },
    nodes: () => rings,
    toggle() {
      if (rings.length) close();
      else open();
      s.feel.shake(s.player);
      return true;
    },
    tap: node => s.feel.shake(node),
    refresh: sync,
    update() {
      if (rings.length && (s.jeepKit?.driving || ridden(s) || s.aboard)) close();
      follow();
      sync();
    },
  };
}
