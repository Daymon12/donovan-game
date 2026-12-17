// Travel across src/shell/destinations.js, src/shell/travel.js and the station and farm save handoff (S344–S346).
import { run, assert, newSave, home } from './helpers/station-world.mjs';
import { routeSpace } from '../src/shell/travel.js';
import { destinations } from '../src/shell/destinations.js';
import { moveToDock } from '../src/core/docks.js';
import farmMode, { newDock } from '../src/modes/farm/index.js';
import { start } from '../src/main.js';
import { SAVE_KEY } from '../src/core/save.js';
import { fakeStorage } from './helpers/fake-storage.mjs';

run({
  'each launch points toward the other landmark in the two-destination sector': () => {
    const save = newSave(), [station, farm] = destinations(save);
    const travel = routeSpace(save, () => null);
    for (const [from, to] of [[station, farm], [farm, station]]) {
      assert.equal(travel.departureHeading(from.id), Math.atan2(to.x - from.x, to.z - from.z));
    }
  },
  'dock pins keep their identity when the active dock swaps, including old saves with two docks': () => {
    const save = newSave(), site = newDock();
    save.sites[site.id] = site;
    site.docks = [{ x: 800, z: 540, turn: 1 }];
    const before = destinations(save).find(d => d.id === 'farm').docks;
    assert.equal(before.length, 2);
    const main = site.layout.ship;
    assert.ok(moveToDock(save, site, 0, main));
    const after = destinations(save).find(d => d.id === 'farm').docks;
    assert.deepEqual(after.map(d => d.id), before.map(d => d.id));
  },
  'launch creates a trip, keeps parked vehicles home and passes the selected dock through to landing': () => {
    const save = newSave(), site = newDock(), calls = [];
    save.sites[site.id] = site;
    site.docks = [{ x: 800, z: 540, turn: 1 }];
    home.placeJeep(save, { at: 'station' });
    let current = 'station';
    const places = { get current() { return current; }, go(id, args) { current = id; calls.push({ id, args }); } };
    const travel = routeSpace(save, () => places);
    travel.launch('station', -Math.PI / 2);
    assert.ok(save.trip);
    assert.equal(save.trip.ship.jeep, undefined);
    assert.deepEqual(save.trip.ship.slots, save.ship.slots);
    assert.equal(calls[0].args.origin, 'station');
    assert.equal(calls[0].args.heading, -Math.PI / 2);
    const target = destinations(save).find(d => d.id === 'farm').docks.find(d => d.x === 800);
    travel.land('farm', target.id);
    assert.equal(calls[1].id, 'farm');
    assert.equal(calls[1].args.dock, target.id);
    assert.ok(save.trip);
  },
  'the trip lands at the chosen dock, comes back up to the big ship in orbit and saves then; from orbit it lands by itself (S585)': () => {
    const storage = fakeStorage(), { game, places, engine } = start(window, document, { storage });
    const { save, travel } = game, farm = newDock();
    farm.docks = [{ x: 800, z: 540, turn: Math.PI / 2 }];
    save.sites[farm.id] = farm;
    home.placeJeep(save, { at: 'station' });
    save.ship.slots[0] = { item: 'rock', count: 4 };
    game.keep();
    const snapshot = storage.getItem(SAVE_KEY);
    const frame = count => { for (let i = 0; i < count; i++) places.frame(16); };
    let sceneMode;
    places.add('farm', { make() { sceneMode = farmMode.make(); return sceneMode; } });
    const manualLanding = (x, z, yaw) => {
      const { flight, ship, aboard } = sceneMode.parts;
      assert.equal(aboard, true);
      assert.equal(flight.state, 'flying');
      assert.equal(flight.approaching, false);
      assert.equal(ship.rotation.y, yaw);
      assert.ok(Math.hypot(ship.position.x - x, ship.position.z - z) > 800, 'the dock is ahead of the ship on entry');
      frame(320);
      assert.equal(flight.state, 'flying', 'waiting never lands the ship');
      flight.goTo({ x, z });
      frame(320);
      assert.equal(flight.state, 'docked');
    };
    places.go('station'); // (the game opens into the big ship now, S539: the trip starts from the station)
    travel.launch('station');
    const trip = save.trip;
    travel.land('farm', '800,540');
    manualLanding(800, 540, Math.PI / 2);
    assert.equal(save.trip, trip);
    assert.equal(trip.site.layout.ship.x, 800);
    assert.equal(storage.getItem(SAVE_KEY), snapshot, 'nothing saved while away');
    travel.launch('farm'); // (back up to the big ship in orbit, S585: the trip is over and the game saved)
    assert.equal(places.current, 'orbit');
    assert.equal(save.trip, null);
    const committed = JSON.parse(storage.getItem(SAVE_KEY));
    assert.equal(committed.ship.slots[0].count, 4);
    assert.equal(home.homeOf(committed).jeep.at, 'station');
    assert.equal(committed.sites[farm.id].layout.ship.x, 800);
    // Down again from orbit (S580): it lands by itself on the farm's helipad.
    assert.equal(travel.down('farm'), true);
    assert.equal(places.current, 'farm');
    assert.ok(save.trip, 'a trip again');
    const { flight } = sceneMode.parts;
    for (let i = 0; i < 2000 && flight.state !== 'docked'; i++) frame(1);
    assert.equal(flight.state, 'docked', 'landed by itself');
    travel.launch('farm');
    assert.equal(places.current, 'orbit');
    assert.equal(save.trip, null);
    engine.stop();
  },
});
