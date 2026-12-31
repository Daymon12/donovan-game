// Tests the chickens' life on chicken planet (S316-S318, S320, S321): a pen built from the barn takes care of its chickens as a whole
// (src/modes/farm/coop.js, set up by src/modes/farm/farmyard.js): a chicken let go on it with the Force goes in through its gate; it gets hungry and
// thirsty and eats at the trough and drinks at the pail while they hold any; grown, fed and ready it goes into the nest and lays an
// egg; the egg hatches into a chick, which stays in the pen and grows up there.
import { run, assert, visit, touch, steps, forceDrag } from './helpers/farm-world.mjs';

const { lifeStep, wants, pennedIn, insidePen } = await import('../src/modes/farm/coop.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');
const { placedOf } = await import('../src/core/storage.js');
const L = TUNING.life;

const PEN = { id: 'pen-1', kind: 'pen', x: -200, z: 20, turn: 0 };
// A world with a pen standing on the yard (food and water as given) and n grown hens of his in it.
function withPen({ food = 0, water = 0, hens = 0, ready = 0 } = {}) {
  const world = visit(), { s } = world, { save } = s; // (away: the trip's save)
  placedOf(s.station).push({ ...PEN, food, water });
  s.placed.refresh();
  for (let i = 0; i < hens; i++) {
    save.chickens.push({ id: `hen-${i}`, color: i, xp: 0, age: 1, soldier: false, farmer: false, hunger: 0, thirst: 0, eggy: ready,
      at: 'station', roam: { station: s.station.id, x: PEN.x + i * 20, z: PEN.z, pen: PEN.id } });
  }
  return world;
}
const pen = s => placedOf(s.station).find(b => b.kind === 'pen');

run({
  'a hen gets hungry and thirsty as time goes; grown and fed she is ready to lay in about half a minute (old rules)': () => {
    const hen = { age: 1, xp: 0 };
    lifeStep(hen, 10000);
    assert.ok(Math.abs(hen.hunger - 10 * L.hunger) < 1e-9 && Math.abs(hen.thirst - 10 * L.thirst) < 1e-9);
    for (let t = 0; t < 22000; t += 1000) lifeStep(hen, 1000);
    assert.ok(hen.eggy > L.lay, `ready after 32 s: ${hen.eggy}`);
  },
  'a chick grows up into a hen in a minute; a hungry or thirsty hen is not ready to lay (old rules)': () => {
    const chick = { age: 0 };
    let grew = null;
    for (let t = 0; t < L.growMs; t += 1000) grew = lifeStep(chick, 1000) ?? grew;
    assert.equal(chick.age, 1);
    assert.equal(grew, 'grown');
    const sad = { age: 1, hunger: L.sad, eggy: 0 };
    lifeStep(sad, 5000);
    assert.equal(sad.eggy, 0);
  },
  'a hungry hen goes to the trough while it holds food, a thirsty one to the pail; a ready one to the nest while it has room (S316)': () => {
    const pen1 = { food: 1, water: 1, eggs: [] };
    assert.equal(wants({ hunger: 0.7 }, pen1), 'food');
    assert.equal(wants({ hunger: 0.7 }, { ...pen1, food: 0 }), null, 'nothing to eat');
    assert.equal(wants({ thirst: 0.7 }, pen1), 'water');
    assert.equal(wants({ age: 1, eggy: 0.9 }, pen1), 'nest');
    assert.equal(wants({ age: 1, eggy: 0.9, farmer: true }, pen1), null, 'a farmer looks after the eggs and lays none');
    assert.equal(wants({ age: 0.5, eggy: 0.9 }, pen1), null, 'a chick lays no eggs');
    assert.equal(wants({ age: 1, eggy: 0.9 }, { ...pen1, eggs: Array(L.eggs).fill(1) }), 'nest', 'no egg limit in the nest');
  },
  'a chicken let go on the pen with the Force goes in through its gate (S316, S320, S418)': () => {
    const world = withPen(), { s, place } = world, { save } = s;
    save.chickens.push({ id: 'hen-x', color: 1, xp: 0, age: 1, soldier: false, farmer: false, at: 'station',
      roam: { station: s.station.id, x: 150, z: -250 } });
    s.followers.add('hen-x', { x: 150, z: -250 }); // (out on the yard)
    steps(place, 2);
    forceDrag(world, s.followers.node('hen-x'), PEN);
    assert.equal(save.hands, null);
    assert.deepEqual(pennedIn(save, pen(s)).map(c => c.id), ['hen-x']);
    assert.ok(s.followers.has('hen-x'), 'she is drawn in the pen');
  },
  'a hungry hen eats from the trough and a thirsty one drinks from the pail, and they go down (S317)': () => {
    const world = withPen({ food: 3, water: 3, hens: 1 }), { s, place } = world, { save } = s;
    Object.assign(save.chickens.find(c => c.id === 'hen-0'), { hunger: 0.8, thirst: 0.8 });
    steps(place, 1200);
    assert.equal(pen(s).food, 2, 'one meal eaten');
    assert.equal(pen(s).water, 2, 'one drink');
    const hen = save.chickens.find(c => c.id === 'hen-0');
    assert.ok(hen.hunger < L.wants && hen.thirst < L.wants, "fed and watered");
  },
  'grown hens in a pen with food and water sit down in the nest and lay; the eggs hatch into chicks that stay in the pen (S316, S318, S321)': () => {
    const world = withPen({ food: 12, water: 12, hens: 2, ready: 0.79 }), { s, place } = world, { save } = s;
    steps(place, 600);
    assert.ok((pen(s).eggs ?? []).length >= 1, 'an egg in the nest');
    steps(place, Math.ceil(L.eggMs / 16) + 200);
    const chicks = pennedIn(save, pen(s)).filter(c => c.age < 1);
    assert.ok(chicks.length >= 1, 'a chick came out of the nest');
    for (let i = 0; i < 20; i++) {
      steps(place, 100);
      for (const c of chicks) assert.ok(insidePen(pen(s), s.followers.node(c.id).position), `${c.id} stays in the pen`);
    }
    assert.ok(save.chickens.some(c => c.id === chicks[0].id && c.roam.pen === PEN.id), 'kept in the save as the pen’s');
  },
});
