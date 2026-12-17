// The view while the ship flies (on foot the site's own camera follows him, S592): sat in the captain's chair it swings round behind the
// big ship and looks at all of it, as on the bike and in the jeep (S543); while the small ship flies it keeps that one in the middle from
// behind (S580). A pinch brings it nearer or farther, easing there. It thinks in metres; its camera is in the site's units (toWorld).
// createView(scene, toWorld, k) gives { camera, look (alpha, beta, radius in metres), handle(gesture) (true when it was the view's),
// fit(size) (how far back to see a grid of that size whole, in metres), flying(on), follow(what), axes(), update(dtMs) };
// follow(() => place) keeps the small ship in the middle, follow(null) stops.
import { TUNING } from './tuning.js';

const within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createView(scene, toWorld = p => p, k = 1) {
  const V = TUNING.view, want = { alpha: V.chase.alpha, beta: V.chase.beta, radius: V.whole + 2 };
  const look = { ...want, target: { x: V.target[0], y: V.target[1], z: V.target[2] } };
  const camera = new BABYLON.ArcRotateCamera('orbit-view', V.alpha, V.beta, V.distance / k, new BABYLON.Vector3(0, 0, 0), scene);
  Object.assign(camera, { fov: V.fov, minZ: 0.5 / k, maxZ: V.sees / k });
  let following = null;
  const show = () => {
    const t = toWorld(look.target);
    Object.assign(camera, { alpha: look.alpha, beta: look.beta, radius: look.radius / k });
    camera.target.set(t.x, t.y, t.z);
  };
  show();
  return {
    camera, look,
    handle(gesture) {
      if (gesture.type !== 'pinch') return false;
      want.radius = within(want.radius / gesture.scale, V.near, V.far);
      return true;
    },
    // Far enough back to see a grid of this many squares, with the hand on its corner.
    fit({ across, deep }) {
      const more = Math.max(0, across - V.fits.across) * V.fits.wide + Math.max(0, deep - V.fits.deep) * V.fits.long;
      return within(V.whole + more, V.near, V.far);
    },
    // Flying, it looks at the whole ship from behind and far enough back.
    flying(on) {
      if (on && !following) Object.assign(want, V.chase, { radius: Math.max(want.radius, V.whole + 2) });
    },
    axes() {
      const fx = -Math.cos(camera.alpha), fz = -Math.sin(camera.alpha);
      return { forward: { x: fx, z: fz }, right: { x: fz, z: -fx } };
    },
    follow(what) {
      following = what;
      Object.assign(want, V.chase, { radius: what ? TUNING.shuttle.chase : V.whole + 2 });
    },
    update(dtMs) {
      const ease = Math.min(1, V.ease * dtMs);
      for (const way of ['alpha', 'beta', 'radius']) look[way] += (want[way] - look[way]) * ease;
      const p = following?.();
      Object.assign(look.target, p ? { x: p.x, y: p.y, z: p.z } : { x: V.target[0], y: V.target[1], z: V.target[2] });
      show();
    },
  };
}
