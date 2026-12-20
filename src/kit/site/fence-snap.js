// Where a fence snaps to (S711): nearestEdge(ground, point, reach, along) is the edge between two layers of ground nearest point, within
// reach of any part of it: { x, z, turn }, or null. along: a way { x, z } of length 1, optional: only edges that run that way count.
const STRAIGHT = 0.8; // (how nearly along it an edge has to run: within about 37 degrees)

export function nearestEdge(ground, point, reach, along = null) {
  const S = ground.size, { i, j } = ground.squareOf(point), n = Math.ceil(reach / S);
  let best = null, least = Infinity;
  for (let a = i - n; a <= i + n; a++) for (let b = j - n; b <= j + n; b++) {
    const m = ground.middle(a, b), side = S / 2 - 1;
    for (const [dx, dz] of [[side, 0], [-side, 0], [0, side], [0, -side]]) {
      const edge = ground.edgeNear({ x: m.x + dx, z: m.z + dz });
      if (!edge) continue;
      const ux = Math.cos(edge.turn), uz = -Math.sin(edge.turn), x = point.x - edge.x, z = point.z - edge.z;
      if (along && Math.abs(along.x * ux + along.z * uz) < STRAIGHT) continue;
      const t = Math.max(-S / 2, Math.min(S / 2, x * ux + z * uz)), off = Math.hypot(x - t * ux, z - t * uz);
      const far = off + Math.hypot(x, z) / 1000; // (as near as each other, at a corner: the one whose middle is nearer)
      if (off <= reach && far < least) [best, least] = [edge, far];
    }
  }
  return best;
}
