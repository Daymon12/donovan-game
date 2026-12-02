// The follow camera: one camera every place uses, looking down at an angle and gliding after what it follows (the
// player), with the distance and angle each place picks from its tuning. update(dtMs) moves it a little each frame.

export const TUNING = Object.freeze({ distance: 900, beta: 0.95, alpha: -Math.PI / 2, follow: 0.006 });

export function makeFollowCamera(scene, target, { tuning = TUNING } = {}) {
  const look = new BABYLON.Vector3(target.position.x, 0, target.position.z);
  const camera = new BABYLON.ArcRotateCamera('camera', tuning.alpha, tuning.beta, tuning.distance, look, scene);
  camera.minZ = 1;
  camera.maxZ = 10000;
  return {
    camera,
    update(dtMs) {
      const k = Math.min(1, tuning.follow * dtMs);
      camera.target.x += (target.position.x - camera.target.x) * k;
      camera.target.z += (target.position.z - camera.target.z) * k;
    },
  };
}
