// Another view than the site's own, gone over to and back from in one smooth motion: the whole ship from behind (cockpit.js), the small ship
// from behind, its roof's screen from above (small-ship.js), and a big screen (zoom.js). createView(scene, s (the station's parts), K, V) gives
// { camera, t (how far over it is, 0 to 1), update(dtMs, on (or how far it is to go, 0 to 1)) }. V: { alpha, beta, back, ms, at() (what it looks at),
// from() (the camera it starts from, if it is the one that is on, else the site's) }, in metres.
import { TUNING } from './tuning.js';

const smooth = t => t * t * (3 - 2 * t);

export function createView(scene, s, K, V) {
  const own = s.follow.camera, camera = new BABYLON.ArcRotateCamera('station-view', V.alpha, V.beta, V.back / K, new BABYLON.Vector3(0, 0, 0), scene);
  Object.assign(camera, { fov: TUNING.view.fov, minZ: 0.5 / K, maxZ: TUNING.view.sees / K });
  let t = 0, first = own;
  return { camera, get t() { return t; }, update(dtMs, on) {
    if (!on && t <= 0) return;
    if (!on) first = own;
    else if (t <= 0) first = [V.from?.()].find(one => one && one === scene.activeCamera) ?? own;
    if (![own, camera, first].includes(scene.activeCamera)) { t = 0; return; } // (another view has taken over)
    const want = Number(on), step = dtMs / V.ms;
    t += Math.max(-step, Math.min(step, want - t));
    const k = smooth(t), mix = (a, b) => a + (b - a) * k, turn = Math.atan2(Math.sin(V.alpha - first.alpha), Math.cos(V.alpha - first.alpha));
    const at = s.floors.toUnits(V.at());
    Object.assign(camera, { alpha: first.alpha + turn * k, beta: mix(first.beta, V.beta), radius: mix(first.radius, V.back / K),
      fov: mix(first.fov, TUNING.view.fov) });
    camera.target.set(mix(first.target.x, at.x), mix(first.target.y, at.y), mix(first.target.z, at.z));
    scene.activeCamera = t > 0 ? camera : own;
  } };
}
