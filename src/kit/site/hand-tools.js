// What the device on his arm does besides scanning (S708): the blaster, digging or laying fences, whichever is on the main button
// (controls/areas.js toolOf). The main button points it (S710): hold(point) while it is pressed, release(tapped) when let go; tapped, it
// goes on till it has worked once, or finds nothing to work on. Digging takes the ground's top layer off, a square at a time (S707): of
// the squares ahead of him within reach the highest first, then the nearest, so a push along the ground peels it layer by layer, down to
// tan. Fencing lays a fence on the nearest edge between two layers ahead of him (S662), a log each; with no log he shakes;
// a see-through fence shows where (fence-shadow.js, S711). A finger that slides drags that fence anywhere over the land, and it snaps onto
// the edge nearest it (fence-snap.js): held there a moment, or let go, the fence is laid; and from then on, till he lets go, each edge it
// is moved along gets its fence at once. Pointing, he faces that way with his arm up, the device's beam on the spot.
// createHandTools(scene, s, game, blaster) gives { hold(point, finger), release, worked(), firing, target, tool, spot, update(dtMs),
// dispose() } (finger: createGunStick's, controls/stick.js).
import { toolOf } from '../controls/areas.js';
import { glow, modelRoot, place } from '../paint.js';
import { LAYERS } from '../../core/ground.js';
import { createFenceShadow } from './fence-shadow.js';
import { nearestEdge } from './fence-snap.js';
import { TUNING } from './tuning.js';

const T = TUNING.handTools, F = TUNING.fenceShadow;
const samples = Array.from({ length: Math.round((T.far - T.near) / T.step) + 1 }, (_, k) => T.near + k * T.step);

export function createHandTools(scene, s, game, blaster) {
  const { save } = game, { player } = s, root = modelRoot('hand-tool', scene), M = BABYLON.MeshBuilder;
  const mark = place(M.CreateBox('dig-mark', { width: 1, height: 1.5, depth: 1 }, scene), glow(scene, '#65e8ff'), root);
  mark.isPickable = false;
  mark.visibility = 0.45;
  mark.setEnabled(false);
  const shadow = createFenceShadow(scene, s); // (where the next fence goes, S711)
  let latest = null, over = false; // (latest: where it last worked; over: the fence is dragged onto one that stands there)
  let finger = null, aim = null, wait = T.firstMs, target = null, was = null, did = 0, left = 0; // (did: worked since pressed; left: ms to go on after a tap)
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
      const free = edge => (edge && s.fences.freeAt(edge) ? { ...edge, key: `${edge.x},${edge.z}`, w: s.ground.size } : null);
      if (shadow.spot) {
        const edge = nearestEdge(s.ground, shadow.spot, F.snap * s.ground.size), found = free(edge);
        over = !!edge && !found;
        return found;
      }
      for (const point of ahead()) {
        const found = free(s.ground.edgeNear(point));
        if (found) return found;
      }
      return null;
    },
  };
  const WORK = {
    dig: at => s.ground.brush(at),
    fence: at => s.fences.lay(at, player) && (s.cargo.refresh(), true), // (the log it cost is gone from where it lay)
  };
  const work = (at = target) => {
    const { tool } = api;
    if (!WORK[tool]?.(at)) return;
    did++;
    latest = at;
    shadow.rest();
    game.sound?.drum?.(tool === 'fence', 0.2);
    game.keep();
  };
  // Once one is laid, the edge he moves along gets its fence as he comes to it, if it lies on from the last one; not one that only
  // crosses his way, nor one beside him as he leaves.
  const along = (spot, way) => {
    const edge = did && nearestEdge(s.ground, spot, F.snap * s.ground.size, way);
    if (edge && s.fences.freeAt(edge) && (edge.x - latest.x) * way.x + (edge.z - latest.z) * way.z > 1) work(edge);
  };
  const still = () => {
    if (was !== null) Object.assign(player, { pointing: false, scanPoint: null });
    mark.setEnabled(false);
    shadow.hide();
    [was, target, wait, over] = [null, null, T.firstMs, false];
  };
  const api = {
    get tool() { return toolOf(save); },
    get target() { return target; },
    get firing() { return this.tool === 'blaster' ? blaster.firing : !!aim; },
    hold(point, sliding = null) {
      if (!aim || left) [did, left] = [0, 0];
      aim = { x: point.x, z: point.z };
      finger = sliding;
      if (this.tool === 'blaster') blaster.hold(point);
      else blaster.release();
    },
    release(tapped = false) {
      if (tapped && aim && !did) return void ([left, wait] = [T.tapMs, Math.min(wait, T.tapWait)]);
      blaster.release();
      if (shadow.spot && target && aim && !did) work(); // (dragged there: let go, it is laid, as the Force sets a thing down)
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
      const fencing = tool === 'fence';
      if (fencing) shadow.glide(finger, dtMs, aim, FIND.fence, along);
      target = s.ground ? FIND[tool]() : null;
      const shown = fencing ? shadow.show(target, aim, !target && over && did > 0) : shadow.hide();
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
      if (target?.key !== was) wait = fencing ? (left ? T.tapWait : T.ms.fence) : Math.max(wait, was === null ? T.firstMs : T.ms[tool]);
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
