// What the device on his arm does besides scanning (S708): the blaster, digging or laying fences, whichever is on the main button
// (controls/areas.js toolOf). The main button points it (S710): hold(point) while it is pressed, release(tapped) when let go; tapped, it
// goes on till it has worked once, or finds nothing to work on. Digging takes the ground's top layer off, a square at a time (S707): of
// the squares ahead of him within reach the highest first, then the nearest, so a push along the ground peels it layer by layer, down to
// tan. Fencing lays a fence on the nearest edge between two layers ahead of him (S662), a log each; with no log he shakes. Pointing, he
// faces that way with his arm up, the device's beam on the spot. createHandTools(scene, s, game, blaster) gives { hold, release, worked(),
// firing, target, tool, update(dtMs), dispose() }.
import { toolOf } from '../controls/areas.js';
import { glow, modelRoot, place } from '../paint.js';
import { LAYERS } from '../../core/ground.js';
import { TUNING } from './tuning.js';

const T = TUNING.handTools;
const samples = Array.from({ length: Math.round((T.far - T.near) / T.step) + 1 }, (_, k) => T.near + k * T.step);

export function createHandTools(scene, s, game, blaster) {
  const { save } = game, { player } = s, root = modelRoot('hand-tool', scene), M = BABYLON.MeshBuilder;
  root.parent = s.root ?? null;
  const mark = place(M.CreateBox('dig-mark', { width: 1, height: 2, depth: 1 }, scene), glow(scene, '#65e8ff'), root);
  mark.isPickable = false;
  mark.visibility = 0.5;
  mark.setEnabled(false);
  let aim = null, wait = T.firstMs, target = null, was = null, did = 0, left = 0; // (did: worked since pressed; left: ms to go on after a tap)
  const ahead = () => {
    const p = player.position, d = Math.hypot(aim.x - p.x, aim.z - p.z) || 1;
    return samples.map(r => ({ x: p.x + (aim.x - p.x) / d * r, z: p.z + (aim.z - p.z) / d * r }));
  };
  const targetLayer = () => save.controls?.groundLayer ?? 'green';
  // Where each tool would work now: { x, z, y, key, w, d, turn }, or null.
  const FIND = {
    dig() {
      const want = targetLayer(), grid = s.ground ?? s.turf;
      if (!grid) return null;
      if (aim && (s.ground?.paint || (!s.ground && s.turf?.paint))) {
        const wantCol = want === 'blank' ? null : want;
        const { i, j } = grid.squareOf(aim);
        if (grid.canDig(i, j)) {
          const mid = grid.middle(i, j);
          const same = s.ground ? s.ground.colourAt(mid) === wantCol : want === 'blank';
          return { ...mid, key: `${i},${j}:${want}`, w: grid.size, d: grid.size, turn: 0, same };
        }
        return null;
      }
      if (!s.ground && s.turf) {
        if (want === 'blank') return null;
        for (const point of ahead()) {
          const { i, j } = s.turf.squareOf(point);
          if (s.turf.canDig(i, j)) return { ...s.turf.middle(i, j), key: `${i},${j}:${want}`, w: s.turf.size, d: s.turf.size, turn: 0 };
        }
        return null;
      }
      if (s.ground?.paint) {
        const wantCol = want === 'blank' ? null : want;
        for (const point of ahead()) {
          const { i, j } = s.ground.squareOf(point);
          if (s.ground.canDig(i, j) && s.ground.colourAt(point) !== wantCol) {
            return { ...s.ground.middle(i, j), key: `${i},${j}:${want}`, w: s.ground.size, d: s.ground.size, turn: 0 };
          }
        }
        return null;
      }
      const squares = new Map();
      const maxLayer = s.ground.canRemoveTan ? LAYERS.length : LAYERS.length - 1;
      for (const point of ahead()) {
        const col = s.ground.colourAt(point), layer = col === null ? -1 : LAYERS.indexOf(col);
        const { i, j } = s.ground.squareOf(point), key = `${i},${j}`;
        if (layer >= -1 && layer < maxLayer && !squares.has(key) && s.ground.canDig(i, j)) squares.set(key, { layer, i, j, key });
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
  const brushCount = () => ([1, 4, 8].includes(save.controls?.brushSize) ? save.controls.brushSize : 1);
  const brushWidth = grid => grid.size * (brushCount() === 8 ? 2.6 : brushCount() === 4 ? 1.6 : 0.6);
  const brushPoints = at => {
    const grid = s.ground ?? s.turf;
    if (!grid) return [at];
    const half = brushWidth(grid) / 2, sz = grid.size;
    const min = grid.squareOf({ x: at.x - half, z: at.z + half });
    const max = grid.squareOf({ x: at.x + half, z: at.z - half });
    const pts = [];
    for (let i = Math.min(min.i, max.i); i <= Math.max(min.i, max.i); i++) {
      for (let j = Math.min(min.j, max.j); j <= Math.max(min.j, max.j); j++) {
        if (!grid.canDig(i, j)) continue;
        const m = grid.middle(i, j);
        const touchX = Math.abs(m.x - at.x) <= half + sz / 2;
        const touchZ = Math.abs(m.z - at.z) <= half + sz / 2;
        if (touchX && touchZ) pts.push(m);
      }
    }
    return pts;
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
  const WORK = {
    dig(at) {
      const { station } = s, isPaint = !!(s.ground?.paint || (!s.ground && s.turf?.paint));
      const pts = isPaint ? brushPoints(at) : [at];
      const changes = [];
      let any = false;
      for (const pt of pts) {
        const prevHadLand = !!station?.land;
        const sq = (s.ground ?? s.turf)?.squareOf?.(pt);
        const key = sq ? `${sq.i},${sq.j}` : null;
        const hasKey = !!(key && station?.land?.cuts && Object.hasOwn(station.land.cuts, key));
        const prevCut = hasKey ? station.land.cuts[key] : undefined;
        const ok = s.ground?.paint ? s.ground.paint(pt, targetLayer())
          : !s.ground && s.turf?.paint ? s.turf.paint(pt, targetLayer())
            : s.ground ? s.ground.brush(pt) : s.turf?.digBlank?.(pt);
        if (ok) {
          any = true;
          if (key && station?.land?.cuts) {
            changes.push({ key, prevHadLand, hasKey, prevCut, afterHasKey: Object.hasOwn(station.land.cuts, key), afterCut: station.land.cuts[key] });
          }
        }
      }
      if (changes.length && s.history) {
        const apply = (list, isUndo) => {
          for (const c of list) {
            if (isUndo && !c.prevHadLand) { delete station.land; s.turf?.refresh?.(); s.turf?.grow?.(0); s.ground = null; continue; }
            station.land ??= { cuts: {}, sparse: true };
            const had = isUndo ? c.hasKey : c.afterHasKey, val = isUndo ? c.prevCut : c.afterCut;
            if (had) station.land.cuts[c.key] = val;
            else delete station.land.cuts[c.key];
          }
          if (station.land) { s.turf?.refresh?.(); s.turf?.grow?.(1); s.ground = s.turf?.ground ?? s.ground; }
          game.keep();
        };
        s.history.record({ undo: () => apply([...changes].reverse(), true), redo: () => apply(changes, false) });
      }
      return any;
    },
    fence: at => layFence(at),
  };
  const still = () => {
    if (was !== null) Object.assign(player, { pointing: false, scanPoint: null });
    mark.setEnabled(false);
    [was, target, wait] = [null, null, T.firstMs];
  };
  const isBlaster = t => t !== 'dig' && t !== 'fence';
  return {
    get tool() { return toolOf(save); },
    get target() { return target; },
    get firing() { return isBlaster(this.tool) ? blaster.firing : !!aim; },
    hold(point) {
      if (!aim || left) [did, left] = [0, 0];
      aim = { x: point.x, z: point.z };
      if (isBlaster(this.tool)) blaster.hold(point);
      else blaster.release();
    },
    release(tapped = false) {
      if (tapped && this.tool === 'dig' && !did && (s.ground?.paint || (!s.ground && s.turf?.paint))) {
        const under = { x: player.position.x, z: player.position.z };
        if (WORK.dig(under)) {
          did++;
          game.sound?.drum?.(false, 0.2);
          game.keep();
        }
        blaster.release();
        [aim, left] = [null, 0];
        return;
      }
      if (tapped && aim && !did) return void (left = Math.max(450, T.tapMs));
      blaster.release();
      [aim, left] = [null, 0];
    },
    worked: () => { did++; }, // (a shot left the blaster)
    update(dtMs) {
      const { tool } = this;
      if (left && (did || (left -= dtMs) <= 0)) this.release();
      if (!aim || isBlaster(tool) || s.force?.active) return still();
      const p = player.position;
      target = s.ground || (tool === 'dig' && s.turf) ? FIND[tool]() : null;
      const isBrush = tool === 'dig' && (s.ground?.paint || (!s.ground && s.turf?.paint));
      const beam = isBrush ? aim : (target ?? ahead()[0]);
      const y = s.ground?.heightAt(beam.x, beam.z) ?? p.y;
      Object.assign(player, { pointing: true, scanPoint: new BABYLON.Vector3(beam.x, y + 1, beam.z) });
      player.rotation.y = Math.atan2(aim.x - p.x, aim.z - p.z);
      mark.setEnabled(isBrush ? !!aim : !!target);
      if (isBrush && aim) {
        const w = brushWidth(s.ground ?? s.turf);
        mark.position.set(beam.x, y + 1, beam.z);
        mark.rotation.y = 0;
        mark.scaling.set(w, 1, w);
      } else if (target) {
        mark.position.set(target.x, y + 1, target.z);
        mark.rotation.y = target.turn;
        mark.scaling.set(target.w * 0.96, 1, target.d);
      }
      if (target?.key !== was) wait = was === null ? T.firstMs : (tool === 'dig' && s.ground?.paint ? 0 : Math.max(wait, T.ms[tool]));
      was = target?.key ?? '';
      if ((wait -= dtMs) > 0 || !target || target.same) return;
      wait = T.ms[tool];
      if (!WORK[tool](target)) return;
      did++;
      game.sound?.drum?.(tool === 'fence', 0.2);
      game.keep();
    },
    dispose() {
      still();
      root.dispose();
    },
  };
}
