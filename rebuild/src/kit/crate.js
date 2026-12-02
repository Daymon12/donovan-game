// A crate: what a slot becomes when you take it out of your ship and carry it (S52). It remembers which item and how
// many are inside; how the lid shows what is in it is decided with the station (R6). item: the list entry, count.
import { modelRoot, place } from './paint.js';

const SIZE = 34;

export function makeCrate(scene, { item, count = 1 } = {}) {
  const node = modelRoot('crate', scene), M = BABYLON.MeshBuilder;
  const wood = node.material('#a8743a'), band = node.material('#6b4520');
  place(M.CreateBox('crate', { size: SIZE }, scene), wood, node, 0, SIZE / 2, 0);
  for (const y of [6, SIZE - 6]) place(M.CreateBox('band', { width: SIZE + 1, height: 3, depth: SIZE + 1 }, scene), band, node, 0, y, 0);
  node.kind = 'crate';
  node.item = item ? item.id : null;
  node.count = count;
  return node;
}
