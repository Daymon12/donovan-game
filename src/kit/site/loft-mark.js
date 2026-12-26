// The crosshair: up on his jetpack (after the zoom button took him up) a ring of light lies on the ground ahead of him, in the middle of the
// view, with a thin beam to it from his hand. It is where things happen: digging and fences. It goes round the thing he would pick
// up (loft-aim.js), and while he holds one it is the squares that thing would take on the ground under it, white, or red where it
// cannot go. It never leaves the ground there is: at an edge it stops short. createLoftMark(scene, s) gives { node, ring, update() } and
// s.pointer(), the spot { x, z } in the middle of the view, or null while he is down.
import { glow, place } from '../paint.js';
import { createGrid } from '../grid.js';
import { TUNING } from './tuning.js';

const LIGHT = '#7fe9ff', OVER = 2.5, HAND = 30, STEPS = 12; // (OVER: how far over the ground it lies; HAND: how high on him the beam starts)
const GROWS = 300, SNAP = 140, ROUND = 10; // (ms, growing out to its size, and going to a thing; how far round that thing)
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
  let grown = 0, on = null, slid = 1, from = null, size = 1; // (grown: it grows out as he goes up; on: the thing it is round; slid: how far on its way there)
  for (const mesh of [ring, dot, beam]) mesh.isPickable = false;
  const show = (seen, held = false) => {
    node.setEnabled(seen);
    beam.setEnabled(seen);
    ring.setEnabled(seen && !held);
    dot.setEnabled(seen && !held && !on);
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
    grid.show(cells.map(q => ({ x: tidy(q.x), z: tidy(q.z), w: tidy(q.w), d: tidy(q.d), bad: q.bad })));
  };
  const allSquares = lands => {
    lands.forEach(squares);
    feet.slice(lands.length).forEach(({ grid }) => grid.hide());
    return lands[0].at;
  };
  // Where the ring lies: on its way to the thing picked, or back to the middle of the view.
  const ringAt = (spot, dtMs) => {
    const thing = s.aim?.selected ?? null, p = thing && (thing.getAbsolutePosition?.() ?? thing.position), to = p ?? spot;
    if (thing !== on) [on, slid, from] = [thing, 0, { x: node.position.x, z: node.position.z, size }];
    slid = grown < 1 ? 1 : Math.min(1, slid + dtMs / SNAP);
    const k = slid * (2 - slid), want = thing ? Math.max(1, (s.aim.sizeOf(thing) * 1.2 + ROUND) / r) : 1;
    size = slid < 1 ? from.size + (want - from.size) * k : want;
    return slid < 1 ? { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k } : { x: to.x, z: to.z };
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
      if (!spot) { [on, size] = [null, 1]; return show(false); }
      const at = held ? allSquares(s.aim.landings) : ringAt(s.squad?.box?.to ?? spot, dtMs), out = grown * (2 - grown);
      if (held) [on, slid, size] = [null, 1, 1];
      show(true, held);
      const under = on ? (on.getAbsolutePosition?.() ?? on.position).y + 20 : undefined; // (the floor it stands on, not a roof over it)
      node.position.set(at.x, groundAt(at.x, at.z, under) + OVER, at.z);
      node.scaling.set(out * size, 1, out * size);
      beam.visibility = 0.35 * out;
      aimBeam(held ? s.player.forceTarget.position : node.position);
      return undefined;
    },
  };
}
