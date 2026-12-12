// The follow camera: one camera every place uses, looking down at an angle and gliding after what it follows (the
// player), with the distance and angle each place picks from its tuning. update(dtMs) moves it a little each frame.
// zoom(scale) takes a pinch (S113): fingers apart zooms in and together zooms out, between closest (near enough to see the
// player's face, S258) and farthest, easing there; the view starts at distance. The same in every place.

export const TUNING = Object.freeze({ distance: 900, closest: 250, farthest: 1500, beta: 0.95, alpha: -Math.PI / 2, follow: 0.006, ease: 0.012 });
const TILT_MS = 320;
// The smart zoom (S425), when a place gives a mood: how much farther than the pinched distance the view sits while he walks,
// runs, jets (fly), drives or flies the ship; keep: how far it pulls back for each unit a kept thing (what the Force holds) is from him;
// settleMs: how long he must stand still before it eases back in; ease: how gently it moves (a share a millisecond).
export const AUTO = Object.freeze({ walk: 1.25, run: 1.6, fly: 1.9, drive: 1.9, ship: 4, keep: 1.5, settleMs: 800, ease: 0.0015 });

// Where the smart zoom wants the view: the pinched distance stretched for what he is doing, far enough back to keep each
// kept point in view with him, and never past the closest or farthest.
function autoDistance(base, state, keep, from, closest, farthest) {
  const stretched = base * (AUTO[state] ?? 1);
  const framed = Math.max(0, ...keep.map(p => Math.hypot(p.x - from.x, p.z - from.z) * AUTO.keep));
  return Math.min(farthest, Math.max(closest, stretched, framed));
}

// height(): how high to look, for following something up into the air (a ship flying, S176); 0, the floor, unless given.
// mood(): optional, the smart zoom's input each frame: { state: 'still', 'walk', 'run', 'fly', 'drive' or 'ship', keep: [{ x, z }] },
// or null for the plain pinch view. Then the pinch sets the standing distance, which every state stretches.
export function makeFollowCamera(scene, target, { tuning = TUNING, height = () => 0, tilt = () => tuning.beta, mood = () => null } = {}) {
  const look = new BABYLON.Vector3(target.position.x, 0, target.position.z);
  const camera = new BABYLON.ArcRotateCamera('camera', tuning.alpha, tuning.beta, tuning.distance, look, scene);
  camera.minZ = 1;
  camera.maxZ = 10000;
  let farthest = tuning.farthest ?? TUNING.farthest;
  const ease = tuning.ease ?? TUNING.ease;
  let want = tuning.distance;
  let tiltFrom = camera.beta, tiltTo = camera.beta, tiltElapsed = TILT_MS;
  let shown = 'still', stillMs = 0, pinchMs = Infinity; // (the state the zoom follows, how long he has stood, since the last pinch)
  return {
    camera,
    // Fingers apart (scale above 1) zoom in; together, out.
    zoom(scale) {
      want = Math.min(farthest, Math.max(tuning.closest ?? tuning.distance, want / scale));
      pinchMs = 0;
    },
    // How far a pinch may pull back (more while flying a ship, S174); closer than the view is now, it eases in to it.
    reach(far) {
      farthest = far;
      want = Math.min(want, farthest);
    },
    get distance() {
      return want;
    },
    update(dtMs) {
      const m = mood();
      if (m) { // (a pause shorter than settleMs keeps the wider view, so it does not bob)
        stillMs = m.state === 'still' ? stillMs + dtMs : 0;
        if (m.state !== 'still' || stillMs >= AUTO.settleMs) shown = m.state;
        pinchMs += dtMs;
      }
      const goal = m ? autoDistance(want, shown, m.keep ?? [], target.position, tuning.closest ?? 0, farthest) : want;
      const rate = m && pinchMs > 300 ? AUTO.ease : ease; // (a pinch answers at once; the smart zoom drifts)
      camera.radius += (goal - camera.radius) * Math.min(1, rate * dtMs);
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
      const k = Math.min(1, tuning.follow * dtMs);
      camera.target.x += (target.position.x - camera.target.x) * k;
      camera.target.z += (target.position.z - camera.target.z) * k;
      camera.target.y += (height() - camera.target.y) * k;
    },
  };
}
