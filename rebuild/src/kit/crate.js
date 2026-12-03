// A crate: what a slot becomes when you take it out of your ship and carry it (S52).
import { modelRoot, place } from './paint.js';

const SIZE = 34;

export function makeCargoItem(scene) {
  const node = modelRoot('cargo-item', scene);
  const rock = BABYLON.MeshBuilder.CreateSphere('unpacked-rock', { diameter: 23, segments: 3 }, scene);
  place(rock, node.material('#9094a1'), node, 0, 10, 0).scaling.set(1.15, 0.8, 1);
  return node;
}

export function makeCrate(scene, { item, count = 1 } = {}) {
  const node = modelRoot('crate', scene), M = BABYLON.MeshBuilder;
  const wood = node.material('#a8743a'), band = node.material('#6b4520');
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
