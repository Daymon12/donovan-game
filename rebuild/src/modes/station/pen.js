// The pen's chickens (S6): one hen for each chicken the station's pen holds, wandering inside the fence and resting
// now and then. A chicken new to the pen (coming home, or put down by the player) starts where it is and walks in by
// itself. sync(ids, from) makes the hens match the save: missing ones appear at from and walk home, gone ones go.
import { makeHen } from '../../kit/hen.js';
import { createWalker } from '../../kit/walker.js';
import { TUNING } from './tuning.js';
import { createLayout } from './layout.js';
import { escapePoint, inPen } from './solids.js';

// A spot inside the fence, away from the rails, wherever the pen stands and however it is turned (layout.js, S122).
// rand: a number from 0 to 1 (Math.random in play, fixed in tests).
export function spotInPen(rand = Math.random, layout = createLayout()) {
  const { width, depth } = TUNING.pen, m = 40;
  return layout.local('pen', [-width / 2 + m + rand() * (width - 2 * m), -depth / 2 + m + rand() * (depth - 2 * m)]);
}

export function createPen(scene, chickens, { rand = Math.random, layout = createLayout() } = {}) {
  const hens = new Map();
  const tuning = { speed: TUNING.hen.speed, reach: TUNING.hen.reach, jetLift: 0, jetHeight: 0 };
  const rest = hen => { hen.rest = TUNING.hen.restMs * (0.5 + rand()); hen.pace.speed = tuning.speed; hen.scared = false; };
  const wander = hen => hen.walker.goTo(spotInPen(rand, layout), () => rest(hen));
  const add = (who, from) => {
    const node = makeHen(scene, chickens.find(c => c.id === who));
    node.who = who;
    node.position.set(from.x, 0, from.z);
    const pace = { ...tuning }, hen = { node, pace, walker: createWalker(node, { tuning: pace }), rest: 0 };
    hens.set(who, hen);
    wander(hen);
  };
  return {
    scare(who, from) {
      const hen = hens.get(who);
      if (!hen) return false;
      const safe = p => [-16, 16].every(d => inPen({ x: p.x + d, z: p.z + d }, layout));
      const goal = escapePoint(hen.node.position, from, TUNING.follow.shy, safe) ?? spotInPen(rand, layout);
      hen.scared = true;
      hen.pace.speed = TUNING.follow.run;
      hen.walker.goTo(goal, () => rest(hen));
      return true;
    },
    sync(ids, from = spotInPen(rand, layout)) {
      for (const [who, hen] of hens) if (!ids.includes(who)) { hen.node.dispose(); hens.delete(who); }
      for (const who of ids) if (!hens.has(who)) add(who, from);
    },
    update(dtMs) {
      for (const hen of hens.values()) {
        const moving = hen.walker.walking;
        if (moving) hen.walker.update(dtMs);
        else if ((hen.rest -= dtMs) <= 0) wander(hen);
        hen.node.animateHen(dtMs, moving, hen.scared);
      }
    },
    nodes: () => [...hens.values()].map(h => h.node),
  };
}
