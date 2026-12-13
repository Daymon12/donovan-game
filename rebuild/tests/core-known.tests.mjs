// Tests what the scanner knows (src/core/known.js, S443, S446): a new save knows the starting kinds; scanning one of a kind teaches the
// whole kind, once; a kind that can never be scanned is never learned; and each thing the Force takes hold of counts as its kind
// (a box of chickens is chickens, a building by its id, the player's own tools and plans need no scan).
import fixture from './helpers/fixture.cjs';
import { RULES } from '../src/core/rules.js';
import { knownOf, knows, learn, scannable, kindOf } from '../src/core/known.js';
const { run, assert } = fixture;

run({
  'a save with no list knows the starting kinds; learning a kind is kept, once (S446)': () => {
    const save = {};
    assert.deepEqual(knownOf(save), [...RULES.knownAtFirst]);
    assert.equal(knows(save, 'jeep'), false);
    assert.equal(learn(save, 'jeep'), true);
    assert.equal(learn(save, 'jeep'), false, 'already known');
    assert.ok(knows(save, 'jeep'));
    assert.equal(save.known.filter(k => k === 'jeep').length, 1);
    assert.equal(knows(save, null), true, 'what needs no scan is always fine');
  },
  'the boss zombie can never be scanned, so it is never learned (S443)': () => {
    const save = {};
    assert.equal(scannable('zombie-boss'), false);
    assert.equal(learn(save, 'zombie-boss'), false);
    assert.equal(knows(save, 'zombie-boss'), false);
    assert.ok(scannable('zombie-normal'));
  },
  'each thing counts as its kind: boxes by what they hold, buildings by id, his own tools need no scan': () => {
    assert.equal(kindOf({ kind: 'slot', node: {} }, { item: 'rock', count: 3 }), 'crate');
    assert.equal(kindOf({ kind: 'slot', node: {} }, { item: 'chicken', who: 'c1' }), 'chicken');
    assert.equal(kindOf({ kind: 'trailer-box', node: {} }, { item: 'chicken', who: 'c1' }), 'chicken');
    assert.equal(kindOf({ kind: 'crate-item', node: { getChildren: () => [{ who: 'c1' }] } }), 'chicken');
    assert.equal(kindOf({ kind: 'building', id: 'ship' }), 'ship');
    assert.equal(kindOf({ kind: 'walking-hen' }), 'chicken');
    assert.equal(kindOf({ kind: 'loose-item', node: { item: 'log' } }), 'log');
    assert.equal(kindOf({ kind: 'pail' }), 'pen', 'the pen’s pail is the pen');
    assert.equal(kindOf({ kind: 'jeep' }), 'jeep');
    for (const own of ['backpack-ring', 'blueprint', 'parking-pad', 'ship-blueprint']) assert.equal(kindOf({ kind: own }), null, own);
  },
});
