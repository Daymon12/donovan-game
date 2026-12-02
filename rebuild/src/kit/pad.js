// A pad (S105): the round spot things are put on: a white ring with a dark middle that is turned off. The middle is
// the pad's .material to light (emissive) when something can go there. Put into a model root; returns the middle mesh.
import { place, glow } from './paint.js';

export function makePad(scene, root, size, y = 0) {
  const M = BABYLON.MeshBuilder;
  place(M.CreateTorus('padRing', { diameter: size, thickness: 4, tessellation: 32 }, scene), glow(scene, '#ffffff'), root, 0, y + 2, 0);
  return place(M.CreateCylinder('padMiddle', { diameter: size - 6, height: 2, tessellation: 32 }, scene), root.material('#232a58'), root, 0, y + 1, 0);
}
