// The pause: a round button on the deck beside each line's own stops everything on that side's two boards just as it is, and lets it go on
// with another tap. Kept for each spot (station.paused: { spot: true }), for a board that is put away is always stopped and one that is
// opened always goes on (sets.js calls thaw). What lives on the land asks still(x, z) (the site's own hook). He builds on a stopped board as
// on any, and what he puts there waits too. A stopped board lies under a thin sheet of ice.
// createPause(scene, { boards, K, root, here(spot) }, station) gives { still(x, z), frozen(spot), sideFrozen(side) (all that is out
// there), toggle(side) (false: no board is out there), thaw(spot), nodes (the buttons, each with its side), update(dtMs) }.
import { glow, modelRoot, place } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

const P = TUNING.pause, SIDES = ['left', 'right'];

// Like the line's button in the owner's model: two bars while all goes on, a triangle (go on) and amber while it is stopped.
function makeButton(scene, side, { K, root }) {
  const M = BABYLON.MeshBuilder, node = modelRoot(`pause-button-${side}`, scene), cyl = (name, wide, high, y, paint) =>
    place(M.CreateCylinder(name, { diameter: wide / K, height: high / K, tessellation: 40 }, scene), paint, node, 0, y / K, 0);
  const white = node.material(P.base, { shine: 0.1 }), dark = node.material(P.ink, { shine: 0 }), looks = { on: glow(scene, P.on), off: glow(scene, P.off) };
  Object.assign(node, { kind: 'pause-button', side, parent: root });
  node.position.set(P.x / K, 0, P[side] / K);
  cyl('pause-foot', P.wide, P.high, P.y + P.high / 2, white);
  const top = cyl('pause-top', P.wide * 0.78, P.high, P.y + P.high, looks.on), up = (P.y + P.high * 1.55) / K;
  const ring = place(M.CreateTorus('pause-ring', { diameter: P.wide * 1.12 / K, thickness: P.ring / K, tessellation: 40 }, scene), looks.on, node,
    0, P.y / K, 0);
  const bar = { width: 0.12 / K, height: 0.03 / K, depth: 0.34 / K };
  const bars = [-1, 1].map(k => place(M.CreateBox('pause-bar', bar, scene), dark, node, k * 0.13 / K, up, 0));
  const go = place(M.CreateCylinder('pause-go', { diameter: 0.5 / K, height: 0.03 / K, tessellation: 3 }, scene), dark, node, 0, up, 0);
  go.rotation.y = side === 'left' ? 0 : Math.PI; // (it points to the right of him who faces the boards)
  const touch = cyl('pause-touch', P.touch, 0.5, P.y + 0.1, white);
  touch.visibility = 0;
  return { node, show(stopped, there, pressed) {
    top.material = ring.material = stopped ? looks.off : looks.on;
    bars.forEach(b => b.setEnabled(!stopped));
    go.setEnabled(stopped);
    top.visibility = ring.visibility = there ? 1 : P.rest;
    const k = 1 + 0.3 * Math.sin(pressed * Math.PI);
    ring.scaling.set(k, 1, k);
  } };
}

function makeIce(scene, b, K, root) {
  const paint = glow(scene, P.ice), high = P.deep / K;
  paint.alpha = P.seen;
  const mesh = BABYLON.MeshBuilder.CreateBox('board-ice', { width: b.x1 - b.x0, height: high, depth: b.z1 - b.z0 }, scene);
  Object.assign(mesh, { material: paint, parent: root, isPickable: false });
  mesh.position.set((b.x0 + b.x1) / 2, high / 2, (b.z0 + b.z1) / 2);
  return mesh;
}

export function createPause(scene, parts, station) {
  const { boards, K, root, here } = parts, kept = () => (station.paused ??= {});
  const out = side => boards.list.map((b, n) => n).filter(n => boards.list[n].side === side && here(n));
  const frozen = spot => spot >= 0 && here(spot) && !!kept()[spot], still = (x, z) => frozen(boards.spotAt(x, z));
  const sideFrozen = side => out(side).length > 0 && out(side).every(frozen);
  const buttons = SIDES.map(side => ({ side, pressed: 0, ...makeButton(scene, side, { K, root }) }));
  const ice = boards.list.map(b => ({ mesh: makeIce(scene, b, K, root), k: null }));
  return {
    still, frozen, sideFrozen,
    nodes: buttons.map(b => b.node),
    thaw(spot) { delete kept()[spot]; },
    toggle(side) {
      const spots = out(side), stop = !sideFrozen(side);
      if (!spots.length) return false;
      for (const spot of spots) if (stop) kept()[spot] = true; else delete kept()[spot];
      buttons.find(b => b.side === side).pressed = 1;
      return true;
    },
    update(dtMs) {
      for (const b of buttons) {
        b.pressed = Math.max(0, b.pressed - dtMs / P.ms);
        b.show(sideFrozen(b.side), out(b.side).length > 0, b.pressed);
      }
      ice.forEach((one, n) => {
        const want = frozen(n) ? 1 : 0;
        one.k = one.k === null ? want : one.k + Math.max(-dtMs / P.ms, Math.min(dtMs / P.ms, want - one.k));
        one.mesh.setEnabled(one.k > 0);
        one.mesh.visibility = one.k;
      });
    },
  };
}
