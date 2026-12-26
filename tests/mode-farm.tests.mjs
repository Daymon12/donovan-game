// Tests chicken planet (src/modes/farm/land.js, index.js, src/modes/farm/arrival.js and tuning.js, S211, S212): an empty dirt yard, the stream down
// its left side, thick forest all round with rocks among the trees, the same every visit; he arrives flying his ship with its load
// and docks it on the yard's dock, a landing site like the station's (src/kit/site/site.js, S213); Back from it goes home to the
// station (src/shell/place-list.js names it). It arrives out of light speed (src/kit/site/warp.js, S214). Its chickens ride in open
// crates and hop out one at a time once it lands, and back into their own boxes to leave (src/kit/site/hatch.js, S216). It is his own
// ship on a trip, and the planet's dock keeps what he leaves on its ground (no floor spots, S250) or wandering by
// it for the next visit (S217).
import { run, assert, newSave, lists, home, rigAboard } from './helpers/site-world.mjs';
import { squareOf } from './helpers/farm-world.mjs';

const { landPlan, landBlockers, mapThings } = await import('../src/modes/farm/land.js');
const { CANOPY } = await import('../src/modes/farm/woods.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');
const { default: farm, newDock, DOCK_ID } = await import('../src/modes/farm/index.js');
const { PLACES } = await import('../src/shell/place-list.js');

const inYard = (p, y) => p.x > y.left && p.x < y.right && p.z < y.back && p.z > y.front;
// His save with the load he takes there: 2 boxes of 5 young chickens in the ship (4 berths empty), the jeep in its hold, and
// its hitched trailer with 4 crates in the hold too (he drove them in at the station: only what is in the ship travels, S343).
function loadedSave() {
  const save = newSave(), station = home.homeOf(save);
  const hens = Array.from({ length: 10 }, (_, i) => ({ id: `hen-${i + 1}`, color: i % 4, xp: 0, age: 1, soldier: false, farmer: false, at: 'ship' }));
  save.chickens = [...save.chickens.filter(c => c.id === 'jeep'), ...hens];
  const box = b => ({ item: 'chicken', count: 5, who: hens[b * 5].id, companions: hens.slice(b * 5 + 1, b * 5 + 5).map(h => h.id) });
  save.ship.slots = [box(0), box(1), null, null, null, null];
  station.trailer = { slots: [['rock', 5], ['rock', 5], ['rock', 3], ['rock', 3]].map(([item, count]) => ({ item, count })), hitched: true };
  save.sites[DOCK_ID] = { ...newDock(), raised: true }; // (a bare yard: what stands there from the start is mode-farm-barn's)
  return rigAboard(save);
}
function visit(save = loadedSave()) {
  const scene = new BABYLON.Scene({}), place = farm.make(), kept = [];
  const game = { lists, save, keep: () => kept.push(structuredClone(save)) };
  place.enter({ scene, canvas: {}, game, cleanup: () => {} });
  return { scene, place, s: place.parts, save, kept };
}
// A finger on node (or on the yard at point), for the Force: hold it, drag it over the yard to point, let go.
function forceDrag({ scene, place, s }, node, point, from = node.position) {
  const within = (m, n) => { for (let p = m; p; p = p.parent) if (p === n) return true; return false; };
  const yard = scene.meshes.find(m => m.isGround);
  scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => within(m, node)), pickedPoint: from };
  s.actions.handle({ type: 'hold', x: 5, y: 5 });
  steps(place, 30);
  for (const [dx, dz] of [[40, 30], [0, 0]]) {
    scene.pickResult = { hit: true, pickedMesh: yard, pickedPoint: { x: point.x + dx, y: 0, z: point.z + dz } };
    s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
    steps(place, 120);
  }
  s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
  steps(place, 60);
}
const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
// Flies the ship to its dock on the yard, then lets it land and unload.
function dock({ place, s }, settle = 1500) {
  steps(place, 200); // (out of light speed first)
  const at = s.layout.get('ship');
  for (let i = 0; i < 3000 && s.flight.state !== 'docked'; i++) {
    if (i % 30 === 0) s.flight.goTo(at);
    place.update(16);
  }
  steps(place, settle);
}

