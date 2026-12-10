// Doors on the station's back wall (S208): one for each game on the old game's title screen, so each can be played while the new game
// has no levels of its own (for testing; the doors are for other things later). The levels already moved into the new game have
// their doors on the back wall too, right of the changing booth (S210, S328, NEW_LEVELS), with a glowing frame, and beside them the blue
// update door (S326), then the controls door (S386), where the player moves the thumbsticks' and the zoom strip's areas.
// A tap swings the door open from wherever he stands and he goes
// (game.visit(level), set by main.js). createDoors(scene, game) gives { nodes, open(node), update(dtMs) }.
import { modelRoot, place, glow } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

// level: the old game's name for it; color and sign: as on its title tile.
export const LEVELS = Object.freeze([
  ['zombie', '#3f8f3a', '🧟'], ['logroad', '#825342', '🪵'], ['mountain', '#b8743f', '⛰️'],
  ['chicken', '#976724', '🐔'], ['rocks', '#5b6ee1', '🚀'], ['bird', '#d35d8e', '🐦'],
]);
// The levels moved into the new game: a place of their own (shell/place-list.js), not the old game.
export const NEW_LEVELS = Object.freeze([['farm', '#3f8f3a', '🐔']]);
// The update door (S326), beside them: going through it loads the newest version that was pushed (game.visit('update')).
export const UPDATE_DOOR = Object.freeze(['update', '#2f6fe0', '\u{1F504}']);
// The controls door (S386): going through it opens the control areas over the station (game.visit('controls')).
export const CONTROLS_DOOR = Object.freeze(['controls', '#6b4fd8', '\u{1F579}\u{FE0F}']);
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
  const { from, gap, w, h, fresh: right } = TUNING.doors, z = TUNING.room.depth / 2 - 12;
  let opening = null;
  const door = ([level, color, mark], fresh) => {
    const node = modelRoot('door', scene), M = BABYLON.MeshBuilder;
    const box = (parent, paint, [bw, bh, bd], x, y) => place(M.CreateBox('doorPart', { width: bw, height: bh, depth: bd }, scene), paint, parent, x, y, 0);
    const frame = fresh ? glow(scene, '#7dffb0') : node.material('#150f33');
    for (const x of [-w / 2 - 5, w / 2 + 5]) box(node, frame, [10, h + 10, 10], x, (h + 10) / 2);
    box(node, frame, [w + 20, 10, 10], 0, h + 5);
    const leaf = modelRoot('doorLeaf', scene); // (turns on its left edge)
    leaf.parent = node;
    leaf.position.set(-w / 2, 0, 0);
    box(leaf, node.material(color), [w, h, 6], w / 2, h / 2);
    sign(scene, leaf, level, mark);
    Object.assign(node, { kind: 'door', level, leaf });
    return node;
  };
  const old = (game.legacyDoors ? LEVELS : []).map((level, i) => {
    const node = door(level, false);
    node.position.set(from + i * gap, 0, z);
    return node;
  });
  const fresh = [...NEW_LEVELS, UPDATE_DOOR, CONTROLS_DOOR].map((level, i) => {
    const node = door(level, true);
    node.position.set(right + i * gap, 0, z);
    return node;
  });
  const nodes = [...fresh, ...old];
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
