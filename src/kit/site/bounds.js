// How much ground a thing covers, as a box turned the way it stands: what he flies into up in build mode (squad.js) and what shows that it
// is selected (squad-mark.js). boundsOf(node) gives { x, z, turn, w, d }: its middle on the ground, and how wide and deep it is; what is in
// the model but not seen does not count. touches(bounds, spot, margin, rim) is whether spot is on it or at most margin beside it; rim: only
// its edge counts (a pen: he can fly about among its chickens without taking the pen).
const LEAST = 24; // (nothing is smaller than this: a chick could hardly be hit, or its bounds seen)
const known = new WeakMap();

// Its box in its own frame, measured once: { x, z, w, d }, x and z from its own spot to the middle.
function measure(node) {
  const at = node.getAbsolutePosition?.() ?? node.position, turn = node.rotation?.y ?? 0, c = Math.cos(turn), t = Math.sin(turn);
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  const meshes = [...(node.getChildMeshes?.() ?? []), node].filter(m => m.isEnabled?.() !== false && m.isVisible !== false && m.visibility !== 0
    && m.getTotalVertices?.() > 0);
  for (const mesh of meshes) {
    mesh.computeWorldMatrix?.(true);
    for (const p of mesh.getBoundingInfo?.().boundingBox?.vectorsWorld ?? []) {
      const dx = p.x - at.x, dz = p.z - at.z, x = dx * c - dz * t, z = dx * t + dz * c;
      [x0, x1, z0, z1] = [Math.min(x0, x), Math.max(x1, x), Math.min(z0, z), Math.max(z1, z)];
    }
  }
  if (x0 > x1) return { x: 0, z: 0, w: LEAST, d: LEAST };
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: Math.max(LEAST, x1 - x0), d: Math.max(LEAST, z1 - z0) };
}

export function boundsOf(node) {
  if (!known.has(node)) known.set(node, measure(node));
  const { x, z, w, d } = known.get(node), at = node.getAbsolutePosition?.() ?? node.position, turn = node.rotation?.y ?? 0;
  const c = Math.cos(turn), t = Math.sin(turn);
  return { x: at.x + x * c + z * t, z: at.z - x * t + z * c, turn, w, d };
}

export function touches({ x, z, turn, w, d }, spot, margin = 0, rim = false) {
  const c = Math.cos(turn), t = Math.sin(turn), dx = spot.x - x, dz = spot.z - z;
  const u = Math.abs(dx * c - dz * t) - w / 2, v = Math.abs(dx * t + dz * c) - d / 2, off = Math.max(u, v);
  return off <= margin && (!rim || off >= -margin);
}
