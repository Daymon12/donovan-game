// Tests kit/shelf.js (the asset shelf for the Blender export): one of every asset the farm can show stands on it, chicken
// buildings, vehicles, every hen look and rank, every zombie kind, every tool and cargo item, and the rows never overlap.
import fixture from './helpers/fixture.cjs';

const { run, assert } = fixture;
const { SHELF, layRow, shelfSpot } = await import('../src/kit/shelf.js');
const { FARM_KINDS } = await import('../src/kit/farm-buildings.js');
const { LOOKS } = await import('../src/kit/zombie.js');
const { TOOL_IDS } = await import('../src/kit/tools.js');
const { HEN_COLORS } = await import('../src/kit/hen.js');

const names = SHELF.flatMap(row => row.things.map(t => t.name));

run({
  'every chicken building, vehicle and the turret is on the shelf'() {
    for (const kind of [...FARM_KINDS, 'storage', 'dock', 'fence', 'metal-fence', 'pail', 'jeep', 'tractor', 'trailer', 'turret', 'person']) {
      assert.ok(names.includes(kind), `${kind} missing`);
    }
  },
  'every hen colour, a chick and every rank of hen are on the shelf'() {
    HEN_COLORS.forEach((_, i) => assert.ok(names.includes(`hen-${i}`), `hen-${i} missing`));
    for (const n of ['chick', 'hen-rank-2', 'hen-rank-3', 'hen-rank-4', 'hen-rank-5']) assert.ok(names.includes(n), `${n} missing`);
  },
  'every zombie kind, tool and cargo item is on the shelf'() {
    for (const kind of Object.keys(LOOKS)) assert.ok(names.includes(kind), `${kind} missing`);
    for (const id of TOOL_IDS) assert.ok(names.includes(`tool-${id}`), `tool-${id} missing`);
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
