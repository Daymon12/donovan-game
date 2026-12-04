// Chicken planet's farmyard (S309-S325): the life round the barn's buildings, set up on the landing site once it stands. The pens make
// chickens (coop.js); a tap on a pen with a chicken in his arms walks him to its gate and the chicken goes in (S316), with empty arms
// he walks to the gate. createFarmyard(s, game) gives { coop, update(dtMs) } (an add-on: the site runs it each frame).
import { createCoop } from './coop.js';

export function createFarmyard(s, game) {
  const coop = createCoop(s, game);
  // He walks to spot, then does then(): done (saved, redrawn), or refused (the thing shakes).
  const go = (spot, then, node) => s.walker.goTo(spot, () => {
    if (!then()) return s.feel.shake(node);
    s.cargo.refresh();
    game.keep();
  });
  s.placed.onTap('pen', ({ node }) => go(coop.gate(node.entry), () => !s.save.hands?.who || coop.putIn(node.entry), node));
  return {
    coop,
    update(dtMs) {
      coop.update(dtMs);
    },
  };
}
