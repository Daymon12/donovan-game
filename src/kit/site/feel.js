// Feedback without words (pillar P1): a thing that refuses a move gives a short shake (the ship is full, the square is
// taken, the pen has no room, a chicken cannot be thrown away). Hold-to-wiggle is gone: the force lifts things now (S111).
import { TUNING } from './tuning.js';

export function createFeel() {
  let t = 0;
  const shakes = new Map();
  return {
    shake(node) {
      if (node) shakes.set(node, shakes.get(node)?.ms ? { ...shakes.get(node), ms: 0 } : { ms: 0, base: node.rotation.y });
    },
    shaking: node => shakes.has(node),
    update(dtMs) {
      t += dtMs;
      for (const [n, s] of shakes) {
        s.ms += dtMs;
        const left = 1 - s.ms / TUNING.feel.shakeMs;
        n.rotation.y = s.base + (left > 0 ? Math.sin(s.ms / 25) * TUNING.feel.shake * left : 0);
        if (left <= 0) shakes.delete(n);
      }
    },
  };
}
