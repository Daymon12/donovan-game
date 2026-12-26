// What the device on his arm does besides scanning (S708): the blaster, digging or laying fences, whichever is on the main button
// (controls/areas.js toolOf). The main button holds it (S710): hold(point) while it is pressed, release(tapped) when let go. Digging
// works on the ground under him (dig-under.js). Fencing lays a fence on the nearest edge between two layers ahead of him (S662), a log
// each, and tapped goes on till it has laid one; with no log he shakes. Fencing, he faces that way with his arm up, the device's beam on
// the spot. createHandTools(scene, s, game, blaster) gives { hold, release, worked(), firing, target, tool, update(dtMs), dispose() }.
import { toolOf } from '../controls/areas.js';
import { glow, modelRoot, place } from '../paint.js';
import { createDigUnder } from './dig-under.js';
import { TUNING } from './tuning.js';

const T = TUNING.handTools;
const samples = Array.from({ length: Math.round((T.far - T.near) / T.step) + 1 }, (_, k) => T.near + k * T.step);

export function createHandTools(scene, s, game, blaster) {
  const { save } = game, { player } = s, root = modelRoot('hand-tool', scene), M = BABYLON.MeshBuilder;
  root.parent = s.root ?? null;
  const mark = place(M.CreateBox('fence-mark', { width: 1, height: 2, depth: 1 }, scene), glow(scene, '#65e8ff'), root);
  mark.isPickable = false;
  mark.visibility = 0.5;
  mark.setEnabled(false);
  let aim = null, wait = T.firstMs, target = null, was = null, did = 0, left = 0; // (did: worked since pressed; left: ms to go on after a tap)
  const ahead = () => {
    const spot = s.pointer?.(), near = (s.ground?.size ?? 0) * 0.8; // (up on his jetpack: at the pointer, or right beside it)
    if (spot) return [spot, ...[[0, 1], [1, 0], [0, -1], [-1, 0]].map(([x, z]) => ({ x: spot.x + x * near, z: spot.z + z * near }))];
    const p = player.position, d = Math.hypot(aim.x - p.x, aim.z - p.z) || 1;
    return samples.map(r => ({ x: p.x + (aim.x - p.x) / d * r, z: p.z + (aim.z - p.z) / d * r }));
  };
  // Where fencing would work now: { x, z, key, w, d, turn }, or null.
  const FIND = {
    fence() {
      for (const point of ahead()) {
        const edge = s.ground.edgeNear(point);
        if (edge && s.fences.freeAt(edge)) return { ...edge, key: `${edge.x},${edge.z}`, w: s.ground.size, d: 5 };
      }
      return null;
    },
  };
  // Lays a fence and keeps it for undo, which takes it up again and gives back what it cost.
  const layFence = at => {
    const { station } = s, kept = () => structuredClone({ fences: station.fences, storages: station.storages, loose: station.floor?.loose });
    const before = kept();
    if (!s.fences.lay(at, player)) return false;
    s.cargo.refresh(); // (the log it cost is gone from where it lay)
    s.history?.record({ undo: () => {
      const { fences, storages, loose } = structuredClone(before);
      Object.assign(station, { fences, storages });
      if (station.floor) station.floor.loose = loose;
      s.fences.refresh();
      s.storages?.refresh?.();
      s.cargo.refresh();
      game.keep();
    } });
    return true;
  };
  const still = () => {
    if (was !== null) Object.assign(player, { pointing: false, scanPoint: null });
    mark.setEnabled(false);
    [was, target, wait] = [null, null, T.firstMs];
  };
  const dig = createDigUnder(scene, s, game, root);
  const isBlaster = t => t !== 'dig' && t !== 'fence';
  // The fence: his arm out at the nearest edge ahead, the beam on it, laid when the wait is over.
  const fencing = dtMs => {
    const p = player.position;
    target = s.ground ? FIND.fence() : null;
    const beam = target ?? ahead()[0], y = s.ground?.heightAt(beam.x, beam.z) ?? p.y;
    Object.assign(player, { pointing: true, scanPoint: new BABYLON.Vector3(beam.x, y + 1, beam.z) });
    const to = s.pointer?.() ?? aim;
    player.rotation.y = Math.atan2(to.x - p.x, to.z - p.z);
    mark.setEnabled(!!target);
    if (target) {
      mark.position.set(target.x, y + 1, target.z);
      mark.rotation.y = target.turn;
      mark.scaling.set(target.w * 0.96, 1, target.d);
    }
    if (target?.key !== was) wait = was === null ? T.firstMs : Math.max(wait, T.ms.fence);
    was = target?.key ?? '';
    if ((wait -= dtMs) > 0 || !target) return;
    wait = T.ms.fence;
    if (!layFence(target)) return;
    did++;
    game.sound?.drum?.(true, 0.2);
    game.keep();
  };
  return {
    get tool() { return toolOf(save); },
    get target() { return target; },
    get firing() { return isBlaster(this.tool) ? blaster.firing : !!aim; },
    hold(point) {
      if (!aim || left) [did, left] = [0, 0];
      aim = { x: point.x, z: point.z };
      if (isBlaster(this.tool)) return void blaster.hold(point);
      blaster.release();
      if (this.tool === 'dig') dig.press();
    },
    release(tapped = false) {
      if (tapped && this.tool === 'fence' && aim && !did) return void (left = Math.max(450, T.tapMs));
      dig.release(tapped);
      blaster.release();
      [aim, left] = [null, 0];
    },
    worked: () => { did++; }, // (a shot left the blaster)
    update(dtMs) {
      const { tool } = this;
      if (left && (did || (left -= dtMs) <= 0)) this.release();
      if (tool === 'dig' && !s.force?.active) {
        still();
        return void dig.update();
      }
      dig.hide();
      if (!aim || isBlaster(tool) || s.force?.active) return still();
      fencing(dtMs);
    },
    dispose() {
      still();
      dig.hide();
      root.dispose();
    },
  };
}
