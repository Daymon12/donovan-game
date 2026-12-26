// Tests chicken hay on chicken planet (S312-S314; the crop group in src/core/groups.js, the rules in src/core/crops.js, the fields in
// src/modes/farm/fields.js): the barn's seed spot held, the Force lifts a free seed bag
// that plants hay on every dirt square it passes (never on grass); the pen's pail, lifted with the Force, fills at the map's river
// and waters planted squares (squares beside the river water themselves); watered hay grows green and turns gold when ripe, a tap on it
// and he cuts it into a hay bundle, and the bundle carried to the pen fills its food trough.
import { run, assert, visit, touch, steps, RULES, waterNear } from './helpers/farm-world.mjs';
import { membersOf, can } from '../src/core/groups.js';

const { placedOf } = await import('../src/core/storage.js');
const { cropsOf, plant, water, grow, cut, ripe, CROPS } = await import('../src/core/crops.js');
const { looseOf } = await import('../src/core/home.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');

const PEN = { id: 'pen-1', kind: 'pen', x: -200, z: 20, turn: 0 };
function withBarn({ water: w = 0 } = {}) {
  const world = visit(), { s } = world;
  placedOf(s.station).push({ id: 'barn-1', kind: 'barn', x: -250, z: 300, turn: 0 }, { ...PEN, food: 0, water: w });
  s.placed.refresh();
  return world;
}
const node = (s, kind) => s.placed.nodes().find(n => n.kind === kind);
// Holds node with the Force and carries it over each point in turn, then lets go.
function carry(world, held, points) {
  const { scene, place, s } = world;
  touch(world, 'hold', held, held.getAbsolutePosition?.() ?? held.position, 30);
  for (const p of points) {
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.isGround), pickedPoint: { x: p.x, y: 0, z: p.z } };
    s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
    steps(place, 90);
  }
  s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
  steps(place, 60);
}
const square = (s, x, z) => { const { i, j } = s.plan.grid.square(x, z); return `${i},${j}`; };
// A ripe crop of hay on the yard at x, z.
function ripeAt(s, x, z) {
  const key = square(s, x, z);
  plant(s.save, s.station, key, 'chicken-hay');
  water(s.station, key);
  grow(s.station, CROPS['chicken-hay'].growMs);
  return key;
}

