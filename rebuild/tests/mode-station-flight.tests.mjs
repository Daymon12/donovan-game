// Tests flying the ship round the station (src/modes/station/flight.js, S172) with the station test world: aboard, a finger flies
// the ship up and out over the walls, its scaffold stays at the dock, a tap on the ship in mid-flight does not climb out, and
// flying back to its docking spot lines it up, lands it on its spot and runs the landing (the bay opens, the cargo comes out).
// Walking up the ramp into the hold on foot gets him in: the cargo packs in and he takes his seat, the jeep stays out (S173,
// src/modes/station/loading.js). Aboard he is seen in the cockpit, and a pinch pulls back further (S174).
import { run, assert, TUNING, enter } from './helpers/station-world.mjs';

run({
  'aboard, a finger flies the ship up and out over the walls; flown back to its dock it lines up, lands and unloads (S172)': () => {
    const { s, scene, place, tap } = enter();
    const step = n => { for (let i = 0; i < n; i++) place.update(16); };
    const dock = s.layout.get('ship'), space = scene.meshes.find(m => m.name === 'space');
    const press = (type, at) => {
      scene.pickResult = { hit: true, pickedMesh: space, pickedPoint: { x: at.x, y: 0, z: at.z } };
      place.parts.actions.handle({ type, x: 5, y: 5 });
    };
    assert.ok(space, 'past the room there is space to point at');
    tap(s.ship, s.layout.local('ship', [0, 40]));
    for (let i = 0; i < 4000 && !s.aboard; i++) place.update(16);
    assert.equal(s.aboard, true, 'he is aboard and it has lifted off');
    assert.equal(s.flight.state, 'docked');
    press('hold', { x: dock.x - 1200, z: dock.z + 1400 }); // (far out past the back wall)
    step(30);
    assert.equal(s.flight.state, 'flying', 'a held finger flies it');
    step(300);
    assert.ok(Math.hypot(s.ship.position.x - dock.x, s.ship.position.z - dock.z) > 600, 'it flew out, away from its dock');
    assert.ok(s.ship.position.y > TUNING.room.tall, 'up over the walls');
    assert.ok(place.camera.camera.target.y > TUNING.room.tall * 0.6, 'and the camera rose with it (S176)');
    assert.equal(s.scaffold.root.parent, null, 'its scaffold stays standing at the dock');
    place.parts.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    tap(s.ship);
    assert.equal(s.aboard, true, 'a tap on the ship in mid-flight does not climb out');
    press('tap', dock);
    for (let i = 0; i < 3000 && s.flight.state !== 'docked'; i++) place.update(16);
    assert.equal(s.flight.state, 'docked', 'flown back to its spot, it docked');
    assert.ok(Math.hypot(s.ship.position.x - dock.x, s.ship.position.z - dock.z) < 1, 'right on its spot');
    assert.ok(Math.abs(s.ship.rotation.y - dock.turn) < 1e-6, 'lined up the way it was parked');
    assert.ok(Math.abs(s.ship.position.y - TUNING.ship.y) < 1, 'landed');
    assert.equal(s.scaffold.root.parent, s.ship, 'the scaffold is back round it');
    assert.equal(s.aboard, false, 'and he is out of his seat');
    step(2);
    assert.equal(s.player.enabled, true, 'at the dock he climbs out of the cockpit onto the scaffold (S177)');
    assert.ok(Math.abs(s.player.position.y - TUNING.scaffold.height) < 2, 'standing up on the scaffold');
    assert.equal(s.exiting, false, 'free to move at once');
    assert.equal(s.loading.busy, true, 'while the unloading still plays out');
    const before = { x: s.player.position.x, z: s.player.position.z };
    const ahead = s.scaffold.boardingPoint(-1);
    press('tap', ahead);
    step(40);
    assert.ok(Math.hypot(s.player.position.x - before.x, s.player.position.z - before.z) > 5, 'a tap walks him while it unloads');
    step(60);
    assert.equal(s.ship.bay.open, true, 'the landing opens the bay to unload');
    step(600);
    assert.ok(place.camera.camera.target.y < 5, 'and back on the floor, the camera came down too');
  },
  'walking up the ramp into the hold on foot gets him in: the boxes pack in, he takes his seat, the jeep stays out (S173)': () => {
    const { s, scene, place } = enter();
    const L = s.layout, foot = L.rampPoint('foot'), inside = L.rampPoint('inside'), floor = scene.meshes.find(m => m.name === 'floor');
    const n = s.save.ship.slots.filter(Boolean).length;
    assert.ok(n > 0 && s.ship.bay.open, 'boxes on the circles and the bay open');
    s.player.position.set(foot.x, 0, foot.z - 30);
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: inside.x, y: 0, z: inside.z } };
    place.parts.actions.handle({ type: 'tap', x: 5, y: 5 });
    for (let i = 0; i < 4000 && !s.aboard; i++) place.update(16);
    assert.equal(s.aboard, true, 'he walked in and took his seat');
    assert.equal(s.loading.nodes().length, n, 'the boxes are packed in the hold');
    assert.equal(s.ship.bay.open, false, 'the bay is shut');
    assert.equal(s.jeepKit.park.inside, false, 'and the jeep stayed out');
  },
  'aboard, he is seen sitting in the cockpit, and a pinch pulls the camera much further back for flying (S174)': () => {
    const { s, place, tap } = enter();
    assert.equal(s.ship.pilot.enabled, false, 'nobody in the cockpit while he is on foot');
    tap(s.ship, s.layout.local('ship', [0, 40]));
    for (let i = 0; i < 4000 && !s.aboard; i++) place.update(16);
    place.update(16);
    assert.equal(s.ship.pilot.enabled, true, 'aboard, he sits in the cockpit under the glass');
    for (let i = 0; i < 20; i++) place.camera.zoom(0.5);
    assert.ok(place.camera.distance > TUNING.camera.farthest, 'pinched out, the camera goes further back than on foot');
    assert.ok(place.camera.distance <= TUNING.camera.flying);
  },
});
