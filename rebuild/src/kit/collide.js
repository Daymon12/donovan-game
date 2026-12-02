// Collision (S104), ported from the old farm's walkable / canStep / fenceBlocks (src/chickenfarm.js): solid things stop
// the player, low things can be flown over (old OVER_FENCE: fly higher than they stand), tall ones and the room's edge
// never, and a gate is a solid that turns off while it is open. Plain logic shared by every mode (the walker asks
// blocked() before each step). A solid is a circle { x, z, r, h } or an upright box { x, z, w, d, h } (centre and
// size), with an optional open() that makes it passable while it returns true.

export function createBlockers(limits = null) {
  const solids = [];
  const inside = (s, x, z) => (s.r === undefined
    ? Math.abs(x - s.x) < s.w / 2 && Math.abs(z - s.z) < s.d / 2
    : Math.hypot(x - s.x, z - s.z) < s.r);
  return {
    add(solid) {
      solids.push(solid);
      return solid;
    },
    // Is (x, z) blocked for something that is y up in the air? limits: {minX, maxX, minZ, maxZ}, the room's edge.
    blocked(x, z, y = 0) {
      if (limits && (x < limits.minX || x > limits.maxX || z < limits.minZ || z > limits.maxZ)) return true;
      return solids.some(s => y < s.h && !s.open?.() && inside(s, x, z));
    },
    count: () => solids.length,
  };
}
