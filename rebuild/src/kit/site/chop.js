// Chopping trees on a landing site (S222): a place with trees gives its site trees: { at(point): the standing tree there or null,
// fell(tree) }. Tap a tree and he walks up to it and chops it down with his axe, when he has it in his hands or backpack (S237;
// without it he shakes): the axe comes into his hand and he swings it (S241), and after a moment the tree falls, its 2 logs lie on
// the ground between it and him, and its square is grass. The planet keeps it (core/storage.js). Logs are loose pieces he carries one
// at a time (a tap picks one up) or moves with the Force.
import { chopTree } from '../../core/storage.js';
import { hasTool } from '../../core/tools.js';
import { makeTool, useTool } from '../tools.js';
import { TUNING } from './tuning.js';

const C = TUNING.chop;

export function addChopping({ scene, s, game, walker, on, trees }) {
  let chopping = null;
  const busy = () => s.jeepKit.driving || s.tractor.driving || s.aboard;
  if (trees) on('tree', {
    tap: ({ point }) => {
      const tree = point && trees.at(point);
      if (!tree || busy()) return;
      const held = game.save.hands; // (no axe, or his hands full of something else: he shakes)
      if (!hasTool(game.save, 'axe') || (held && held.item !== 'axe')) return s.feel.shake(s.player);
      const p = s.player.position, d = Math.hypot(p.x - tree.x, p.z - tree.z) || 1;
      const way = { x: (p.x - tree.x) / d, z: (p.z - tree.z) / d };
      const stand = { x: tree.x + way.x * C.reach, z: tree.z + way.z * C.reach };
      walker.goTo(stand, () => start(tree, way));
    },
  });
  // The axe in his right hand while he chops (the one he carries is drawn in front of him already).
  function start(tree, way) {
    s.player.rotation.y = Math.atan2(-way.x, -way.z);
    const axe = game.save.hands ? null : makeTool(scene, 'axe');
    if (axe) Object.assign(axe, { parent: s.player.arms[1] }).position.set(0, -15, 0);
    if (axe) axe.rotation.x = Math.PI / 2;
    chopping = { tree, way, ms: C.ms, axe, t: 0 };
  }
  const stop = () => {
    chopping.axe?.dispose();
    s.player.using = null;
    chopping = null;
  };
  function fall({ tree, way }) {
    const mid = { x: tree.x + way.x * C.reach * 0.5, z: tree.z + way.z * C.reach * 0.5 }, side = C.logGap / 2;
    const spots = [1, -1].map(k => ({ x: mid.x - way.z * side * k, z: mid.z + way.x * side * k }));
    if (!chopTree(game.save, s.station, tree.key, spots)) return;
    trees.fell(tree);
    s.cargo.refresh();
    game.sound?.drum?.(true, 0.3);
    game.keep();
  }
  return {
    get chopping() { return !!chopping; },
    update(dtMs) {
      if (!chopping) return;
      chopping.ms -= dtMs;
      chopping.t += dtMs;
      s.player.using = useTool(chopping.t);
      s.player.arms[1].rotation.x = s.player.using;
      if (chopping.ms <= 0) {
        fall(chopping);
        stop();
      }
    },
  };
}
