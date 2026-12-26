// Digging (S707, S708): the ground under him (up on his jetpack, at the pointer: loft-mark.js),
// as wide as the brush, with no arm out and no beam. A square under him shows what will go
// there; the main button, pressed or held while he flies about, puts it there. On a painted board it is the chosen layer; on other
// ground it takes the top layer off, once a square each press. createDigUnder(scene, s, game, root) gives { press(), release(tapped),
// update(), hide(), worked }.
import { glow, place } from '../paint.js';
import { shovelTip } from '../../core/ground.js';
import { TUNING } from './tuning.js';

const BLANK = '#ffffff';

export function createDigUnder(scene, s, game, root) {
  const { save } = game, { player } = s;
  const mark = place(BABYLON.MeshBuilder.CreateBox('dig-mark', { width: 1, height: 2, depth: 1 }, scene), null, root);
  mark.isPickable = false;
  mark.visibility = 0.7;
  mark.setEnabled(false);
  const looks = {}, done = new Set(); // (a material for each colour; the squares already dug in this press)
  let down = false, did = 0;
  const targetLayer = () => save.controls?.groundLayer ?? 'green';
  const painted = () => !!(s.ground?.paint || (!s.ground && s.turf?.paint));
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
  // Changes the squares at pts, and keeps them for undo: true when any changed.
  const work = pts => {
    const { station } = s;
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
    };
  const under = () => s.pointer?.() ?? { x: player.position.x, z: player.position.z };
  // The squares a press would change now.
  const squares = () => {
    const grid = s.ground ?? s.turf;
    if (!grid) return [];
    if (painted()) return brushPoints(under());
    const at = under(), { i, j } = grid.squareOf(at);
    return grid.canDig(i, j) && !done.has(`${i},${j}`) ? [at] : [];
  };
  const show = () => {
    const grid = s.ground ?? s.turf;
    if (!painted()) {
      mark.setEnabled(false);
      s.ground?.preview?.(under(), shovelTip(save));
      return;
    }
    const pts = brushPoints(under());
    mark.setEnabled(!!pts.length);
    if (!pts.length) return;
    const xs = pts.map(p => p.x), zs = pts.map(p => p.z), wide = a => Math.max(...a) - Math.min(...a) + grid.size;
    const x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2, want = targetLayer();
    mark.material = looks[want] ??= glow(scene, TUNING.turf.paint[want] ?? BLANK);
    mark.position.set(x, (s.ground?.heightAt(x, z) ?? player.position.y) + 1, z);
    mark.scaling.set(wide(xs) * 0.96, 1, wide(zs) * 0.96);
  };
  const dig = () => {
    const pts = squares();
    if (!pts.length || !work(pts)) return;
    if (!painted()) {
      const { i, j } = (s.ground ?? s.turf).squareOf(pts[0]);
      done.add(`${i},${j}`);
    }
    did++;
    game.sound?.drum?.(false, 0.2);
    game.keep();
  };
  const hide = () => {
    mark.setEnabled(false);
    s.ground?.preview?.(null);
  };
  return {
    get worked() { return did; },
    press() {
      if (!down) [down, did] = [true, 0];
    },
    release(tapped = false) {
      if (down && tapped && !did) dig();
      down = false;
      done.clear();
    },
    update() {
      if (down) dig();
      show();
    },
    hide,
  };
}
