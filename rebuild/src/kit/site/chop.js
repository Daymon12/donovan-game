// Chopping trees on a landing site (S222): a place with trees gives its site trees: { at(point): the standing tree there or null,
// fell(tree) }. Tap a tree and he walks up to it and chops it down with his axe (he always has it, S221): after a moment it falls,
// its 2 logs lie on the ground between it and him, and its square is grass. The planet keeps it (core/storage.js). Logs are loose
// pieces he carries one at a time (a tap picks one up) or moves with the Force.
import { chopTree } from '../../core/storage.js';
import { TUNING } from './tuning.js';

const C = TUNING.chop;

export function addChopping({ s, game, walker, on, trees }) {
  let chopping = null;
  const busy = () => s.jeepKit.driving || s.tractor.driving || s.aboard;
  if (trees) on('tree', {
    tap: ({ point }) => {
      const tree = point && trees.at(point);
      if (!tree || busy()) return;
      if (game.save.hands) return s.feel.shake(s.player); // (his hands are full: no room for the axe)
      const p = s.player.position, d = Math.hypot(p.x - tree.x, p.z - tree.z) || 1;
      const way = { x: (p.x - tree.x) / d, z: (p.z - tree.z) / d };
      const stand = { x: tree.x + way.x * C.reach, z: tree.z + way.z * C.reach };
      walker.goTo(stand, () => { chopping = { tree, way, ms: C.ms }; });
    },
  });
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
      if (chopping.ms <= 0) {
        fall(chopping);
        chopping = null;
      }
    },
  };
}