run({
  'the land is the map made in Blender: the yard on its tan, the strip and the zombie area on its open grass (S397)': () => {
    const { s } = visit(), { yard, strip, clearings: [zone] } = s.plan, middle = a => ({ x: (a.left + a.right) / 2, z: (a.front + a.back) / 2 });
    assert.equal(s.ground.colourAt(middle(yard)), 'tan');
    assert.equal(s.ground.colourAt(middle(strip)), 'green');
    assert.equal(s.ground.colourAt(middle(zone)), 'green');
    assert.ok(!s.scene?.meshes?.some?.(m => ['grass', 'yard', 'stream'].includes(m.name)), 'no flat patches of the old land');
  },
  'the yard is open dirt in its middle, and the trees and rocks placed in Blender stand all round (S211, S406)': () => {
    const plan = landPlan(), { yard } = plan, things = mapThings();
    assert.equal(yard.right - yard.left, TUNING.yard.cols * TUNING.tile);
    assert.equal(plan.trees.length, things.trees.length, `every tree from the map (${plan.trees.length})`);
    assert.equal(plan.rocks.length, things.rocks.length, 'and every rock');
    assert.deepEqual([plan.trees[0].x, plan.trees[0].z, plan.trees[0].size], things.trees[0], 'where they were placed, as big');
    const middle = { left: -250, right: 250, back: 200, front: -200 };
    assert.ok([...plan.trees, ...plan.rocks].every(thing => !inYard(thing, middle)), 'nothing stands in the yard\'s middle');
    for (const side of ['left', 'right', 'back', 'front']) {
      assert.ok(plan.trees.some(t => (side === 'left' ? t.x < yard.left : side === 'right' ? t.x > yard.right
        : side === 'back' ? t.z > yard.back : t.z < yard.front)), `trees on the ${side}`);
    }
  },
  'the land is the same every visit': () => {
    assert.deepEqual(landPlan().trees, landPlan().trees);
    assert.deepEqual(landPlan().rocks, landPlan().rocks);
  },
  'the open yard is walkable; rocks and the map\'s river can be jetted over, and the woods stop him': () => {
    const plan = landPlan(), blocked = landBlockers(plan), { yard } = plan, { s } = visit();
    for (let x = yard.left + 10; x < yard.right; x += 37) {
      for (let z = yard.front + 10; z < yard.back; z += 37) {
        const underBranches = plan.trees.some(t => Math.hypot(t.x - x, t.z - z) < t.size * CANOPY) || plan.treeAt(x, z);
        assert.equal(blocked.blocked(x, z), !!underBranches, `yard at ${x},${z}`); // (a tree's square is woods, S338)
      }
    }
    const alone = r => !plan.treeAt(r.x, r.z) && !plan.trees.some(t => Math.hypot(t.x - r.x, t.z - r.z) < 90);
    const tree = plan.trees[0], rock = plan.rocks.find(alone), water = squareOf(s, 'water', { x: -600, z: -600 });
    assert.equal(blocked.blocked(tree.x, tree.z), true);
    assert.equal(blocked.blocked(tree.x, tree.z, 300), true, 'too tall to fly over');
    assert.equal(blocked.blocked(rock.x, rock.z), true);
    assert.equal(blocked.blocked(rock.x, rock.z, 60), false, 'jet over a rock');
    assert.equal(s.blockers.blocked(water.x, water.z, 0), true, 'he does not walk into the river');
    assert.equal(s.blockers.blocked(water.x, water.z, Math.max(0, s.ground.heightAt(water.x, water.z)) + 30), false, 'jet over it');
  },
  'he arrives flying his own ship high over the land with its load; away, nothing is saved (S212, S217)': () => {
    const save = loadedSave(), world = visit(save), { s, kept } = world;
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
    assert.ok(save.trip, 'he is on a trip');
    assert.equal(kept.length, 0, 'nothing is saved away from home (S21)');
  },
  'what he leaves on the planet’s dock stays there, the jeep and trailer too; the rest comes home with him, and is saved there (S217, S343)': () => {
    const save = loadedSave(), world = visit(save), { s, place } = world;
    dock(world);
    for (let i = 0; i < 400 && s.hatch.busy; i++) place.update(16);
    assert.equal(s.station.floor.slots, undefined, 'the dock has no floor spots (S250)');
    assert.equal(world.scene.nodes.filter(n => n.kind === 'spot').length, 0, 'and no circles on its ground');
    const at = { x: -330, z: 160 };
    forceDrag(world, s.trailer.boxes()[0], at, s.trailer.position());
    const left = () => home.looseOf(s.station).find(c => c.item === 'rock' && c.count === 5);
    assert.ok(left(), 'a crate set down on its ground');
    place.exit();
    assert.equal(save.trip, null, 'home again');
    assert.equal(world.kept.length, 1, 'and saved');
    const kept = save.sites[TUNING.dockId];
    assert.ok(home.looseOf(kept).some(c => c.item === 'rock' && c.count === 5), 'the crate stays on the planet');
    assert.equal(kept.open, true, 'a dock nobody owns');
    assert.equal(save.ship.trailer, undefined, 'the trailer came out onto the dock, and stays there (S343)');
    assert.equal(kept.trailer.slots.filter(Boolean).length, 3, 'with its other 3 crates');
    assert.equal(save.ship.jeep, undefined, 'and so does the jeep');
    assert.equal(kept.jeep.at, 'square', 'on its square');
    const out = save.chickens.filter(c => c.id.startsWith('hen-'));
    assert.ok(out.every(c => c.at === 'station' && c.roam.station === kept.id), 'the chickens he left out wander by the dock');
    assert.deepEqual(save.ship.slots.filter(Boolean), [], 'their boxes are empty');
    const again = visit(save);
    assert.ok(home.looseOf(again.s.station).some(c => c.item === 'rock' && c.count === 5), 'next time the crate is still there');
    assert.equal(again.s.followers.ids().length, 10, 'and so are the chickens');
  },
  'quitting away throws the trip away: the save on the device is as it was before he left (S22)': () => {
    const save = loadedSave(), before = JSON.stringify(save), world = visit(save);
    dock(world);
    assert.equal(world.kept.length, 0);
    assert.ok(JSON.stringify(save) !== before && save.trip, 'away, the trip is only in memory');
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
  'its chickens ride in open crates, hop out one at a time after it lands, and hop back into their own boxes to leave (S216)': () => {
    const world = visit(), { place, s, scene } = world, counts = () => s.save.ship.slots.map(x => x?.count ?? 0);
    const crates = () => scene.meshes.filter(m => m.name === 'side' && !m.disposed).length;
    const within = (m, kind) => { for (let n = m.parent; n; n = n.parent) if (n.name === kind) return true; return false; };
    dock(world, 0);
    for (let i = 0; i < 400 && s.loading.busy; i++) place.update(16);
    const boxed = scene.meshes.filter(m => m.name === 'hen-touch' && !m.disposed && within(m, 'open-crate') === false && within(m, 'crate'));
    assert.ok(boxed.length >= 9, `unloaded: they stand in their two open crates on the circles (${boxed.length}; the first may be hopping out)`);
    assert.ok(crates() >= 8, 'open crates');
    const seen = [];
    for (let i = 0; i < 400 && s.followers.ids().length < 10; i++) {
      place.update(16);
      const n = s.followers.ids().length;
      if (n !== seen.at(-1)) seen.push(n);
    }
    assert.deepEqual(counts(), [0, 0, 0, 0, 0, 0], 'all ten are out');
    assert.ok(seen.every((n, i) => !i || n - seen[i - 1] === 1), `one at a time (${seen})`);
    assert.ok(crates() >= 8, 'their empty crates wait on the circles');
    const out = s.save.chickens.filter(c => c.id.startsWith('farm-hen'));
    assert.ok(out.every(c => c.at === 'station' && Number.isInteger(c.roam.box)), 'saved as out on the ground, each with its box');
    const boxOf = Object.fromEntries(out.map(c => [c.id, c.roam.box]));
    steps(place, 600);
    s.loading.launch();
    steps(place, 1500);
    assert.equal(s.followers.ids().length, 0, 'they all came home');
    for (const [who, box] of Object.entries(boxOf)) {
      const slot = s.save.ship.slots[box];
      assert.ok([slot.who, ...(slot.companions ?? [])].includes(who), `${who} is back in its own box`);
    }
    assert.equal(s.ship.bay.open, false, 'and the crates went in');
  },
  'with the Force he moves a crate out of the trailer onto the yard, and it stays there (B41)': () => {
    const world = visit(), { s } = world;
    dock(world);
    const spot = { x: -150, z: 0 };
    forceDrag(world, s.trailer.boxes()[0], spot, s.trailer.position());
    assert.equal(s.save.hands, null);
    const loose = s.station.floor.loose;
    assert.equal(loose.length, 1, 'it lies on the yard');
    assert.ok(Math.hypot(loose[0].x - spot.x, loose[0].z - spot.z) < 5, `where he let go (${loose[0].x}, ${loose[0].z})`);
    assert.equal(s.station.trailer.slots.filter(Boolean).length, 3, 'out of the trailer');
  },
  'landed, he comes down the ramp onto the dirt and a tap on the yard walks him there': () => {
    const world = visit(), { scene, place, s } = world;
    dock(world);
    for (let i = 0; i < 400 && s.hatch.busy; i++) place.update(16);
    s.followers.ids().forEach(who => s.followers.remove(who)); // (no hen wandering under the finger: these taps are for the ground)
    const tap = to => {
      scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.isGround), pickedPoint: to }; // (the map's ground)
      s.actions.handle({ type: 'tap', x: 5, y: 5 });
      steps(place, 900);
    };
    const foot = s.layout.rampPoint('foot');
    tap({ x: foot.x - 200, y: 0, z: foot.z - 40 });
    const p = s.player.position;
    assert.ok(p.y < s.ground.heightAt(p.x, p.z) + 1, `on the ground (${p.x.toFixed(0)}, ${p.y.toFixed(1)}, ${p.z.toFixed(0)})`);
    s.walker.goTo({ x: 0, z: 0 });
    for (let i = 0; i < 600; i++) place.update(16);
    assert.ok(Math.hypot(s.player.position.x, s.player.position.z) < 10, 'he walked to the middle of the yard');
  },
  'up the mountain or up on his jetpack, the camera rises with him and keeps him in the middle (owner 2026-12-14)': () => {
    const world = visit(), { place, s } = world;
    dock(world);
    if (s.aboard) s.climbInto(false);
    steps(place, 300);
    s.walker.stop();
    let top = { x: 0, z: 0, y: -Infinity };
    for (let x = -3000; x <= 3000; x += 50) {
      for (let z = -3000; z <= 3000; z += 50) {
        const y = s.ground.heightAt(x, z);
        if (y > top.y) top = { x, y, z };
      }
    }
    assert.ok(top.y > 50, `a mountain to climb (${top.y.toFixed(0)} high)`);
    s.player.position.set(top.x, top.y, top.z);
    steps(place, 600);
    const p = s.player.position, look = place.camera.camera.target;
    assert.ok(p.y > 50, `he is up the mountain (${p.y.toFixed(0)})`);
    assert.ok(Math.abs(look.y - p.y) < 5, `the camera looks at him up there (${look.y.toFixed(0)} for ${p.y.toFixed(0)})`);
  },
  'chicken planet is a place of the game (the station\'s door goes there and Back comes home)': () => {
    assert.equal(PLACES.farm, farm);
  },
});
