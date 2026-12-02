// Walking (tap-to-go, S81): moves a node over the ground toward a point at a steady speed, turning to face where it
// goes, swinging a person's arms and legs, and calling arrive() on getting there. Running into things is a distance
// check (touches), so "carry a crate into the ship" works the same everywhere. The jetpack lifts while it is on (and
// the player flies toward the goal; kit/controls/actions.js addJetpack says when). It burns fuel (S101): flying for
// fuelMs empties it and they drop; on the ground it fills again in refillMs. The flame shrinks as the fuel runs low.
import { swing, dangle } from './person.js';

export const TUNING = Object.freeze({ speed: 0.22, reach: 6, jetLift: 0.12, jetHeight: 90, fall: 0.2, fuelMs: 3500, refillMs: 2500 });

export function createWalker(node, { tuning = TUNING } = {}) {
  let goal = null, walked = 0, jet = false, clock = 0, fuel = 1;
  const fuelMs = tuning.fuelMs ?? TUNING.fuelMs, refillMs = tuning.refillMs ?? TUNING.refillMs;
  const light = on => {
    jet = on;
    if (node.flame) node.flame.setEnabled(on);
  };
  // Burn fuel in the air, fill up on the ground; empty puts the flame out.
  const burn = dtMs => {
    if (jet) fuel = Math.max(0, fuel - dtMs / fuelMs);
    else if (node.position.y === 0) fuel = Math.min(1, fuel + dtMs / refillMs);
    if (jet && fuel === 0) light(false);
    if (jet && node.flame) node.flame.scaling.x = node.flame.scaling.z = 0.4 + 0.6 * fuel;
  };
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
    // Fuel left, 0 to 1.
    get fuel() {
      return fuel;
    },
    // On only with fuel in the tank.
    jetpack(on) {
      light(on && fuel > 0);
    },
    update(dtMs) {
      const p = node.position;
      burn(dtMs);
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
