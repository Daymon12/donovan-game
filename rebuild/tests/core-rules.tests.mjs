// Tests the universe rules (src/core/rules.js, guardrail G10): every rule has a test here named after it, each test
// shows the game doing what the rule says (and, for the loss rules, doing something else when the rule says so), and no
// game file outside rules.js sets a rule itself. Uses core/legacy.js, core/save.js, core/home.js, core/trip.js, core/trailer.js and core/force.js.
import fs from 'node:fs';
import path from 'node:path';
import fixture from './helpers/fixture.cjs';
import { fakeStorage } from './helpers/fake-storage.mjs';
import { RULES, LOSSES } from '../src/core/rules.js';
import { createScannerStick } from '../src/kit/controls/scanner-stick.js';
import { scanTimeOf } from '../src/core/known.js';
import { stockLists } from '../src/core/lists.js';
import { fromLegacy } from '../src/core/legacy.js';
import { upgrade, write } from '../src/core/save.js';
import { intoPen, ontoFloor, fromFloor, flingAway, looseOf, fromShip, backIntoShip } from '../src/core/home.js';
import { chickenIds, makeContainer, put, putChicken } from '../src/core/inventory.js';
import { startTrip, earnAway, explode, dieOnPlanet, quitAway } from '../src/core/trip.js';
import { packTrailer, trailerOf, unpackTrailer } from '../src/core/trailer.js';
import {
  chopTree, intoStorage, buildStorage, buildCrate, buildFence, fencesOf, storagesOf, logsIn, canBuild, buildPlaced, placedOf,
} from '../src/core/storage.js';
import { canPutBoxItem, putBoxItem, takeBoxItem, intoShip } from '../src/core/home.js';
import { backpackOf, benchToBackpack, fromBench, intoBackpack } from '../src/core/tools.js';
import { breakRock } from '../src/core/ground.js';
import { FULL, drainForce, refillForce, forceLevelOf } from '../src/core/force.js';
import { gather } from '../src/core/bundle.js';
import { buildDock, canShipBuild, docksOf, inCargo, moveToDock, weaponOf, chooseWeapon } from '../src/core/docks.js';

const { run, assert, REBUILD } = fixture;
const lists = stockLists();
const newSave = () => upgrade(fromLegacy({}, lists));
// What is left of a full Force bar after holding a thing of this weight for ms, a frame at a time.
function holdsFor(weight, ms) {
  let bar = FULL;
  for (let t = 0; t < ms; t += 16) bar = drainForce(bar, weight, Math.min(16, ms - t));
  return bar;
}
// A save away on a trip, with a chicken and some rocks aboard and stars earned.
function away() {
  const save = newSave();
  save.chickens.push({ id: 'c1', color: 0, at: 'ship' });
  save.ship.slots = save.ship.slots.map(() => null);
  put(save.ship, lists, 'chicken', 1, { who: 'c1' });
  put(save.ship, lists, 'rock', 3);
  startTrip(save);
  earnAway(save, 7);
  return save;
}
const rules = changes => ({ ...RULES, ...changes });