run({
  'every crop is planted, needs water to grow, ripens and is cut into what it gives (the crop group, S313, S314)': () => {
    for (const kind of membersOf('crop')) {
      for (const standard of ['plant', 'water', 'grow', 'cut']) assert.ok(can(kind, standard), `${kind}: ${standard}`);
      const save = { player: 'p', trip: null, hands: null }, station = { id: 'x', open: true, members: [], floor: { loose: [] } };
      assert.ok(plant(save, station, '1,1', kind));
      grow(station, CROPS[kind].growMs);
      assert.equal(ripe(cropsOf(station)['1,1']), false, 'dry: it does not grow');
      assert.ok(water(station, '1,1'));
      assert.deepEqual(grow(station, CROPS[kind].growMs), ['1,1']);
      assert.ok(cut(save, station, '1,1', { x: 5, z: 6 }));
      assert.deepEqual(looseOf(station), [{ item: CROPS[kind].gives, count: 1, x: 5, z: 6, single: true }]);
      assert.deepEqual(cropsOf(station), {}, 'bare dirt again');
    }
  },
  'a hay seed bag dragged with the Force over dirt plants each square it passes; over the grass nothing is planted (S313)': () => {
    const world = withBarn(), { s } = world;
    touch(world, 'tap', node(s, 'barn'));
    const grassX = s.plan.cleared.right + 120;
    carry(world, s.seedSpots.spots()[0], [{ x: 30, z: -200 }, { x: 150, z: -200 }, { x: grassX, z: -200 }, { x: 150, z: -320 }]);
    const planted = Object.keys(cropsOf(s.station));
    assert.ok(planted.includes(square(s, 30, -200)) && planted.includes(square(s, 150, -200)), `planted: ${planted}`);
    assert.ok(!planted.includes(square(s, grassX, -200)), 'not on the grass');
    assert.ok(planted.every(k => Object.values(cropsOf(s.station)).every(c => c.kind === 'chicken-hay')));
    assert.ok(looseOf(s.station).some(c => c.item === 'seed-bag'), 'let go, the bag lies on the ground');
    assert.ok(s.farmyard.fields.nodes().some(n => n.kind === 'crop'), 'the hay shows');
  },
  'the pen’s pail, lifted with the Force, fills at the river and waters the hay it passes, and goes back to its pen (S314, S317)': () => {
    const world = withBarn(), { s } = world;
    const key = square(s, 0, -250), river = waterNear(s, PEN);
    plant(s.save, s.station, key, 'chicken-hay');
    carry(world, node(s, 'pen').pail, [river, { x: -300, z: -250 }, { x: 0, z: -250 }]);
    const pen = placedOf(s.station).find(b => b.kind === 'pen');
    assert.equal(cropsOf(s.station)[key].wet, true, 'watered');
    assert.ok(pen.water > 0 && pen.water < TUNING.life.sips, `filled at the river, a little poured: ${pen.water}`);
    assert.equal(s.force.active, false);
    assert.equal(node(s, 'pen').pail.isEnabled?.() ?? true, true, 'back in its pen');
  },
  'building, the Force moves a planted square to another square of dirt, and it goes on growing there': () => {
    const world = withBarn(), { s, place } = world;
    const key = ripeAt(s, 60, -200), to = square(s, 165, -200);
    steps(place, 80);
    s.hands.zoom.select(0);
    steps(place, 3);
    const patch = s.farmyard.fields.nodes().find(n => n.key === key);
    touch(world, 'hold', patch, patch.getAbsolutePosition?.() ?? patch.position, 30);
    steps(place, 2);
    for (let i = 0; i < 4; i++) { // (he flies: it goes with the crosshair)
      s.player.position.x += 165 - s.aim.spot.x;
      s.player.position.z += -200 - s.aim.spot.z;
      steps(place, 20);
    }
    assert.ok(s.aim.landing.ok, 'free dirt');
    s.aim.setDown();
    steps(place, 5);
    assert.equal(cropsOf(s.station)[key], undefined);
    assert.equal(cropsOf(s.station)[to]?.kind, 'chicken-hay');
    assert.ok(s.farmyard.fields.nodes().some(n => n.key === to), 'drawn there');
  },
  'hay beside the river waters itself; watered hay turns gold when ripe after half a minute (S314)': () => {
    const world = withBarn(), { s, place } = world, river = waterNear(s, PEN), bank = s.ground.bankNear(PEN);
    const near = square(s, (river.x + bank.x) / 2, (river.z + bank.z) / 2), far = square(s, 0, -200);
    plant(s.save, s.station, near, 'chicken-hay');
    plant(s.save, s.station, far, 'chicken-hay');
    steps(place, Math.ceil(CROPS['chicken-hay'].growMs / 16) + 100);
    assert.equal(ripe(cropsOf(s.station)[near]), true, 'beside the river: ripe');
    assert.equal(cropsOf(s.station)[far].wet, false, 'away from it: dry');
    assert.equal(s.farmyard.fields.nodes().find(n => n.key === near).stage, 'ripe');
  },
  'a tap on ripe hay and he cuts it into a hay bundle; moved to the pen with the Force it fills the food trough (S314)': () => {
    const world = withBarn(), { s } = world, { save } = s;
    const key = ripeAt(s, 60, -200);
    steps(world.place, 80); // (drawn at its next redraw)
    touch(world, 'tap', s.farmyard.fields.nodes().find(n => n.key === key), { x: 60, y: 10, z: -200 }, 600);
    assert.equal(cropsOf(s.station)[key], undefined, 'cut');
    const bundle = s.cargo.nodes().find(n => n.kind === 'loose-item' && n.item === 'hay');
    assert.ok(bundle, 'a hay bundle lies there');
    carry(world, bundle, [PEN]);
    s.force.setDown(); // (the check: where there is a panel it floats till then)
    assert.equal(save.hands, null);
    assert.equal(placedOf(s.station).find(b => b.kind === 'pen').food, TUNING.life.sips, 'the trough is full');
    assert.ok(RULES);
  },
});
