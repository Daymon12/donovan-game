// What the device on his arm does besides scanning (S708): the blaster, digging or laying fences, whichever is on the main button
// (controls/areas.js toolOf). The main button points it (S710): hold(point) while it is pressed, release(tapped) when let go; tapped, it
// goes on till it has worked once, or finds nothing to work on. Digging takes the ground's top layer off, a square at a time (S707): of
// the squares ahead of him within reach the highest first, then the nearest, so a push along the ground peels it layer by layer, down to
// tan. Fencing lays a fence on the nearest edge between two layers ahead of him (S662), a log each; with no log he shakes;
// a see-through fence shows where, and a push glides it anywhere over the land: let go or held still there, it is laid (fence-shadow.js,
// S711); hold's push is how the finger pushes, { x, z } up to 1 long, or null. Pointing, he faces that way with his arm up, the device's beam on the spot.
// createHandTools(scene, s, game, blaster) gives { hold, release, worked(), firing, target, tool, update(dtMs), dispose() }.
import { toolOf } from '../controls/areas.js';
import { glow, modelRoot, place } from '../paint.js';
import { LAYERS } from '../../core/ground.js';
import { createFenceShadow } from './fence-shadow.js';
import { TUNING } from './tuning.js';

const T = TUNING.handTools;
const samples = Array.from({ length: Math.round((T.far - T.near) / T.step) + 1 }, (_, k) => T.near + k * T.step);

export function createHandTools(scene, s, game, blaster) {
  const { save } = game, { player } = s, root = modelRoot('hand-tool', scene), M = BABYLON.MeshBuilder;
  const mark = place(M.CreateBox('dig-mark', { width: 1, height: 1.5, depth: 1 }, scene), glow(scene, '#65e8ff'), root);
  mark.isPickable = false;
  mark.visibility = 0.45;
  mark.setEnabled(false);
  const shadow = createFenceShadow(scene, s); // (where the next fence goes, S711)
  let push = null, aim = null, wait = T.firstMs, target = null, was = null, did = 0, left = 0; // (did: worked since pressed; left: ms to go on after a tap)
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
      for (const point of shadow.spot ? [shadow.spot] : ahead()) {
        const edge = s.ground.edgeNear(point);
        if (edge && s.fences.freeAt(edge)) return { ...edge, key: `${edge.x},${edge.z}`, w: s.ground.size };
      }
      return null;
    },
  };
  const WORK = {
    dig: at => s.ground.brush(at),
    fence: at => s.fences.lay(at, player) && (s.cargo.refresh(), true), // (the log it cost is gone from where it lay)
  };
  const work = () => {
    const { tool } = api;
    if (!WORK[tool]?.(target)) return;
    did++;
    game.sound?.drum?.(tool === 'fence', 0.2);
    game.keep();
  };
  const still = () => {
    if (was !== null) Object.assign(player, { pointing: false, scanPoint: null });
    mark.setEnabled(false);
    shadow.hide();
    [was, target, wait] = [null, null, T.firstMs];
  };
  const api = {
    get tool() { return toolOf(save); },
    get target() { return target; },
    get firing() { return this.tool === 'blaster' ? blaster.firing : !!aim; },
    hold(point, pushed = null) {
      if (!aim || left) [did, left] = [0, 0];
      aim = { x: point.x, z: point.z };
      push = pushed;
      if (this.tool === 'blaster') blaster.hold(point);
      else blaster.release();
    },
    release(tapped = false) {
      if (tapped && aim && !did) return void (left = T.tapMs);
      blaster.release();
      if (shadow.spot && target && aim) work(); // (glided there: let go, it is laid, as the Force sets a thing down)
      shadow.hide();
      [aim, left] = [null, 0];
    },
    get spot() { return shadow.spot; }, // (where he has glided the shadow fence to, for the view to keep it in sight)
    worked: () => { did++; }, // (a shot left the blaster)
    update(dtMs) {
      const { tool } = this;
      if (left && (did || (left -= dtMs) <= 0)) this.release();
      if (!aim || tool === 'blaster' || s.force?.active) return still();
      const p = player.position;
      const fencing = tool === 'fence', gliding = fencing && shadow.glide(push, dtMs, aim, FIND.fence);
      target = s.ground ? FIND[tool]() : null;
      const shown = fencing ? shadow.show(target, aim) : shadow.hide();
      const at = target ?? shown ?? ahead()[0], y = s.ground?.heightAt(at.x, at.z) ?? p.y;
      Object.assign(player, { pointing: true, scanPoint: new BABYLON.Vector3(at.x, y + 1, at.z) });
      const facing = shadow.spot ?? aim;
      player.rotation.y = Math.atan2(facing.x - p.x, facing.z - p.z);
      mark.setEnabled(!!target && !fencing);
      if (target && !fencing) {
        mark.position.set(target.x, y + 1, target.z);
        mark.rotation.y = target.turn;
        mark.scaling.set(target.w * 0.96, 1, target.d);
      }
      if (gliding) wait = T.ms.fence; // (nothing is laid on the way)
      if (target?.key !== was) wait = Math.max(wait, was === null && !fencing ? T.firstMs : T.ms[tool]);
      was = target?.key ?? '';
      if ((wait -= dtMs) > 0 || !target) return;
      wait = T.ms[tool];
      work();
    },
    dispose() {
      still();
      shadow.dispose();
      root.dispose();
    },
  };
  return api;
}
