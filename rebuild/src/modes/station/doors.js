// Doors on the station's back wall (S208): one for each game on the old game's title screen, so each can be played while the new game
// has no levels of its own (for testing; the doors are for other things later). A tap swings the door open from wherever he stands and he goes
// (game.visit(level), set by main.js). createDoors(scene, game) gives { nodes, open(node), update(dtMs) }.
import { modelRoot, place } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

// level: the old game's name for it; color and sign: as on its title tile.
export const LEVELS = Object.freeze([
  ['zombie', '#3f8f3a', '🧟'], ['logroad', '#825342', '🪵'], ['mountain', '#b8743f', '⛰️'],
  ['chicken', '#976724', '🐔'], ['rocks', '#5b6ee1', '🚀'], ['bird', '#d35d8e', '🐦'],
]);
const OPEN_MS = 450;

// The picture on the door (skipped where there is nothing to draw on, as in the tests).
function sign(scene, door, level, mark) {
  if (!BABYLON.DynamicTexture) return;
  const face = BABYLON.MeshBuilder.CreatePlane('doorSign', { size: 44 }, scene);
  const picture = new BABYLON.DynamicTexture(`sign-${level}`, 128, scene, true);
  picture.hasAlpha = true;
  picture.drawText(mark, null, 100, '90px sans-serif', 'white', 'transparent', true);
  const paint = new BABYLON.StandardMaterial(`sign-${level}`, scene);
  paint.diffuseTexture = paint.emissiveTexture = picture;
  paint.useAlphaFromDiffuseTexture = true;
  place(face, paint, door, 32, 85, -5);
}

export function createDoors(scene, game) {
  const { from, gap, w, h } = TUNING.doors, z = TUNING.room.depth / 2 - 12;
  let opening = null;
  const nodes = LEVELS.map(([level, color, mark], i) => {
    const node = modelRoot('door', scene), M = BABYLON.MeshBuilder;
    const box = (parent, paint, [bw, bh, bd], x, y) => place(M.CreateBox('doorPart', { width: bw, height: bh, depth: bd }, scene), paint, parent, x, y, 0);
    const frame = node.material('#150f33');
    for (const x of [-w / 2 - 5, w / 2 + 5]) box(node, frame, [10, h + 10, 10], x, (h + 10) / 2);
    box(node, frame, [w + 20, 10, 10], 0, h + 5);
    const leaf = modelRoot('doorLeaf', scene); // (turns on its left edge)
    leaf.parent = node;
    leaf.position.set(-w / 2, 0, 0);
    box(leaf, node.material(color), [w, h, 6], w / 2, h / 2);
    sign(scene, leaf, level, mark);
    node.position.set(from + i * gap, 0, z);
    Object.assign(node, { kind: 'door', level, leaf });
    return node;
  });
  return {
    nodes: () => nodes,
    open(node) {
      opening ??= { node, ms: 0 };
      return true;
    },
    update(dtMs) {
      if (!opening) return;
      opening.ms += dtMs;
      opening.node.leaf.rotation.y = -1.5 * Math.min(1, opening.ms / OPEN_MS);
      if (opening.ms < OPEN_MS) return;
      const { node } = opening;
      opening = null;
      node.leaf.rotation.y = 0;
      game.visit?.(node.level);
    },
  };
}
