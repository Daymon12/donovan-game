// Tests the board a capsule opens, in the save (src/core/board.js, src/core/stowed.js, S697, S705): the garage capsule's vehicles stand out
// on the board and go back into it, wherever the capsule is carried; each vehicle is in exactly one place all the way; a chicken's or a
// thing's capsule opens the same way; the emblem; the save's first garage (version 17); and a capsule with a board in it is never lost.
import fixture from './helpers/fixture.cjs';
import { brandNewSave } from '../src/core/new-save.js';
import { stockLists } from '../src/core/lists.js';
import { upgrade } from '../src/core/save.js';
import { homeOf, jeepHere, looseOf, intoShip, backIntoShip, ontoFloor, scoopLoose } from '../src/core/home.js';
import { trailerOf } from '../src/core/trailer.js';
import { intoBackpack, outOfBackpack, backpackOf } from '../src/core/backpack.js';
import { breakCapsule, capsulizeChicken, capsulizeLoose } from '../src/core/capsule.js';
import { VEHICLES, podOf, ontoPod, openBoard, closeBoard, emblemOf } from '../src/core/board.js';
import { capsulesOf, stowed } from '../src/core/stowed.js';
import { digLand, layerAt } from '../src/core/ground.js';
import { buildFence } from '../src/core/storage.js';
const { run, assert } = fixture;
const lists = stockLists(), origin = { x: 54, z: -350 }, inside = (x, z) => z < -200;
// (without the grass capsule, which has tests of its own below)
const world = () => {
  const save = upgrade(brandNewSave()), station = homeOf(save);
  station.floor.loose = [];
  return { save, station };
};
// What stands on the board, each vehicle where its record says.
const on = station => ({ inside, vehicles: Object.fromEntries(VEHICLES.filter(k => station[k]).map(k => {
  const { x, z, turn } = k === 'jeep' ? station.jeep : station[k].at;
  return [k, { x, z, turn }];
})) });
const places = (save, kind) => [save.ship, ...save.stations, ...Object.values(save.sites ?? {})].filter(p => p[kind]).length
  + capsulesOf(save).filter(c => c.holds?.vehicles?.[kind]).length;
const each = (save, n = 1) => { for (const kind of VEHICLES) assert.equal(places(save, kind), n, `${kind}: in exactly one place`); };
const reload = save => upgrade(JSON.parse(JSON.stringify(save)));

