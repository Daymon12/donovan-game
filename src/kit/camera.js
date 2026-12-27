// The follow camera: one camera every place uses, looking down at an angle and gliding after what it follows (the
// player), with the distance and angle each place picks from its tuning. update(dtMs) moves it a little each frame.
// setZoom(level) sets how near it is, between closest (near enough to see the player's face, S258) and farthest: only the controller
// settings and a vehicle's zoom button do, never a pinch or the mouse wheel. The view starts at distance. The same in every place.
import { createGlide } from './camera-glide.js';

export const TUNING = Object.freeze({ distance: 900, closest: 250, farthest: 1500, beta: 0.95, alpha: -Math.PI / 2, follow: 0.006, ease: 0.012 });
const TILT_MS = 320;
// height(): how high to look, for following something up into the air (a ship flying, S176); 0, the floor, unless given. It never
// zooms by itself, but to keep things in view (frame, back).
// follows(): how closely it keeps up with him (its share of the way each ms).
// yaw(): which way it is to turn: an angle, or { alpha, rate, cap, soft (how softly it comes to a speed), left (how far to go, for one way
// round rather than the shortest) }.
// other: another view it glides over to and back as one motion (camera-glide.js), or null.
// frame(): a point to keep in view with him, or null (what the Force holds, S475): zoomed in, the view pulls back far enough to show
// it, and comes back in when it is gone; the zoom kept is not changed.
export const FRAME = 2.3, STEPS = 60;
export function makeFollowCamera(scene, target,
  { tuning = TUNING, height = () => 0, tilt = () => tuning.beta, yaw = null, ahead = null, frame = () => null,
    follows = () => tuning.follow, other = null } = {}) {
  const look = new BABYLON.Vector3(target.position.x, 0, target.position.z);
  const camera = new BABYLON.ArcRotateCamera('camera', tuning.alpha, tuning.beta, tuning.distance, look, scene);
  camera.minZ = 1;
  camera.maxZ = 10000;
  let farthest = tuning.farthest ?? TUNING.farthest;
  const ease = tuning.ease ?? TUNING.ease;
  let want = tuning.distance;
  let tiltFrom = camera.beta, tiltTo = camera.beta, tiltElapsed = TILT_MS;
  let turning = 0; // (how fast it is turning now, a ms)
  let wide = null; // (a while farther back: back())
  let kept = null, store = null; // (the zoom kept for each way he goes, S471: which one now, and where they are kept)
  const near = () => tuning.closest ?? tuning.distance, glide = other && createGlide(camera, other);
  return {
    camera,
    // By a share: above 1 nearer, below 1 farther.
    zoom(scale) {
      want = Math.min(farthest, Math.max(near(), want / scale));
      if (kept && store) store[kept] = want;
    },
    // Sets the zoom level (0 = farthest, 1 = closest). Pass { ease: true } to glide smoothly between snap stops.
    setZoom(level, { ease: smooth = false } = {}) {
      const n = near(), cl = Math.max(0, Math.min(1, level));
      want = farthest - cl * (farthest - n);
      if (kept && store) store[kept] = want;
      if (smooth) return;
      const f = frame(), reach = f ? Math.hypot(f.x - target.position.x, f.z - target.position.z) * FRAME : 0;
      camera.radius = Math.min(farthest, Math.max(want, reach));
    },
    // The zoom kept for each way he goes (S471): group names the one now (on foot, a vehicle, the ship), into is where they are
    // kept ({ foot, vehicle, ship }, in the save), start the distance a group starts at before it was ever zoomed.
    use(group, into, start = want) {
      if (group === kept && into === store) return;
      if (kept && store) store[kept] = want;
      const first = kept === null; // (the first group keeps the view as it is: one set before the first frame is not lost)
      kept = group; store = into;
      want = Math.min(farthest, Math.max(near(), store[group] ?? (first ? want : start)));
    },
    get group() {
      return kept;
    },
    // Goes this far back to show something, until he has gone a few steps; how near it is kept at is not changed.
    back(far) {
      wide = { far, x: target.position.x, z: target.position.z };
    },
    // How far back it may be (more while flying a ship, S174); closer than the view is now, it eases in to it.
    reach(far) {
      farthest = far;
      want = Math.min(want, farthest);
    },
    get distance() {
      return want;
    },
    // How far in the view is (S465): 0 at the farthest, 1 at the closest.
    get inness() {
      const near = tuning.closest ?? tuning.distance;
      return farthest > near ? (farthest - camera.radius) / (farthest - near) : 1;
    },
    update(dtMs) {
      glide?.before();
      const f = frame(), reach = f ? Math.hypot(f.x - target.position.x, f.z - target.position.z) * FRAME : 0;
      if (wide && Math.hypot(target.position.x - wide.x, target.position.z - wide.z) > STEPS) wide = null;
      const goal = Math.min(farthest, Math.max(want, reach, wide?.far ?? 0)); // (zoom extents: him and what he holds, S475)
      camera.radius += (goal - camera.radius) * Math.min(1, Math.min(ease, 0.0055) * dtMs);
      const nextTilt = tilt();
      if (nextTilt !== tiltTo) {
        tiltFrom = camera.beta;
        tiltTo = nextTilt;
        tiltElapsed = 0;
      }
      if (tiltElapsed < TILT_MS) {
        tiltElapsed = Math.min(TILT_MS, tiltElapsed + dtMs);
        const t = tiltElapsed / TILT_MS;
        camera.beta = tiltFrom + (tiltTo - tiltFrom) * t * t * (3 - 2 * t);
      }
      if (yaw) {
        const y = yaw(), wantA = typeof y === 'number' ? y : y.alpha, rate = typeof y === 'number' ? 0.004 : y.rate;
        const da = Math.atan2(Math.sin(wantA - camera.alpha), Math.cos(wantA - camera.alpha));
        const maxStep = (typeof y === 'number' ? 0.006 : y.cap ?? 0.0018) * dtMs;
        const step = Math.max(-maxStep, Math.min(maxStep, (y.left ?? da) * Math.min(1, rate * dtMs)));
        // (soft: it comes to that speed softly, from the one it has)
        turning = y.soft ? turning + (step / dtMs - turning) * Math.min(1, y.soft * dtMs) : step / dtMs;
        camera.alpha += turning * dtMs;
      }
      const k = Math.min(1, follows() * dtMs), off = ahead?.() ?? { x: 0, z: 0 };
      camera.target.x += (target.position.x + off.x - camera.target.x) * k;
      camera.target.z += (target.position.z + off.z - camera.target.z) * k;
      camera.target.y += (height() - camera.target.y) * k;
      glide?.after(dtMs);
    },
  };
}
