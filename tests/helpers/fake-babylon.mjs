// A stand-in for Babylon.js in node tests: engine, scene, nodes with parents (disposing one disposes its children),
// meshes, materials, cameras, lights and picking, with live counters so tests can see nothing was left behind.
// install() puts it on globalThis.BABYLON and returns the live counters.

const live = { engines: 0, scenes: 0, meshes: 0, materials: 0, renders: 0 };

class Vector3 {
  constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); }
  set(x, y, z) { Object.assign(this, { x, y, z }); return this; }
  setAll(v) { return this.set(v, v, v); }
  static Zero() { return new Vector3(); }
}
class Quaternion {
  constructor(x = 0, y = 0, z = 0, w = 1) { Object.assign(this, { x, y, z, w }); }
}
class Color3 {
  constructor(r = 0, g = 0, b = 0) { Object.assign(this, { r, g, b, hex: '#000000' }); }
  static FromHexString(hex) { return Object.assign(new Color3(), { hex }); }
  scale(k) { return Object.assign(new Color3(), { hex: this.hex, k }); }
  toHexString() { return this.hex; }
}
class Color4 {
  static FromHexString(hex) { return { hex }; }
}
class Observable {
  constructor() { this.fns = []; }
  add(fn) { this.fns.push(fn); return fn; }
  notify(x) { this.fns.forEach(fn => fn(x)); }
}

class Engine {
  constructor(canvas) { Object.assign(this, { canvas, loop: null, delta: 16 }); live.engines++; }
  setHardwareScalingLevel(level) { this.scaling = level; }
  getDeltaTime() { return this.delta; }
  runRenderLoop(fn) { this.loop = fn; }
  stopRenderLoop() { this.loop = null; }
  resize() { this.resized = (this.resized || 0) + 1; }
  tick(n = 1) { for (let i = 0; i < n && this.loop; i++) this.loop(); }
}

class Scene {
  constructor(engine) {
    Object.assign(this, { engine, nodes: [], meshes: [], lights: [], cameras: [], materials: [], isDisposed: false, pickResult: null });
    live.scenes++;
  }
  render() { live.renders++; }
  // Tests set scene.pickResult = { hit, pickedMesh, pickedPoint } to say what is under the finger.
  pick(x, y, predicate) { // (like Babylon: a predicate leaves out the meshes it refuses, so it hits what lies under them, if any)
    const hit = this.pickResult;
    if (!predicate || !hit?.pickedMesh || predicate(hit.pickedMesh)) return hit;
    const under = this.meshes.find(m => predicate(m));
    return under ? { ...hit, pickedMesh: under } : { hit: false };
  }
  dispose() {
    if (this.isDisposed) return;
    for (const n of [...this.nodes]) if (!n.parent) n.dispose();
    for (const m of [...this.materials]) m.dispose();
    this.isDisposed = true;
    live.scenes--;
  }
}

class Node {
  constructor(name, scene, list = null) {
    Object.assign(this, { name, scene, list, parent: null, enabled: true, disposed: false, onDisposeObservable: new Observable() });
    Object.assign(this, { position: new Vector3(), rotation: new Vector3(), scaling: new Vector3(1, 1, 1) });
    scene.nodes.push(this);
    if (list) scene[list].push(this);
  }
  setEnabled(v) { this.enabled = v; }
  isEnabled() { return this.enabled; }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const child of this.scene.nodes.filter(n => n.parent === this)) child.dispose();
    this.scene.nodes = this.scene.nodes.filter(n => n !== this);
    if (this.list) this.scene[this.list] = this.scene[this.list].filter(n => n !== this);
    if (this.list === 'meshes') live.meshes--;
    this.onDisposeObservable.notify(this);
  }
}
class TransformNode extends Node {
  constructor(name, scene) { super(name, scene); }
}
class Mesh extends Node {
  constructor(name, opts, scene = opts) { super(name, scene, 'meshes'); this.opts = opts; this.instances = []; live.meshes++; }
  thinInstanceAdd(m) { this.instances.push(...[].concat(m)); }
  thinInstanceSetMatrixAt(i, m) { this.instances[i] = m; }
}
// Only what the shapes need: a matrix records how it was made.
class Matrix {
  constructor(parts) { this.parts = parts; }
  static Scaling(x, y, z) { return new Matrix([['scale', x, y, z]]); }
  static RotationY(a) { return new Matrix([['turn', a]]); }
  static Translation(x, y, z) { return new Matrix([['move', x, y, z]]); }
  multiply(m) { return new Matrix([...this.parts, ...m.parts]); }
}
class VertexData {
  static ComputeNormals() {}
  applyToMesh(mesh) { mesh.vertexData = this; }
}
class ArcRotateCamera extends Node {
  constructor(name, alpha, beta, radius, target, scene) { super(name, scene, 'cameras'); Object.assign(this, { alpha, beta, radius, target }); }
}
class HemisphericLight extends Node {
  constructor(name, dir, scene) { super(name, scene, 'lights'); }
}
class StandardMaterial {
  constructor(name, scene) { Object.assign(this, { name, scene, disposed: false }); if (scene) scene.materials.push(this); live.materials++; }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    live.materials--;
    if (this.scene) this.scene.materials = this.scene.materials.filter(m => m !== this);
  }
}
const make = (name, opts, scene) => new Mesh(name, opts, scene);
const MeshBuilder = { CreateGround: make, CreateBox: make, CreateSphere: make, CreateCylinder: make, CreateCapsule: make, CreateTorus: make,
  CreatePolyhedron: make };

export function install() {
  globalThis.BABYLON = { Engine, Scene, Vector3, Color3, Color4, TransformNode, ArcRotateCamera, HemisphericLight,
    StandardMaterial, Mesh, MeshBuilder, VertexData, Matrix, Quaternion };
  return live;
}
