// Tests buildings being damaged (src/core/damage.js, the building group's standard 'damage', S289, S307): every building has a life
// by its size; a hit takes it down; at none the building is wrecked and taken off the place, what was inside with it.
import fixture from './helpers/fixture.cjs';
import { LIFE, HIT_MS, lifeOf, hurt, damageable, buildingsOf } from '../src/core/damage.js';
import { membersOf, can } from '../src/core/groups.js';
import { docksOf } from '../src/core/docks.js';
import { storagesOf } from '../src/core/storage.js';

const { run, assert } = fixture;

run({
  'every building can be damaged and has a life by its size: dock 200, storage 50; a zombie hits every 0.9 s (S289)': () => {
    for (const kind of membersOf('building')) {
      assert.ok(can(kind, 'damage'), kind);
      assert.ok(LIFE[kind] > 0, `${kind} has a life`);
    }
    assert.deepEqual([LIFE.scaffold, LIFE.storage, HIT_MS], [200, 50, 900]);
    assert.ok(!damageable('log') && !damageable('ship'), 'items and the ship are not hit');
  },
  'a hit takes one life; at none a built dock is wrecked and gone, and a storage goes with what is in it (S307)': () => {
    const station = { docks: [{ x: 1, z: 2 }], storages: [{ x: 5, z: 5, slots: [{ item: 'log', count: 9 }] }] };
    assert.deepEqual(buildingsOf(station).map(b => b.kind), ['scaffold', 'storage']);
    const dock = docksOf(station)[0];
    assert.equal(lifeOf(dock, 'scaffold'), 200, 'full until first hit');
    assert.equal(hurt(station, 'scaffold', dock), false);
    assert.equal(dock.life, 199);
    assert.equal(hurt(station, 'scaffold', dock, 199), true, 'wrecked');
    assert.deepEqual(docksOf(station), []);
    assert.equal(hurt(station, 'storage', storagesOf(station)[0], 50), true);
    assert.deepEqual(storagesOf(station), [], 'its logs blew up with it');
  },
});
