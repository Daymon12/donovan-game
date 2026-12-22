// Farmyard fields (S313, S314): shared by chicken planet and the big ship's chicken farm board. A seed bag dragged over dirt plants
// chicken hay; the pen's pail waters planted squares; watered hay grows green and turns gold when ripe; a tap cuts ripe hay into a
// bundle for the pen's trough.
import { modelRoot, place } from '../paint.js';
import { makePail } from '../farm-buildings.js';
import { DIRT } from './ground.js';
import { cropsOf, plant, water, grow, cut, ripe, fillTrough, SEEDS, CROPS } from '../../core/crops.js';
import { insidePen } from './coop.js';
import { TUNING } from './tuning.js';

const F = TUNING.fields, L = TUNING.life;
const stageOf = crop => (!crop.wet ? 'sown' : ripe(crop) ? 'ripe' : crop.ms < CROPS[crop.kind].growMs / 2 ? 'young' : 'tall');

export function createFields(scene, s, game, coop) {
  const { save, station } = s, root = modelRoot('fields', scene), drawn = new Map();
  root.parent = s.root ?? null;
  const grid = () => s.plan?.grid ?? s.turf;
  const looks = Object.fromEntries(Object.entries(F.look).map(([stage, colour]) => [stage, root.material(colour, { shine: 0 })]));
  const keyAt = point => {
    const g = grid(), { i, j } = g.square ? g.square(point.x, point.z) : g.squareOf(point);
    return { i, j, key: `${i},${j}` };
  };
  const draw = key => {
    const g = grid(), crop = cropsOf(station)[key], old = drawn.get(key);
    if (old?.stage === (crop && stageOf(crop))) return;
    old?.dispose();
    drawn.delete(key);
    if (!crop || !g) return;
    const stage = stageOf(crop), [i, j] = key.split(',').map(Number), at = g.middle(i, j), h = F.tall[stage];
    const patch = place(BABYLON.MeshBuilder.CreateBox('crop', { width: g.size * 0.8, height: h, depth: g.size * 0.8 }, scene),
      looks[stage], root, at.x, h / 2, at.z);
    drawn.set(key, Object.assign(patch, { kind: 'crop', key, stage }));
  };
  const refresh = () => {
    for (const key of [...drawn.keys()]) if (!cropsOf(station)[key]) draw(key);
    Object.keys(cropsOf(station)).forEach(draw);
  };
  refresh();
  const beside = key => {
    const g = grid();
    if (!g || !s.ground?.nearWater) return false;
    const [i, j] = key.split(',').map(Number);
    return s.ground.nearWater(g.middle(i, j), g.size);
  };
  let last = null;
  const sow = (i, j, kind) => {
    const g = grid();
    if (!g || !s.ground) return;
    const mid = g.middle(i, j), key = `${i},${j}`, ok = g.paintable ? g.paintable(i, j) : g.canDig(i, j);
    if (!ok || !DIRT.includes(s.ground.colourAt(mid)) || s.blockers.blocked(mid.x, mid.z)) return;
    if (plant(save, station, key, kind)) draw(key);
  };
  s.floatOver = at => {
    const kind = SEEDS[save.hands?.item];
    if (!at || !kind || !s.ground) return void (last = null);
    const sq = keyAt(at), from = last ?? sq, n = Math.max(Math.abs(sq.i - from.i), Math.abs(sq.j - from.j), 1);
    for (let k = 1; k <= n; k++) sow(Math.round(from.i + (sq.i - from.i) * k / n), Math.round(from.j + (sq.j - from.j) * k / n), kind);
    last = sq;
  };
  let pail = null;
  s.floaters = {
    pail: {
      lift(node) {
        const pen = node.parent.entry;
        node.setEnabled(false);
        const ghost = makePail(scene), from = node.getAbsolutePosition?.() ?? node.position;
        ghost.parent = s.root ?? null;
        if (!s.ground?.nearWater && (pen.water ?? 0) <= 0) pen.water = L.sips;
        ghost.water.setEnabled((pen.water ?? 0) > 0);
        pail = { pen, node, ghost };
        return { node: ghost, from: { x: from.x, z: from.z }, scale: 1, reach: 12, weight: 'small' };
      },
      over(at) {
        const { pen, ghost } = pail, { key } = keyAt(at);
        if (s.ground?.nearWater?.(at, 12)) pen.water = L.sips;
        else if ((pen.water ?? 0) > 0 && water(station, key)) {
          pen.water -= 1;
          draw(key);
        }
        ghost.water.setEnabled((pen.water ?? 0) > 0);
      },
      put: () => true,
      settle: () => true,
      done() {
        pail.ghost.dispose();
        pail.node.setEnabled(true);
        coop.show(pail.pen);
        pail = null;
        game.keep();
      },
    },
  };
  s.actions.on('pail', { hold: ({ node, gesture }) => s.force.begin({ kind: 'pail', node }, gesture) });
  const prevDrop = s.dropAt;
  s.dropAt = (pt, thing) => {
    const pen = thing?.kind === 'pen' ? thing.node.entry : coop.pens().find(p => insidePen(p, pt));
    if (pen) {
      if (save.hands?.item === 'hay') return { kind: 'pen', move: () => fillTrough(save, station, pen, L.sips) && !coop.show(pen) };
      if (save.hands?.who) return { kind: 'pen', move: () => coop.putIn(pen) };
    }
    return prevDrop?.(pt, thing) ?? null;
  };
  s.actions.on('crop', { tap: ({ node, point }) => {
    if (s.aboard) return point && s.flight.goTo(point);
    const crop = cropsOf(station)[node.key];
    if (!ripe(crop) || save.hands) return s.feel.shake(node);
    const at = { x: node.position.x, z: node.position.z }, p = s.player.position, d = Math.hypot(p.x - at.x, p.z - at.z) || 1;
    s.walker.goTo({ x: at.x + (p.x - at.x) / d * F.reach, z: at.z + (p.z - at.z) / d * F.reach }, () => {
      if (!cut(save, station, node.key, at)) return s.feel.shake(node);
      draw(node.key);
      s.cargo.refresh();
      game.sound?.drum?.(true, 0.2);
      game.keep();
    });
  } });
  let since = 0;
  return {
    nodes: () => [...drawn.values()],
    squareAt: keyAt,
    refresh,
    cutAt(key) {
      const g = grid();
      if (!g) return false;
      const [i, j] = key.split(',').map(Number), at = g.middle(i, j);
      if (!cut(save, station, key, at)) return false;
      draw(key);
      s.cargo.refresh();
      return true;
    },
    update(dtMs) {
      for (const key of Object.keys(cropsOf(station))) if (beside(key) && water(station, key)) draw(key);
      grow(station, dtMs).forEach(draw);
      if ((since += dtMs) < F.redrawMs) return;
      since = 0;
      Object.keys(cropsOf(station)).forEach(draw);
    },
  };
}
