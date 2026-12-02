// Walking (tap-to-go, S81): moves a node over the ground toward a point at a steady speed, turning to face where it
// goes, swinging a person's arms and legs, and calling arrive() on getting there. Running into things is a distance
// check (touches), so "carry a crate into the ship" works the same everywhere. The jetpack lifts while it is on (and the player
// flies toward the goal; kit/controls/actions.js addJetpack says when).
import { swing, dangle } from './person.js';

export const TUNING = Object.freeze({ speed: 0.22, reach: 6, jetLift: 0.12, jetHeight: 90, fall: 0.2 });

export function createWalker(node, { tuning = TUNING } = {}) {
  let goal = null, walked = 0, jet = false, clock = 0;
  const walker = {
    node,
    // Walk to {x, z}; arrive() runs once on getting there (or never, if a new goal replaces it).
    goTo(point, arrive = null) {
      goal = { x: point.x, z: point.z, arrive };
    },
    stop() {
      goal = null;
    },
    get walking() {
      return !!goal;
    },
    get jetting() {
      return jet;
    },
    jetpack(on) {
      jet = on;
      if (node.flame) node.flame.setEnabled(on);
    },
    update(dtMs) {
      const p = node.position;
      p.y = jet ? Math.min(tuning.jetHeight, p.y + tuning.jetLift * dtMs) : Math.max(0, p.y - tuning.fall * dtMs);
      clock += dtMs;
      const pose = d => node.legs && (p.y > 0 ? dangle(node, clock) : swing(node, d)); // (in the air: dangle and kick, S100)
      if (!goal) return pose(0);
      const dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz), step = tuning.speed * dtMs;
      node.rotation.y = Math.atan2(dx, dz);
      if (d <= Math.max(step, tuning.reach)) {
        p.x = goal.x;
        p.z = goal.z;
        const { arrive } = goal;
        goal = null;
        pose(0);
        if (arrive) arrive();
        return undefined;
      }
      p.x += (dx / d) * step;
      p.z += (dz / d) * step;
      walked += step;
      return pose(walked);
    },
  };
  return walker;
}

// Run-into: true when two nodes stand within reach of each other on the ground.
export const touches = (a, b, reach) => Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) <= reach;
