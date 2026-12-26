// What shows which things are picked, up in build mode (squad.js): a golden ring on the ground round each, and the lasso while he draws it:
// a golden line where the crosshair or his finger went, and a thin one straight back to where it began, which closes it.
// createSquadMark(scene, s) gives { update() }.
import { glow, place } from '../paint.js';

const GOLD = '#ffd24a', OVER = 3, ROUND = 14, WIDE = 7, THIN = 2.5;

// The flat strips along these lines, as one mesh's points and triangles: lines, [from, to, how wide] each, heights by up(x, z).
export function strips(lines, up) {
  const positions = [], indices = [], normals = [];
  for (const [a, b, wide] of lines) {
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1, x = (b.x - a.x) / d * wide / 2, z = (b.z - a.z) / d * wide / 2, n = positions.length / 3;
    // (each goes on half its width at both ends, so a bend has no gap)
    for (const [p, along, side] of [[a, -1, -1], [a, -1, 1], [b, 1, 1], [b, 1, -1]]) {
      positions.push(p.x + x * along - z * side, up(p.x, p.z), p.z + z * along + x * side);
      normals.push(0, 1, 0);
    }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  return { positions, indices, normals };
}

export function createSquadMark(scene, s) {
  const gold = glow(scene, GOLD), rings = [], M = BABYLON.MeshBuilder;
  const lasso = Object.assign(new BABYLON.Mesh('squad-lasso', scene), { material: gold, isPickable: false, renderingGroupId: 1 });
  gold.backFaceCulling = false;
  lasso.setEnabled(false);
  const ring = i => rings[i] ??= Object.assign(place(M.CreateTorus('squad-ring', { diameter: 2, thickness: 0.1, tessellation: 40 }, scene), gold, null),
    { isPickable: false, renderingGroupId: 1 });
  const drawLasso = points => {
    lasso.setEnabled(!!points);
    if (!points) return;
    const now = s.squad.tip, all = [...points, { x: now.x, z: now.z }], high = s.player.position.y;
    const lines = [...points.map((p, i) => [p, all[i + 1], WIDE]), [all.at(-1), all[0], THIN]];
    Object.assign(new BABYLON.VertexData(), strips(lines, (x, z) => s.blockers.floorAt(x, z, high) + OVER)).applyToMesh(lasso, true);
    lasso.refreshBoundingInfo?.();
  };
  return {
    update() {
      const up = !!s.walker.lofty, marked = up ? s.squad.marked() : [];
      drawLasso(up ? s.squad.line : null);
      marked.forEach((thing, i) => {
        const p = thing.getAbsolutePosition?.() ?? thing.position, r = s.aim.sizeOf(thing) * 1.2 + ROUND, mesh = ring(i);
        mesh.setEnabled(true);
        mesh.position.set(p.x, s.blockers.floorAt(p.x, p.z, p.y + 20) + OVER, p.z);
        mesh.scaling.set(r, 30, r);
      });
      rings.slice(marked.length).forEach(mesh => mesh.setEnabled(false));
    },
  };
}
