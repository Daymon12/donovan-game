// The void: the empty place the rebuild opens into until the space station exists (R6). A dark floor under soft
// light, seen from above at an angle, so the foundation can be seen working on the iPad: the stage fits, the
// engine draws, and the place can be entered and left.

const FLOOR = 1400;

export default {
  make() {
    let camera = null;
    return {
      enter({ scene }) {
        camera = new BABYLON.ArcRotateCamera('camera', -Math.PI / 2, 0.9, 1600, BABYLON.Vector3.Zero(), scene);
        camera.minZ = 1;
        camera.maxZ = 8000;
        const sky = new BABYLON.HemisphericLight('sky', new BABYLON.Vector3(0.2, 1, 0.3), scene);
        sky.intensity = 0.9;
        const floor = BABYLON.MeshBuilder.CreateGround('floor', { width: FLOOR, height: FLOOR }, scene);
        const mat = new BABYLON.StandardMaterial('floor', scene);
        mat.diffuseColor = BABYLON.Color3.FromHexString('#2a2f5a');
        floor.material = mat;
      },
      // A slow turn, so a still picture and a frozen game look different.
      update(dtMs) {
        if (camera) camera.alpha += dtMs * 0.00005;
      },
      exit() {
        camera = null;
      },
    };
  },
};
