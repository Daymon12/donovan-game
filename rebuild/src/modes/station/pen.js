// The pen's chickens (S6): one hen for each chicken the station's pen holds, wandering inside the fence and resting
// now and then. A chicken new to the pen (coming home, or put down by the player) starts where it is and walks in by
// itself. sync(ids, from) makes the hens match the save: missing ones appear at from and walk home, gone ones go.
import { makeHen } from '../../kit/hen.js';
import { createWalker } from '../../kit/walker.js';
import { TUNING } from './tuning.js';

// A spot inside the fence, away from the rails. rand: a number from 0 to 1 (Math.random in play, fixed in tests).
export function spotInPen(rand = Math.random) {
  const { x, z, width, depth } = TUNING.pen, m = 40;
  return { x: x - width / 2 + m + rand() * (width - 2 * m), z: z - depth / 2 + m + rand() * (depth - 2 * m) };
}

export function createPen(scene, chickens, { rand = Math.random } = {}) {
  const hens = new Map();
  const tuning = { speed: TUNING.hen.speed, reach: TUNING.hen.reach, jetLift: 0, jetHeight: 0, fall: 1 };
  const wander = hen => hen.walker.goTo(spotInPen(rand), () => { hen.rest = TUNING.hen.restMs * (0.5 + rand()); });
  const add = (who, from) => {
    const node = makeHen(scene, { color: chickens.find(c => c.id === who)?.color ?? 0 });
    node.who = who;
    node.position.set(from.x, 0, from.z);
    const hen = { node, walker: createWalker(node, { tuning }), rest: 0 };
    hens.set(who, hen);
    wander(hen);
  };
  return {
    sync(ids, from = spotInPen(rand)) {
      for (const [who, hen] of hens) if (!ids.includes(who)) { hen.node.dispose(); hens.delete(who); }
      for (const who of ids) if (!hens.has(who)) add(who, from);
    },
    update(dtMs) {
      for (const hen of hens.values()) {
        if (hen.walker.walking) hen.walker.update(dtMs);
        else if ((hen.rest -= dtMs) <= 0) wander(hen);
      }
    },
    nodes: () => [...hens.values()].map(h => h.node),
  };
}
