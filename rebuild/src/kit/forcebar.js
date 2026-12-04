// The Force bar (S249): a short bar over the player's head, always facing the camera, that shows how much Force he has left. It runs
// down while the Force holds something and fills again when it holds nothing (core/force.js keeps the measure); it shows only while the
// Force holds something (S259). makeForceBar(scene, player) gives { set(fraction, holding), node }, set each frame by the Force (kit/controls/force.js).
import { modelRoot, place } from './paint.js';

const W = 40, H = 5, ABOVE = 82; // (its width and height, and how high over his feet it floats, in world units)
const BILLBOARD_ALL = 7; // (BABYLON.TransformNode.BILLBOARDMODE_ALL: it turns to face the camera)

export function makeForceBar(scene, player) {
  const node = modelRoot('force-bar', scene), M = BABYLON.MeshBuilder;
  node.billboardMode = BILLBOARD_ALL;
  const back = place(M.CreateBox('force-bar-back', { width: W + 2, height: H + 2, depth: 1 }, scene), node.material('#1d2133'), node);
  const fill = place(M.CreateBox('force-bar-fill', { width: W, height: H, depth: 1 }, scene),
    node.material('#7fd3ff', { emissive: '#3a8fc0' }), node, 0, 0, -0.6);
  for (const mesh of [back, fill]) mesh.isPickable = false; // (a tap goes through it)
  node.setEnabled(false);
  return {
    node,
    get shown() {
      return node.enabled;
    },
    get fraction() {
      return fill.scaling.x;
    },
    // fraction: 0 (empty) to 1 (full); shown only while holding. The fill shrinks toward its left end.
    set(fraction, holding = true) {
      const f = Math.max(0, Math.min(1, fraction));
      node.setEnabled(!!holding);
      fill.scaling.x = Math.max(0.001, f);
      fill.position.x = -(W * (1 - f)) / 2;
      node.position.set(player.position.x, player.position.y + ABOVE, player.position.z);
    },
  };
}
