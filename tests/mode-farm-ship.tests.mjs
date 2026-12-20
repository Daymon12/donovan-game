// Tests the flying ship on chicken planet (S293-S304, src/kit/site/flight.js) and dirt (guardrail G31): flying, a long press on the ship
// opens its thrusters circle (src/kit/site/ship-rings.js); a weapon socket (nose, wing tips) opens into the turret (S302), which shoots
// down by itself at the zombies in range and at the one tapped (src/kit/ship-turret.js); every building is set down only on dirt, red
// over grass (src/kit/site/ground.js dirt, footCells); and zombies wreck a building in their way (S307).
import { run, assert, visit, lists, newSave, steps, touch, forceDrag, stock, squareOf } from './helpers/farm-world.mjs';

const { default: farm, newDock, DOCK_ID } = await import('../src/modes/farm/index.js');
const { RULES } = await import('../src/core/rules.js');
const { weaponOf, weaponsOf, THRUSTERS } = await import('../src/core/docks.js');
const { storagesOf } = await import('../src/core/storage.js');
const { membersOf, can } = await import('../src/core/groups.js');

const middle = a => ({ x: (a.left + a.right) / 2, z: (a.front + a.back) / 2 });
// He arrives flying his ship over the yard, the cargo holding logs logs (in slots of 10).
function flying(logs = 0) {
  const save = newSave();
  save.ship.slots = save.ship.slots.map((_, i) => (i * 10 < logs ? { item: 'log', count: Math.min(10, logs - i * 10) } : null));
  save.sites[DOCK_ID] = { ...newDock(), raised: true }; // (a bare yard: what stands there from the start is mode-farm-barn's)
  const scene = new BABYLON.Scene({}), place = farm.make(), kept = [];
  place.enter({ scene, canvas: {}, game: { lists, save, keep: () => kept.push(1) }, cleanup: () => {} });
  const s = place.parts;
  for (let i = 0; i < 2000 && s.flight.state !== 'flying'; i++) place.update(16);
  return { scene, place, s, save: s.save, kept };
}
function flyTo({ place, s }, point, frames) {
  for (let i = 0; i < frames; i++) {
    if (i % 20 === 0 && s.flight.state === 'flying') s.flight.goTo(point);
    place.update(16);
  }
}
const ringOf = (s, choice) => s.shipRings.nodes().find(n => n.choice === choice);
const choices = s => s.shipRings.nodes().filter(node => node.choice);
const openLayer = (world, layer) => {
  touch(world, 'hold', world.s.ship, world.s.ship.position, 5);
  touch(world, 'tap', ringOf(world.s, layer), ringOf(world.s, layer).position, 5);
};
const onSocket = (world, socket) => world.s.shipRings.worn().some(n => n.parent === socket);
const shown = (world, name) => world.scene.meshes.filter(m => m.name === name && m.isEnabled?.() !== false);

