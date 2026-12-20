// What the device on his arm does in gun mode (S708): the blaster, digging or laying fences, equipped on one of the two pads (S709) and
// kept in the save (controls/areas.js toolOf). The right thumbstick points it: hold(point) while it is pushed, release() when let go,
// whichever tool it is. Digging takes the ground's top layer off, a square at a time (S707): of the squares ahead of him within reach the
// highest first, then the nearest, so a push along the ground peels it layer by layer, down to tan. Fencing lays a fence on the nearest
// edge between two layers ahead of him (S662), a log each; with no log he shakes. Pointing, he faces that way with his arm up, the
// device's beam on the spot. createHandTools(scene, s, game, blaster) gives { hold, release, firing, target, tool, update(dtMs), dispose() }.
import { toolOf } from '../controls/areas.js';
import { glow, modelRoot, place } from '../paint.js';
import { LAYERS } from '../../core/ground.js';
import { TUNING } from './tuning.js';

const T = TUNING.handTools;
const samples = Array.from({ length: Math.round((T.far - T.near) / T.step) + 1 }, (_, k) => T.near + k * T.step);

export function createHandTools(scene, s, game, blaster) {
  const { save } = game, { player } = s, root = modelRoot('hand-tool', scene), M = BABYLON.MeshBuilder;
  const mark = place(M.CreateBox('dig-mark', { width: 1, height: 1.5, depth: 1 }, scene), glow(scene, '#65e8ff'), root);
  mark.isPickable = false;
  mark.visibility = 0.45;
  mark.setEnabled(false);
  let aim = null, wait = T.firstMs, target = null, was = null;
  const ahead = () => {
    const p = player.position, d = Math.hypot(aim.x - p.x, aim.z - p.z) || 1;
    return samples.map(r => ({ x: p.x + (aim.x - p.x) / d * r, z: p.z + (aim.z - p.z) / d * r }));
  };
  // Where each tool would work now: { x, z, y, key, w, d, turn }, or null.
  const FIND = {
    dig() {
      const squares = new Map();
      for (const point of ahead()) {
        const layer = LAYERS.indexOf(s.ground.colourAt(point)), { i, j } = s.ground.squareOf(point), key = `${i},${j}`;
        if (layer >= 0 && layer < LAYERS.length - 1 && !squares.has(key) && s.ground.canDig(i, j)) squares.set(key, { layer, i, j, key });
      }
      const [best] = [...squares.values()].sort((a, b) => a.layer - b.layer); // (the sort keeps the nearest first)
      return best && { ...s.ground.middle(best.i, best.j), key: `${best.key}:${best.layer}`, w: s.ground.size, d: s.ground.size, turn: 0 };
    },
    fence() {
      for (const point of ahead()) {
        const edge = s.ground.edgeNear(point);
        if (edge && s.fences.freeAt(edge)) return { ...edge, key: `${edge.x},${edge.z}`, w: s.ground.size, d: 5 };
      }
      return null;
    },
  };
  const WORK = {
    dig: at => s.ground.brush(at),
    fence: at => s.fences.lay(at, player) && (s.cargo.refresh(), true), // (the log it cost is gone from where it lay)
  };
  const still = () => {
    if (was !== null) Object.assign(player, { pointing: false, scanPoint: null });
    mark.setEnabled(false);
    [was, target, wait] = [null, null, T.firstMs];
  };
  return {
    get tool() { return toolOf(save); },
    get target() { return target; },
    get firing() { return this.tool === 'blaster' ? blaster.firing : !!aim; },
    hold(point) {
      if (this.tool === 'blaster') return blaster.hold(point);
      blaster.release();
      aim = { x: point.x, z: point.z };
    },
    release() {
      blaster.release();
      aim = null;
    },
    update(dtMs) {
      const { tool } = this;
      if (!aim || tool === 'blaster' || s.force?.active) return still();
      const p = player.position;
      target = s.ground ? FIND[tool]() : null;
      const at = target ?? ahead()[0], y = s.ground?.heightAt(at.x, at.z) ?? p.y;
      Object.assign(player, { pointing: true, scanPoint: new BABYLON.Vector3(at.x, y + 1, at.z) });
      player.rotation.y = Math.atan2(aim.x - p.x, aim.z - p.z);
      mark.setEnabled(!!target);
      if (target) {
        mark.position.set(target.x, y + 1, target.z);
        mark.rotation.y = target.turn;
        mark.scaling.set(target.w * 0.96, 1, target.d);
      }
      if (target?.key !== was) wait = Math.max(wait, was === null ? T.firstMs : T.ms[tool]);
      was = target?.key ?? '';
      if ((wait -= dtMs) > 0 || !target) return;
      wait = T.ms[tool];
      if (!WORK[tool](target)) return;
      game.sound?.drum?.(tool === 'fence', 0.2);
      game.keep();
    },
    dispose() {
      still();
      root.dispose();
    },
  };
}
