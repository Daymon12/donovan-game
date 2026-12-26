// The pointer: locked up on his jetpack (jet-button.js) a ring of light lies on the ground ahead of him, in the middle of the
// view, with a thin beam to it from his hand. It is where things happen: his shots, digging, fences and what the scanner takes. It never leaves
// the ground there is: at an edge it stops short. createLoftMark(scene, s) gives { node, update() } and s.pointer(), the spot { x, z }
// or null while he is not aiming down; s.aimPoint() is the same { x, y, z }, a little over the ground: what he shoots at.
import { glow, place } from '../paint.js';
import { TUNING } from './tuning.js';

const LIGHT = '#7fe9ff', OVER = 2.5, HAND = 30, STEPS = 12, AIM = 10;
const GROWS = 300; // (ms, growing out to its size)
// (OVER: how far over the ground it lies; HAND: how high on him the beam starts)

export function createLoftMark(scene, s) {
  const node = new BABYLON.TransformNode('loft-mark', scene), r = TUNING.loft.ring, mat = glow(scene, LIGHT);
  const ring = place(BABYLON.MeshBuilder.CreateTorus('loft-ring', { diameter: r * 2, thickness: 4, tessellation: 40 }, scene), mat, node);
  const dot = place(BABYLON.MeshBuilder.CreateCylinder('loft-dot', { diameter: 12, height: 2, tessellation: 20 }, scene), mat, node);
  const beam = place(BABYLON.MeshBuilder.CreateCylinder('loft-beam', { diameter: 2.5, height: 1, tessellation: 8 }, scene), mat, null);
  let grown = 0; // (it grows out as he locks, it does not pop up)
  for (const mesh of [ring, dot, beam]) mesh.isPickable = false;
  const show = on => { node.setEnabled(on); beam.setEnabled(on); };
  show(false);
  // How far ahead of him that is, whether there is ground there or not: { x, z }.
  s.pointerAhead = () => {
    const { low, beta, far } = TUNING.loft, up = s.player.position.y - s.walker.ground + low * Math.sin(beta), { way } = s.loftWay;
    const d = Math.min(far, up * Math.tan(beta) + low * Math.cos(beta));
    return { x: Math.sin(way) * d, z: Math.cos(way) * d };
  };
  // Where the middle of the view meets the ground, as far toward it as there is ground.
  s.pointer = () => {
    if (!s.aloft?.()) return null;
    const p = s.player.position, spot = s.viewSpot(s.walker.ground), dx = spot.x - p.x, dz = spot.z - p.z;
    const part = Math.min(1, TUNING.loft.far / (Math.hypot(dx, dz) || 1)) / STEPS, at = i => ({ x: p.x + dx * part * i, z: p.z + dz * part * i });
    for (let i = STEPS; i > 0; i--) if (s.hasFloor?.(at(i)) !== false) return at(i);
    return at(0);
  };
  s.aimPoint = () => {
    const spot = s.pointer();
    return spot && { x: spot.x, y: s.blockers.floorAt(spot.x, spot.z, s.player.position.y) + AIM, z: spot.z };
  };
  return {
    node,
    update(dtMs = 16) {
      const spot = s.pointer(), p = s.player.position;
      grown = spot && s.walker.lofty ? Math.min(1, grown + dtMs / GROWS) : 0;
      show(grown > 0); // (only flying to shoot, the aimer shows where when he does)
      if (!spot || !s.walker.lofty) return;
      node.position.set(spot.x, s.blockers.floorAt(spot.x, spot.z, p.y) + OVER, spot.z);
      const size = grown * (2 - grown);
      node.scaling.set(size, 1, size);
      beam.visibility = 0.35 * size;
      const to = node.position, dx = to.x - p.x, dy = to.y - p.y - HAND, dz = to.z - p.z, flat = Math.hypot(dx, dz);
      beam.position.set(p.x + dx / 2, p.y + HAND + dy / 2, p.z + dz / 2);
      beam.scaling.y = Math.hypot(flat, dy);
      beam.rotation.set(Math.atan2(flat, dy), Math.atan2(dx, dz), 0);
    },
  };
}
