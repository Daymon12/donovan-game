// Scenes: the one owner of making a Babylon scene. Every place gets a fresh scene when you enter it and the whole
// scene is thrown away when you leave, so nothing a place made can be left behind (the old game shared one scene,
// which is where "Back froze after the Log Road" came from).

const SPACE = '#0f1230ff';

export function makeScene(engine, { clear = SPACE } = {}) {
  const scene = new BABYLON.Scene(engine);
  scene.clearColor = BABYLON.Color4.FromHexString(clear);
  return scene;
}

// Disposes the scene and reports what was still in it (for the place manager's leak check).
export function endScene(scene) {
  const left = { meshes: scene.meshes.length, lights: scene.lights.length, cameras: scene.cameras.length };
  scene.dispose();
  return left;
}