// The highest ground within reach of the dock: a cliff top to fly at.
function cliffTop(s, within = 1600) {
  const d = s.layout.get('ship'); let best = null;
  for (let x = d.x - within; x <= d.x + within; x += 40) for (let z = d.z - within; z <= d.z + within; z += 40) {
    const h = s.ground.heightAt(x, z);
    if (!best || h > best.h) best = { x, z, h };
  }
  return best;
}
run({
  'the ship climbs over the cliffs and never flies through them (S426)': () => {
    const w = flying(), { s, place } = w, top = cliffTop(s);
    assert.ok(top.h > 500, `a cliff taller than the old cruise height to test against (${top.h})`);
    let through = 0, highest = 0;
    for (let i = 0; i < 2500; i++) {
      if (i % 20 === 0 && s.flight.state === 'flying') s.flight.goTo(top);
      place.update(16);
      const p = s.ship.position, under = s.ground.heightAt(p.x, p.z);
      if (p.y - 30 < under - 1) through++;
      highest = Math.max(highest, p.y);
    }
    assert.equal(through, 0, 'its hull never goes into the ground');
    const p = s.ship.position;
    assert.ok(Math.hypot(p.x - top.x, p.z - top.z) < 200, `it gets to the top (${Math.round(Math.hypot(p.x - top.x, p.z - top.z))} away)`);
    assert.ok(p.y - 30 > top.h, 'flying above it');
  },
  'a finger held over the woods flies the ship to the ground under it, not to the treetop it touches (B72)': () => {
    const world = flying(), { s, scene, place } = world;
    const tree = scene.meshes.find(m => m.kind === 'tree'), ship = s.ship.position, camera = place.camera.camera;
    assert.ok(tree, 'the woods are pickable');
    const at = { x: ship.x, z: ship.z }; // (the camera high behind, the finger on a pine's top 600 ahead: the ground is 1500 ahead)
    camera.position = new BABYLON.Vector3(at.x, 1200, at.z - 1200);
    scene.activeCamera = camera;
    scene.pickResult = { hit: true, pickedMesh: tree, pickedPoint: { x: at.x, y: 400, z: at.z + 600 } };
    s.actions.handle({ type: 'hold', x: 5, y: 5 });
    steps(place, 700);
    assert.ok(Math.abs(ship.z - (at.z + 1500)) < 60, `it flew to the ground under the finger (went ${Math.round(ship.z - at.z)} ahead)`);
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
  },
  'flying, a long press opens the ship circles and tilts overhead; another shuts them and restores the flight angle (S293)': () => {
    const world = flying(), { s, place } = world;
    const camera = place.camera.camera, flightAngle = camera.beta;
    const { deck, mounts } = s.ship.flightDeck;
    touch(world, 'hold', s.ship, s.ship.position, 0);
    const slots = s.shipRings.nodes();
    assert.equal(slots.length, 6);
    assert.deepEqual(choices(s).map(n => n.choice), ['thrusters']);
    assert.ok(slots.every(n => n.ring && n.parent === deck), 'all six circles live on the roof deck');
    assert.equal(camera.beta, flightAngle, 'the hold starts an animation');
    steps(place, 10);
    assert.ok(camera.beta > 0.03 && camera.beta < flightAngle, 'partway into the overhead view');
    assert.ok(deck.scaling.z < 1, 'only the deck is still extending');
    steps(place, 10);
    assert.ok(camera.beta < 0.03, 'looking almost straight down');
    assert.equal(mounts.filter(n => n.isEnabled()).length, 3, 'one on its nose and two on its front jets');
    assert.equal(s.ship.flightDeck.jetMounts.filter(n => n.isEnabled()).length, 2, 'a socket on each jet (S304)');
    assert.equal(s.ship.scaling.z, 1, 'the hull has its flight dimensions');
    assert.equal(deck.scaling.z, 1, 'the roof deck is fully extended');
    const thrusters = ringOf(s, 'thrusters');
    touch(world, 'tap', thrusters, thrusters.position, 5);
    steps(place, 10);
    assert.ok(camera.beta < 0.03, 'still overhead while choosing a colour');
    touch(world, 'hold', s.ship, s.ship.position, 0);
    assert.equal(s.shipRings.open, false);
    steps(place, 10);
    assert.ok(camera.beta > 0.03 && camera.beta < flightAngle, 'partway back to the flight view');
    steps(place, 10);
    assert.ok(Math.abs(camera.beta - flightAngle) < 0.001, 'back to the original angle');
    assert.ok(!deck.isEnabled() && mounts.every(n => !n.isEnabled()));
  },
  'landed, a long press on the ship does not open its circles (only while flying, S293)': () => {
    const world = visit(), { s } = world;
    assert.equal(s.shipRings.toggle(), false);
    assert.equal(s.shipRings.open, false);
  },
  'a weapon socket opens into the turret; picked, it sits in that socket, and again takes it out; the turret in the nose from the start (S302)': () => {
    const world = flying(), { s } = world;
    assert.equal(weaponOf(s.save), 'turret');
    assert.deepEqual(weaponsOf(s.save), ['turret', null, null]);
    touch(world, 'hold', s.ship, s.ship.position, 5);
    steps(world.place, 30);
    const wing = s.ship.flightDeck.mounts[2];
    touch(world, 'tap', wing, wing.position, 5);
    assert.deepEqual(choices(s).map(n => [n.kind, n.choice]), [['ship-weapon', 'turret']]);
    touch(world, 'tap', ringOf(s, 'turret'), ringOf(s, 'turret').position, 5);
    assert.deepEqual(s.save.ship.weapons, ['turret', null, 'turret']);
    assert.ok(onSocket(world, wing), 'the turret shows on its socket');
    assert.deepEqual(choices(s).map(n => n.choice), ['thrusters'], 'back to the first circles');
    touch(world, 'tap', wing, wing.position, 5);
    touch(world, 'tap', ringOf(s, 'turret'), ringOf(s, 'turret').position, 5);
    assert.deepEqual(s.save.ship.weapons, ['turret', null, null], 'the same weapon again takes it out');
    assert.ok(!onSocket(world, wing));
  },
  'the thrusters circle and a jet socket open the colours; blue turns the flames blue and flies faster (S304)': () => {
    const world = flying(), { s, place } = world;
    assert.equal(s.save.ship.thruster, undefined, 'orange from the start');
    openLayer(world, 'thrusters');
    assert.deepEqual(choices(s).map(n => [n.kind, n.choice]), [['ship-thruster', 'orange'], ['ship-thruster', 'blue']]);
    touch(world, 'tap', ringOf(s, 'blue'), ringOf(s, 'blue').position, 5);
    assert.equal(s.save.ship.thruster, 'blue');
    assert.ok(world.scene.meshes.filter(m => m.name === 'flame').every(m => THRUSTERS.blue.flame.includes(m.material.name.slice(5))));
    const jet = s.ship.flightDeck.jetMounts[0];
    touch(world, 'tap', jet, jet.position, 5);
    assert.deepEqual(choices(s).map(n => n.choice), ['orange', 'blue'], 'a jet socket opens the colours too');
    touch(world, 'hold', s.ship, s.ship.position, 5);
    // Flown straight for a while, blue gets further than orange.
    const run = colour => {
      const w = flying();
      w.s.save.ship.thruster = colour;
      const from = { ...w.s.ship.position };
      flyTo(w, { x: from.x + 5000, z: from.z }, 120);
      return Math.hypot(w.s.ship.position.x - from.x, w.s.ship.position.z - from.z);
    };
    assert.ok(run('blue') > run('orange') * 1.15, 'blue is faster');
    steps(place, 1);
  },
  'the turret shoots down by itself at the zombies under the flying ship, and only at enemies (S295)': () => {
    const world = flying(), { s } = world, hits = [];
    assert.equal(can('turret', 'shoots'), true);
    const hit = s.zombies.horde.hit;
    s.zombies.horde.hit = (z, n) => { hits.push(z.kind); return hit(z, n); };
    flyTo(world, middle(s.plan.clearings[0]), 1600);
    assert.ok(hits.length > 0, 'it shot zombies');
    assert.ok(hits.every(kind => membersOf('enemy').includes(kind)));
    assert.ok(shown(world, 'turret-barrel').length > 0, 'the turret is on the ship');
  },
  'a tap on a zombie while flying has the turret shoot that one (S295)': () => {
    const world = flying(), { s } = world;
    flyTo(world, middle(s.plan.clearings[0]), 1200);
    const target = s.zombies.targets().find(t => t.node);
    assert.ok(target, 'a zombie in the open');
    touch(world, 'tap', target.node, target.node.position, 1);
    assert.ok(s.turret.focused?.node === target.node, 'the turret shoots the one tapped');
  },
  'every building is set down only on dirt, moved with the Force, and the dock with the ship (G31, S298)': () => {
    for (const kind of membersOf('building')) assert.ok(can(kind, 'dirt'), kind);
    const world = visit(), { s } = world, { yard } = s.plan, grass = squareOf(s, 'green', { x: yard.right + 300, z: 0 });
    const tan = { x: 0, z: 240 }; // (flat tan on the map's yard)
    stock(s, 0);
    forceDrag(world, s.storages.nodes()[0], tan);
    assert.deepEqual([storagesOf(s.station)[0].x, storagesOf(s.station)[0].z], [tan.x, tan.z], 'on the yard’s dirt');
    forceDrag(world, s.storages.nodes()[0], grass);
    touch(world, 'tap', 'yard', grass, 60);
    assert.deepEqual([storagesOf(s.station)[0].x, storagesOf(s.station)[0].z], [tan.x, tan.z], 'moved onto grass: it goes back');
    const sq = s.landGrid.square(grass.x, grass.z), was = { ...s.layout.get('ship') }, box = { ...s.landGrid.middle(sq.i, sq.j), w: 40, d: 40 };
    s.save.shovelTip = 'tan';
    assert.ok(s.ground.brush(box), 'cut to brown');
    assert.equal(s.ground.dirt(box), false, 'brown is for planting, not building (S401)');
    s.ground.brush(box);
    assert.ok(s.ground.dirt(box), 'cut down to tan: a building may stand there');
    forceDrag(world, s.ship, squareOf(s, 'green', { x: yard.right + 600, z: 0 }));
    touch(world, 'tap', 'yard', grass, 60);
    assert.deepEqual([s.layout.get('ship').x, s.layout.get('ship').z], [was.x, was.z], 'the dock stays off the grass');
  },
  'zombies walk up to a storage in the zombie area and hit it until it explodes and is gone (S307)': () => {
    const world = flying(), { s, place } = world, spot = middle(s.plan.clearings[0]); // (set straight in the zombie area)
    storagesOf(s.station).push({ x: spot.x, z: spot.z, turn: 0, life: 6, slots: [{ item: 'log', count: 2 }] });
    s.storages.refresh();
    const [storage] = storagesOf(s.station);
    let frames = 0;
    while (storagesOf(s.station).length && frames < 6000) { place.update(16); frames++; }
    assert.ok(storage.life < 6, 'hit');
    assert.deepEqual(storagesOf(s.station), [], 'wrecked');
    assert.equal(s.storages.nodes().length, 0, 'nothing left standing');
    assert.ok(world.scene.meshes.some(m => m.name === 'burst-bit' && !m.isDisposed?.()), 'it explodes');
  },
});
