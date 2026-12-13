// What the hologram panel says about an animal (S430, src/kit/site/inspect.js): a chicken's name by what it is, its rank, job, school
// and age; a zombie's name by its kind, its health and how dangerous it is. Words, as the owner picked.
import fixture from './helpers/fixture.cjs';
const { run, assert } = fixture;
const { chickenFacts, zombieFacts, thingFacts } = await import('../src/kit/site/inspect.js');
const row = (facts, label) => facts.rows.find(([l]) => l === label)?.[1];

run({
  'a chicken: named by its job or age, with its rank, job, school and age': () => {
    const soldier = chickenFacts({ id: 'a', xp: 12, age: 1, soldier: true, schooled: true });
    assert.equal(soldier.title, 'SOLDIER CHICKEN');
    assert.equal(row(soldier, 'RANK'), '★★★★');
    assert.equal(row(soldier, 'JOB'), 'SOLDIER');
    assert.equal(row(soldier, 'SCHOOL'), 'DONE');
    assert.equal(row(soldier, 'AGE'), 'GROWN');
    const chick = chickenFacts({ id: 'b', xp: 0, age: 0 });
    assert.equal(chick.title, 'CHICK');
    assert.equal(row(chick, 'JOB'), 'NONE');
    assert.equal(row(chick, 'SCHOOL'), 'NOT YET');
    assert.equal(chickenFacts({ id: 'c', age: 1, farmer: true }).title, 'FARMER CHICKEN');
    assert.equal(chickenFacts({ id: 'd', age: 1 }).title, 'CHICKEN');
  },
  'a zombie: named by its kind, its health as a bar and how dangerous it is': () => {
    const boss = zombieFacts({ kind: 'zombie-boss', hp: 10, maxHp: 20 });
    assert.equal(boss.title, 'ZOMBIE BOSS');
    assert.equal(row(boss, 'HEALTH'), '█████░░░░░');
    assert.equal(row(boss, 'DANGER'), 'EXTREME');
    assert.equal(zombieFacts({ kind: 'zombie-fast', hp: 1, maxHp: 1 }).title, 'FAST ZOMBIE');
    assert.equal(row(zombieFacts({ kind: 'zombie-normal', hp: 1, maxHp: 1 }), 'DANGER'), 'LOW');
  },
  'anything else that can be scanned has its own panel: its name, its type and what it can do (S431)': () => {
    const jeep = thingFacts({ kind: 'jeep' });
    assert.equal(jeep.title, 'JEEP');
    assert.equal(row(jeep, 'TYPE'), 'VEHICLE');
    assert.ok(row(jeep, 'CAN').includes('FORCE LIFT') && row(jeep, 'CAN').includes('PARKS'));
    assert.equal(thingFacts({ kind: 'ship' }).title, 'SPACESHIP');
    assert.equal(thingFacts({ kind: 'pen' }).title, 'CHICKEN PEN');
    assert.equal(row(thingFacts({ kind: 'pen' }), 'TYPE'), 'BUILDING');
    const logs = thingFacts({ kind: 'loose-item', item: 'log', count: 3 });
    assert.equal(logs.title, 'LOG'); assert.equal(row(logs, 'COUNT'), '3');
    assert.equal(thingFacts({ kind: 'changing-room' }).title, 'CHANGING ROOM', 'a kind with no name of its own reads from its kind');
  },
  'a crate in a ship slot is named by what it holds, never [object Object] (seen in the game, S478)': () => {
    const rocks = thingFacts({ kind: 'crate', item: { item: 'rock', count: 4 } });
    assert.equal(rocks.title, 'ROCK'); assert.equal(row(rocks, 'COUNT'), '4');
    assert.equal(thingFacts({ kind: 'slot', item: { item: null } }).title, 'CARGO', 'an empty one by its kind');
  },
});
