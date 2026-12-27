// The capsule and its pod as drawn (S705): made in Blender (tools/blender/build-capsule.py), packed by export-capsule.py. There is one kind
// of capsule: a faceted dark blue and teal pill with glowing seams, always upright, floating a little and bobbing, and on its front an
// emblem that says what is in it ('wheel', 'globe', 'chicken' or 'zombie'). capsuleInto(scene, node, emblem) draws one into node, its foot over the node's own
// spot, and gives it node.light(k), how bright its seams are (1: switched on). podInto(scene, node) draws the pod with the same light(k).
// The file is fetched once; a model asked for before it is in fills when it comes, and a fetch that failed is tried again by the next one.
import { loadBytes } from '../core/assets.js';
import { createPainter, readPack } from './packed.js';
import { HEIGHT } from './person.js';

const MODEL = 'assets/items/capsule.bin';
export const METRE = HEIGHT / 1.65; // (the kit's units in one of the model's metres)
export const CAPSULE = Object.freeze({ tall: 0.8, wide: 0.4, idle: 0.7, foot: 5, bob: 2 }); // (idle: its seams' light; foot, bob: kit units)

let parts = null, coming = null;
export function loadCapsule(load = loadBytes) {
  coming ??= load(MODEL).then(bytes => (parts = readPack(bytes).parts)).catch(() => (coming = null));
  return coming;
}

// Draws the named parts into a body of their own under node, now or when the file is in.
function draw(scene, node, names, light) {
  const body = new BABYLON.TransformNode('capsule-body', scene), painter = createPainter(scene);
  body.parent = node;
  body.scaling.setAll(METRE);
  let gone = false, bright = light;
  const shine = () => painter.paint('glow').emissiveColor.copyFromFloats?.(bright, bright, bright);
  const fill = () => {
    if (gone || !parts) return;
    for (const part of parts) if (names.includes(part.name)) painter.mesh(part, body);
    shine();
  };
  if (parts) fill();
  else loadCapsule().then(fill);
  node.light = k => { if (k !== bright) { bright = k; shine(); } };
  node.onDisposeObservable?.add(() => {
    gone = true;
    for (const kind of ['lit', 'glow']) painter.paint(kind).dispose?.();
  });
  return body;
}

// A box round it that a finger or the laser finds, whatever shape it is (its meshes themselves are not picked).
function touchBox(scene, node, { w, h, y }) {
  const box = BABYLON.MeshBuilder.CreateBox('capsule-touch', { width: w, height: h, depth: w }, scene);
  box.parent = node;
  box.position.y = y;
  box.visibility = 0;
}

// A 3D relief chicken emblem on the capsule's front face (-z in metres, matching wheel and globe emblems).
function addChickenEmblem(scene, body) {
  const M = BABYLON.MeshBuilder, root = new BABYLON.TransformNode('chicken', scene);
  root.parent = body;
  root.position.set(0, 0.3725, -0.206);
  const mat = (name, hex) => {
    const m = new BABYLON.StandardMaterial(name, scene);
    m.diffuseColor = BABYLON.Color3.FromHexString(hex);
    m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
    return m;
  };
  const cream = mat('emblem-chicken-body', '#ebe7da'), comb = mat('emblem-chicken-comb', '#d83b3b'), beak = mat('emblem-chicken-beak', '#f0a42b');
  const part = (mesh, m, [x, y, z], [sx, sy, sz] = [1, 1, 1]) => {
    Object.assign(mesh, { material: m, parent: root, isPickable: false });
    mesh.position.set(x, y, z);
    mesh.scaling.set(sx, sy, sz);
    return mesh;
  };
  part(M.CreateSphere('chicken', { diameter: 0.14, segments: 10 }, scene), cream, [-0.01, -0.02, 0], [1.15, 0.85, 0.25]);
  part(M.CreateSphere('chicken-head', { diameter: 0.085, segments: 10 }, scene), cream, [0.055, 0.045, -0.002], [1, 1, 0.28]);
  part(M.CreateBox('chicken-tail', { width: 0.06, height: 0.055, depth: 0.022 }, scene), cream, [-0.085, 0.02, 0]).rotation.z = 0.45;
  part(M.CreateBox('chicken-comb', { width: 0.045, height: 0.032, depth: 0.022 }, scene), comb, [0.055, 0.092, -0.002]);
  part(M.CreateBox('chicken-beak', { width: 0.036, height: 0.022, depth: 0.022 }, scene), beak, [0.105, 0.04, -0.002]);
  for (const x of [-0.02, 0.025]) part(M.CreateBox('chicken-leg', { width: 0.014, height: 0.04, depth: 0.018 }, scene), beak, [x, -0.09, 0]);
  return root;
}

// The same for a zombie: a green head with red eyes and a dark mouth with a tooth.
function addZombieEmblem(scene, body) {
  const M = BABYLON.MeshBuilder, root = new BABYLON.TransformNode('zombie-emblem', scene);
  root.parent = body;
  root.position.set(0, 0.3725, -0.206);
  const part = (mesh, hex, [x, y, z], [sx, sy, sz] = [1, 1, 1]) => {
    const mat = new BABYLON.StandardMaterial(`emblem-${mesh.name}`, scene);
    mat.diffuseColor = BABYLON.Color3.FromHexString(hex);
    mat.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
    Object.assign(mesh, { material: mat, parent: root, isPickable: false });
    mesh.position.set(x, y, z);
    mesh.scaling.set(sx, sy, sz);
  };
  part(M.CreateSphere('zombie-head', { diameter: 0.19, segments: 10 }, scene), '#8fd06a', [0, 0, 0], [0.85, 1, 0.22]);
  for (const x of [-0.035, 0.035]) part(M.CreateSphere('zombie-eye', { diameter: 0.036, segments: 8 }, scene), '#ff4b4b', [x, 0.02, -0.02], [1, 1, 0.5]);
  part(M.CreateBox('zombie-mouth', { width: 0.08, height: 0.026, depth: 0.012 }, scene), '#12343f', [0, -0.042, -0.018]);
  part(M.CreateBox('zombie-tooth', { width: 0.016, height: 0.014, depth: 0.014 }, scene), '#ffffff', [-0.018, -0.036, -0.02]);
}

// The emblems drawn here; the others are in the capsule's own file.
const DRAWN = Object.freeze({ chicken: addChickenEmblem, zombie: addZombieEmblem });

export function capsuleInto(scene, node, emblem = 'globe') {
  const C = CAPSULE, body = draw(scene, node, DRAWN[emblem] ? ['shell', 'seams'] : ['shell', 'seams', emblem], C.idle);
  DRAWN[emblem]?.(scene, body);
  const h = C.tall * METRE;
  touchBox(scene, node, { w: C.wide * METRE * 1.5, h, y: C.foot + h / 2 });
  let t = Math.random() * 6;
  const float = () => { body.position.y = C.foot + Math.sin(t * 2) * C.bob; };
  float();
  const bob = scene.onBeforeRenderObservable?.add(() => {
    t += (scene.getEngine?.().getDeltaTime?.() ?? 16) / 1000;
    float();
  });
  node.onDisposeObservable?.add(() => scene.onBeforeRenderObservable?.remove(bob));
  node.emblem = emblem;
  node.item = 'capsule';
  return node;
}

export function podInto(scene, node) {
  draw(scene, node, ['pod', 'pod-light'], 0.35);
  return node;
}
