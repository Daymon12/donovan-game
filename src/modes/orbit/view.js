// Looking at the ship from where it always looks from, as in the station: a pinch brings it nearer or farther, easing there (a drag
// walks him, S543). Flying, it swings round behind the ship, as on the bike and in the jeep. From near by
// it follows the player; from farther it looks at the whole ship.
// createView(scene, whom) (whom(): where the player is) gives { camera, handle(gesture) (true when the gesture was the view's), fit(size),
// flying(on), follow(what), axes(), update(dtMs) }; axes(): the ground's ways for the screen's up and right, from where it looks
// from; follow(() => place) keeps the small ship in the middle from behind (S580), follow(null) stops.
import { TUNING } from './tuning.js';

const within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createView(scene, whom) {
  const V = TUNING.view, want = { alpha: V.alpha, beta: V.beta, radius: V.distance };
  const camera = new BABYLON.ArcRotateCamera('orbit-view', V.alpha, V.beta, V.distance, new BABYLON.Vector3(...V.target), scene);
  Object.assign(camera, { fov: V.fov, minZ: 0.5, maxZ: 2000 });
  let flying = false, following = null;
  return {
    camera,
    handle(gesture) {
      if (gesture.type === 'pinch') {
        want.radius = within(want.radius / gesture.scale, V.near, V.far);
        return true;
      }
      return false; // (a drag is his, as in the station: S543)
    },
    // Far enough back to see a grid of this many squares, with the hand on its corner; never nearer than it is.
    fit({ across, deep }) {
      const more = Math.max(0, across - V.fits.across) * V.fits.wide + Math.max(0, deep - V.fits.deep) * V.fits.long;
      want.radius = within(Math.max(want.radius, V.whole + more), V.near, V.far);
    },
    // Flying, it looks at the whole ship from behind and far enough back; on foot, at him from near by again, from where it was.
    flying(on) {
      if (on === flying) return;
      flying = on;
      want.radius = on ? Math.max(want.radius, V.whole + 2) : V.distance;
      Object.assign(want, on ? V.chase : { alpha: V.alpha, beta: V.beta });
    },
    axes() {
      const fx = -Math.cos(camera.alpha), fz = -Math.sin(camera.alpha);
      return { forward: { x: fx, z: fz }, right: { x: fz, z: -fx } };
    },
    follow(what) {
      following = what;
      if (what) Object.assign(want, V.chase, { radius: TUNING.shuttle.chase });
      else Object.assign(want, { alpha: V.alpha, beta: V.beta, radius: V.distance });
    },
    update(dtMs) {
      const k = Math.min(1, V.ease * dtMs);
      if (following) {
        for (const way of ['alpha', 'beta', 'radius']) camera[way] += (want[way] - camera[way]) * k;
        const p = following();
        camera.target.set(p.x, p.y, p.z);
        return;
      }
      for (const way of ['alpha', 'beta', 'radius']) camera[way] += (want[way] - camera[way]) * k;
      const him = flying ? null : whom?.(), inness = within((V.whole - camera.radius) / (V.whole - V.distance), 0, 1);
      const to = him && [him.x, him.y + V.chest, him.z];
      const [x, y, z] = V.target.map((from, i) => from + ((to?.[i] ?? from) - from) * inness);
      camera.target.set(x, y, z);
    },
  };
}