const tests = {
  'shipSlotsDefault: a new ship has this many slots': () => assert.equal(newSave().ship.slots.length, RULES.shipSlotsDefault),
  'shipChickenPerSlot: five named chickens share one slot and come out individually': () => {
    const save = newSave();
    save.ship = makeContainer(1);
    const flock = Array.from({ length: 6 }, (_, i) => ({ id: `young${i}`, xp: 0, at: 'ship' }));
    save.chickens.push(...flock);
    assert.deepEqual(flock.map(c => putChicken(save.ship, lists, save.chickens, c.id)), [true, true, true, true, true, false]);
    assert.equal(fromShip(save, 0), true);
    assert.equal(save.hands.who, 'young0');
    assert.deepEqual(chickenIds(save.ship.slots[0]), ['young1', 'young2', 'young3', 'young4']);
    startTrip(save);
    explode(save);
    assert.ok(flock.slice(1, 5).every(c => c.at === 'lost'));
    assert.deepEqual(save.trip.lost.map(e => e.who), ['young1', 'young2', 'young3', 'young4']);
  },
  'shipLeaderLimit: a third rank-five chicken cannot board': () => {
    const leaders = [0, 1, 2].map(i => ({ id: `leader${i}`, xp: 18 }));
    const ship = makeContainer(3);
    assert.deepEqual(leaders.map(c => putChicken(ship, lists, leaders, c.id)), [true, true, false]);
  },
  'shipOtherChickenLimit: ten lower-rank chickens may board even with two leaders aboard': () => {
    const flock = Array.from({ length: 13 }, (_, i) => ({ id: `chicken${i}`, xp: i < 2 ? 18 : 12 }));
    const ship = makeContainer(5);
    assert.ok(flock.slice(0, 12).every(c => putChicken(ship, lists, flock, c.id)));
    assert.equal(putChicken(ship, lists, flock, flock[12].id), false);
    assert.equal(ship.slots.flatMap(chickenIds).length, 12);
  },
  'trailerBoxes: four crates fit, and a fifth stays in the player’s hands': () => {
    const save = newSave(), station = save.stations[0];
    for (let i = 0; i < 5; i++) {
      save.hands = { item: 'rock', count: i + 1 };
      assert.equal(packTrailer(save, station), i < 4);
    }
    assert.equal(save.hands.count, 5);
    assert.deepEqual(trailerOf(save, station).slots.map(box => box.count), [1, 2, 3, 4]);
    assert.equal(save.ship.slots.filter(Boolean).length, RULES.startingCargo.length);
  },
  'trailerChickenBoxes: two boxes hold five rank 1–4 hens each and each hen can be retrieved': () => {
    const save = newSave(), station = save.stations[0];
    for (let i = 0; i < 11; i++) {
      const hen = { id: `c${i}`, xp: i % 2 ? 12 : 0, at: 'hands' };
      save.chickens.push(hen);
      save.hands = { item: 'chicken', who: hen.id, count: 1 };
      assert.equal(packTrailer(save, station), i < 10);
    }
    save.hands = { item: 'chicken', who: 'jeep', count: 1 };
    assert.equal(packTrailer(save, station), false, 'rank five rides outside the boxes');
    assert.deepEqual(trailerOf(save, station).slots.map(box => box?.count ?? 0), [5, 5, 0, 0]);
    save.hands = null;
    assert.ok(unpackTrailer(save, station, 0));
    assert.equal(save.hands.who, 'c0');
    assert.equal(trailerOf(save, station).slots[0].count, 4);
  },
  'startingCargo: a new ship comes with this cargo, and a save with crates already gets none': () => {
    const cargo = newSave().ship.slots.filter(Boolean);
    assert.deepEqual(cargo, RULES.startingCargo.map(c => ({ ...c })));
    const busy = fromLegacy({}, lists);
    busy.ship.slots[3] = { item: 'rock', count: 1 };
    assert.deepEqual(upgrade(busy).ship.slots.filter(Boolean), [{ item: 'rock', count: 1 }]);
  },
  'looseAtFirst: the open floor takes this many loose crates and no more; a loose crate comes back whole; a chicken never goes there (S111)': () => {
    const save = newSave(), home = save.stations[0];
    for (let i = 0; i <= RULES.looseAtFirst; i++) {
      save.hands = { item: 'rock', count: i + 1 };
      assert.equal(ontoFloor(save, { x: i * 10, z: 5 }), i < RULES.looseAtFirst);
    }
    assert.equal(looseOf(home).length, RULES.looseAtFirst);
    assert.deepEqual(save.hands, { item: 'rock', count: RULES.looseAtFirst + 1 }, 'the crate that did not fit stays in the hands');
    save.hands = null;
    assert.equal(fromFloor(save, 2), true);
    assert.deepEqual(save.hands, { item: 'rock', count: 3 }, 'picked up whole, without its position');
    assert.equal(looseOf(home).length, RULES.looseAtFirst - 1);
    save.hands = { item: 'chicken', count: 1, who: 'x' };
    assert.equal(ontoFloor(save, { x: 0, z: 0 }), false, 'a chicken is not set down on the floor');
    assert.equal(flingAway(save), false, 'and is never thrown away');
    save.hands = { item: 'rock', count: 1 };
    assert.equal(flingAway(save), true);
    assert.equal(save.hands, null);
  },
  'forceSeconds: a full Force bar holds a building up this many seconds and no longer (S249)': () => {
    assert.ok(holdsFor('building', RULES.forceSeconds * 1000 - 100) > 0, 'still holding just before');
    assert.equal(holdsFor('building', RULES.forceSeconds * 1000), 0, 'empty at the end');
  },
  'forceWeights: the ship twice a building, painting as much as one, a storage or laying fences half, anything small a quarter (S249, S255)': () => {
    const lasts = weight => RULES.forceSeconds * 1000 / RULES.forceWeights[weight];
    assert.deepEqual(['ship', 'building', 'painting', 'storage', 'fencing', 'small'].map(lasts), [5000, 10000, 10000, 20000, 20000, 40000]);
    for (const weight of Object.keys(RULES.forceWeights)) {
      assert.ok(holdsFor(weight, lasts(weight) - 100) > 0, `${weight}: still holding`);
      assert.equal(holdsFor(weight, lasts(weight)), 0, `${weight}: empty`);
    }
    assert.equal(holdsFor('unknown', 39900) > 0 && holdsFor('unknown', 40000), 0, 'anything else counts as small');
  },
  'forceLevels: each level scales what holding costs; at max nothing runs down (S264)': () => {
    assert.equal(drainForce(1, 'building', 5000, 1), 0.5, 'level 1: as the weights say');
    assert.equal(drainForce(1, 'ship', 60000, 'max'), 1, 'the top level: the ship held a minute costs nothing');
    assert.equal(drainForce(1, 3, 1000, 1), 0.7, 'a number is its own weight, in buildings (a bundle, S262)');
  },
  'doubleGateLogs: a double gate, two gates wide, costs twice a gate (S260)': () => {
    assert.equal(RULES.doubleGateLogs, 2 * RULES.gateLogs);
  },
  'gateLogs: a gate is paid in logs, a double gate in doubleGateLogs; never on an edge touching a gate (S260, S261)': () => {
    const save = newSave(), station = save.stations[0];
    station.storages = [{ x: 0, z: 0, turn: 0, slots: [{ item: 'log', count: 10 }] }];
    assert.ok(buildFence(save, station, { x: 0, z: 0, turn: 0, kind: 'gate', len: 60 }));
    assert.equal(logsIn(station), 10 - RULES.gateLogs);
    assert.equal(buildFence(save, station, { x: 60, z: 0, turn: 0, kind: 'gate', len: 60 }), false, 'end to end');
    assert.equal(buildFence(save, station, { x: 30, z: 30, turn: Math.PI / 2, kind: 'gate', len: 60 }), false, 'round a corner');
    assert.ok(buildFence(save, station, { x: 60, z: 0, turn: 0, kind: 'fence' }), 'a fence may');
    assert.ok(buildFence(save, station, { x: 150, z: 0, turn: 0, kind: 'double-gate', len: 120 }));
    assert.equal(logsIn(station), 10 - RULES.gateLogs - RULES.fenceLogs - RULES.doubleGateLogs);
  },
  'knownAtFirst: a new save’s scanner knows these kinds, so crates, cargo slots and the pen lift from the start (S446)': () => {
    const save = upgrade(fromLegacy({}, lists));
    assert.deepEqual(save.known, [...RULES.knownAtFirst]);
    for (const kind of ['crate', 'pen']) assert.ok(RULES.knownAtFirst.includes(kind), kind);
    assert.equal(save.known.includes('jeep'), false, 'the jeep is scanned first');
  },
  'scanMs: a scan takes this long of aiming, by group: an enemy 10 s, a vehicle 5 s, anything else 5 s (S453)': () => {
    assert.equal(scanTimeOf('zombie-boss'), 10000, 'a zombie is an enemy (its parent group)');
    assert.equal(scanTimeOf('jeep'), 5000);
    assert.equal(scanTimeOf('chicken'), RULES.scanMs.any);
    assert.equal(scanTimeOf('crate'), RULES.scanMs.any, 'a kind in no group: the any time');
    const player = { position: { x: 0, z: 0 }, rotation: { y: 0 } }, node = { kind: 'jeep', position: { x: 0, z: 100 } }, got = [];
    const stick = createScannerStick({ player, force: { active: false, begin: () => false }, forceStick: {}, ready: () => true,
      view: () => ({ forward: { x: 0, z: 1 }, right: { x: 1, z: 0 } }), anchor: () => null, target: () => node, point: () => node.position,
      known: () => false, learn: n => got.push(n.kind), scanTime: n => scanTimeOf(n.kind) });
    stick.down(0, 0);
    stick.update(RULES.scanMs.vehicle - 1);
    assert.deepEqual(got, []);
    stick.update(1);
    assert.deepEqual(got, ['jeep']);
  },
  'bundleMax: a bundle the Force carries takes no more than this many pieces (S262)': () => {
    const save = newSave(), station = save.stations[0];
    save.hands = { item: 'log', count: RULES.bundleMax - 1, single: true };
    looseOf(station).push(...[1, 2, 3].map(x => ({ item: 'log', count: 1, single: true, x, z: 0 })));
    assert.equal(gather(save, station, { x: 0, z: 0 }, 10), 1);
    assert.equal(save.hands.count, RULES.bundleMax);
  },
  'forceLevel: every player starts at the top level for now (S264)': () => {
    assert.equal(RULES.forceLevel, 'max');
    assert.equal(forceLevelOf(newSave()), 'max');
    assert.equal(forceLevelOf({ forceLevel: 1 }), 1);
  },
  'forceRefillSlower: an empty bar fills again this many times slower than a building runs it down (S249)': () => {
    let bar = 0;
    const full = RULES.forceSeconds * 1000 * RULES.forceRefillSlower;
    for (let t = 0; t < full - 1000; t += 16) bar = refillForce(bar, 16);
    assert.ok(bar < FULL, 'not full a second early');
    for (let t = 0; t < 1100; t += 16) bar = refillForce(bar, 16);
    assert.equal(bar, FULL, 'full, and never past it');
  },
  'logsPerTree: a chopped tree drops this many logs, once; logs lie loose without using a crate’s place on the floor (S222)': () => {
    const save = newSave(), station = save.stations[0];
    const spots = [{ x: 1, z: 1 }, { x: 2, z: 2 }, { x: 3, z: 3 }];
    assert.equal(chopTree(save, station, '3,4', spots), true);
    assert.equal(chopTree(save, station, '3,4', spots), false, 'a tree comes down once');
    assert.equal(looseOf(station).filter(c => c.item === 'log').length, RULES.logsPerTree);
    for (let i = 0; i < RULES.looseAtFirst; i++) { save.hands = { item: 'rock', count: 1 }; assert.ok(ontoFloor(save, { x: i, z: 0 })); }
    assert.ok(fromFloor(save, 0), 'a log is picked up');
    assert.deepEqual(save.hands, { item: 'log', count: 1, single: true });
  },
  'storageSlots: a storage takes this many of one kind and no more, and things come back out (S230)': () => {
    const save = newSave(), station = save.stations[0];
    assert.ok(buildStorage(save, station, { x: 0, z: 0 }), 'the first storage is free');
    for (let i = 0; i <= RULES.storageSlots; i++) {
      save.hands = { item: 'log', count: 1, single: true };
      assert.equal(intoStorage(save, station, 0), i < RULES.storageSlots);
    }
    assert.deepEqual(save.hands, { item: 'log', count: 1, single: true }, 'the one that did not fit stays in his arms');
    save.hands = { item: 'rock', count: 1, single: true };
    assert.equal(intoStorage(save, station, 0), false, 'one kind at a time');
  },
  'storageLogs: a second storage costs this many logs from the place’s storages (S230, S234)': () => {
    const save = newSave(), station = save.stations[0];
    assert.ok(buildStorage(save, station, { x: 0, z: 0 }));
    assert.equal(canBuild(station, 'storage'), false);
    for (let i = 0; i < 5; i++) storagesOf(station).push({ x: i, z: 9, slots: [{ item: 'log', count: RULES.storageSlots }] });
    assert.equal(logsIn(station), RULES.storageLogs);
    assert.ok(buildStorage(save, station, { x: 0, z: 50 }));
    assert.equal(logsIn(station), 0);
    assert.equal(storagesOf(station).length, 7);
  },
  'dockLogs: the ship builds a dock for nothing yet (S305), never from the storages; landing there swaps docks (S294, src/core/docks.js)': () => {
    const save = newSave(), station = save.stations[0];
    storagesOf(station).push({ x: 0, z: 0, slots: [{ item: 'log', count: 99 }] });
    save.ship.slots = save.ship.slots.map(() => null);
    assert.equal(RULES.dockLogs, 0, 'nothing on the ship costs anything yet (S305)');
    save.ship.slots[1] = { item: 'log', count: 3 };
    assert.equal(canShipBuild(save, 'scaffold'), true, 'free, with no logs needed');
    assert.ok(buildDock(save, station, { x: 500, z: 0, turn: 0 }));
    assert.deepEqual(docksOf(station), [{ x: 500, z: 0, turn: 0 }]);
    assert.equal(inCargo(save, 'log'), 3, 'nothing taken from the cargo');
    assert.equal(storagesOf(station)[0].slots[0].count, 99, 'the storage untouched');
    assert.ok(moveToDock(save, station, 0, { x: 1, z: 2, turn: 0 }));
    assert.deepEqual([station.layout.ship.x, docksOf(station)[0].x], [500, 1], 'the ship stands at the new dock, the old one stays');
    assert.equal(weaponOf(save), 'turret', 'the turret from the start (S296)');
    assert.equal(chooseWeapon(save, 'laser'), false);
  },
  'crateLogs: a crate costs this many logs from the place’s storages and is set down empty; it fills with one kind and stays when emptied (S231)': () => {
    const save = newSave(), station = save.stations[0];
    assert.ok(buildStorage(save, station, { x: 0, z: 0 }));
    assert.equal(canBuild(station, 'crate'), false, 'no logs: no crate');
    storagesOf(station)[0].slots[0] = { item: 'log', count: RULES.crateLogs };
    assert.ok(buildCrate(save, station, { x: 40, z: 0 }));
    assert.equal(logsIn(station), 0);
    const crate = looseOf(station)[0];
    assert.deepEqual(crate, { item: null, count: 0, made: true, x: 40, z: 0 }, 'an empty crate on the ground');
    const source = { box: crate, slots: looseOf(station), index: 0, loose: true };
    save.hands = { item: 'log', count: 1, single: true };
    assert.ok(putBoxItem(save, lists, source));
    assert.equal(crate.item, 'log');
    save.hands = { item: 'rock', count: 1, single: true };
    assert.equal(canPutBoxItem(save, lists, source), false, 'one kind at a time');
    save.hands = null;
    assert.ok(takeBoxItem(save, source));
    assert.deepEqual(looseOf(station)[0], { item: null, count: 0, made: true, x: 40, z: 0 }, 'emptied, it stays');
    save.hands = null;
    assert.equal(fromFloor(save, 0), true, 'an empty crate is carried');
    save.ship.slots[0] = null;
    assert.equal(backIntoShip(save, 0) || intoShip(save, lists), false, 'but never goes into the ship');
    assert.equal(packTrailer(save, station), false, 'nor into the trailer');
    assert.ok(ontoFloor(save, { x: 9, z: 9 }));
    assert.equal(looseOf(station)[0].made, true);
  },
  'fenceLogs: a fence section costs this many logs and stands where it is built (S229)': () => {
    const save = newSave(), station = save.stations[0];
    assert.ok(buildStorage(save, station, { x: 0, z: 0 }));
    assert.equal(buildFence(save, station, { x: 60, z: 0 }), false, 'no logs: no fence');
    storagesOf(station)[0].slots[0] = { item: 'log', count: RULES.fenceLogs };
    assert.ok(buildFence(save, station, { x: 60, z: 0, turn: 1 }));
    assert.deepEqual(fencesOf(station), [{ x: 60, z: 0, turn: 1 }]);
    assert.equal(logsIn(station), 0);
  },
  ...Object.fromEntries([['barn', 'barnLogs', 'S325'], ['pen', 'penLogs', 'S320'], ['school', 'schoolLogs', 'S310'], ['military', 'militaryLogs', 'S311']]
    .map(([kind, rule, idea]) => [`${rule}: a ${kind} costs this many logs from the place’s storages and stands where it is built (${idea})`, () => {
      const save = newSave(), station = save.stations[0];
      storagesOf(station).push({ x: 0, z: 0, slots: [{ item: 'log', count: RULES[rule] - 1 }] });
      assert.equal(buildPlaced(save, station, kind, { x: 60, z: 0 }), false, 'a log short: nothing built');
      storagesOf(station)[0].slots[0].count = RULES[rule];
      assert.ok(buildPlaced(save, station, kind, { x: 60, z: 0, turn: 1 }));
      assert.deepEqual(placedOf(station), [{ id: `${kind}-1`, kind, x: 60, z: 0, turn: 1 }]);
      assert.equal(logsIn(station), 0);
    }])),
  'rocksPerRock: a rock broken with the pickaxe leaves this many rocks, once (S242)': () => {
    const save = newSave(), station = save.stations[0];
    const spots = [{ x: 1, z: 1 }, { x: 2, z: 2 }, { x: 3, z: 3 }];
    assert.equal(breakRock(save, station, '-2,4', spots), true);
    assert.equal(breakRock(save, station, '-2,4', spots), false, 'a rock breaks once');
    assert.equal(looseOf(station).filter(c => c.item === 'rock' && c.single).length, RULES.rocksPerRock);
  },
  'metalFenceRocks: a metal fence section costs this many rocks from the place’s storages (S245)': () => {
    const save = newSave(), station = save.stations[0];
    assert.ok(buildStorage(save, station, { x: 0, z: 0 }));
    assert.equal(buildFence(save, station, { x: 60, z: 0, kind: 'metal-fence' }), false, 'no rocks: no metal fence');
    storagesOf(station)[0].slots[0] = { item: 'rock', count: RULES.metalFenceRocks };
    assert.ok(buildFence(save, station, { x: 60, z: 0, turn: 0, kind: 'metal-fence' }));
    assert.deepEqual(fencesOf(station), [{ x: 60, z: 0, turn: 0, metal: true }]);
    assert.equal(storagesOf(station)[0].slots[0].count, 0);
  },
  'backpackRings: his backpack has this many rings, one tool in each, and takes no more (S236)': () => {
    const save = newSave(), station = save.stations[0];
    assert.equal(backpackOf(save).length, RULES.backpackRings);
    for (const id of ['axe', 'shovel', 'pickaxe']) assert.ok(fromBench(save, lists, id, station) && intoBackpack(save, station));
    assert.deepEqual(backpackOf(save).filter(Boolean), ['axe', 'shovel', 'pickaxe']);
    backpackOf(save).fill('axe');
    save.hands = { item: 'shovel', count: 1, single: true, tool: true };
    assert.equal(intoBackpack(save, station), false, 'full');
    save.hands = null;
    assert.equal(benchToBackpack(save, lists, 'pickaxe', station), false, 'full: the bench keeps it (S252)');
    backpackOf(save).fill(null);
    assert.equal(benchToBackpack(save, lists, 'pickaxe', station), true);
    assert.equal(save.hands, null, 'straight into the backpack');
    assert.deepEqual(backpackOf(save).filter(Boolean), ['pickaxe']);
  },
  'a thing taken out of a ship slot goes back into that same slot, never joining another stack; a taken slot refuses it (S118)': () => {
    const save = newSave();
    save.ship.slots[1] = { item: 'rock', count: 3 };
    save.ship.slots[2] = { item: 'rock', count: 2 };
    assert.equal(fromShip(save, 2), true);
    assert.equal(backIntoShip(save, 1), false, 'slot 1 is taken');
    assert.deepEqual(save.hands, { item: 'rock', count: 2 }, 'and nothing was lost');
    assert.equal(backIntoShip(save, 2), true);
    assert.deepEqual(save.ship.slots[2], { item: 'rock', count: 2 }, 'back in its own slot, not merged into the stack in slot 1');
    assert.deepEqual(save.ship.slots[1], { item: 'rock', count: 3 });
    assert.equal(save.hands, null);
  },
  'penAtFirst: the pen takes this many chickens and no more': () => {
    const save = newSave(), home = save.stations[0];
    for (let i = 0; i <= RULES.penAtFirst; i++) save.chickens.push({ id: `p${i}`, color: 0, at: 'hands' });
    for (let i = 0; i <= RULES.penAtFirst; i++) {
      save.hands = { item: 'chicken', count: 1, who: `p${i}` };
      assert.equal(intoPen(save), i < RULES.penAtFirst);
    }
    assert.equal(home.pen.length, RULES.penAtFirst);
  },
  'startingStars: a new save starts with this many stars': () => assert.equal(newSave().wallet.stars, RULES.startingStars),
  'saveOnlyAtHome: nothing is written while away': () => {
    assert.equal(RULES.saveOnlyAtHome, true);
    assert.equal(write(away(), fakeStorage()), false);
  },
  'explodeLoses: the ship exploding loses its slots, chickens marked lost; another rule loses something else': () => {
    const save = away();
    assert.equal(explode(save).length, 2);
    assert.ok(save.trip.ship.slots.every(s => !s));
    assert.equal(save.chickens.find(c => c.id === 'c1').at, 'lost');
    const kept = away();
    assert.deepEqual(explode(kept, rules({ explodeLoses: 'nothing' })), []);
    assert.equal(kept.trip.ship.slots.filter(Boolean).length, 2);
  },
  'dyingOnAPlanetLoses: dying on a planet costs nothing; another rule could cost the slots': () => {
    const save = away();
    dieOnPlanet(save);
    assert.equal(save.trip.ship.slots.filter(Boolean).length, 2);
    const harsh = away();
    dieOnPlanet(harsh, rules({ dyingOnAPlanetLoses: 'ship slots' }));
    assert.equal(harsh.trip.ship.slots.filter(Boolean).length, 0);
  },
  'quittingAwayLoses: quitting away throws the trip away; a rule that loses nothing brings it home': () => {
    const save = away(), stars = save.wallet.stars;
    quitAway(save);
    assert.equal(save.trip, null);
    assert.equal(save.wallet.stars, stars, 'the trip stars are gone');
    const kind = away();
    quitAway(kind, rules({ quittingAwayLoses: 'nothing' }));
    assert.equal(kind.wallet.stars, stars + 7);
  },
  'a loss rule that is not one of LOSSES is refused': () => {
    assert.throws(() => explode(away(), rules({ explodeLoses: 'half' })), /not a loss rule/);
    assert.ok(LOSSES.includes(RULES.explodeLoses) && LOSSES.includes(RULES.dyingOnAPlanetLoses) && LOSSES.includes(RULES.quittingAwayLoses));
  },
};

run({
  ...tests,
  'every rule has a test named after it': () => {
    const untested = Object.keys(RULES).filter(key => !Object.keys(tests).some(name => name.startsWith(`${key}:`)));
    assert.deepEqual(untested, [], 'write a test in tests/core-rules.tests.mjs for each new rule');
  },
  'no game file outside core/rules.js sets a rule itself': () => {
    const src = path.join(REBUILD, 'src'), found = [];
    const visit = dir => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) visit(full);
        else if (e.name.endsWith('.js') && !full.endsWith(path.join('core', 'rules.js'))) {
          const text = fs.readFileSync(full, 'utf8');
          for (const key of Object.keys(RULES)) if (new RegExp(`\\b${key}\\s*[:=]`).test(text)) found.push(`${e.name}: ${key}`);
        }
      }
    };
    visit(src);
    assert.deepEqual(found, []);
  },
});
