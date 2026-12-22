// Tests capsules in the save (src/core/capsule.js, S441, S445, S447): a chicken, a loose thing or a ship slot's crate becomes a
// capsule holding what it was; a broken capsule becomes it again where it lay; a capsule rides in a ship slot with what it holds
// (src/core/home.js, src/core/inventory.js); a chicken in a capsule aboard a lost ship is lost by name (G9, src/core/trip.js); and
// a capsule never goes into a storage, a crate's circle or the trailer (src/core/storage.js, src/core/trailer.js).
import fixture from './helpers/fixture.cjs';
import { stockLists } from '../src/core/lists.js';
import { brandNewSave } from '../src/core/new-save.js';
import { upgrade } from '../src/core/save.js';
import { homeOf, looseOf, intoShip, fromFloor, ontoFloor } from '../src/core/home.js';
import { capsulizeChicken, capsulizeLoose, capsulizeSlot, breakCapsule, isCapsule } from '../src/core/capsule.js';
import { aboardChickenIds } from '../src/core/inventory.js';
import { startTrip, explode } from '../src/core/trip.js';
import { packTrailer } from '../src/core/trailer.js';
const { run, assert } = fixture;
const lists = stockLists();

function world() {
  const save = upgrade(brandNewSave()), station = homeOf(save);
  looseOf(station).length = 0; // (without the grass capsule he starts with: core-board.tests.mjs)
  save.chickens.push({ id: 'hen', color: 1, xp: 0, at: 'station', roam: { station: station.id, x: 10, z: -200 } },
    { id: 'penned', color: 2, xp: 0, at: 'station', roam: { station: station.id, x: 0, z: 0, pen: 'pen-1' } });
  return { save, station, hen: id => save.chickens.find(c => c.id === id) };
}

run({
  'a chicken becomes a capsule where it stood, and a broken capsule lets it out there (S441, S445)': () => {
    const { save, station, hen } = world();
    assert.ok(capsulizeChicken(save, station, 'hen', { x: 10, z: -200 }));
    assert.equal(hen('hen').at, 'capsule');
    assert.equal(hen('hen').roam, undefined);
    const i = looseOf(station).findIndex(isCapsule);
    assert.deepEqual(looseOf(station)[i], { item: 'capsule', count: 1, single: true, holds: { kind: 'chicken', who: 'hen' }, x: 10, z: -200 });
    looseOf(station)[i].x = 40; // (the Force moved it)
    assert.deepEqual(breakCapsule(save, station, i), { kind: 'chicken', who: 'hen' });
    assert.equal(looseOf(station).some(isCapsule), false);
    assert.deepEqual([hen('hen').at, hen('hen').roam.x], ['station', 40], 'out where the capsule lay');
    assert.ok(capsulizeChicken(save, station, 'penned', { x: 0, z: 0 }));
    assert.equal(hen('penned').roam, undefined, 'out of the pen');
    assert.equal(capsulizeChicken(save, station, 'nobody', { x: 0, z: 0 }), false);
  },
  'a loose thing or a ship slot’s crate becomes a capsule holding it, and comes back as it was': () => {
    const { save, station } = world();
    looseOf(station).push({ item: 'log', count: 1, single: true, x: 5, z: 6 });
    const i = looseOf(station).length - 1;
    assert.ok(capsulizeLoose(save, station, i));
    assert.ok(capsulizeLoose(save, station, i), 'a capsule can hold another capsule');
    assert.deepEqual(breakCapsule(save, station, i), { kind: 'item' });
    assert.ok(isCapsule(looseOf(station)[i]), 'opening outer capsule reveals inner capsule');
    assert.deepEqual(breakCapsule(save, station, i), { kind: 'item' });
    assert.deepEqual(looseOf(station)[i], { item: 'log', count: 1, single: true, x: 5, z: 6 });
    const s = save.ship.slots.findIndex(x => x && !x.who), crate = structuredClone(save.ship.slots[s]);
    assert.ok(capsulizeSlot(save, station, s));
    assert.deepEqual(save.ship.slots[s].holds, { kind: 'item', ...crate });
  },
  'a capsule rides in a ship slot with what it holds; one with a chicken in it is lost by name with the ship (G9)': () => {
    const { save, station, hen } = world();
    capsulizeChicken(save, station, 'hen', { x: 10, z: -200 });
    assert.ok(fromFloor(save, looseOf(station).findIndex(isCapsule), station));
    save.ship.slots = save.ship.slots.map(() => null);
    assert.ok(intoShip(save, lists, station));
    const slot = save.ship.slots.find(isCapsule);
    assert.deepEqual(slot.holds, { kind: 'chicken', who: 'hen' }, 'what it holds rides with it');
    assert.ok(aboardChickenIds(save.ship).includes('hen'), 'aboard');
    startTrip(save);
    explode(save);
    assert.equal(hen('hen').at, 'lost');
    assert.ok(save.trip.lost.some(e => e.who === 'hen' || e.item === 'capsule'));
  },
  'a capsule never goes into the trailer; set down on the floor it keeps what it holds': () => {
    const { save, station } = world();
    capsulizeChicken(save, station, 'hen', { x: 10, z: -200 });
    fromFloor(save, looseOf(station).findIndex(isCapsule), station);
    assert.equal(packTrailer(save, station), false);
    assert.ok(ontoFloor(save, { x: 1, z: 2 }, station));
    assert.deepEqual(looseOf(station).find(isCapsule).holds, { kind: 'chicken', who: 'hen' });
  },
});
