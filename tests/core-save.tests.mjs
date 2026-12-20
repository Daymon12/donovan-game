// Tests R3's save and lists with no browser: core/lists.js (G8), core/inventory.js (G13, G9), core/wallet.js (G14),
// core/trip.js (G11), core/members.js (G19), core/chickens.js, core/new-save.js and core/save.js (G2: every version
// upgrades and nothing is lost), and core/rules.js (the numbers come from one place).
import fixture from './helpers/fixture.cjs';
import { fakeStorage } from './helpers/fake-storage.mjs';
import { RULES } from '../src/core/rules.js';
import { createLists, stockLists } from '../src/core/lists.js';
import { makeContainer, put, putChicken, drop, move, take, empty, isFull, count } from '../src/core/inventory.js';
import { earn, spend, stars } from '../src/core/wallet.js';
import { startTrip, earnAway, explode, dieOnPlanet, comeHome, quitAway } from '../src/core/trip.js';
import { makeStation, mayAct, letIn, leave } from '../src/core/members.js';
import { brandNewSave } from '../src/core/new-save.js';
import { placeCruiser } from '../src/core/cruiser.js';
import { load, write, upgrade, UPGRADES, VERSION, SAVE_KEY } from '../src/core/save.js';
import { chickenRank } from '../src/core/chickens.js';

const { run, assert } = fixture;
const lists = stockLists();

// A save that has been played: 412 stars and chicken c3 aboard the ship.
function played() {
  const save = brandNewSave();
  save.wallet.stars = 412;
  save.chickens.push({ id: 'c3', color: 3, xp: 90, age: 1, soldier: false, farmer: false, at: 'ship' });
  putChicken(save.ship, lists, save.chickens, 'c3', { emptySlot: 0 });
  return save;
}

// What lies on a floor, but for the grass capsule version 18 puts there (core-board.tests.mjs).
const noGrass = loose => loose.filter(c => !c.holds?.land);

