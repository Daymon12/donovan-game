// Tests chicken planet's zombies (src/modes/farm/zombies.js, the zombie area in land.js, S272-S292, guardrail G30): the zombie area
// is a clearing as big as the yard about 500 ft off in the forest, with zombies walking about in it when he lands; flown over, the
// ones in view follow the ship and crowd under it, and lose it when it flies off; every zombie type meets every zombie standard on
// the planet; and they are kept in the dock's save where they stand.
import { run, assert, visit, lists, newSave, steps } from './helpers/farm-world.mjs';

const farm = (await import('../src/modes/farm/index.js')).default;
const { landPlan, clearingSquares } = await import('../src/modes/farm/land.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');
const { HEIGHT } = await import('../src/kit/person.js');
const { membersOf, can } = await import('../src/core/groups.js');
const { looseOf } = await import('../src/core/home.js');
const { reaches } = await import('../src/kit/zombie.js');
const { DOCK_ID } = await import('../src/modes/farm/arrival.js');

const Z = TUNING.zombies, S = TUNING.tile;
const inside = (a, p) => p.x > a.left && p.x < a.right && p.z > a.front && p.z < a.back;
const s0 = plan => plan.strip.front - 2 * S; // (beside the strip to the yard)
const middle = a => ({ x: (a.left + a.right) / 2, z: (a.front + a.back) / 2 });
// He lands flying his ship over the yard (out of light speed), and nothing else.
function arriveFlying(save = newSave()) {
  const scene = new BABYLON.Scene({}), place = farm.make();
  place.enter({ scene, canvas: {}, game: { lists, save, keep: () => {} }, cleanup: () => {} });
  const s = place.parts;
  for (let i = 0; i < 2000 && s.flight.state !== 'flying'; i++) place.update(16);
  return { scene, place, s, save };
}
function flyTo({ place, s }, point, frames) {
  for (let i = 0; i < frames; i++) {
    if (i % 20 === 0) s.flight.goTo(point);
    place.update(16);
  }
}
const near = (s, point, r) => s.zombies.horde.zombies.filter(z => Math.hypot(z.x - point.x, z.z - point.z) < r);

