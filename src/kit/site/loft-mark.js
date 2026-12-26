// Where he is over the ground while he is up on his jetpack: a ring of light on the ground right under him, its arrow pointing the way
// he faces, and a thin beam from him down to it. createLoftMark(scene, s) gives { node, update() }; it shows only while he is in the air
// after the zoom button took him up.
import { glow, place } from '../paint.js';
import { TUNING } from './tuning.js';

const LIGHT = '#7fe9ff', OVER = 2.5; // (OVER: how far over the ground it lies)

export function createLoftMark(scene, s) {
  const node = new BABYLON.TransformNode('loft-mark', scene), r = TUNING.loft.ring, mat = glow(scene, LIGHT);
  const ring = place(BABYLON.MeshBuilder.CreateTorus('loft-ring', { diameter: r * 2, thickness: 4, tessellation: 40 }, scene), mat, node);
  const dot = place(BABYLON.MeshBuilder.CreateCylinder('loft-dot', { diameter: 12, height: 2, tessellation: 20 }, scene), mat, node);
  const arrow = place(BABYLON.MeshBuilder.CreateCylinder('loft-arrow', { diameterTop: 0, diameterBottom: 20, height: 20, tessellation: 3 }, scene),
    mat, node, 0, 0, r + 14);
  arrow.rotation.x = Math.PI / 2;
  arrow.scaling.z = 0.2; // (flat on the ground)
  const beam = place(BABYLON.MeshBuilder.CreateCylinder('loft-beam', { diameter: 2.5, height: 1, tessellation: 8 }, scene), mat, node);
  beam.visibility = 0.35;
  for (const mesh of [ring, dot, arrow, beam]) mesh.isPickable = false;
  node.setEnabled(false);
  return {
    node,
    update() {
      const p = s.player.position, on = !!s.walker.lofty;
      node.setEnabled(on);
      if (!on) return;
      const ground = s.blockers.floorAt(p.x, p.z, p.y), tall = Math.max(1, p.y - ground - OVER);
      node.position.set(p.x, ground + OVER, p.z);
      node.rotation.y = s.player.rotation.y;
      beam.scaling.y = tall;
      beam.position.y = tall / 2;
    },
  };
}
