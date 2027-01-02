// The bin: a small red one that stands on the ground beside what he holds of a board in the air in build mode. A tap on it takes all he
// holds off the board; undo brings it back. createBin(scene, s (the site), root, stock) gives { node, empty() (takes what he holds away;
// true when it did), gesture(g) (true when it was a tap on the bin), update() }.
import { partOf } from '../../core/squads.js';
import { modelRoot, place } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

const B = TUNING.bin;

function makeBin(scene, root) {
  const node = modelRoot('board-bin', scene), M = BABYLON.MeshBuilder, red = node.material(B.red), pale = node.material(B.pale);
  const round = (name, wide, top, high, paint, y) =>
    place(M.CreateCylinder(name, { diameterBottom: wide, diameterTop: top, height: high, tessellation: 20 }, scene), paint, node, 0, y, 0);
  const parts = [round('bin-foot', B.wide, B.wide, 2, red, 1), round('bin-can', 24, 32, 34, pale, 19), round('bin-lid', 38, 38, 5, red, 39)];
  for (const way of [1, -1]) { // (a cross on its lid: he sees it from above)
    const bar = place(M.CreateBox('bin-cross', { width: 28, height: 3, depth: 6 }, scene), pale, node, 0, 43, 0);
    bar.rotation.y = way * Math.PI / 4;
    parts.push(bar);
  }
  for (const mesh of parts) Object.assign(mesh, { bin: true, renderingGroupId: 1 }); // (seen through what stands before it)
  Object.assign(node, { kind: 'board-bin', parent: root });
  node.setEnabled(false);
  return node;
}

export function createBin(scene, s, root, stock) {
  const node = makeBin(scene, root), held = () => (s.walker.lofty && s.force?.active ? s.squad.aloft() : []);
  const empty = () => {
    const were = held(), parts = [];
    if (!were.length) return false;
    s.force.cancel(); // (all goes back where it stood, and is taken from there)
    const things = s.scannerStick.things().map(n => ({ kind: n.kind, at: n.getAbsolutePosition?.() ?? n.position, part: partOf(s.save, s.station, n) }));
    for (const { kind, x, z } of were) {
      const off = ({ at }) => Math.hypot(at.x - x, at.z - z), mine = t => t.kind === kind && t.part && typeof t.part === 'object';
      const [found] = things.filter(t => mine(t) && !parts.includes(t.part) && off(t) < B.near).sort((a, b) => off(a) - off(b));
      if (found) parts.push(found.part);
    }
    return stock.take(parts);
  };
  return {
    node, empty,
    gesture: ({ type, x, y }) => type === 'tap' && node.isEnabled() && !!scene.pick(x, y, m => m.bin)?.hit && (empty(), true),
    // To the right of it in the view, clear of its squares.
    update() {
      const some = held().length > 0, spot = some && s.aim.spot;
      node.setEnabled(!!spot);
      if (!spot) return;
      const { way } = s.loftWay, far = Math.max(...(s.aim.landing?.cells ?? [{ x: 0, z: 0, w: 0, d: 0 }])
        .map(c => Math.hypot(c.x, c.z) + Math.max(c.w, c.d) / 2)) + B.wide * 0.7, x = spot.x + Math.cos(way) * far, z = spot.z - Math.sin(way) * far;
      node.position.set(x, s.heightAt(x, z), z);
    },
  };
}