run({
  'a new save has the garage capsule on the pod with all four vehicles in it, a wheel on its front': () => {
    const { save, station } = world();
    assert.deepEqual(Object.keys(podOf(station).holds.vehicles).sort(), [...VEHICLES].sort());
    assert.equal(podOf(station).emblem, 'wheel');
    each(save);
    for (const kind of VEHICLES) assert.ok(stowed(save, kind));
    assert.equal(jeepHere(save, station), false, 'put away, none is made in its place');
    assert.equal(trailerOf(save, station), null);
    each(save);
  },
  'open, shut, into the backpack, back on the pod, with a reload at every step: the same vehicles where they stood, never lost or twice': () => {
    let { save, station } = world();
    const again = () => { save = reload(save); station = homeOf(save); each(save); };
    again();
    assert.deepEqual(openBoard(save, station, origin), []);
    assert.equal(podOf(station).holds, undefined);
    assert.ok(jeepHere(save, station) && trailerOf(save, station));
    again();
    assert.equal(openBoard(save, station, origin), null, 'open already: nothing comes out twice');
    station.trailer.slots[1] = { item: 'log', count: 3 };
    const stood = on(station);
    stood.vehicles.jeep = { x: 300, z: -500, turn: 1 }; // (he drove it about)
    assert.ok(closeBoard(save, station, origin, stood));
    assert.ok(!podOf(station) && save.hands.emblem === 'wheel');
    for (const kind of VEHICLES) assert.equal(station[kind], undefined);
    again();
    assert.equal(closeBoard(save, station, origin, stood), false, 'nothing left to take');
    assert.ok(intoBackpack(save, 2));
    again();
    assert.ok(!jeepHere(save, station) && !trailerOf(save, station));
    assert.ok(outOfBackpack(save, 2) && ontoFloor(save, { x: 1, z: 2 }, station));
    again();
    save.hands = looseOf(station).pop();
    delete save.hands.x; delete save.hands.z;
    assert.ok(ontoPod(save, station));
    again();
    openBoard(save, station, origin);
    again();
    assert.deepEqual(station.jeep, { at: 'floor', x: 300, z: -500, turn: 1 });
    assert.deepEqual(on(station).vehicles, stood.vehicles, 'each where it stood');
    assert.deepEqual(station.trailer.slots[1], { item: 'log', count: 3 }, 'with what was in it');
  },
  'it takes what stands on the board and nothing else: a vehicle driven off stays out, a thing and a chicken left there go along': () => {
    const { save, station } = world();
    openBoard(save, station, origin);
    looseOf(station).push({ item: 'log', count: 1, single: true, x: 60, z: -300 }, { item: 'rock', count: 1, single: true, x: 0, z: 0 });
    save.chickens.push({ id: 'hen', at: 'station', roam: { station: station.id, x: 10, z: -400 } },
      { id: 'indoors', at: 'station', roam: { station: station.id, x: 0, z: 0 } });
    const stood = on(station);
    delete stood.vehicles.jeep; // (in the right lower room)
    closeBoard(save, station, origin, stood);
    each(save);
    assert.ok(jeepHere(save, station) && !stowed(save, 'jeep'));
    assert.deepEqual(looseOf(station).map(c => c.item), ['rock']);
    assert.deepEqual(save.chickens.filter(c => c.id !== 'jeep').map(c => c.at), ['capsule', 'station']);
    ontoPod(save, station);
    assert.deepEqual(openBoard(save, station, origin), [{ who: 'hen', x: 10, z: -400 }]);
    assert.deepEqual(looseOf(station)[1], { item: 'log', count: 1, single: true, x: 60, z: -300 });
    each(save);
  },
  'a capsule with one chicken or one thing in it opens the board too, and is as it was when it comes off': () => {
    const { save, station } = world();
    delete station.pod;
    save.chickens.push({ id: 'hen', at: 'station', roam: { station: station.id, x: 0, z: 0 } });
    looseOf(station).push({ item: 'log', count: 1, single: true, x: 5, z: 6 });
    capsulizeLoose(save, station, 0);
    capsulizeChicken(save, station, 'hen', { x: 0, z: 0 });
    for (const kind of ['chicken', 'item']) {
      const { x, z, ...cap } = looseOf(station).pop();
      assert.equal(cap.holds.kind, kind);
      save.hands = cap;
      assert.equal(emblemOf(cap), kind === 'chicken' ? 'chicken' : 'globe');
      assert.ok(ontoPod(save, station));
      const hens = openBoard(save, station, origin);
      assert.equal(hens.length, kind === 'chicken' ? 1 : 0);
      closeBoard(save, station, origin, { inside, vehicles: {} });
      assert.equal(save.hands.holds.kind, kind);
      assert.equal(save.hands.holds.who ?? save.hands.holds.item, kind === 'chicken' ? 'hen' : 'log');
      save.hands = null;
    }
  },
  'the pod takes one capsule, only a capsule, and only at home': () => {
    const { save, station } = world();
    save.hands = { item: 'capsule', count: 1, single: true };
    assert.equal(ontoPod(save, station), false, 'one is on it');
    delete station.pod;
    save.hands = { item: 'log', count: 1, single: true };
    assert.equal(ontoPod(save, station), false, 'a log is no capsule');
    save.hands = { item: 'capsule', count: 1, single: true };
    save.trip = {};
    assert.equal(ontoPod(save, station), false, 'he is away');
  },
  'a capsule with a board in it never goes into the small ship and no zombie breaks it, so no vehicle is lost with either': () => {
    const { save, station } = world();
    openBoard(save, station, origin);
    closeBoard(save, station, origin, on(station));
    assert.equal(intoShip(save, lists, station), false);
    save.ship.slots[0] = null;
    assert.equal(backIntoShip(save, 0, station), false);
    ontoFloor(save, { x: 0, z: 0 }, station);
    assert.equal(scoopLoose(save, lists, () => true, station), 0);
    assert.equal(breakCapsule(save, station, 0), null);
    each(save);
    assert.deepEqual(backpackOf(save).filter(Boolean), []);
  },
  'the grass capsule lies by the pod in every save; open, its land is out on the board, and what was dug and fenced goes back into it (S707)': () => {
    const save = upgrade(brandNewSave()), station = homeOf(save);
    assert.deepEqual(upgrade({ ...upgrade(brandNewSave()), version: 17, stations: [{ ...station, floor: { loose: [] } }] }).stations[0].floor.loose.length, 1);
    const { x, z, ...grass } = station.floor.loose.pop();
    delete station.pod;
    save.hands = grass;
    assert.ok(ontoPod(save, station));
    openBoard(save, station, origin);
    assert.equal(layerAt(station, '0,0'), 'green');
    for (const layer of ['brown', 'tan']) { assert.ok(digLand(save, station, '0,0', 'tan')); assert.equal(layerAt(station, '0,0'), layer); }
    assert.ok(digLand(save, station, '0,0', 'tan'), 'on a board, tan can be removed back to blank');
    assert.equal(layerAt(station, '0,0'), null);
    station.land.cuts['0,0'] = 2; // (restore tan for reload assertion below)
    const logs = () => looseOf(station).filter(c => c.item === 'log').reduce((n, c) => n + c.count, 0), had = logs();
    assert.ok(buildFence(save, station, { x: 60, z: -400, turn: 0, kind: 'fence', len: 48, short: true }));
    assert.equal(logs(), had - 1, 'paid with a log lying on the board');
    const again = reload(save), here = homeOf(again);
    assert.equal(layerAt(here, '0,0'), 'tan');
    closeBoard(again, here, origin, { inside, vehicles: {} });
    assert.ok(!here.land && !here.fences.length && again.hands.emblem === 'globe');
    assert.equal(digLand(again, here, '0,0', 'tan'), false, 'no land, nothing to dig');
    ontoPod(again, here);
    openBoard(again, here, origin);
    assert.deepEqual([layerAt(here, '0,0'), layerAt(here, '1,0')], ['tan', 'green']);
    assert.deepEqual(here.fences, [{ x: 60, z: -400, turn: 0, len: 48 }]);
  },
  'version 17: the vehicles at home go into the garage, one in the small ship there too with its crew let out; one left on a planet stays': () => {
    const old = { ...upgrade(brandNewSave()), version: 16 }, home = old.stations[0];
    delete home.pod;
    Object.assign(home, { jeep: { at: 'ship' }, cruiser: { at: null }, tractor: { at: { x: 9, z: 9, turn: 0 } } });
    old.ship = { ...old.ship, jeep: { crew: ['jeep', 'vet'] }, trailer: { slots: [null, { item: 'log', count: 2 }, null, null], hitched: true } };
    old.chickens.push({ id: 'vet', at: 'rig' });
    old.chickens[0].at = 'rig';
    const save = upgrade(structuredClone(old));
    each(save);
    assert.deepEqual(podOf(homeOf(save)).holds.vehicles.trailer.slots[1], { item: 'log', count: 2 });
    assert.deepEqual(save.chickens.map(c => c.at), ['jeep', 'station']);
    assert.ok(!save.ship.jeep && !save.ship.trailer);
    const left = structuredClone(old);
    left.ship = { slots: left.ship.slots };
    left.sites = { farm: { id: 'farm', open: true, floor: { loose: [] }, jeep: { at: 'floor', x: 1, z: 2, turn: 0 } } };
    const later = upgrade(left);
    each(later);
    assert.ok(later.sites.farm.jeep && !stowed(later, 'jeep'));
  },
});
