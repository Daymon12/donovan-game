// What the device on his arm does besides scanning (S708): the blaster, digging or laying fences, whichever is on the main button
// (controls/areas.js toolOf). The main button holds it (S710): hold(point) while it is pressed, release(tapped) when let go. Digging works
// on the ground under him (dig-under.js). Fencing lays a fence on the nearest edge between two layers ahead of him (S662), a log each, and
// tapped on foot goes on a moment till it has laid one; with no log he shakes. A see-through fence stands where the next one goes, red when
// he has no log for it: up in build mode all the time, on the edge nearest the pointer; there the main button held goes on laying along
// that edge, round its corners too, the way he flies, and one undo takes it all up. A click on a fence or gate there, golden under the
// pointer, takes it down; gate() puts one in the hole at the pointer. Fencing, he faces that way with his arm up, the beam on the spot.
// createHandTools(scene, s, game, blaster) gives { hold, release, worked(), firing, target, tool, update(dtMs), dispose() }.
import { toolOf } from '../controls/areas.js';
import { glow, modelRoot } from '../paint.js';
import { canBuild } from '../../core/storage.js';
import { createDigUnder } from './dig-under.js';
import { makeFence } from './fences.js';
import { TUNING } from './tuning.js';

const T = TUNING.handTools;
const samples = Array.from({ length: Math.round((T.far - T.near) / T.step) + 1 }, (_, k) => T.near + k * T.step);

