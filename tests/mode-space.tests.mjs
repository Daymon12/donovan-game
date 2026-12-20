// Tests src/modes/space/index.js, src/modes/space/flight.js, src/modes/space/tuning.js and
// src/modes/space/destination-panel.js with a landing pin (S345, S346).
import { run, assert, newSave, fire } from './helpers/site-world.mjs';
import { destinations } from '../src/shell/destinations.js';
import { newDock } from '../src/modes/farm/index.js';
import space from '../src/modes/space/index.js';
import { createGestures } from '../src/kit/controls/gestures.js';
import { starterShip } from '../src/kit/ship/parts.js';

run({
  'flying into Chicken Planet approaches Dock 1 without pressing Land': () => {
    const save = newSave(), ui = document.createElement('div'), scene = new BABYLON.Scene({});
    const farm = newDock(), arrivals = [];
    farm.layout.ship = { x: 800, z: 540, turn: 1 };
    save.sites[farm.id] = farm;
    const travel = { destinations: () => destinations(save), land: (...target) => { arrivals.push(target); return true; } };
    const mode = space.make();
    mode.enter({ scene, ui, W: 1200, H: 834, game: { save, travel }, args: { origin: 'station' } });
    const planet = travel.destinations().find(place => place.id === 'farm');
    const { flight } = mode.parts;
    flight.steer(planet);
    for (let i = 0; i < 500 && !arrivals.length; i++) mode.update(16);
    assert.deepEqual(arrivals, [['farm', planet.docks[0].id]]);
    mode.exit();
    scene.dispose();
  },
  'the stock and custom ships follow a drag before the hold threshold and back toward a tap behind them': () => {
    for (const parts of [[], starterShip()]) {
      const save = newSave(), ui = document.createElement('div'), scene = new BABYLON.Scene({});
      save.shipParts = parts;
      const travel = { destinations: () => destinations(save) };
      const mode = space.make();
      mode.enter({ scene, ui, W: 1200, H: 834, game: { save, travel }, args: { origin: 'station', heading: Math.PI / 2 } });
      const { ship, actions } = mode.parts;
      scene.pick = (x, z) => ({ hit: true, pickedPoint: { x, z } });
      const step = n => { for (let i = 0; i < n; i++) mode.update(16); };
      step(170);
      const start = { ...ship.position };
      const finger = createGestures(gesture => actions.handle(gesture));
      finger.down(start.x + 200, start.z, 0);
      finger.move(start.x + 400, start.z + 260, 40);
      finger.up(start.x + 400, start.z + 260, 60);
      step(170);
      assert.ok(ship.position.x > start.x + 350 && ship.position.z > start.z + 210, 'follow the drag to its last point');
      const heading = ship.rotation.y, position = { ...ship.position };
      actions.handle({ type: 'tap', x: position.x - Math.sin(heading) * 260, y: position.z - Math.cos(heading) * 260 });
      step(100);
      assert.ok(Math.hypot(ship.position.x - position.x, ship.position.z - position.z) > 200);
      assert.ok(Math.abs(heading - ship.rotation.y) < 0.001, 'back up while keeping the same heading');
      const holdStart = { ...ship.position };
      finger.down(holdStart.x + 200, holdStart.z, 1000);
      finger.tick(1500);
      finger.move(holdStart.x + 360, holdStart.z + 300, 1520);
      finger.up(holdStart.x + 360, holdStart.z + 300, 1540);
      step(170);
      assert.ok(ship.position.x > holdStart.x + 310 && ship.position.z > holdStart.z + 250, 'follow the held finger as it moves');
      mode.exit();
      scene.dispose();
    }
  },
  'the ship enters space on the same heading it had before the fade': () => {
    const save = newSave(), ui = document.createElement('div'), scene = new BABYLON.Scene({});
    const travel = { destinations: () => destinations(save) };
    const mode = space.make(), heading = -Math.PI / 2;
    mode.enter({ scene, ui, W: 1200, H: 834, game: { save, travel }, args: { origin: 'station', heading } });
    const ship = mode.parts.ship;
    const start = ship.position.x;
    mode.update(150);
    assert.ok(start < 0 && ship.position.x < start, 'the ship appears west of the station and keeps flying west');
    assert.ok(Math.abs(ship.position.z) < 0.001);
    assert.ok(Math.abs(ship.rotation.y - heading) < 0.001);
    mode.exit();
    scene.dispose();
  },
  'space starts moving away from either origin and needs Land to approach the selected pin': () => {
    const save = newSave(), farm = newDock();
    farm.layout.ship = { x: 800, z: 540, turn: 1 };
    save.sites[farm.id] = farm;
    for (const origin of ['station', 'farm']) {
      const landings = [], ui = document.createElement('div'), scene = new BABYLON.Scene({});
      const travel = { destinations: () => destinations(save), land: (...target) => { landings.push(target); return true; } };
      const mode = space.make();
      mode.enter({ scene, ui, W: 1200, H: 834, game: { save, travel }, args: { origin } });
      const { ship, actions } = mode.parts, from = destinations(save).find(d => d.id === origin);
      const distance = () => Math.hypot(ship.position.x - from.x, ship.position.z - from.z);
      const start = distance();
      mode.update(200);
      assert.ok(distance() > start);
      const pick = node => {
        scene.pickResult = { hit: true, pickedMesh: node, pickedPoint: node.position };
        actions.handle({ type: 'tap', x: 1, y: 1 });
      };
      const planet = scene.nodes.find(n => n.kind === 'space-destination' && n.destination.id === 'farm');
      const pin = scene.nodes.find(n => n.kind === 'space-dock' && n.dock.id === '800,540');
      const panel = ui.children.find(el => el.className === 'space-destination-panel');
      const launch = panel.children.at(-1);
      pick(planet);
      assert.equal(launch.disabled, false, 'its one dock is chosen with it');
      pick(pin);
      assert.equal(launch.disabled, false);
      assert.deepEqual(landings, []);
      fire(launch, 'click');
      for (let i = 0; i < 500 && !landings.length; i++) mode.update(16);
      assert.deepEqual(landings, [['farm', '800,540']]);
      mode.exit();
      scene.dispose();
    }
  },
});
