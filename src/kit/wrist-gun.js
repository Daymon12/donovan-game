// The wrist device as a gun (S473): with the gun chosen for the right thumbstick, his wrist scanner opens up: a barrel slides out
// forward from its lens, a muzzle ring at its end and a sight on top fold up, and it closes again with the probe. Made in code on
// the scanner's lens point (Scanner_Emitter, whose +y runs along his forearm to his hand), kept the same size in the world however the model is
// scaled. createWristGun(scene, lens) gives { node, update(dtMs, open), get opened } (opened: 0 shut to 1 fully out).
import { plain, glow } from './paint.js';

// size: world units; ms: how long it takes to open or shut.
export const WRIST_GUN = Object.freeze({ barrel: 11, thick: 2.6, ring: 3.6, sight: 2.4, ms: 220, metal: '#c9d1dc', glow: '#7df9ff' });

export function createWristGun(scene, lens) {
  const M = BABYLON.MeshBuilder, G = WRIST_GUN, metal = plain(scene, G.metal), light = glow(scene, G.glow);
  const node = new BABYLON.TransformNode('wrist-gun', scene);
  node.parent = lens;
  node.rotation.x = -Math.PI / 2; // (its barrel, along its own +z, lies along his forearm; its sight is on top)
  const part = (mesh, material) => Object.assign(mesh, { parent: node, material, isPickable: false });
  const barrel = part(M.CreateCylinder('wrist-gun-barrel', { height: G.barrel, diameter: G.thick, tessellation: 10 }, scene), metal);
  barrel.rotation.x = Math.PI / 2;
  const ring = part(M.CreateTorus('wrist-gun-muzzle', { diameter: G.ring, thickness: 0.8, tessellation: 12 }, scene), light);
  ring.rotation.x = Math.PI / 2;
  const sight = part(M.CreateBox('wrist-gun-sight', { width: 0.8, height: G.sight, depth: 2.5 }, scene), light);
  let opened = 0;
  node.setEnabled(false);
  return {
    node,
    get opened() { return opened; },
    // Each frame: open (true) slides it out, false folds it away; it keeps its world size whatever the model's scale.
    update(dtMs, open) {
      opened = Math.max(0, Math.min(1, opened + (open ? 1 : -1) * dtMs / G.ms));
      node.setEnabled(opened > 0);
      if (!opened) return;
      const k = lens.absoluteScaling?.x ? 1 / lens.absoluteScaling.x : 1;
      node.scaling?.setAll?.(k);
      barrel.scaling.y = opened;
      barrel.position.z = (G.barrel * opened) / 2;
      ring.position.z = G.barrel * opened;
      sight.position.set(0, G.thick / 2 + (G.sight / 2) * opened, G.barrel * 0.3 * opened);
      sight.scaling.y = Math.max(0.01, opened);
    },
  };
}
