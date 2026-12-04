// His backpack (S236): a long press on him opens RULES.backpackRings white rings round him, which go where he goes, each holding one of
// his tools or nothing. A tap on a ring puts the tool in his hands into it, or takes its tool into his empty hands; a double tap on
// the shovel turns its tip to the next colour (S243); a long press on a ring's tool lifts it with the Force (lift.js), to set it down
// on the ground or in the trailer (S238), or to paint and lay fences with it (S246, S248). Another long press on him
// shuts it. The backpack is the save's (core/tools.js), so it goes with him everywhere. createBackpack(scene, s, game) gives it.
import { modelRoot } from '../paint.js';
import { makePad } from '../pad.js';
import { makeTool } from '../tools.js';
import { backpackOf, intoBackpack, outOfBackpack } from '../../core/tools.js';
import { nextTip, shovelTip } from '../../core/ground.js';
import { TUNING } from './tuning.js';

const B = TUNING.backpack;

export function createBackpack(scene, s, game) {
  const { save, station } = s;
  let rings = [];
  const close = () => { rings.forEach(r => r.dispose()); rings = []; };
  // Each ring's tool, drawn again whenever what it holds changes.
  const sync = () => rings.forEach((ring, i) => {
    const id = backpackOf(save)[i], tip = shovelTip(save);
    if (ring.tool?.item === id && (id !== 'shovel' || ring.tool.tip === tip)) return;
    ring.tool?.dispose();
    ring.tool = id ? Object.assign(makeTool(scene, id, { tip }), { parent: ring, kind: null }) : null;
    ring.tool?.scaling.setAll(B.model);
    ring.occupied = !!id;
  });
  const follow = () => rings.forEach((ring, i) => {
    const a = ((i + 0.5) / rings.length) * Math.PI * 2, p = s.player.position; // (none hidden right behind him)
    ring.position.set(p.x + Math.sin(a) * B.r, 0, p.z + Math.cos(a) * B.r);
  });
  function open() {
    rings = backpackOf(save).map((_, i) => {
      const ring = modelRoot('backpack-ring', scene);
      makePad(scene, ring, B.pad);
      Object.assign(ring, { kind: 'backpack-ring', ring: i });
      return ring;
    });
    follow();
    sync();
  }
  const moved = ok => {
    if (!ok) return false;
    sync();
    s.cargo.refresh();
    game.keep();
    return true;
  };
  return {
    get open() { return rings.length > 0; },
    nodes: () => rings,
    toggle() {
      if (rings.length) close();
      else open();
      s.feel.shake(s.player);
      return true;
    },
    // A tap on ring node: the tool in his hands goes in, or its tool comes out into his empty hands.
    tap(node) {
      const ok = save.hands ? intoBackpack(save, station, node.ring) : outOfBackpack(save, node.ring, station);
      if (!moved(ok)) s.feel.shake(node);
      return ok;
    },
    // A double tap on the shovel's ring: its tip turns to the next colour (S243). Anything else is a tap.
    doubleTap(node) {
      if (backpackOf(save)[node.ring] !== 'shovel') return this.tap(node);
      nextTip(save);
      return moved(true);
    },
    refresh: sync,
    update() {
      follow();
      sync();
    },
  };
}
