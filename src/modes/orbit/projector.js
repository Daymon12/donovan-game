// The projector (S521, S524): two nubs slide out from under the ends of the ship's lower rooms, and a wide blue see-through grid spreads
// from their tips: first a line of light to both sides, then away from the ship. Its border names its squares (S526). What is projected
// (show) grows up out of it, and goes down again before the grid does; with nothing to show there is the grid alone. A tap on
// the screen in the left room opens or shuts it. createProjector(scene, root) gives { holds(name), add(mesh), set(header), show(node),
// toggle(), open(), edge(), out (how far open, 0 to 1), parts, update(dtMs) }.
import { TUNING } from './tuning.js';

const smooth = t => t * t * (3 - 2 * t);
// How far through its own stretch of the opening a part is. (from, to: 0 to 1)
const through = (t, [from, to]) => smooth(Math.max(0, Math.min(1, (t - from) / (to - from))));

export function createProjector(scene, root) {
  const P = TUNING.projector, nodes = {};
  const base = new BABYLON.TransformNode('projector', scene);
  base.parent = root;
  for (const name of ['nub-left', 'nub-right', 'floor']) {
    nodes[name] = new BABYLON.TransformNode(name, scene);
    nodes[name].parent = base;
  }
  const [x0, x1, y0, y1, z0, z1] = P.touch;
  const touch = BABYLON.MeshBuilder.CreateBox('projector-touch', { width: x1 - x0, height: y1 - y0, depth: z1 - z0 }, scene);
  Object.assign(touch, { kind: 'projector', parent: base });
  touch.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  touch.visibility = 0;
  const parts = { nubs: [nodes['nub-left'], nodes['nub-right']], floor: nodes.floor };
  // (slide: how far each nub goes in; edge: the middle of the grid's back edge; up: how far what is shown has grown out of it)
  let slide = {}, edge = [0, 0, 0], out = 0, want = 0, shown = null, up = 0;
  const put = () => {
    const k = 1 - through(out, P.nubs), { floor } = parts;
    for (const node of parts.nubs) node.position.set(...(slide[node.name] ?? [0, 0, 0]).map(far => far * k));
    const wide = through(out, P.wide), deep = Math.max(through(out, P.deep), P.line);
    floor.setEnabled(wide > 0);
    floor.scaling.set(Math.max(wide, 0.0001), 1, deep);
    floor.position.set(edge[0] * (1 - floor.scaling.x), 0, edge[2] * (1 - deep)); // (that edge stays where it is)
    if (!shown) return;
    shown.setEnabled(up > 0);
    shown.scaling.y = Math.max(smooth(up), 0.0001);
  };
  put();
  return {
    parts,
    holds: name => name in nodes,
    add(mesh) {
      mesh.parent = nodes[mesh.name];
      mesh.isPickable = true;
    },
    set(header) { // (from the ship's file)
      ({ slide, edge } = header);
      put();
    },
    edge: () => edge,
    get out() {
      return out;
    },
    // What is projected: a node of its own, standing on the blue floor; null for nothing.
    show(node) {
      shown?.setEnabled(false);
      shown = node;
      up = 0;
      if (node) node.parent = base;
      put();
    },
    toggle() {
      want = want ? 0 : 1;
    },
    open() {
      want = 1;
    },
    update(dtMs) {
      const rise = shown && want && out === 1 ? 1 : 0;
      if (out === want && up === rise) return;
      if (!want && up > 0) up = Math.max(0, up - dtMs / P.rise);
      else if (out !== want) out = want ? Math.min(1, out + dtMs / P.ms) : Math.max(0, out - dtMs / P.ms);
      else up = Math.min(1, up + dtMs / P.rise);
      put();
    },
  };
}
