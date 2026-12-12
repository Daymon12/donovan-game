// Chicken planet's woods as a wall (S337, S338). He cannot walk in between the trees: a square of the woods with a standing tree
// is solid all over (a rock's square up to the rock's height, so he can still jet over it), and a bare square in the woods is
// solid too unless a chopped tree or broken rock leads to it, through other bare squares. So chopping is the only way further in.
// Branches overhanging a square are solid too. Ground vehicles keep a little way off the standing trees (vehicleRoom).
import { TUNING } from './tuning.js';

const T = TUNING, S = T.tile;
export const CANOPY = 0.31; // (how far a pine's lowest branches spread from its trunk, for each 1 of its size: land.js draws them so)
const NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const up = list => (list ?? []).filter(thing => !thing.down); // (the standing trees, or rocks, of a square)

function touchesTree(plan, x, z, reach, touches) {
  const { wood } = plan.woods, span = reach + plan.widest;
  const a = plan.grid.square(x - span, z + span), b = plan.grid.square(x + span, z - span);
  for (let i = a.i; i <= b.i; i++) {
    for (let j = a.j; j <= b.j; j++) {
      if (up(wood.get(`${i},${j}`)).some(tree => touches(tree.x - x, tree.z - z, CANOPY * tree.size))) return true;
    }
  }
  return false;
}

// The woods' solids for a land plan (land.js landPlan: the trees and rocks of each square by its key, bare squares, its grid).
export function woodsSolids(plan) {
  const { wood, stone, bare } = plan.woods, key = (i, j) => `${i},${j}`;
  const cleared = k => (wood.get(k) ?? []).some(t => t.down) || (stone.get(k) ?? []).some(r => r.down);
  // A bare square opens when a chopped or broken square touches it or the bare squares joined to it.
  const reached = (i, j) => {
    const seen = new Set([key(i, j)]), todo = [[i, j]];
    while (todo.length && seen.size < 50) {
      const [a, b] = todo.pop();
      for (const [di, dj] of NEXT) {
        const k = key(a + di, b + dj);
        if (cleared(k)) return true;
        if (!bare.has(k) || seen.has(k)) continue;
        seen.add(k);
        todo.push([a + di, b + dj]);
      }
    }
    return false;
  };
  const wooded = (x, z) => {
    const { i, j } = plan.grid.square(x, z), k = key(i, j);
    return up(wood.get(k)).length > 0 || (bare.has(k) && !reached(i, j))
      || touchesTree(plan, x, z, 0, (dx, dz, r) => dx * dx + dz * dz < r * r);
  };
  const trees = { x: 0, z: 0, r: 1, h: T.trees.tall, contains: wooded };
  const rocks = plan.rocks.map(rock => {
    const { i, j } = plan.grid.square(rock.x, rock.z), at = plan.grid.middle(i, j);
    return { x: at.x, z: at.z, w: S, d: S, h: 14 * rock.size, open: () => rock.down };
  });
  return [trees, ...rocks];
}

// Whether a vehicle at x, z facing heading has room there among the trees: box { half, front, rear } is its body seen from above
// (half its width; how far it reaches ahead of and behind x, z). No standing tree's branches come within keepOff of it.
export function vehicleRoom(plan) {
  return (x, z, heading, box) => {
    const keep = T.trees.keepOff, reach = Math.hypot(Math.max(box.front, box.rear), box.half) + keep;
    const c = Math.cos(heading), t = Math.sin(heading);
    return !touchesTree(plan, x, z, reach, (dx, dz, r) => {
      const u = c * dx - t * dz, v = t * dx + c * dz;
      const ou = Math.max(Math.abs(u) - box.half, 0), ov = Math.max(v - box.front, -box.rear - v, 0);
      return Math.hypot(ou, ov) < r + keep;
    });
  };
}
