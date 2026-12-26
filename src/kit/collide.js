// Collision (S104): solid things stop
// the player, low things can be flown over (fly higher than they stand), tall ones and the room's edge
// never, and a gate is a solid that turns off while it is open. Plain logic shared by every mode (the walker asks
// blocked() before each step). A solid is a circle { x, z, r, h } or an upright box { x, z, w, d, h } (centre and
// size), with an optional open() that makes it passable while it returns true, and an optional y0: it only stops what is
// at or above that height (a railing round an upper floor). A surface (S125) is a floor above the ground: a pad, a flight
// of stairs, an upper deck. It is a box like a solid with a top (a number, or a function of x and z for a ramp); floorAt()
// is how high the floor is under a spot, for something y up: the highest top it can step onto. A surface also stops
// something too low to step onto it, unless it is `under` (an upper deck is walked beneath). A surface may have a step of its own,
// how much higher than their feet they can step onto it (rough ground at life size, S590).
// The ground under everything is at 0, unless a place has none (the big ship in orbit: ground, how far down he falls, S592); there
// where no floor is, everything is stopped: nothing walks, flies or drives off.

export const STEP = 18; // (how much higher than their feet they can step up)

// Try the door by the occupied seat first, then the same spot on the other side.
export function clearExit(blockers, origin, yaw, side, along) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const u of [side, -side]) {
    const x = origin.x + c * u + s * along, z = origin.z - s * u + c * along;
    if (!blockers.blocked(x, z)) return { x, z };
  }
  return null;
}

export function createBlockers(limits = null, { ground = 0 } = {}) {
  const solids = [], surfaces = [];
  let overlooked = null;
  const at = (value, x, z) => (typeof value === 'function' ? value(x, z) : value);
  const inside = (s, x, z) => s.contains?.(x, z) ?? (s.r === undefined
    ? Math.abs(x - s.x) < s.w / 2 && Math.abs(z - s.z) < s.d / 2
    : Math.hypot(x - s.x, z - s.z) < s.r);
  // How high the floor is at (x, z) for something y up in the air: the ground, or the top of the highest surface it can step onto.
  const floorAt = (x, z, y = 0) => {
    let g = ground;
    for (const s of surfaces) {
      if (s.open?.() || !inside(s, x, z)) continue;
      const t = at(s.top, x, z);
      if (t <= y + (s.step ?? STEP) && t > g) g = t;
    }
    return g;
  };
  // Is there no floor at all at (x, z), however far down? Only where a place has no ground (out in space): nobody steps there.
  const bottomless = (x, z) => ground < 0 && floorAt(x, z, Infinity) <= ground;
  return {
    add(solid) {
      solids.push(solid);
      return solid;
    },
    surface(s) {
      surfaces.push(s);
      return s;
    },
    floorAt, bottomless,
    // Lowest overhead underside above the player's head, when there is a roof to fly into.
    ceilingAt(x, z, y, height) {
      let ceiling = Infinity;
      for (const s of solids) {
        const bottom = at(s.ceiling, x, z);
        if (bottom !== undefined && y + height <= bottom && !s.open?.() && inside(s, x, z)) ceiling = Math.min(ceiling, bottom);
      }
      return ceiling;
    },
    // Is (x, z) blocked for something that is y up in the air? limits: {minX, maxX, minZ, maxZ}, the room's edge.
    // solidOnly leaves out the surfaces: whether the spot is inside a solid thing, not just too high to step onto.
    blocked(x, z, y = 0, solidOnly = false) {
      if (bottomless(x, z)) return true;
      if (limits && (x < limits.minX || x > limits.maxX || z < limits.minZ || z > limits.maxZ)) return true;
      if (!solidOnly && surfaces.some(s => !s.under && !s.open?.() && inside(s, x, z) && at(s.top, x, z) > y + (s.step ?? STEP))) return true;
      return solids.some(s => !s.open?.() && inside(s, x, z) && y < at(s.h, x, z) && y >= (at(s.y0, x, z) ?? -Infinity) && !overlooked?.(x, z, s));
    },
    // A solid f(x, z, solid) names stops nothing there, until overlook(null): things that are being moved together.
    overlook(f) { overlooked = f; },
    count: () => solids.length,
  };
}
