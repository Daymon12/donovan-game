// Tests chicken planet (src/modes/farm/land.js, index.js, src/modes/farm/arrival.js and tuning.js, S211, S212): an empty dirt yard, the stream down
// its left side, thick forest all round with rocks among the trees, the same every visit; he arrives flying his ship with its load
// and docks it on the yard's dock, a landing site like the station's (src/kit/site/site.js, S213); Back from it goes home to the
// station (src/shell/place-list.js names it). It arrives out of light speed (src/kit/site/warp.js, S214).
import { run, assert, newSave, lists } from './helpers/station-world.mjs';

const { landPlan, landBlockers } = await import('../src/modes/farm/land.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');
const farm = (await import('../src/modes/farm/index.js')).default;
const { PLACES } = await import('../src/shell/place-list.js');

const inYard = (p, y) => p.x > y.left && p.x < y.right && p.z < y.back && p.z > y.front;
function visit(save = newSave()) {
  const scene = new BABYLON.Scene({}), place = farm.make(), kept = [];
  const game = { lists, save, keep: () => kept.push(1) };
  place.enter({ scene, canvas: {}, game, cleanup: () => {} });
  return { scene, place, s: place.parts, save, kept };
}
const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
// Flies the ship to its dock on the yard, then lets it land and unload.
function dock({ place, s }) {
  steps(place, 200); // (out of light speed first)
  const at = s.layout.get('ship');
  for (let i = 0; i < 3000 && s.flight.state !== 'docked'; i++) {
    if (i % 30 === 0) s.flight.goTo(at);
    place.update(16);
  }
  steps(place, 1500);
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
  'he arrives flying his ship high over the land with its load, and his own save is left alone (S212)': () => {
    const save = newSave(), before = structuredClone(save), world = visit(save), { s, kept } = world;
    const drawn = s.plan.trees.length + s.plan.rocks.length;
    assert.ok(drawn > 800, 'the land is drawn');
    assert.equal(s.aboard, true);
    steps(world.place, 200);
    assert.equal(s.flight.state, 'flying');
    assert.ok(s.ship.position.y > 300, 'high over the land');
    assert.ok(s.jeepKit.park.inside, 'the jeep is in the hold');
    const ship = s.save.ship, boxes = ship.slots.filter(Boolean);
    assert.deepEqual(boxes.map(b => [b.item, b.count]), [['chicken', 5], ['chicken', 5]], '2 boxes of 5 chickens');
    assert.equal(ship.slots.length - boxes.length, 4, 'and 4 empty berths');
    assert.equal(ship.trailer.slots.filter(Boolean).length, 4, '4 crates in the trailer');
    assert.equal(ship.trailer.hitched, true);
    assert.deepEqual(save, before, 'his real save is not touched');
    assert.equal(kept.length, 0);
  },
  'it drops out of light speed: it shoots in long and fast through streaks of light and stops over the land; no tap flies it till then (S214)': () => {
    const { scene, place, s } = visit(), streaks = () => scene.meshes.filter(m => m.name === 'streak' && !m.disposed);
    const stop = TUNING.dock.arrive;
    assert.equal(s.flight.state, 'arriving');
    assert.ok(streaks().length > 30, 'streaks of light');
    assert.ok(Math.hypot(s.ship.position.x - stop.x, s.ship.position.z - stop.z) > 3000, 'it starts far off');
    assert.ok(s.ship.scaling.z > 3, 'stretched by its speed');
    s.flight.goTo({ x: 0, z: 0 });
    const gone = [];
    for (let i = 0; i < 200; i++) {
      const before = { ...s.ship.position };
      place.update(16);
      gone.push(Math.hypot(s.ship.position.x - before.x, s.ship.position.z - before.z));
    }
    assert.ok(gone[0] > gone[60] && gone[60] > gone[120], 'slowing down');
    assert.equal(s.flight.state, 'flying');
    assert.ok(Math.hypot(s.ship.position.x - stop.x, s.ship.position.z - stop.z) < 1, 'stopped where the camera waited: the tap did not fly it');
    assert.equal(s.ship.scaling.z, 1);
    assert.equal(streaks().length, 0, 'the streaks are gone');
  },
  'flown to the dock on the yard, the ship docks, lands and unloads: the jeep and its trailer come out onto the dirt (S212)': () => {
    const world = visit(), { s } = world, spot = s.layout.get('ship');
    assert.ok(inYard(spot, s.plan.yard), 'the dock stands on the yard');
    for (const square of [s.layout.jeepSpot(), s.layout.trailerSpot(), s.layout.jeepSpot('station'), s.layout.trailerSpot('station')]) {
      assert.ok(inYard({ x: square.x, z: square.z - square.d / 2 }, s.plan.yard) && inYard({ x: square.x, z: square.z + square.d / 2 }, s.plan.yard),
        'its parking squares are on the dirt');
    }
    dock(world);
    assert.equal(s.flight.state, 'docked');
    assert.equal(s.aboard, false, 'he is out');
    assert.equal(s.jeepKit.park.inside, false, 'the jeep came out');
    assert.ok(s.layout.inJeepSquare(s.jeepKit.jeep.position), 'onto its square');
    assert.equal(s.save.ship.trailer, undefined, 'the trailer came out with it');
    assert.ok(s.trailer.hitch(), 'still hitched');
  },
  'landed, he climbs down the dock’s ladder onto the dirt and a tap on the yard walks him there': () => {
    const world = visit(), { scene, place, s } = world;
    dock(world);
    const tap = to => {
      scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.name === 'yard'), pickedPoint: to };
      s.actions.handle({ type: 'tap', x: 5, y: 5 });
      steps(place, 900);
    };
    const top = s.scaffold.ladder.ladder.top;
    tap({ x: top.x - 300, y: 0, z: top.z });
    assert.ok(s.player.position.y < 1, 'down the ladder');
    tap({ x: 0, y: 0, z: 0 });
    assert.ok(Math.hypot(s.player.position.x, s.player.position.z) < 10, 'he walked to the middle of the yard');
  },
  'chicken planet is a place of the game (the station\'s door goes there and Back comes home)': () => {
    assert.equal(PLACES.farm, farm);
  },
});
