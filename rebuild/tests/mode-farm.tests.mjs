// Tests chicken planet's land (src/modes/farm/land.js, index.js and tuning.js, S211): an empty dirt yard, the stream down its left
// side, thick forest all round with rocks among the trees, the same every visit; he walks the yard and jets, but not into the
// forest; Back from it goes home to the station (src/shell/place-list.js names it).
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
import { install as installDom } from './helpers/fake-dom.mjs';

const { run, assert } = fixture;
install();
installDom();
const { landPlan, landBlockers } = await import('../src/modes/farm/land.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');
const farm = (await import('../src/modes/farm/index.js')).default;
const { PLACES } = await import('../src/shell/place-list.js');
const { stockLists } = await import('../src/core/lists.js');

const inYard = (p, y) => p.x > y.left && p.x < y.right && p.z < y.back && p.z > y.front;
function visit() {
  const scene = new BABYLON.Scene({}), place = farm.make();
  const game = { lists: stockLists(), save: { skin: null } };
  place.enter({ scene, canvas: {}, game, cleanup: () => {} });
  return { scene, place, s: place.parts };
}

run({
  'the yard is open dirt with nothing on it, the stream runs down its left side, and forest stands all round (S211)': () => {
    const plan = landPlan(), { yard, stream } = plan;
    assert.equal(yard.right - yard.left, TUNING.yard.cols * TUNING.tile);
    assert.ok(stream.right < yard.left, 'the stream is to the left of the yard');
    assert.ok(plan.trees.length > 800, `a thick forest (${plan.trees.length} trees)`);
    assert.ok(plan.rocks.length > 30, 'rocks among the trees');
    for (const thing of [...plan.trees, ...plan.rocks]) {
      assert.ok(!inYard(thing, yard), 'nothing stands in the yard');
      assert.ok(thing.x < stream.left - 10 || thing.x > yard.left - 4, 'nothing stands in the stream or on the way to it');
    }
    for (const side of ['left', 'right', 'back', 'front']) {
      assert.ok(plan.trees.some(t => (side === 'left' ? t.x < stream.left : side === 'right' ? t.x > yard.right
        : side === 'back' ? t.z > yard.back : t.z < yard.front)), `trees on the ${side}`);
    }
  },
  'the land is the same every visit': () => {
    assert.deepEqual(landPlan().trees, landPlan().trees);
    assert.deepEqual(landPlan().rocks, landPlan().rocks);
  },
  'he can stand anywhere in the yard, not in a tree; rocks and the stream can be jetted over, the forest cannot': () => {
    const plan = landPlan(), blocked = landBlockers(plan), { yard, stream } = plan;
    for (let x = yard.left + 10; x < yard.right; x += 37) for (let z = yard.front + 10; z < yard.back; z += 37) assert.equal(blocked.blocked(x, z), false);
    const tree = plan.trees[0], rock = plan.rocks[0], water = { x: (stream.left + stream.right) / 2, z: 0 };
    assert.equal(blocked.blocked(tree.x, tree.z), true);
    assert.equal(blocked.blocked(tree.x, tree.z, 300), true, 'too tall to fly over');
    assert.equal(blocked.blocked(rock.x, rock.z), true);
    assert.equal(blocked.blocked(rock.x, rock.z, 60), false, 'jet over a rock');
    assert.equal(blocked.blocked(water.x, water.z), true);
    assert.equal(blocked.blocked(water.x, water.z, 30), false, 'jet over the stream');
  },
  'entering draws the land as a few shared shapes, he stands in the yard, and a tap on the yard walks him there': () => {
    const { scene, place, s } = visit();
    const drawn = scene.meshes.reduce((n, m) => n + (m.instances?.length ?? 0), 0);
    assert.ok(drawn > 2000 && scene.meshes.length < 80, `${scene.meshes.length} meshes drawing ${drawn} things`);
    assert.ok(inYard(s.player.position, s.plan.yard));
    const to = { x: 0, y: 0, z: 0 };
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.name === 'yard'), pickedPoint: to };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    for (let i = 0; i < 600; i++) place.update(16);
    assert.ok(Math.hypot(s.player.position.x, s.player.position.z) < 10, 'he walked to the middle of the yard');
  },
  'chicken planet is a place of the game (the station\'s door goes there and Back comes home)': () => {
    assert.equal(PLACES.farm, farm);
  },
});
