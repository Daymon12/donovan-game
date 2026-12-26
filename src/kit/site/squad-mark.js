// What shows which things are picked, up in build mode (squad.js): a golden ring on the ground round each, and the box while he stretches
// it, tinted and edged, laid the way he faces. createSquadMark(scene, s) gives { update() }.
import { glow, place } from '../paint.js';
import { TUNING } from './tuning.js';

const GOLD = '#ffd24a', OVER = 3, ROUND = 14, EDGE = 4;

export function createSquadMark(scene, s) {
  const gold = glow(scene, GOLD), rings = [], M = BABYLON.MeshBuilder;
  const node = new BABYLON.TransformNode('squad-box', scene);
  const slab = name => Object.assign(place(M.CreateBox(name, { width: 1, height: 0.5, depth: 1 }, scene), gold, node),
    { isPickable: false, renderingGroupId: 1 });
  const fill = slab('squad-fill'), edges = Array.from({ length: 4 }, () => slab('squad-edge'));
  fill.visibility = 0.18;
  node.setEnabled(false);
  const ring = i => rings[i] ??= Object.assign(place(M.CreateTorus('squad-ring', { diameter: 2, thickness: 0.1, tessellation: 40 }, scene), gold, null),
    { isPickable: false, renderingGroupId: 1 });
  const lay = (mesh, x, z, w, d) => { mesh.position.set(x, 0, z); mesh.scaling.set(Math.max(w, 1), 1, Math.max(d, 1)); };
  const drawBox = box => {
    node.setEnabled(!!box);
    if (!box) return;
    const c = Math.cos(box.way), t = Math.sin(box.way), dx = box.to.x - box.from.x, dz = box.to.z - box.from.z;
    const w = Math.abs(dx * c - dz * t), d = Math.abs(dx * t + dz * c), x = box.from.x + dx / 2, z = box.from.z + dz / 2;
    node.position.set(x, s.blockers.floorAt(x, z, s.player.position.y) + OVER, z);
    node.rotation.y = box.way;
    lay(fill, 0, 0, w, d);
    for (const [i, side] of [-1, 1].entries()) {
      lay(edges[i], 0, side * d / 2, w + EDGE, EDGE);
      lay(edges[i + 2], side * w / 2, 0, EDGE, d + EDGE);
    }
  };
  return {
    update() {
      const up = !!s.walker.lofty, marked = up ? s.squad.marked() : [];
      drawBox(up ? s.squad.box : null);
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
