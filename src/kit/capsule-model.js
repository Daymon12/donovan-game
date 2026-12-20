// The capsule and its pod as drawn (S705): made in Blender (tools/blender/build-capsule.py), packed by export-capsule.py. There is one kind
// of capsule: a faceted dark blue and teal pill with glowing seams, always upright, floating a little and bobbing, and on its front an
// emblem that says what is in it ('wheel' or 'globe'). capsuleInto(scene, node, emblem) draws one into node, its foot over the node's own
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

export function capsuleInto(scene, node, emblem = 'globe') {
  const C = CAPSULE, body = draw(scene, node, ['shell', 'seams', emblem], C.idle);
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