run({
  'the zombie area is a clearing as big as the yard, cut out of the forest about 500 ft from the yard (S283)': () => {
    const plan = landPlan(), [c] = plan.clearings, { yard } = plan;
    assert.equal(c.right - c.left, yard.right - yard.left);
    assert.equal(c.back - c.front, yard.back - yard.front);
    const feet = Math.hypot(middle(c).x - middle(yard).x, middle(c).z - middle(yard).z) / (HEIGHT / TUNING.clearing.playerFeet);
    assert.ok(Math.abs(feet - 500) < S / 10, `${Math.round(feet)} ft away`);
    assert.ok(!plan.trees.some(t => inside(c, t)) && !plan.rocks.some(r => inside(c, r)), 'nothing stands in it');
    for (const side of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const at = { x: middle(c).x + side[0] * (c.right - c.left) * 0.6, z: middle(c).z + side[1] * (c.back - c.front) * 0.6 };
      if (side[0] < 0) at.z = s0(plan); // (on its yard side the strip from the yard comes in, S333: the forest beside it)
      assert.ok(plan.trees.some(t => Math.hypot(t.x - at.x, t.z - at.z) < 2 * S), `forest round it ${side}`);
    }
    const sq = clearingSquares();
    assert.equal(plan.grid.base(sq.i + 3, sq.j + 3), 'tan', 'it is dirt like the yard');
    assert.ok(plan.open(middle(c).x, middle(c).z) && plan.open(0, 0) && !plan.open(c.left - 2 * S, middle(c).z));
  },
  'the grass reaches past the forest on every side, the far side of the zombie area too': () => {
    // (The grass is several pieces with the dirt and the stream cut out of it, so no two ground surfaces overlap: together they reach.)
    const { s, scene } = visit(), pieces = scene.meshes.filter(m => m.name === 'grass'), { limits } = s.plan;
    const edge = (f, pick) => f(...pieces.map(m => m.position[pick.axis] + pick.sign * m.opts[pick.size] / 2));
    assert.ok(pieces.length > 1, 'cut round the dirt and the stream');
    assert.ok(edge(Math.min, { axis: 'x', sign: -1, size: 'width' }) < limits.minX && edge(Math.max, { axis: 'x', sign: 1, size: 'width' }) > limits.maxX,
      'left to right');
    assert.ok(edge(Math.min, { axis: 'z', sign: -1, size: 'height' }) < limits.minZ && edge(Math.max, { axis: 'z', sign: 1, size: 'height' }) > limits.maxZ,
      'back to front');
  },
  'he lands to zombies already walking about in the zombie area, far from the yard (S273, S283)': () => {
    const { s } = visit(), [c] = s.plan.clearings, { horde, view } = s.zombies;
    const inArea = horde.zombies.filter(z => inside(c, z) && z.state === 'walking');
    assert.ok(inArea.length >= 6, `${inArea.length} walking in it`);
    assert.ok(inArea.every(z => view.models.has(z)), 'drawn');
    assert.ok(horde.zombies.filter(z => !z.open).every(z => !view.models.has(z)), 'none drawn in the trees');
    const start = farm.make();
    start.enter({ scene: new BABYLON.Scene({}), canvas: {}, game: { lists, save: newSave(), keep: () => {} }, cleanup: () => {} });
    assert.equal(near(start.parts, middle(s.plan.yard), 2000).length, 0, 'they start out of view of the yard');
  },
  'fly the ship over the zombie area: those in view follow it and crowd under it; fly on and they lose it (S286)': () => {
    const world = arriveFlying(), { s } = world, spot = middle(s.plan.clearings[0]);
    s.enemies = () => []; // (the ship's turret, S295, would shoot them: here it has nothing to aim at)
    flyTo(world, spot, 1100);
    flyTo(world, { x: spot.x - 100, z: spot.z }, 1200); // (it hovers there a while)
    const ship = { x: s.ship.position.x, z: s.ship.position.z };
    const under = near(s, ship, Z.crowd + 120);
    assert.ok(under.length >= 6, `${under.length} crowd under it`);
    assert.ok(under.every(z => z.chasing));
    flyTo(world, middle(s.plan.yard), 500);
    assert.ok(s.zombies.horde.zombies.every(z => !z.chasing), 'out of view, they lost it');
    assert.equal(s.flight.state, 'flying', 'nothing hurt the ship in the air');
  },
  'every zombie type meets every zombie standard on the planet: hp, flash, burst with no stars and no drop, emerge, keep (S272, S281)': () => {
    const { s, save, place } = visit(), { horde, view } = s.zombies, spot = middle(s.plan.clearings[0]);
    for (const kind of membersOf('zombie')) {
      for (const standard of ['hp', 'flash', 'burst', 'emerge', 'chase', 'keep', 'weapons']) assert.ok(can(kind, standard), `${kind} ${standard}`);
      const z = horde.zombies.find(z => z.kind === kind && z.state === 'walking');
      Object.assign(z, { x: spot.x, z: spot.z });
      steps(place, 2);
      const hp = z.hp, stars = save.wallet.stars, loose = looseOf(s.station).length;
      if (hp > 1) {
        horde.hit(z);
        steps(place, 1);
        assert.equal(z.hp, hp - 1, `${kind} loses hp`);
        assert.notEqual(view.models.get(z).skins[0].emissiveColor.r, 0, `${kind} flashes`);
      }
      horde.hit(z, 99);
      steps(place, 60);
      assert.ok(!horde.zombies.includes(z) && !view.models.has(z), `${kind} bursts and is gone`);
      assert.equal(save.wallet.stars, stars, `${kind}: no stars`);
      assert.equal(looseOf(s.station).length, loose, `${kind}: no drop`);
      let back = null;
      for (let i = 0; i < Z.replaceMs / 10 && !back; i++) {
        place.update(16);
        back = horde.zombies.find(n => n.kind === kind && n.id > z.id);
      }
      assert.ok(back && (back.state === 'digging' || !back.open), `${kind} comes back after a while, from the ground or the trees`);
      assert.ok(reaches(kind, 'ground') && !reaches(kind, 'air'), `${kind}: its hands reach the ground only`);
    }
  },
  'they are kept in the dock\'s save where they stand, and are there again next time (S272, G30)': () => {
    const { place, save, s } = visit(), before = s.zombies.horde.keep();
    place.exit();
    const kept = save.sites[DOCK_ID].zombies;
    assert.deepEqual(kept.map(k => [k.kind, k.x, k.z]), before.map(k => [k.kind, k.x, k.z]));
    const again = farm.make();
    again.enter({ scene: new BABYLON.Scene({}), canvas: {}, game: { lists, save, keep: () => {} }, cleanup: () => {} });
    assert.deepEqual(again.parts.zombies.horde.keep().map(k => [k.kind, k.x, k.z]), before.map(k => [k.kind, k.x, k.z]));
    again.exit();
  },
  'they have not found the yard yet: they keep to their area and the trees round it, even with the ship over the yard (S308)': () => {
    const world = arriveFlying(), { s, place } = world, [home] = s.plan.clearings, { yard } = s.plan;
    for (let i = 0; i < 4000; i++) {
      if (i % 50 === 0) s.flight.goTo(middle(yard));
      place.update(16);
      for (const z of s.zombies.horde.zombies) assert.ok(z.x >= home.left - Z.range, 'none comes past the edge of their range');
    }
    assert.ok(home.left - Z.range > yard.right + 1000, 'their range stops far from the yard');
  },
});
