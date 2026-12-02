// Feedback without words (pillar P1): a slot held down wiggles, saying "tap me again and this goes" (S79, guardrail
// G25: hold a slot to wiggle it, tap the wiggling slot to throw it away), and a thing that refuses a move gives a short
// shake (the ship is full, the square is taken, the pen has no room). find(target) returns the node to wiggle now.
import { TUNING } from './tuning.js';

export function createFeel() {
  let wiggle = null, wiggled = null, t = 0;
  const shakes = new Map();
  return {
    // target: { where: 'ship' | 'spot', i } to start wiggling it, or null to stop.
    wiggle(target) {
      wiggle = target;
      if (!target && wiggled) wiggled.rotation.z = 0;
    },
    get wiggling() {
      return wiggle;
    },
    shake(node) {
      if (node) shakes.set(node, shakes.get(node)?.ms ? { ...shakes.get(node), ms: 0 } : { ms: 0, base: node.rotation.y });
    },
    shaking: node => shakes.has(node),
    update(dtMs, find) {
      t += dtMs;
      const node = wiggle && find(wiggle);
      if (wiggled && wiggled !== node) wiggled.rotation.z = 0;
      wiggled = node || null;
      if (node) node.rotation.z = Math.sin((t / TUNING.feel.wiggleMs) * Math.PI * 2) * TUNING.feel.wiggle;
      for (const [n, s] of shakes) {
        s.ms += dtMs;
        const left = 1 - s.ms / TUNING.feel.shakeMs;
        n.rotation.y = s.base + (left > 0 ? Math.sin(s.ms / 25) * TUNING.feel.shake * left : 0);
        if (left <= 0) shakes.delete(n);
      }
    },
  };
}
