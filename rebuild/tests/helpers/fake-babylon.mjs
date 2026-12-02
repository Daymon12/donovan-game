// A stand-in for Babylon.js in node tests: just enough engine, scene, camera, light, mesh and material for the
// rebuild's code to build places and throw them away, with counters so tests can see nothing was left behind.
// install() puts it on globalThis.BABYLON and returns the live counters.

const live = { engines: 0, scenes: 0, meshes: 0, renders: 0 };

class Vector3 {
  constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); }
  static Zero() { return new Vector3(); }
}
class Color3 {
  static FromHexString(hex) { return { hex }; }
}
class Color4 {
  static FromHexString(hex) { return { hex }; }
}

class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.loop = null;
    this.delta = 16;
    live.engines++;
  }
  setHardwareScalingLevel(level) { this.scaling = level; }
  getDeltaTime() { return this.delta; }
  runRenderLoop(fn) { this.loop = fn; }
  stopRenderLoop() { this.loop = null; }
  resize() { this.resized = (this.resized || 0) + 1; }
  // Test helper: run n frames of the render loop.
  tick(n = 1) { for (let i = 0; i < n && this.loop; i++) this.loop(); }
}

class Scene {
  constructor(engine) {
    Object.assign(this, { engine, meshes: [], lights: [], cameras: [], isDisposed: false });
    live.scenes++;
  }
  render() { live.renders++; }
  dispose() {
    if (this.isDisposed) return;
    this.isDisposed = true;
    live.scenes--;
    live.meshes -= this.meshes.length;
    this.meshes = [];
    this.lights = [];
    this.cameras = [];
  }
}

// Fills in a node (camera, light, mesh) and adds that same object to the scene's list.
const node = (self, list, name, scene, extra = {}) => {
  Object.assign(self, { name, scene, rotation: new Vector3(), position: new Vector3(), ...extra });
  scene[list].push(self);
  return self;
};
class ArcRotateCamera {
  constructor(name, alpha, beta, radius, target, scene) { node(this, 'cameras', name, scene, { alpha, beta, radius }); }
}
class HemisphericLight {
  constructor(name, dir, scene) { node(this, 'lights', name, scene); }
}
class StandardMaterial {
  constructor(name) { this.name = name; }
}
const MeshBuilder = {
  CreateGround(name, opts, scene) { live.meshes++; return node({}, 'meshes', name, scene, opts); },
  CreateBox(name, opts, scene) { live.meshes++; return node({}, 'meshes', name, scene, opts); },
};

export function install() {
  globalThis.BABYLON = { Engine, Scene, Vector3, Color3, Color4, ArcRotateCamera, HemisphericLight, StandardMaterial, MeshBuilder };
  return live;
}
