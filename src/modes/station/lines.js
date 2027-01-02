// The thick line between the two boards of a side, and its button on the deck. Shut, a low wall of light stands along all of it and nobody
// walks or jets through; a tap on the button opens it from end to end (the whole wall sinks into the floor, and the line on the floor goes, so
// the two boards are one), another shuts it (it rises again). Nothing else marks the opening: no posts. Which are open is kept with the
// station (station.lines: { left, right }). Up in build mode he flies over them. With the boards put away there is no line, and the button rests.
// createLines(scene, { boards, K, root, blockers, lofty(), away(), pieces (the file's own meshes by name) }, station) gives { toggle(side),
// isOpen(side), nodes (the buttons, each with its side), update(dtMs) }.
import { glow, modelRoot, place } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

const L = TUNING.line, SIDES = ['left', 'right'];

function createLine(scene, side, { boards, K, root, blockers, lofty, away, pieces }, kept) {
  const [a, b] = boards.list.filter(q => q.side === side).sort((p, q) => p.x0 - q.x0), x = (a.x1 + b.x0) / 2, { z0, z1 } = a;
  const thick = L.thick / K, tall = L.tall / K, M = BABYLON.MeshBuilder, node = modelRoot(`line-${side}`, scene);
  node.parent = root;
  const light = glow(scene, L.color);
  light.alpha = L.seen;
  light.backFaceCulling = false;
  const wall = place(M.CreateBox('line-wall', { width: thick, height: tall, depth: z1 - z0 }, scene), light, node, x, tall / 2, (z0 + z1) / 2);
  wall.isPickable = false;
  const open = () => !!kept()[side], high = () => (lofty() ? tall : Infinity), strip = L.solid / K;
  blockers.add({ contains: (px, pz) => Math.abs(px - x) < strip && pz > z0 && pz < z1 && !open(), y0: -10, h: high });
  const at = (x1, z) => ({ x: x1, z });
  const button = makeButton(scene, side, at(TUNING.button.x / K, TUNING.button[side] / K), K, root);
  let out = open() ? 1 : 0, pressed = 0;
  return { side, open, button, press() { pressed = 1; },
    update(dtMs) {
      const want = open() ? 1 : 0;
      out += Math.max(-dtMs / L.ms, Math.min(dtMs / L.ms, want - out));
      pressed = Math.max(0, pressed - dtMs / TUNING.button.ms);
      const left = 1 - out * out * (3 - 2 * out);
      wall.scaling.y = Math.max(0.001, left);
      wall.position.y = tall * left / 2;
      const there = !away();
      wall.setEnabled(there && left > 0.01);
      pieces(`line-${side}`).forEach(m => m.setEnabled(there && left > 0.01));
      pieces(`gap-${side}`).forEach(m => m.setEnabled(there && left <= 0.01));
      button.show(open(), pressed);
    } };
}

// The button is in the owner's model; here is what the finger finds over it, and a ring that says how the line is.
function makeButton(scene, side, { x, z }, K, root) {
  const B = TUNING.button, M = BABYLON.MeshBuilder, node = modelRoot(`line-button-${side}`, scene), y = B.y / K;
  Object.assign(node, { kind: 'line-button', side, parent: root });
  node.position.set(x, 0, z);
  const looks = { open: glow(scene, B.open), shut: glow(scene, B.shut) };
  const ring = place(M.CreateTorus('line-ring', { diameter: B.wide / K, thickness: B.ring / K, tessellation: 40 }, scene), looks.shut, node, 0, y, 0);
  const touch = place(M.CreateCylinder('line-touch', { diameter: B.touch / K, height: B.high / K }, scene), looks.shut, node, 0, y, 0);
  touch.visibility = 0;
  return { node, show(open, pressed) {
    ring.material = open ? looks.open : looks.shut;
    const k = 1 + 0.35 * Math.sin(pressed * Math.PI);
    ring.scaling.set(k, 1, k);
  } };
}

export function createLines(scene, parts, station) {
  const kept = () => (station.lines ??= {}), lines = SIDES.map(side => createLine(scene, side, parts, kept)), of = side => lines.find(l => l.side === side);
  return { nodes: lines.map(l => l.button.node), isOpen: side => of(side).open(),
    toggle(side) {
      if (parts.away()) return of(side).open();
      kept()[side] = !kept()[side];
      of(side).press();
      return kept()[side];
    },
    update(dtMs) { lines.forEach(l => l.update(dtMs)); } };
}
