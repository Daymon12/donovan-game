// A pad (S105, S114): the round spot things are put on: just a ring floating on the ground, so whatever the ground is
// shows through the middle. The ring rests dim and brightens when the pad is touched or a lifted thing is over it
// (root.ring, lit by kit/controls/touch.js lightPad, S108). Put into a model root; returns the ring mesh.
import { place } from './paint.js';
import { lightPad } from './controls/touch.js';

export function makePad(scene, root, size, y = 0) {
  const ringMaterial = root.material('#ffffff');
  ringMaterial.disableLighting = true; // (its own light, so brightness is what we set)
  ringMaterial.diffuseColor = new BABYLON.Color3(0, 0, 0);
  root.ring = place(BABYLON.MeshBuilder.CreateTorus('padRing', { diameter: size, thickness: 4, tessellation: 32 }, scene), ringMaterial, root, 0, y + 2, 0);
  lightPad(root, 0);
  return root.ring;
}