export function createHandTools(scene, s, game, blaster) {
  const { save } = game, { player } = s, root = modelRoot('hand-tool', scene);
  root.parent = s.root ?? null;
  const looks = { free: glow(scene, '#65e8ff'), red: glow(scene, '#ff3b3b'), gold: glow(scene, '#ffd45e') };
  let ghost = null, made = '', meshes = []; // (made again only when it is another size or kind)
  const within = mesh => { for (let n = mesh; n; n = n.parent) if (n === ghost) return true; return false; };
  // The fence to be, standing on edge at, or a little bigger and golden round the one a click takes down (at.fence); none: put away.
  const show = at => {
    if (!at) return void ghost?.setEnabled(false);
    const kind = at.fence?.kind ?? 'fence', look = at.fence ? looks.gold : canBuild(s.station, 'fence') ? looks.free : looks.red;
    if (made !== `${kind},${at.w}`) {
      ghost?.dispose();
      [ghost, made] = [makeFence(scene, { len: at.w, kind }), `${kind},${at.w}`];
      Object.assign(ghost, { name: 'fence-ghost', kind: null, parent: root });
      meshes = ghost.getChildMeshes?.() ?? scene.meshes.filter(within);
    }
    for (const mesh of meshes) Object.assign(mesh, { material: look, visibility: 0.55, isPickable: false });
    ghost.scaling.set(1, at.fence ? 1.05 : 1, at.fence ? 1.4 : 1);
    ghost.position.set(at.x, s.fences.heightOn(at), at.z);
    ghost.rotation.y = at.turn;
    ghost.setEnabled(true);
  };
  let aim = null, wait = T.firstMs, target = null, was = null, did = 0, left = 0; // (did: worked since pressed; left: ms to go on after a tap)
  const ahead = () => {
    const p = player.position, d = Math.hypot(aim.x - p.x, aim.z - p.z) || 1;
    return samples.map(r => ({ x: p.x + (aim.x - p.x) / d * r, z: p.z + (aim.z - p.z) / d * r }));
  };
  // Where fencing would work now, up on his jetpack by the pointer: { x, z, key, w, turn }, or null.
  const find = () => {
    if (!s.ground) return null;
    const spot = s.pointer?.(), mine = edge => edge && { ...edge, key: `${edge.x},${edge.z}`, w: s.ground.size };
    if (spot) {
      const edge = s.fences.nearest(spot);
      return edge && s.fences.freeAt(edge) ? mine(edge) : null;
    }
    return mine(ahead().map(point => s.ground.edgeNear(point)).find(edge => edge && s.fences.freeAt(edge)) ?? null);
  };
  // Does what changes the fences, and keeps it for undo, which puts them and what they cost back; more: part of the one before.
  const change = (work, more = false) => {
    const { station } = s, kept = () => structuredClone({ fences: station.fences, storages: station.storages, loose: station.floor?.loose });
    const before = kept();
    if (!work()) return false;
    s.storages?.refresh?.();
    s.cargo.refresh(); // (the logs it cost are gone from where they lay, or back)
    if (more) return true; // (the first of them undoes them all)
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
  let fresh = null; // (the fence just laid: not golden till the pointer has left it)
  const layFence = (at, more) => change(() => s.fences.lay(at, player), more) && !!(fresh = s.station.fences.at(-1));
  const takeDown = fence => !!fence && change(() => s.fences.take(fence)) && (game.sound?.drum?.(false, 0.2), true);
  // The fence a click would take down now: at the pointer, with no free edge nearer.
  const doomed = () => {
    const spot = s.pointer?.(), fence = spot && s.ground && !find() ? s.fences.standing(spot) : null;
    if (fence !== fresh) fresh = null;
    return fence;
  };
  const golden = fence => (fence && !fresh ? { x: fence.x, z: fence.z, turn: fence.turn ?? 0, w: fence.len ?? TUNING.fence.w, fence } : null);
  // Up on his jetpack: the edge at the pointer, and from there on along it after the pointer, each with a fence.
  let run = null; // (the edge it has come to)
  const follow = spot => {
    let edge = run ? s.fences.next(run, spot) : s.fences.nearest(spot);
    for (; edge; edge = s.fences.next(edge, spot)) {
      if (s.fences.freeAt(edge)) {
        if (!layFence(edge, did > 0)) return { ...edge, w: s.ground.size }; // (it cannot be paid for)
        did++;
        game.sound?.drum?.(true, 0.2);
      }
      run = edge;
    }
    return null;
  };
  const still = () => {
    if (was !== null) Object.assign(player, { pointing: false, scanPoint: null });
    show(s.pointer?.() && toolOf(save) === 'fence' && !s.force?.active ? find() ?? golden(doomed()) : null);
    [was, target, wait] = [null, null, T.firstMs];
  };
  const dig = createDigUnder(scene, s, game, root);
  const isBlaster = t => t !== 'dig' && t !== 'fence';
  // The fence: his arm out at the nearest edge ahead, the beam on it, laid when the wait is over.
  const fencing = dtMs => {
    const p = player.position, spot = s.pointer?.();
    target = !spot ? find() : s.ground ? follow(spot) : null;
    const beam = target ?? run ?? spot ?? ahead()[0], y = s.ground?.heightAt(beam.x, beam.z) ?? p.y;
    Object.assign(player, { pointing: true, scanPoint: new BABYLON.Vector3(beam.x, y + 1, beam.z) });
    const to = spot ?? aim;
    player.rotation.y = Math.atan2(to.x - p.x, to.z - p.z);
    show(target);
    if (spot) return;
    if (target?.key !== was) wait = was === null ? T.firstMs : Math.max(wait, T.ms.fence);
    was = target?.key ?? '';
    if ((wait -= dtMs) > 0 || !target) return;
    wait = T.ms.fence;
    if (!layFence(target)) return;
    did++;
    show(null);
    game.sound?.drum?.(true, 0.2);
    game.keep();
  };
  return {
    get tool() { return toolOf(save); },
    get target() { return target; },
    get firing() { return isBlaster(this.tool) ? blaster.firing : !!aim; },
    hold(point) {
      if (!aim || left) { [did, left, run] = [0, 0, null]; s.fences?.again(); }
      aim = { x: point.x, z: point.z };
      if (isBlaster(this.tool)) return void blaster.hold(point);
      blaster.release();
      if (this.tool === 'dig') dig.press();
    },
    release(tapped = false) {
      if (tapped && this.tool === 'fence' && aim && !did && !s.force?.active) {
        if (!s.pointer?.()) return void (left = Math.max(450, T.tapMs));
        fencing(0); // (at the pointer it is there or not at all: a tap quicker than a frame)
        if (!did && !target) takeDown(doomed());
      }
      dig.release(tapped);
      blaster.release();
      [aim, left, run] = [null, 0, null];
    },
    worked: () => { did++; }, // (a shot left the blaster)
    // The gate that would fill the hole at the pointer (fences.js gateAt), and putting it there; with none, or no logs, he shakes.
    get hole() { const spot = s.pointer?.(); return spot && s.ground ? s.fences.gateAt(spot) : null; },
    gate() {
      const at = this.hole;
      s.fences?.again();
      if (!at) return void s.feel?.shake?.(player);
      if (!change(() => s.fences.put(at, player))) return;
      fresh = s.station.fences.at(-1);
      game.sound?.drum?.(true, 0.3);
    },
    // A tap on the screen on fence or gate node, with the fence in hand up on his jetpack, takes it down: true when it did.
    tapFence: node => !!s.walker.lofty && toolOf(save) === 'fence' && takeDown(s.station.fences[s.fences.nodes().indexOf(node)]),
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
      ghost?.dispose();
      dig.hide();
      root.dispose();
    },
  };
}
