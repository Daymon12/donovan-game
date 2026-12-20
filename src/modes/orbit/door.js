// A door on the big ship's walls (S617), with a glowing frame and a picture of where it goes: chicken planet (the small ship lands him on
// the farm, as it does over the planet's light: shell/travel.js down), the controls (S386) or the update (S326). A tap on it and he walks
// over, it swings open and he goes. createDoor(scene, at, { level, color, mark }) gives { node, spot (where he stands, in the
// site's units), open(then), update(dtMs) }; at: { x, y, z, turn } in the site's units.
import { modelRoot, place, glow } from '../../kit/paint.js';

const W = 64, H = 124, OPEN_MS = 450;

// The picture on the door (skipped where there is nothing to draw on, as in the tests).
function sign(scene, leaf, level, mark) {
  if (!BABYLON.DynamicTexture) return;
  const face = BABYLON.MeshBuilder.CreatePlane('doorSign', { size: 44 }, scene);
  const picture = new BABYLON.DynamicTexture(`sign-${level}`, 128, scene, true);
  picture.hasAlpha = true;
  picture.drawText(mark, null, 100, '90px sans-serif', 'white', 'transparent', true);
  const paint = new BABYLON.StandardMaterial(`sign-${level}`, scene);
  paint.diffuseTexture = paint.emissiveTexture = picture;
  paint.useAlphaFromDiffuseTexture = true;
  place(face, paint, leaf, W / 2, 85, -5);
}

export function createDoor(scene, at, { level, color, mark }) {
  const node = modelRoot('door', scene), leaf = modelRoot('doorLeaf', scene), frame = glow(scene, '#7dffb0');
  const box = (parent, paint, [w, h, d], x, y) => place(BABYLON.MeshBuilder.CreateBox('doorPart', { width: w, height: h, depth: d }, scene),
    paint, parent, x, y, 0);
  for (const x of [-W / 2 - 5, W / 2 + 5]) box(node, frame, [10, H + 10, 10], x, (H + 10) / 2);
  box(node, frame, [W + 20, 10, 10], 0, H + 5);
  leaf.parent = node; // (it turns on its left edge)
  leaf.position.set(-W / 2, 0, 0);
  box(leaf, node.material(color), [W, H, 6], W / 2, H / 2);
  sign(scene, leaf, level, mark);
  node.position.set(at.x, at.y, at.z);
  node.rotation.y = at.turn;
  Object.assign(node, { kind: 'door', level, leaf });
  let opening = null;
  return {
    node,
    spot: { x: at.x - Math.sin(at.turn) * 45, y: at.y, z: at.z - Math.cos(at.turn) * 45 }, // (before it: its face is its -z)
    open(then) {
      opening ??= { ms: 0, then };
      return true;
    },
    update(dtMs) {
      if (!opening) return;
      opening.ms += dtMs;
      leaf.rotation.y = -1.5 * Math.min(1, opening.ms / OPEN_MS);
      if (opening.ms < OPEN_MS) return;
      const { then } = opening;
      opening = null;
      leaf.rotation.y = 0;
      then();
    },
  };
}
