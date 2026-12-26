// Tests kit/shelf.js (the asset shelf for the Blender export): one of every asset the farm can show stands on it, chicken
// buildings, vehicles, every chicken's look, every zombie kind, every cargo item, and the rows never overlap.
import fixture from './helpers/fixture.cjs';

const { run, assert } = fixture;
const { SHELF, layRow, shelfSpot } = await import('../src/kit/shelf.js');
const { FARM_KINDS } = await import('../src/kit/farm-buildings.js');
const { LOOKS } = await import('../src/kit/zombie.js');
const { FEATHERS } = await import('../src/kit/hen.js');

const names = SHELF.flatMap(row => row.things.map(t => t.name));

run({
  'every chicken building, vehicle and the turret is on the shelf'() {
    for (const kind of [...FARM_KINDS, 'storage', 'fence', 'metal-fence', 'pail', 'jeep', 'tractor', 'trailer', 'turret']) {
      assert.ok(names.includes(kind), `${kind} missing`);
    }
  },
  'a hen, a farmer and a soldier in every kind of feathers and a chick are on the shelf'() {
    for (const look of ['hen', 'hen-farmer', 'hen-military']) {
      for (const feathers of FEATHERS) assert.ok(names.includes(`${look}-${feathers}`), `${look}-${feathers} missing`);
    }
    assert.ok(names.includes('chick'));
  },
  'every zombie kind and cargo item is on the shelf'() {
    for (const kind of Object.keys(LOOKS)) assert.ok(names.includes(kind), `${kind} missing`);
    assert.ok(!names.some(n => n.startsWith('tool-') || n === 'dock'), 'no tools and no dock frame: they left the game (S616, S617)');
    for (const item of ['log', 'rock', 'hay', 'seed-bag', 'egg', 'crate']) assert.ok(names.includes(item), `${item} missing`);
  },
  'names are unique, so each is its own object in Blender'() {
    assert.equal(new Set(names).size, names.length);
  },
  'on the farm the shelf stands out on the open meadow (marked by the farm), not in the forest or on the cliffs'() {
    const yard = { getHierarchyBoundingVectors: () => ({ min: { x: -510, z: -450 }, max: { x: 510, z: 450 } }) };
    const meadow = { position: { z: -2410 } };
    const farm = { getMeshByName: n => (n === 'yard' ? yard : null), getTransformNodeByName: n => (n === 'meadow' ? meadow : null) };
    assert.deepEqual(shelfSpot(farm), { x: -510, z: -2610, dir: -1 });
    assert.deepEqual(shelfSpot({ getMeshByName: () => null, getTransformNodeByName: () => null }), { x: 0, z: 0, dir: 1 });
  },
  'a row lays things side by side with a gap, none overlapping'() {
    assert.deepEqual(layRow([10, 20, 4], 5), [5, 25, 42]);
  },
});
