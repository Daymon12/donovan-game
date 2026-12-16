// Chicken planet's valley (S372): how far the land reaches round the forest, yard and zombie area. The cliffs, trail and meadow
// you see are the map made in Blender (S397, kit/site/terrain-ground.js); valleyPlan(forest) still says where the forest, meadow
// and the land's limits are, from the forest's edges (plain data: the zombies keep to the forest, tests read it).
import { TUNING } from './tuning.js';

const V = TUNING.valley, H = V.high, W = V.trail, C = V.cliff;
const box = (left, right, front, back) => ({ left, right, front, back });

// The valley round the forest's edges { minX, maxX, minZ, maxZ }: { limits, forest, meadow, cliffs, trail, summit }.
export function valleyPlan(forest) {
  const vL = forest.minX - W, vR = forest.maxX, vB = forest.maxZ + W, vF = forest.minZ - V.meadow;
  const limits = { minX: vL - C, maxX: vR + C, minZ: vF, maxZ: vB + C };
  const cliffs = [
    { side: 'left', ...box(vL - C, vL, vF, vB + C) },
    { side: 'back', ...box(vL - C, vR + C, vB, vB + C) },
    { side: 'right', ...box(vR, vR + C, vF, vB + C) },
  ];
  const summit = box(V.summit.x - V.summit.w / 2, V.summit.x + V.summit.w / 2, vB + 40, vB + C - 40);
  const start = { x: vL + W / 2, z: forest.minZ - V.startIn }, turn = vB - W;
  const corner = { x: vL + W / 2, z: vB - W / 2 }, end = { x: summit.left, z: vB - W / 2 };
  const long = (turn - start.z) + (summit.left - vL); // (how far the trail climbs, along its middle)
  const along = (x, z) => (z < turn ? z - start.z : (turn - start.z) + (x - vL));
  const trail = {
    start, corner, end, long,
    left: box(vL, vL + W, start.z, vB), back: box(vL, summit.right, turn, vB), // (along the left cliff, then the back one)
    contains: (x, z) => [trail.left, trail.back].some(b => x >= b.left && x <= b.right && z >= b.front && z <= b.back),
    top: (x, z) => Math.min(H, Math.max(0, H * along(x, z) / long)),
    points(step) { // (along its middle, from its foot to the summit)
      const out = [];
      for (let z = start.z; z < corner.z; z += step) out.push({ x: start.x, z });
      for (let x = corner.x; x <= end.x; x += step) out.push({ x, z: corner.z });
      return [...out, end];
    },
  };
  return { limits, forest, meadow: box(vL + W, vR, vF, forest.minZ), cliffs, trail, summit };
}

