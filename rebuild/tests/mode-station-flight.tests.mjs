// Tests flying the ship round the station (src/kit/site/flight.js, src/kit/site/departure.js) with the station test world: a finger flies
// the ship up and out over the walls, its scaffold stays at the dock, a tap on the ship in mid-flight does not climb out, and
// flying back to its docking spot lines it up, lands it on its spot and runs the landing (the bay opens, the cargo comes out).
// Walking up the ramp into the hold on foot gets him in: the cargo packs in and he takes his seat, the jeep stays out (S173,
// src/kit/site/loading.js). Aboard he is seen in the cockpit, and a pinch pulls back further (S174).
// At the dock he always gets out by the cockpit and walks to the ladder; walking to the cockpit gets him in (S178).
// A tap on the scaffold takes him all the way in; he sits down while the hold loads, and it lifts off only once both are done;
// lifted off at the dock, a tap on the dock lands it again (S179).
import { run, assert, TUNING, enter, newSave, fire } from './helpers/station-world.mjs';

run({
  'the occupied cockpit offers Launch, retracts the deck, and cuts to space after the black fade': () => {
    const launches = [], heading = Math.PI / 6;
    const travel = { departureHeading: () => heading, launch: (...args) => launches.push(args) };
    const { s, ui, place, byKind, tap } = enter(newSave(), { travel });
    const button = ui.children.find(node => node.className.includes('space-launch'));
    assert.equal(button.textContent, '🚀');
    assert.equal(button.getAttribute('aria-label'), 'Launch');
    assert.equal(button.hidden, true);
    tap(byKind('cockpit')[0]);
    assert.equal(s.aboard, true);
    for (let i = 0; i < 400 && s.loading.busy; i++) place.update(16);
    s.flight.goTo({ x: s.ship.position.x + 1800, z: s.ship.position.z + 400 });
    tap(byKind('cockpit')[0]);
    assert.equal(s.aboard, true, 'tapping the cockpit in angled flight keeps flying');
    assert.equal(button.hidden, true, 'angled flight does not offer Launch');
    fire(button, 'click');
    assert.equal(s.departure.active, false);
    assert.ok(s.shipRings.toggle(), 'open the overhead deck');
    s.departure.offer();
    assert.equal(button.hidden, true, 'the camera is still tilting');
    for (let i = 0; i < 32; i++) place.update(16);
    tap(byKind('cockpit')[0]);
    assert.equal(button.hidden, false);
    assert.ok(s.shipRings.toggle(), 'close the overhead deck');
    fire(button, 'click');
    assert.equal(s.departure.active, false, 'a stale button cannot launch after closing the deck');
    place.update(16);
    assert.equal(button.hidden, true);
    assert.ok(s.shipRings.toggle(), 'open the overhead deck again');
    for (let i = 0; i < 32; i++) place.update(16);
    tap(byKind('cockpit')[0]);
    assert.equal(button.hidden, false);
    const start = { x: s.ship.position.x, z: s.ship.position.z };
    assert.ok(Math.abs(s.ship.rotation.y - heading) > 0.1);
    fire(button, 'click');
    assert.equal(s.departure.active, true);
    assert.equal(s.shipRings.open, false);
    for (let i = 0; i < 80; i++) place.update(16);
    assert.ok(s.ship.position.z > start.z);
    assert.ok(Math.abs(Math.atan2(s.ship.position.x - start.x, s.ship.position.z - start.z) - heading) < 0.001);
    assert.equal(ui.children.find(node => node.className === 'space-fade').hidden, false);
    assert.deepEqual(launches, []);
    for (let i = 0; i < 20 && !launches.length; i++) place.update(16);
    assert.deepEqual(launches, [['station', heading]]);
  },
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
    const at = s.scaffold.boardingPoint(-1), ahead = { x: at.x, z: at.z + 25 }; // (along the scaffold: he climbs out at the point itself)
    press('tap', ahead);
    step(40);
    assert.ok(Math.hypot(s.player.position.x - before.x, s.player.position.z - before.z) > 5, 'a tap walks him while it unloads');
    step(60);
    assert.equal(s.ship.bay.open, true, 'the landing opens the bay to unload');
    step(600);
    assert.ok(Math.abs(place.camera.camera.target.y - s.player.position.y) < 5, 'out of the ship, the camera came down to him');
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
  'at the dock he always gets out by the cockpit, even after driving the jeep in, and walks to the ladder; the jeep drives out (S178)': () => {
    const { s, scene, place, tap } = enter();
    const step = n => { for (let i = 0; i < n; i++) place.update(16); };
    const space = scene.meshes.find(m => m.name === 'space'), dock = s.layout.get('ship');
    const press = (type, at) => {
      scene.pickResult = { hit: true, pickedMesh: space, pickedPoint: { x: at.x, y: 0, z: at.z } };
      place.parts.actions.handle({ type, x: 5, y: 5 });
    };
    tap(s.jeepKit.jeep);
    assert.equal(s.jeepKit.driving, true);
    tap(s.ship, s.layout.local('ship', [0, 40])); // (drive it in: it loads, he takes his seat)
    for (let i = 0; i < 5000 && !s.aboard; i++) place.update(16);
    assert.equal(s.aboard, true);
    press('hold', { x: dock.x - 1200, z: dock.z + 1400 });
    step(300);
    place.parts.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    press('tap', dock);
    for (let i = 0; i < 3000 && s.flight.state !== 'docked'; i++) place.update(16);
    step(3);
    assert.equal(s.jeepKit.driving, false, 'he is not in the jeep');
    assert.ok(Math.abs(s.player.position.y - TUNING.scaffold.height) < 2, 'he climbed out of the cockpit onto the scaffold');
    const top = s.scaffold.ladder.ladder.top, gap = () => Math.hypot(s.player.position.x - top.x, s.player.position.z - top.z);
    const start = gap();
    step(200);
    assert.ok(gap() < start && gap() < 10, 'and walked along it to the top of the ladder');
    for (let i = 0; i < 4000 && s.loading.busy; i++) place.update(16);
    assert.equal(s.jeepKit.park.inside, false, 'the jeep drove out by itself');
  },
  'walking up the scaffold to the cockpit gets him in, like tapping the ship (S178)': () => {
    const { s, place } = enter();
    const gangway = s.scaffold.boardingPoint(-1), top = s.scaffold.ladder.ladder.top;
    s.player.position.set(top.x, TUNING.scaffold.height, top.z);
    place.update(16);
    s.walker.goTo(gangway);
    for (let i = 0; i < 5000 && !s.aboard; i++) place.update(16);
    assert.equal(s.aboard, true, 'he walked up to the cockpit and took his seat');
  },
  'a tap on the scaffold gets him in; he sits down while the hold loads, and it lifts off only once both are done (S179)': () => {
    const { s, place, tap } = enter();
    const n = s.save.ship.slots.filter(Boolean).length;
    assert.ok(n > 0, 'boxes on the circles to load');
    tap(s.scaffold.root);
    for (let i = 0; i < 4000 && !s.aboard; i++) place.update(16);
    assert.equal(s.aboard, true, 'up the ladder, along to the cockpit and into his seat');
    assert.equal(s.loading.busy, true, 'the hold is still loading beside him');
    place.update(16);
    assert.ok(Math.abs(s.ship.position.y - TUNING.ship.y) < 1, 'it waits on the ground while the hold loads');
    assert.equal(s.ship.jets.on, false, 'engines still off');
    for (let i = 0; i < 4000 && s.loading.busy; i++) place.update(16);
    assert.equal(s.loading.nodes().length, n, 'the boxes are packed in');
    for (let i = 0; i < 400; i++) place.update(16);
    assert.ok(s.ship.position.y > TUNING.ship.y + TUNING.ship.lift / 2, 'both done: it lifts off');
  },
  'lifted off at the dock, a tap on the dock lands it and he climbs back out (S179)': () => {
    const { s, place, tap } = enter();
    tap(s.ship, s.layout.local('ship', [0, 40]));
    for (let i = 0; i < 4000 && (!s.aboard || s.loading.busy); i++) place.update(16);
    assert.equal(s.aboard, true);
    assert.equal(s.flight.state, 'docked', 'hovering over its dock');
    tap(s.scaffold.root);
    assert.equal(s.aboard, false, 'the tap on the dock lands it');
    for (let i = 0; i < 600; i++) place.update(16);
    assert.ok(Math.abs(s.ship.position.y - TUNING.ship.y) < 1, 'back down on its spot');
  },
});
