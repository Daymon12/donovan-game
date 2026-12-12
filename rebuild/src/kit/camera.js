// The follow camera: one camera every place uses, looking down at an angle and gliding after what it follows (the
// player), with the distance and angle each place picks from its tuning. update(dtMs) moves it a little each frame.
// zoom(scale) takes a pinch (S113): fingers apart zooms in and together zooms out, between closest (near enough to see the
// player's face, S258) and farthest, easing there; the view starts at distance. The same in every place.

export const TUNING = Object.freeze({ distance: 900, closest: 250, farthest: 1500, beta: 0.95, alpha: -Math.PI / 2, follow: 0.006, ease: 0.012 });
const TILT_MS = 320;
// The smart zoom (S425, S428): keep: how far it pulls back for each unit a kept thing (what the Force holds) is from him;
// settleMs: how long a slower pace must last before it eases back in; ease: how gently it moves (a share a millisecond), unless the
// mood gives its own (the zoom speed set behind the controls door, S429); bias: how far a pinch may nudge the range either way.
export const AUTO = Object.freeze({ keep: 1.5, settleMs: 800, ease: 0.0015, bias: [0.2, 5] });

// Where the smart zoom wants the view: between the closest and the farthest by how fast he goes, nudged by the pinch, far enough
// back to keep each kept point in view with him, and never past the camera's own closest or farthest.
function autoDistance(m, amount, bias, from, closest, farthest) {
  const paced = (m.near + (m.far - m.near) * amount) * bias;
  const framed = Math.max(0, ...(m.keep ?? []).map(p => Math.hypot(p.x - from.x, p.z - from.z) * AUTO.keep));
  return Math.min(farthest, Math.max(closest, paced, framed));
}

// height(): how high to look, for following something up into the air (a ship flying, S176); 0, the floor, unless given.
// mood(): optional, the smart zoom's input each frame: { near, far: the distances standing still and at full speed, amount: how fast
// he goes, 0 to 1, ease?: how quickly it moves, keep: [{ x, z }] }, or null for the plain pinch view. A pinch then nudges the range.
export function makeFollowCamera(scene, target, { tuning = TUNING, height = () => 0, tilt = () => tuning.beta, mood = () => null } = {}) {
  const look = new BABYLON.Vector3(target.position.x, 0, target.position.z);
  const camera = new BABYLON.ArcRotateCamera('camera', tuning.alpha, tuning.beta, tuning.distance, look, scene);
  camera.minZ = 1;
  camera.maxZ = 10000;
  let farthest = tuning.farthest ?? TUNING.farthest;
  const ease = tuning.ease ?? TUNING.ease;
  let want = tuning.distance;
  let tiltFrom = camera.beta, tiltTo = camera.beta, tiltElapsed = TILT_MS;
  let shown = 0, slowerMs = 0, pinchMs = Infinity, bias = 1; // (the pace the zoom follows, how long he has gone slower, the pinch)
  return {
    camera,
    // Fingers apart (scale above 1) zoom in; together, out.
    zoom(scale) {
      want = Math.min(farthest, Math.max(tuning.closest ?? tuning.distance, want / scale));
      bias = Math.min(AUTO.bias[1], Math.max(AUTO.bias[0], bias / scale));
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
      if (m) { // (a slower pace lasting less than settleMs keeps the wider view, so it does not bob)
        slowerMs = m.amount < shown ? slowerMs + dtMs : 0;
        if (m.amount >= shown || slowerMs >= AUTO.settleMs) shown = m.amount;
        pinchMs += dtMs;
      }
      const goal = m ? autoDistance(m, shown, bias, target.position, tuning.closest ?? 0, farthest) : want;
      const rate = m && pinchMs > 300 ? m.ease ?? AUTO.ease : ease; // (a pinch answers at once; the smart zoom drifts)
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
