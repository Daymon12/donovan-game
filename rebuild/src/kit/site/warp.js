// Dropping out of light speed (S214): the ship shoots in from far behind, stretched long by its speed, through streaks of light
// that rush past the view round where it stops, and brakes to a stop at `to`; the streaks shrink to nothing as it slows. createWarp(scene, ship, to) starts it
// ({ x, y, z }, the ship facing the way it already faces) and gives { update(dtMs), done }; when it is done the streaks are gone and
// the ship is at `to`, its own size again. Numbers are in tuning.js (warp).
import { modelRoot, place, glow } from '../paint.js';
import { TUNING } from './tuning.js';

const brake = t => 1 - (1 - t) ** 4; // (fast at first, then slowing right down to a stop)
const spread = i => { const v = Math.sin(i * 91.3 + 7.1) * 43758.5; return v - Math.floor(v); }; // (the same scatter every time)

export function createWarp(scene, ship, to) {
  const W = TUNING.warp, yaw = ship.rotation.y, ahead = { x: Math.sin(yaw), z: Math.cos(yaw) }, side = { x: ahead.z, z: -ahead.x };
  const root = modelRoot('warp', scene), M = BABYLON.MeshBuilder;
  const streaks = Array.from({ length: W.streaks }, (_, i) => {
    const mesh = place(M.CreateBox('streak', { width: W.thick, height: W.thick, depth: 1 }, scene), glow(scene, W.colors[i % W.colors.length]), root);
    mesh.isPickable = false;
    const turn = spread(i) * Math.PI * 2, r = W.inner + spread(i + 50) * (W.outer - W.inner);
    return { mesh, across: Math.cos(turn) * r, up: Math.sin(turn) * r * 0.6, along: spread(i + 100), speed: 0.7 + spread(i + 150) * 0.6 };
  });
  let t = 0;
  const api = {
    to,
    done: false,
    update(dtMs) {
      if (api.done) return;
      t = Math.min(1, t + dtMs / W.ms);
      const k = brake(t), back = W.far * (1 - k), fast = (1 - k) ** 1.5;
      ship.position.set(to.x - ahead.x * back, to.y, to.z - ahead.z * back);
      ship.scaling.set(1 - 0.25 * fast, 1 - 0.25 * fast, 1 + W.stretch * fast); // (long and thin while it goes fast)
      for (const s of streaks) {
        s.along = (s.along + (dtMs / 1000) * W.rush * s.speed * fast) % 1; // (rushing past, back along the way it came)
        const length = W.length * fast * s.speed, d = W.ahead - s.along * W.behind;
        const x = to.x + ahead.x * d + side.x * s.across, z = to.z + ahead.z * d + side.z * s.across; // (round where it stops: in view)
        s.mesh.position.set(x, to.y + s.up, z);
        s.mesh.rotation.y = yaw;
        s.mesh.scaling.z = Math.max(0.01, length);
        s.mesh.setEnabled(length > 2);
      }
      if (t < 1) return;
      ship.position.set(to.x, to.y, to.z);
      ship.scaling.set(1, 1, 1);
      root.dispose();
      api.done = true;
    },
  };
  api.update(0);
  return api;
}
