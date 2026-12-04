// Chicken planet's fields (S313, S314; the crop group, core/groups.js and core/crops.js): a seed bag the Force drags over dirt plants
// chicken hay on each square it passes, like the shovel paints (nothing grows on grass); the pen's water pail, lifted with the Force,
// fills at the stream and waters each planted square it passes, and back in the pen it is the pen's water (S317); squares beside the
// stream water themselves. Watered hay grows green and turns gold when ripe; a tap on ripe hay and he walks over and cuts it with his
// axe into a hay bundle lying there; carried (or let go with the Force) on a pen, a bundle fills its food trough. createFields(scene,
// s, game, coop) sets the place's hooks (s.floatOver, s.floaters, s.dropAt) and gives { nodes(), update(dtMs), squareAt(point) }.
import { modelRoot, place } from '../../kit/paint.js';
import { makePail } from '../../kit/farm-buildings.js';
import { DIRT } from '../../kit/site/ground.js';
import { cropsOf, plant, water, grow, cut, ripe, fillTrough, SEEDS, CROPS } from '../../core/crops.js';
import { hasTool } from '../../core/tools.js';
import { insidePen } from './coop.js';
import { TUNING } from './tuning.js';

const F = TUNING.fields;
// How a square of a crop looks: sown (dark seeds), growing green (taller as it grows), or ripe and gold.
const stageOf = crop => (!crop.wet ? 'sown' : ripe(crop) ? 'ripe' : crop.ms < CROPS[crop.kind].growMs / 2 ? 'young' : 'tall');

export function createFields(scene, s, game, coop) {
  const { save, station, plan } = s, grid = plan.grid, root = modelRoot('fields', scene), drawn = new Map();
  const looks = Object.fromEntries(Object.entries(F.look).map(([stage, colour]) => [stage, root.material(colour, { shine: 0 })]));
  const keyAt = point => {
    const { i, j } = grid.square(point.x, point.z);
    return { i, j, key: `${i},${j}` };
  };
  const draw = key => {
    const crop = cropsOf(station)[key], old = drawn.get(key);
    if (old?.stage === (crop && stageOf(crop))) return;
    old?.dispose();
    drawn.delete(key);
    if (!crop) return;
    const stage = stageOf(crop), [i, j] = key.split(',').map(Number), at = grid.middle(i, j), h = F.tall[stage];
    const patch = place(BABYLON.MeshBuilder.CreateBox('crop', { width: grid.size * 0.8, height: h, depth: grid.size * 0.8 }, scene),
      looks[stage], root, at.x, h / 2, at.z);
    drawn.set(key, Object.assign(patch, { kind: 'crop', key, stage }));
  };
  Object.keys(cropsOf(station)).forEach(draw);
  const beside = key => { // (the stream waters the squares next to it)
    const [i, j] = key.split(',').map(Number);
    return grid.middle(i, j).x - grid.size / 2 - plan.stream.right <= TUNING.stream.gap + 1;
  };
  // A seed bag floating over the land plants each dirt square under it (S313).
  // Every square on its way is planted, however fast it moves (a stroke, like the shovel's); null: it was let go.
  let last = null;
  const sow = (i, j, kind) => {
    const mid = grid.middle(i, j), key = `${i},${j}`;
    if (!grid.paintable(i, j) || !DIRT.includes(s.ground.colourAt(mid)) || s.blockers.blocked(mid.x, mid.z)) return;
    if (plant(save, station, key, kind)) draw(key);
  };
  s.floatOver = at => {
    const kind = SEEDS[save.hands?.item];
    if (!at || !kind || !s.ground) return void (last = null);
    const sq = keyAt(at), from = last ?? sq, n = Math.max(Math.abs(sq.i - from.i), Math.abs(sq.j - from.j), 1);
    for (let k = 1; k <= n; k++) sow(Math.round(from.i + (sq.i - from.i) * k / n), Math.round(from.j + (sq.j - from.j) * k / n), kind);
    last = sq;
  };
  // The pen's pail (S314): lifted out of its pen, filled at the stream, watering what it passes; let go, it goes back to its pen.
  let pail = null;
  s.floaters = {
    pail: {
      lift(node) {
        const pen = node.parent.entry;
        node.setEnabled(false);
        const ghost = makePail(scene), from = node.getAbsolutePosition?.() ?? node.position;
        ghost.water.setEnabled((pen.water ?? 0) > 0);
        pail = { pen, node, ghost };
        return { node: ghost, from: { x: from.x, z: from.z }, scale: 1, reach: 12, weight: 'small' };
      },
      over(at) {
        const { pen, ghost } = pail, { key } = keyAt(at);
        if (at.x > plan.stream.left && at.x < plan.stream.right) pen.water = TUNING.life.sips;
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
  // Hay let go on a pen fills its trough; a chicken let go on one goes in (S314, S316).
  s.dropAt = (pt, thing) => {
    if (thing?.kind === 'school' && save.hands?.who) return { kind: 'school', move: () => coop.toSchool(thing.node.entry) }; // (S321)
    const pen = thing?.kind === 'pen' ? thing.node.entry : coop.pens().find(p => insidePen(p, pt));
    if (!pen) return null;
    if (save.hands?.item === 'hay') return { kind: 'pen', move: () => fillTrough(save, station, pen, TUNING.life.sips) && !coop.show(pen) };
    return save.hands?.who ? { kind: 'pen', move: () => coop.putIn(pen) } : null;
  };
  // A tap on ripe hay: he walks beside it and cuts it with his axe into a hay bundle lying there (S314).
  s.actions.on('crop', { tap: ({ node, point }) => {
    if (s.aboard) return point && s.flight.goTo(point);
    const crop = cropsOf(station)[node.key];
    if (!ripe(crop) || !hasTool(save, 'axe') || save.hands) return s.feel.shake(node);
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
    // Cuts the ripe crop on square key where it stands (a farmer's chore, S323): true when it did.
    cutAt(key) {
      const [i, j] = key.split(',').map(Number), at = grid.middle(i, j);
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
      Object.keys(cropsOf(station)).forEach(draw); // (green grows taller now and then)
    },
  };
}
