// A crate: what a slot becomes when you take it out of your ship and carry it (S52).
import { modelRoot, place } from './paint.js';
import { CRATE_SIZE as SIZE } from '../core/shuttle.js';
import { makeTool, TOOL_IDS } from './tools.js';

// A log (S222): a short brown trunk lying on its side, with paler cut ends.
function makeLog(scene, node) {
  const M = BABYLON.MeshBuilder;
  const bark = node.material('#7a4f2a');
  place(M.CreateCylinder('log', { diameter: 12, height: 34, tessellation: 10 }, scene), bark, node, 0, 6, 0).rotation.z = Math.PI / 2;
  const cut = node.material('#d9b27a');
  for (const x of [-17.2, 17.2]) {
    place(M.CreateCylinder('log-end', { diameter: 10, height: 0.6, tessellation: 10 }, scene), cut, node, x, 6, 0).rotation.z = Math.PI / 2;
  }
  node.item = 'log';
  return node;
}

// A bag of seeds (a green label) or a bundle of hay (golden, ears sticking out), the old farm's makeSack (S312, S314).
// A capsule (S441): an upright glowing pill that floats a little off the ground and bobs.
function makeCapsule(scene, node) {
  const M = BABYLON.MeshBuilder, pill = M.CreateCapsule?.('capsule', { height: 30, radius: 8, tessellation: 12 }, scene)
    ?? M.CreateCylinder('capsule', { height: 30, diameter: 16, tessellation: 12 }, scene);
  const glass = node.material('#7fe9ff'), band = node.material('#e6f7ff');
  glass.emissiveColor = BABYLON.Color3.FromHexString('#2a8fb0');
  glass.alpha = 0.85;
  place(pill, glass, node, 0, 24, 0);
  place(M.CreateCylinder('capsule-band', { height: 3, diameter: 17, tessellation: 12 }, scene), band, node, 0, 24, 0);
  let t = Math.random() * 6;
  const bob = scene.onBeforeRenderObservable?.add(() => {
    t += (scene.getEngine?.().getDeltaTime?.() ?? 16) / 1000;
    pill.position.y = 24 + Math.sin(t * 2) * 3;
  });
  node.onDisposeObservable?.add(() => scene.onBeforeRenderObservable?.remove(bob));
  node.item = 'capsule';
  return node;
}

function makeSack(scene, node, item) {
  const M = BABYLON.MeshBuilder, hay = item === 'hay';
  place(M.CreateSphere('sack', { diameter: 28, segments: 8 }, scene), node.material(hay ? '#e3c159' : '#d8c08a'), node, 0, 13, 0).scaling.set(0.9, 1.1, 0.7);
  place(M.CreateCylinder('sack-top', { diameter: 10, height: 8, tessellation: 8 }, scene), node.material(hay ? '#c79a2e' : '#b89a5e'), node, 0, 28, 0);
  if (!hay) place(M.CreateBox('sack-label', { width: 12, height: 9, depth: 1 }, scene), node.material('#5fae3e'), node, 0, 14, -9.5);
  for (let i = 0; hay && i < 5; i++) {
    const ear = M.CreateCylinder('ear', { diameterTop: 0, diameterBottom: 4, height: 12, tessellation: 5 }, scene);
    place(ear, node.material('#f0c64a'), node, (i - 2) * 2.5, 36, 0).rotation.z = (i - 2) * 0.2;
  }
  node.item = item;
  return node;
}

// opts.tip: a shovel's tip colour (kit/tools.js draws the tools; one lies on its side on the ground).
export function makeCargoItem(scene, item = 'rock', opts = {}) {
  if (TOOL_IDS.includes(item)) {
    const node = modelRoot('cargo-item', scene), tool = makeTool(scene, item, opts);
    Object.assign(tool, { parent: node });
    tool.rotation.z = Math.PI / 2;
    tool.position.set(13, 3, 0);
    node.item = item;
    return node;
  }
  const node = modelRoot('cargo-item', scene);
  if (item === 'capsule') return makeCapsule(scene, node);
  if (item === 'log') return makeLog(scene, node);
  if (item === 'hay' || item === 'seed-bag') return makeSack(scene, node, item);
  const egg = item === 'egg', sphere = BABYLON.MeshBuilder.CreateSphere(`unpacked-${item}`, { diameter: egg ? 17 : 23, segments: egg ? 10 : 3 }, scene);
  place(sphere, node.material(egg ? '#fff1d9' : '#9094a1'), node, 0, egg ? 12 : 10, 0).scaling.set(...(egg ? [0.83, 1.25, 0.83] : [1.15, 0.8, 1]));
  node.item = item;
  return node;
}

// grey: the workbench's model before it can be afforded (S231).
export function makeCrate(scene, { item, count = 1, grey = false } = {}) {
  const node = modelRoot('crate', scene), M = BABYLON.MeshBuilder;
  const wood = node.material(grey ? '#8a8a8a' : '#a8743a'), band = node.material(grey ? '#5e5e5e' : '#6b4520');
  const closed = modelRoot('closed-crate', scene);
  closed.parent = node;
  place(M.CreateBox('crate', { size: SIZE }, scene), wood, closed, 0, SIZE / 2, 0);
  for (const y of [6, SIZE - 6]) place(M.CreateBox('band', { width: SIZE + 1, height: 3, depth: SIZE + 1 }, scene), band, closed, 0, y, 0);
  let open = null;
  node.setOpen = show => {
    if (show && !open) {
      open = modelRoot('open-crate', scene);
      open.parent = node;
      const edge = SIZE / 2 - 2;
      place(M.CreateBox('base', { width: SIZE, height: 4, depth: SIZE }, scene), band, open, 0, 2, 0);
      for (const side of [-edge, edge]) {
        place(M.CreateBox('side', { width: 4, height: 24, depth: SIZE }, scene), wood, open, side, 12, 0);
        place(M.CreateBox('side', { width: SIZE - 8, height: 24, depth: 4 }, scene), wood, open, 0, 12, side);
      }
      const lid = place(M.CreateBox('lid', { width: SIZE, height: 4, depth: SIZE }, scene), band, open, 0, 39, edge + 6);
      lid.rotation.x = Math.PI * 0.63;
    }
    closed.setEnabled(!show);
    open?.setEnabled(show);
  };
  node.kind = 'crate';
  node.item = item ? item.id : null;
  node.count = count;
  return node;
}
