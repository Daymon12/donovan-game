// How the player gets going, stops and turns (kit/walker.js uses it when its tuning has these numbers; a hen has none and just goes):
// his speed builds and dies away over a moment, and he swings round instead of snapping, so his animations can keep up with him.

// The player's own walker numbers. speed: his full run, as fast as his run clip can step without his legs going silly; jetSpeed: the
// jetpack times that. aim: how much of it he keeps going sideways or backward while he aims, on smaller steps. upMs, downMs: from
// standing to full speed, and back; turn: the fastest he swings round (radians a ms).
export const GAIT = Object.freeze({ speed: 0.22, reach: 6, jetLift: 0.12, jetHeight: 180, touch: 70, climbSpeed: 0.1, climbFast: 1.6,
  jetSpeed: 2, aim: 0.75, upMs: 280, downMs: 170, turn: 0.012 });

const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// From one way of facing toward another, the short way round, no faster than rate.
export function turnToward(from, to, dtMs, rate) {
  const by = wrap(to - from), most = rate * dtMs;
  return Math.abs(by) <= most ? to : from + Math.sign(by) * most;
}

// Aiming turns him (the laser, the Force, his rifle, the building ball, or strafe/aimer mode), so the way he walks does not.
export const aiming = person => !!(person.pointing || person.gunAiming || person.throwing || person.strafeMode);

// How much of his speed he keeps going one way while he faces another: all of it ahead, aim of it sideways and backward.
export const sideways = rel => 1 - (1 - GAIT.aim) * Math.min(1, (1 - Math.cos(rel)) * 3.4);

// The push that carries him: his speed over the ground as { x, z }, easing toward what is asked of it.
export function createPush({ upMs = GAIT.upMs, downMs = GAIT.downMs, speed: full = GAIT.speed } = {}) {
  let x = 0, z = 0;
  return {
    get speed() { return Math.hypot(x, z); },
    toward(dx, dz, speed, dtMs) {
      const gx = dx * speed - x, gz = dz * speed - z, gap = Math.hypot(gx, gz);
      const slowing = speed < Math.hypot(x, z) - 1e-9 || dx * x + dz * z < 0; // (stopping, or going back the other way)
      const most = Math.max(full, speed) * dtMs / (slowing ? downMs : upMs), k = gap <= most ? 1 : most / gap;
      x += gx * k; z += gz * k;
      return { x, z };
    },
    // Turned by a wall: the same speed, the way he is pushing.
    was(vx, vz) { x = vx; z = vz; },
    stop() { x = 0; z = 0; },
  };
}
