// A pad (S105): the round spot things are put on: a white ring with a dark middle that is turned off. The middle is
// the pad's .material to light (emissive) when something can go there. The ring rests dim and brightens when the pad
// is touched (root.ring, lit by kit/controls/touch.js lightPad, S108). Put into a model root; returns the middle mesh.
import { place } from './paint.js';
import { lightPad } from './controls/touch.js';

export function makePad(scene, root, size, y = 0) {
  const M = BABYLON.MeshBuilder;
  const ringMaterial = root.material('#ffffff');
  ringMaterial.disableLighting = true; // (its own light, so brightness is what we set)
  ringMaterial.diffuseColor = new BABYLON.Color3(0, 0, 0);
  root.ring = place(M.CreateTorus('padRing', { diameter: size, thickness: 4, tessellation: 32 }, scene), ringMaterial, root, 0, y + 2, 0);
  lightPad(root, 0);
  return place(M.CreateCylinder('padMiddle', { diameter: size - 6, height: 2, tessellation: 32 }, scene), root.material('#232a58'), root, 0, y + 1, 0);
}