run({
  'lists: the stock game has rocks (stack 5), chickens (stack 1, never deleted), the ship, jeep, tractor and cruiser': () => {
    assert.equal(lists.get('items', 'rock').stack, 5);
    assert.equal(lists.get('items', 'chicken').deletable, false);
    assert.deepEqual(lists.all('vehicles').map(v => v.id), ['ship', 'jeep', 'tractor', 'cruiser']);
  },
  'lists: a new entry is added without changing any code, and a bad one fails at once': () => {
    const l = createLists().add('items', 'egg', { icon: '🥚', stack: 12, deletable: true });
    assert.equal(l.get('items', 'egg').stack, 12);
    assert.throws(() => l.add('items', 'egg', { icon: '🥚', stack: 12, deletable: true }), /already in the list/);
    assert.throws(() => l.add('items', 'Bad Id', { icon: 'x', stack: 1, deletable: true }), /not a list id/);
    assert.throws(() => l.add('items', 'goo', { icon: 'x', stack: 0, deletable: true }), /stack is a whole number/);
    assert.throws(() => l.add('vehicles', 'cart', { icon: 'x' }), /needs kind/);
  },
  'inventory: rocks fill a stack of 5 before a new slot, and a full container refuses the rest': () => {
    const box = makeContainer(2);
    assert.equal(put(box, lists, 'rock', 7), 0);
    assert.deepEqual(box.slots.map(s => s.count), [5, 2]);
    assert.equal(put(box, lists, 'rock', 6), 3);
    assert.ok(isFull(box));
    assert.equal(count(box, 'rock'), 10);
  },
  'inventory: each chicken fills its own slot and can never be wiggle-deleted': () => {
    const box = makeContainer(3), seen = [];
    put(box, lists, 'chicken', 1, { who: 'c1' });
    put(box, lists, 'chicken', 1, { who: 'c2' });
    assert.deepEqual(box.slots.slice(0, 2).map(s => s.who), ['c1', 'c2']);
    assert.equal(drop(box, lists, 0, { events: e => seen.push(e) }), false);
    assert.deepEqual(seen, []);
    assert.throws(() => put(box, lists, 'chicken', 1), /chicken is someone/);
  },
  'inventory: deleting, moving, taking and emptying each record an event': () => {
    const box = makeContainer(3), seen = [], events = e => seen.push(e.type);
    put(box, lists, 'rock', 3, { events });
    put(box, lists, 'chicken', 1, { who: 'c9', events });
    assert.ok(move(box, 0, 2, { events }));
    assert.equal(take(box, 1, { events }).who, 'c9');
    put(box, lists, 'rock', 1, { events });
    assert.ok(drop(box, lists, 2, { events }));
    put(box, lists, 'rock', 2, { events });
    empty(box, { events });
    assert.deepEqual(seen, ['put', 'put', 'moved', 'taken', 'put', 'dropped', 'put', 'lost']);
    assert.ok(box.slots.every(s => s === null));
  },
  'wallet: one pile of stars; spending more than you have changes nothing': () => {
    const save = { wallet: { stars: 10 } };
    earn(save, 5);
    assert.equal(spend(save, 20), false);
    assert.equal(stars(save), 15);
    assert.equal(spend(save, 15), true);
    assert.throws(() => earn(save, -3), /whole number/);
  },
  'trip: stars and things gained away reach the save only when you come home': () => {
    const save = played();
    startTrip(save);
    earnAway(save, 7);
    put(save.trip.ship, lists, 'rock', 4);
    assert.equal(stars(save), 412);
    assert.equal(count(save.ship, 'rock'), 0);
    comeHome(save);
    assert.equal(stars(save), 419);
    assert.equal(count(save.ship, 'rock'), 4);
  },
  'trip: quitting away keeps the save exactly as it was when you left': () => {
    const save = played(), before = JSON.stringify(save);
    startTrip(save);
    earnAway(save, 50);
    quitAway(save);
    assert.equal(JSON.stringify(save), before);
  },
  'trip: the ship exploding loses its slots and its chickens; dying on a planet loses nothing': () => {
    const save = played();
    startTrip(save);
    put(save.trip.ship, lists, 'rock', 2);
    dieOnPlanet(save);
    assert.equal(count(save.trip.ship, 'rock'), 2);
    const lost = explode(save);
    assert.deepEqual(lost.map(s => s.item).sort(), ['chicken', 'rock']);
    assert.equal(save.chickens.find(c => c.id === 'c3').at, 'lost');
    assert.ok(save.trip.lost.every(e => e.type === 'lost' && e.why === 'exploded'));
    comeHome(save);
    assert.equal(count(save.ship, 'chicken'), 0);
  },
  'members: only members act in a station; a member lets you in; leaving your only station leaves you homeless': () => {
    const home = makeStation('home', 'dad'), other = makeStation('far', 'stranger');
    assert.equal(mayAct(home, 'kid'), false);
    assert.equal(letIn(home, 'stranger', 'kid'), false);
    assert.equal(letIn(home, 'dad', 'kid'), true);
    assert.equal(mayAct(home, 'kid'), true);
    assert.equal(leave([home, other], home, 'kid'), true);
    assert.equal(leave([home, other], home, 'dad'), true);
    letIn(other, 'stranger', 'dad');
    assert.equal(leave([home, other], home, 'dad'), false);
  },
  'a brand-new save starts with the starting stars and an empty ship': () => {
    const save = brandNewSave();
    assert.equal(save.wallet.stars, RULES.startingStars);
    assert.equal(save.ship.slots.length, RULES.shipSlotsDefault);
    assert.deepEqual(save.stations[0].floor, { loose: [] }, 'no floor spots (S250)');
    assert.deepEqual(save.chickens, []);
  },
  'save: the first load makes a brand-new save and writes it; other keys on the device are neither read nor changed': () => {
    const storage = fakeStorage({ 'someone-stars': '412' }), save = load(lists, storage);
    assert.equal(save.wallet.stars, RULES.startingStars);
    assert.equal(storage.getItem('someone-stars'), '412');
    save.wallet.stars = 1;
    write(save, storage);
    assert.equal(load(lists, storage).wallet.stars, 1);
  },
  'save: one already on the device keeps loading with all it holds, also what nothing reads any more': () => {
    const save = upgrade(played()), storage = fakeStorage();
    save.legacy = { importedAt: '2026-12-02', keys: { 'someone-farm': '{"fences":["a"]}' } };
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    assert.deepEqual(load(lists, storage), save);
  },
  'save: nothing is saved while away from home': () => {
    const storage = fakeStorage(), save = load(lists, storage);
    startTrip(save);
    earnAway(save, 99);
    assert.equal(write(save, storage), false);
    assert.equal(load(lists, storage).trip, null);
  },
  'save: every version upgrades from the one before, and a newer save is refused': () => {
    assert.equal(Object.keys(UPGRADES).length, VERSION - 1);
    assert.equal(upgrade({ version: 1, x: 1 }).x, 1);
    assert.equal(upgrade({ version: 1 }).hands, null, 'version 2: the player carries nothing yet');
    assert.equal(load(lists, fakeStorage()).version, VERSION, 'a brand-new save is upgraded before it is written');
    assert.throws(() => upgrade({ version: VERSION + 1 }), /newer game/);
    const old = upgrade({ version: 4, chickens: [{ id: 'c1', at: 'farm' }] });
    assert.deepEqual(old.chickens.map(c => [c.id, c.at]), [['c1', 'farm'], ['jeep', 'jeep']], "version 5: the jeep's own chicken is saved (S186)");
    assert.equal(upgrade(old).chickens.length, 2, 'once');
  },
  'Chicken Planet XP determines rank and the old jeep hen upgrades in place': () => {
    assert.deepEqual([0, 2, 3, 6, 7, 11, 12, 17, 18].map(xp => chickenRank({ xp })), [1, 1, 2, 2, 3, 3, 4, 4, 5]);
    const save = upgrade({ version: 5, chickens: [{ id: 'jeep', xp: 0, at: 'hands' }, { id: 'farm', xp: 12, at: 'farm' }] });
    assert.deepEqual(save.chickens.map(c => [chickenRank(c), c.at]), [[5, 'hands'], [4, 'farm']]);
  },
  'an old shuttle gains six slots and extra chickens wait in the station': () => {
    const old = load(lists, fakeStorage());
    old.version = 6;
    old.ship.slots = [null, null, null, null];
    const hens = Array.from({ length: 12 }, (_, i) => ({ id: `old${i}`, xp: 0, at: 'ship' }));
    old.chickens.push(...hens);
    for (let start = 0; start < hens.length; start += 5) {
      const [first, ...rest] = hens.slice(start, start + 5);
      old.ship.slots[start / 5] = { item: 'chicken', who: first.id, companions: rest.map(c => c.id), count: rest.length + 1 };
    }
    const save = upgrade(old);
    assert.equal(save.ship.slots.length, RULES.shipSlotsDefault);
    assert.equal(save.ship.slots.reduce((n, c) => n + (c?.count ?? 0), 0), 10);
    assert.deepEqual(save.chickens.filter(c => c.at === 'station').map(c => c.id), ['old10', 'old11']);
    assert.equal(old.ship.slots[2].count, 2);
  },
  'a ten-slot ship becomes six: what was past the sixth is set down in the station, never lost (S204)': () => {
    const old = load(lists, fakeStorage());
    old.version = 7;
    old.ship.slots = Array.from({ length: 10 }, (_, i) => ({ item: 'rock', count: i % 5 + 1 }));
    const save = upgrade(old), floor = save.stations[0].floor;
    const total = list => list.filter(Boolean).reduce((n, c) => n + c.count, 0);
    assert.equal(save.ship.slots.length, 6);
    assert.equal(total(save.ship.slots) + total(noGrass(floor.loose)), total(old.ship.slots));
  },
  'version 9 keeps the planets’ docks, none at first (S217)': () => {
    const old = load(lists, fakeStorage());
    old.version = 8;
    delete old.sites;
    assert.deepEqual(upgrade(old).sites, {});
    const kept = upgrade({ ...old, sites: { dock: { id: 'dock' } } });
    assert.deepEqual(kept.sites, { dock: { id: 'dock' } });
  },
  'version 11 takes the floor spots away, with the crates on them, on the station and the planets’ docks; loose crates stay (S250)': () => {
    const old = load(lists, fakeStorage());
    old.version = 10;
    const spotted = () => ({ slots: [{ item: 'rock', count: 2 }, null], loose: [{ item: 'log', count: 1, x: 5, z: 6, single: true }] });
    old.stations[0].floor = spotted();
    old.sites = { dock: { id: 'dock', floor: spotted() } };
    const save = upgrade(old), loose = [{ item: 'log', count: 1, x: 5, z: 6, single: true }];
    assert.deepEqual(Object.keys(save.stations[0].floor), ['loose']);
    assert.deepEqual(noGrass(save.stations[0].floor.loose), loose);
    assert.deepEqual(save.sites.dock.floor, { loose });
    assert.equal(save.version, VERSION);
  },
  'version 12 gives the scanner its known kinds: the starting ones, and a list already there is kept (S446)': () => {
    const old = load(lists, fakeStorage());
    old.version = 11;
    delete old.known;
    assert.deepEqual(upgrade(old).known, [...RULES.knownAtFirst]);
    assert.deepEqual(upgrade({ ...old, known: ['crate', 'jeep'] }).known, ['crate', 'jeep']);
  },
  'version 10 parks the tractor in the station once, and never makes a second one (S218)': () => {
    const old = load(lists, fakeStorage());
    old.version = 9;
    delete old.stations[0].tractor;
    assert.deepEqual(upgrade(old).stations[0].tractor, { at: null });
    const inTrailer = structuredClone(old);
    inTrailer.ship.trailer = { slots: [null, null, null, null], hitched: true, tractor: { turn: 0 } };
    assert.equal(upgrade(inTrailer).stations[0].tractor, undefined, 'it is already in the trailer');
  },
  'version 13 parks the cruiser in the station once (src/core/cruiser.js), and only its own players move it (S494)': () => {
    const old = load(lists, fakeStorage());
    old.version = 12;
    delete old.stations[0].cruiser;
    const save = upgrade(old), [station] = save.stations;
    assert.deepEqual(station.cruiser, { at: null });
    assert.ok(placeCruiser(save, station, { x: 1, z: 2, turn: 0 }));
    assert.deepEqual(upgrade({ ...save, version: 12 }).stations[0].cruiser, { at: { x: 1, z: 2, turn: 0 } }, 'left where it is');
    assert.equal(placeCruiser({ ...save, player: 'someone else' }, station, null), false);
  },
  'the stowed jeep direction survives old-save migration, serialization and a trip': () => {
    const old = load(lists, fakeStorage());
    old.version = 3;
    old.stations[0].jeep = { at: 'ship', x: 0, z: 0, turn: 0 };
    const save = upgrade(old);
    assert.deepEqual(save.ship.jeep, { facingOut: false });
    save.ship.jeep.facingOut = true;
    const storage = fakeStorage();
    write(save, storage);
    const restored = load(lists, storage);
    assert.deepEqual(restored.ship.jeep, { facingOut: true });
    const trip = startTrip(restored);
    assert.deepEqual(trip.ship.jeep, { facingOut: true });
    assert.notEqual(trip.ship.jeep, restored.ship.jeep);
    comeHome(restored);
    assert.deepEqual(restored.ship.jeep, { facingOut: true });
  },
  'version 14 takes the four tools away from wherever they were left; all else stays (S616)': () => {
    const axe = { item: 'axe', count: 1, single: true, tool: true }, rock = { item: 'rock', count: 2 };
    const cap = { item: 'capsule', count: 1, single: true };
    const place = () => ({ id: 'p', floor: { loose: [{ ...axe, x: 1, z: 1 }, { ...rock, x: 2, z: 2 }] },
      trailer: { slots: [{ ...axe, item: 'shovel' }, rock, null, null] } });
    const old = { ...upgrade(brandNewSave()), version: 13, hands: axe, backpack: ['axe', cap, 'fence-tool', null, 'pickaxe'],
      stations: [{ ...place(), members: ['me'] }], sites: { farm: place() } };
    old.ship.trailer = { slots: [axe, rock, null, null] };
    const now = upgrade(structuredClone(old));
    assert.equal(now.hands, null);
    assert.deepEqual(now.backpack, [null, cap, null, null, null], 'a capsule stays in its ring');
    for (const p of [now.stations[0], now.sites.farm]) assert.deepEqual(noGrass(p.floor.loose), [{ ...rock, x: 2, z: 2 }]);
    const garage = now.stations[0].pod.holds.vehicles; // (version 17 puts the one at home in the garage capsule)
    for (const t of [garage.trailer, now.sites.farm.trailer]) assert.deepEqual(t.slots, [null, rock, null, null]);
    assert.equal(now.ship.trailer, undefined, 'the one in the ship is the one in the garage');
    assert.deepEqual(upgrade({ ...structuredClone(old), hands: rock }).hands, rock, 'what else he holds he keeps');
  },
  'version 15 and 16 take away the built docks and the station’s pen and rooms; every chicken and the ship’s spot stay (S617, G9)': () => {
    const save = upgrade(brandNewSave()), ship = { x: 500, z: 200, turn: 0 };
    save.chickens.push({ id: 'penned', color: 1, xp: 0, at: 'pen' });
    Object.assign(save.stations[0], { pen: ['penned'], docks: [{ x: 1, z: 1, turn: 0 }],
      layout: { ship, pen: { x: 1 }, dock: { x: 2 }, 'changing-room': { x: 3 }, 'station-jeep-parking': { x: 4 } } });
    save.sites.farm = { id: 'farm', docks: [{ x: 9, z: 9, turn: 0 }], layout: { ship } };
    const now = upgrade({ ...save, version: 14 });
    assert.equal(now.stations[0].docks ?? now.sites.farm.docks, undefined);
    assert.equal(now.stations[0].pen, undefined);
    assert.deepEqual(now.stations[0].layout, { ship, 'station-jeep-parking': { x: 4 } });
    assert.deepEqual(now.chickens.find(c => c.id === 'penned'), { id: 'penned', color: 1, xp: 0, at: 'pen' }, 'the farm takes it in when he lands there');
    assert.deepEqual(now.chickens.map(c => c.id), save.chickens.map(c => c.id));
  },
});
