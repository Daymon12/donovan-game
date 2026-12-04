// Docks built from the flying ship (S294, S297), standing on their own: each is the dock's metal frame (scaffold.js drawScaffold)
// where it was let go, with solid legs. The flying ship lands at the nearest dock (flight.js): at a built one the two swap, so the
// ship's own spot (its scaffold, ladder, workbench, circles and parking squares) is there and the dock it left stands on its own
// (core/docks.js moveToDock). createBuiltDocks(scene, s, game) gives { nodes(), spots(), refresh(), swapTo(i) }.
import { modelRoot } from '../paint.js';
import { docksOf, moveToDock } from '../../core/docks.js';
import { drawScaffold, SCAFFOLD_LEGS } from './scaffold.js';
import { TUNING } from './tuning.js';

// A dock's frame on its own (or grey, for the ship's buildings circle), its middle where the ship's would be.
export function makeDockFrame(scene, { grey = false } = {}) {
  const root = modelRoot('built-dock', scene);
  drawScaffold(scene, root, { grey });
  root.kind = 'built-dock';
  return root;
}

export function createBuiltDocks(scene, s, game) {
  const { save, station } = s;
  let shown = [];
  const inFrame = (at, x, z) => { // (x, z in the dock's own frame)
    const c = Math.cos(at.turn ?? 0), t = Math.sin(at.turn ?? 0), dx = x - at.x, dz = z - at.z;
    return { x: dx * c - dz * t, z: dx * t + dz * c };
  };
  const onLeg = (x, z) => docksOf(station).some(at => {
    const p = inFrame(at, x, z);
    return SCAFFOLD_LEGS.some(l => Math.abs(p.x - l.x) <= l.w / 2 && Math.abs(p.z - l.z) <= l.d / 2);
  });
  s.blockers.add({ contains: onLeg, h: TUNING.scaffold.height });
  const api = {
    nodes: () => shown,
    // Where each built dock stands ({ x, z, turn }).
    spots: () => docksOf(station),
    refresh() {
      shown.forEach(n => n.dispose());
      shown = docksOf(station).map((at, i) => {
        const node = makeDockFrame(scene);
        node.dock = i;
        node.position.set(at.x, 0, at.z);
        node.rotation.y = at.turn ?? 0;
        return node;
      });
    },
    // The ship lands at built dock i: its spot moves there, and the one it left is a built dock.
    swapTo(i) {
      if (!moveToDock(save, station, i, s.layout.get('ship'))) return false;
      api.refresh();
      game.keep();
      return true;
    },
  };
  api.refresh();
  return api;
}
