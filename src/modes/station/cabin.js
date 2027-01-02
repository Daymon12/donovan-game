// The cabin's own camera: when he walks in, by either side door or from the tower, the view cuts to one high at the back of the room that looks
// forward over him to the controls and the windows, and when he is out again it cuts back. It changes only once he is well in or well out, so it
// does not flip while he stands in a doorway. It stays where it is and turns only as far as keeps him in the picture, in the corners behind it.
// The walking stick goes the ways this view shows; a push keeps the ways it began with till it is let go. He sits down at the controls and
// flies from there (cockpit.js).
// createCabin(scene, s (the station's parts), K) gives { camera, on, axes(push, now) (the stick's ways), update(dtMs) }.
import { TUNING } from './tuning.js';

const C = TUNING.cabin;
const beyond = (v, most) => Math.sign(v) * Math.max(0, Math.abs(v) - most); // (how much of an angle is past that)
const among = (v, [from, to], more = 0) => v > from - more && v < to + more;

export function createCabin(scene, s, K) {
  const own = s.follow.camera, { x, y, z } = s.floors.toUnits(C.eye), at = s.floors.toUnits(C.at), d = [x - at.x, y - at.y, z - at.z];
  const r = Math.hypot(...d), ahead = { alpha: Math.atan2(d[2], d[0]), beta: Math.acos(d[1] / r) };
  const camera = new BABYLON.ArcRotateCamera('cabin-view', ahead.alpha, ahead.beta, r, new BABYLON.Vector3(at.x, at.y, at.z), scene);
  // (toward him, as the camera's angles, from where it hangs; k: how much of the way this frame)
  const turn = k => {
    const p = s.player.position, to = [x - p.x, y - p.y - 1 / K, z - p.z], flat = Math.hypot(to[0], to[2]);
    const side = Math.atan2(to[2], to[0]) - ahead.alpha, aside = beyond(Math.atan2(Math.sin(side), Math.cos(side)), C.aside);
    const down = Math.max(0, ahead.beta - Math.atan2(flat, to[1]) - C.under);
    camera.alpha += (ahead.alpha + aside - camera.alpha) * k;
    camera.beta += (Math.max(0.2, ahead.beta - down) - camera.beta) * k;
    const flatly = r * Math.sin(camera.beta);
    camera.target.set(x - Math.cos(camera.alpha) * flatly, y - r * Math.cos(camera.beta), z - Math.sin(camera.alpha) * flatly);
  };
  Object.assign(camera, { fov: C.fov, minZ: C.near / K, maxZ: TUNING.view.sees / K });
  let on = false, held = null, changed = false, asked = false;
  const inside = () => {
    const p = s.player.position, more = on ? C.more : 0;
    return s.level === 'upper' && !s.walker.lofty && !s.site.seated && !s.rides.driving
      && among(p.x * K, C.x, more) && among(p.z * K, C.z, more);
  };
  return {
    camera,
    get on() { return on; },
    axes(push, now) {
      asked = true;
      if (!held || !(changed || on)) held = now;
      return held;
    },
    update(dtMs) {
      if (!asked) [held, changed] = [null, false];
      asked = false;
      const want = inside();
      if (want !== on) {
        [on, changed] = [want, true];
        if (on) turn(1);
      }
      if (on) turn(1 - Math.exp(-dtMs / C.turnMs));
      if (on && scene.activeCamera === own) scene.activeCamera = camera;
      if (!on && !s.site.seated && scene.activeCamera === camera) scene.activeCamera = own;
    },
  };
}
