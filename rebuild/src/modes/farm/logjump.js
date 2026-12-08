// A log to jump on chicken planet (S333): one log lies across the middle of the strip cleared from the yard to the zombie area
// (land.js plan.strip), with a wooden ramp on its yard side. Drive the jeep (kit/site/jeep.js) up the ramp fast and it jumps the
// log: up, pulled down by gravity, landing on the grass past it (or on the log, if it was slow). Anywhere else the log stops it,
// as it stops him on foot (he can jet over it); the jeep can drive round its ends. logPlan(strip) is where the log and ramp are and
// groundAt(x, z) how high they are there (plain data: tests read it); drawLog(scene, root, strip) draws them; createJump(s) puts the
// log in the way and lifts the jeep up the ramp and over the log, each frame.
import { place } from '../../kit/paint.js';
import { TUNING } from './tuning.js';
import { TUNING as KIT } from '../../kit/site/tuning.js';

const ON = KIT.ground.layers.green; // (the log and ramp lie on the strip's grass, S373)

const { log: LOG, ramp: RAMP, jump: J, logLook: LOOK } = TUNING;

// The log (lying across, its middle at x, z) and its ramp. groundAt(x, z): how high they are there (0 off them).
export function logPlan(strip) {
  const log = { x: strip.left + LOG.along, z: (strip.back + strip.front) / 2, d: LOG.d, long: LOG.long };
  const groundAt = (x, z) => {
    const dx = x - log.x;
    if (Math.abs(dx) < log.d / 2 && Math.abs(z - log.z) < log.long / 2) return log.d; // (on top of the log)
    if (dx < 0 && -dx < log.d / 2 + RAMP.long && Math.abs(z - log.z) < RAMP.width / 2) {
      return Math.max(0, log.d * (1 - (-dx - log.d / 2) / RAMP.long)); // (up the ramp)
    }
    return 0;
  };
  return { log, groundAt };
}

export function drawLog(scene, root, strip) {
  const M = BABYLON.MeshBuilder, { log } = logPlan(strip), slope = Math.atan2(log.d, RAMP.long);
  const body = place(M.CreateCylinder('jump-log', { diameter: log.d, height: log.long, tessellation: 14 }, scene),
    root.material(LOOK.bark), root, log.x, ON + log.d / 2, log.z);
  body.rotation.x = Math.PI / 2; // (lying across)
  for (const end of [-1, 1]) {
    const ring = place(M.CreateCylinder('jump-log-end', { diameter: log.d * 0.88, height: 2, tessellation: 14 }, scene),
      root.material(LOOK.wood), root, log.x, ON + log.d / 2, log.z + end * (log.long / 2 + 1));
    ring.rotation.x = Math.PI / 2;
  }
  const ramp = place(M.CreateBox('jump-ramp', { width: Math.hypot(RAMP.long, log.d), height: 6, depth: RAMP.width }, scene),
    root.material(LOOK.ramp), root, log.x - log.d / 2 - RAMP.long / 2, ON + log.d / 2 - 3, log.z);
  ramp.rotation.z = slope; // (up towards the log)
}

// The log in the way, and the jeep riding the ramp: up its slope, off the top into the air, and down again.
export function createJump(s) {
  const plan = logPlan(s.plan.strip), { log } = plan, jeep = () => s.jeepKit?.jeep ?? null;
  const up = () => (jeep()?.position.y ?? 0) > 2; // (the jeep is up the ramp or in the air: the log lets it by)
  s.blockers.add({ x: log.x, z: log.z, w: log.d, d: log.long, h: log.d, open: up });
  const ride = { air: false, vy: 0, on: false, was: 0 };
  return {
    plan,
    ride,
    update(dtMs) {
      const node = jeep();
      if (!node) return;
      const p = node.position, sec = dtMs / 1000, ground = plan.groundAt(p.x, p.z), speed = s.jeepKit.drive?.speed ?? 0;
      if (!ride.on && !ground) return; // (off the ramp and log it leaves the jeep alone: the ship's own ramp lifts it)
      if (ride.air) {
        ride.vy -= J.gravity * sec;
        p.y = Math.max(ground, p.y + ride.vy * sec);
        if (p.y <= ground) Object.assign(ride, { air: false, vy: 0 }); // (landed)
      }
      else {
        const top = ground >= log.d - 0.01 && ride.was > 0 && ride.was < log.d - 0.01; // (just came up the ramp onto its top)
        if (top && speed >= J.min) Object.assign(ride, { air: true, vy: J.up * Math.min(1, speed / J.full) }); // (jump!)
        else if (ground < p.y - 1) Object.assign(ride, { air: true, vy: 0 }); // (off the edge of the log: it drops)
        else p.y = ground;
      }
      ride.on = ride.air || ground > 0;
      if (!ride.on) p.y = 0;
      ride.was = ground;
      const h = node.rotation.y, ahead = plan.groundAt(p.x + Math.sin(h) * 10, p.z + Math.cos(h) * 10);
      node.rotation.x = ride.air ? Math.max(-0.4, Math.min(0.4, -ride.vy / Math.max(speed, 100) * 0.5)) // (nose up flying up)
        : -Math.atan2(ahead - ground, 10); // (and up the ramp)
    },
  };
}
