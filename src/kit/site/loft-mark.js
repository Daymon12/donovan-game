// The crosshair: up on his jetpack (after the zoom button took him up) a ring of light lies on the ground ahead of him, in the middle of the
// view. It is where things happen: digging, fences and picking up (loft-aim.js; what it is on has blue bounds: squad-mark.js). While he
// holds a thing it is the squares that thing would take on the ground under it, white, or red where it cannot go, and a thin beam goes
// from his hand to the thing. It never leaves the ground there is: at an edge it stops short. createLoftMark(scene, s) gives { node, ring, update() } and
// s.pointer(), the spot { x, z } in the middle of the view, or null while he is down.
import { glow, place } from '../paint.js';
import { createGrid } from '../grid.js';
import { TUNING } from './tuning.js';

const LIGHT = '#7fe9ff', OVER = 2.5, HAND = 30, STEPS = 12; // (OVER: how far over the ground it lies; HAND: how high on him the beam starts)
const GROWS = 300; // (ms, growing out to its size)
const tidy = v => Math.round(v * 10) / 10;

export function createLoftMark(scene, s) {
  const node = new BABYLON.TransformNode('loft-mark', scene), r = TUNING.loft.ring, mat = glow(scene, LIGHT);
  const ring = place(BABYLON.MeshBuilder.CreateTorus('loft-ring', { diameter: r * 2, thickness: 4, tessellation: 40 }, scene), mat, node);
  const dot = place(BABYLON.MeshBuilder.CreateCylinder('loft-dot', { diameter: 12, height: 2, tessellation: 20 }, scene), mat, node);
  const beam = place(BABYLON.MeshBuilder.CreateCylinder('loft-beam', { diameter: 2.5, height: 1, tessellation: 8 }, scene), mat, null);
  const feet = []; // (the squares of each thing in the air: one, or a group's)
  const footOf = i => {
    if (!feet[i]) {
      const foot = new BABYLON.TransformNode('loft-squares', scene);
      feet[i] = { foot, grid: createGrid(scene, 'loft-foot', foot, { seen: true }) };
    }
    return feet[i];
  };
  let grown = 0; // (it grows out as he goes up)
  for (const mesh of [ring, dot, beam]) mesh.isPickable = false;
  const show = (seen, held = false) => {
    node.setEnabled(seen);
    beam.setEnabled(held);
    ring.setEnabled(seen && !held);
    dot.setEnabled(seen && !held);
    if (!held) feet.forEach(({ grid }) => grid.hide());
  };
  show(false);
  // How far ahead of him that is, whether there is ground there or not: { x, z }.
  s.pointerAhead = () => {
    const { low, beta, far } = TUNING.loft, up = s.player.position.y - s.walker.ground + low * Math.sin(beta), { way } = s.loftWay;
    const d = Math.min(far, up * Math.tan(beta) + low * Math.cos(beta));
    return { x: Math.sin(way) * d, z: Math.cos(way) * d };
  };
  // Where the middle of the view meets the ground, as far toward it as there is ground.
  s.pointer = () => {
    if (!s.walker.lofty) return null;
    const p = s.player.position, spot = s.viewSpot(s.walker.ground), dx = spot.x - p.x, dz = spot.z - p.z;
    const part = Math.min(1, TUNING.loft.far / (Math.hypot(dx, dz) || 1)) / STEPS, at = i => ({ x: p.x + dx * part * i, z: p.z + dz * part * i });
    for (let i = STEPS; i > 0; i--) if (s.hasFloor?.(at(i)) !== false) return at(i);
    return at(0);
  };
  const groundAt = (x, z, from = s.player.position.y) => s.blockers.floorAt(x, z, from);
  // The squares lie flat, over the highest ground any of them is on.
  const squares = ({ at, turn, cells }, i) => {
    const { foot, grid } = footOf(i), c = Math.cos(turn), t = Math.sin(turn);
    const high = Math.max(...cells.map(q => groundAt(at.x + q.x * c + q.z * t, at.z - q.x * t + q.z * c)));
    foot.position.set(at.x, high, at.z);
    foot.rotation.y = turn;
    grid.show(cells.map(q => ({ x: tidy(q.x), z: tidy(q.z), w: tidy(q.w), d: tidy(q.d), bad: q.bad, round: q.round })));
  };
  const allSquares = lands => {
    lands.forEach(squares);
    feet.slice(lands.length).forEach(({ grid }) => grid.hide());
    return lands[0].at;
  };
  const aimBeam = ({ x, y, z }) => {
    const p = s.player.position, dx = x - p.x, dy = y - p.y - HAND, dz = z - p.z, flat = Math.hypot(dx, dz);
    beam.position.set(p.x + dx / 2, p.y + HAND + dy / 2, p.z + dz / 2);
    beam.scaling.y = Math.hypot(flat, dy);
    beam.rotation.set(Math.atan2(flat, dy), Math.atan2(dx, dz), 0);
  };
  return {
    node, ring,
    update(dtMs = 16) {
      const spot = s.pointer(), held = !!spot && !!s.aim?.landing;
      grown = spot ? Math.min(1, grown + dtMs / GROWS) : 0;
      if (!spot) return show(false);
      const at = held ? allSquares(s.aim.landings) : spot, out = grown * (2 - grown);
      show(true, held);
      node.position.set(at.x, groundAt(at.x, at.z) + OVER, at.z);
      node.scaling.set(out, 1, out);
      beam.visibility = 0.35 * out;
      if (held) aimBeam(s.player.forceTarget.position);
      return undefined;
    },
  };
}
