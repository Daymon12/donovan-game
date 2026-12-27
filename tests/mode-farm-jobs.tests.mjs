// Tests chickens' jobs on chicken planet (S323, S324; the chicken group in src/core/groups.js, src/modes/farm/jobs.js): a schooled
// chicken let go on the barn with the Force (S418) is offered two jobs on spots in front of its door (military and farmer), a tap gives it that job and its
// hat; an unschooled one is refused; and a farmer does its pen's chores: hay cut into the trough, water fetched from the stream, chicks
// carried to the school.
import { run, assert, visit, touch, steps, forceDrag } from './helpers/farm-world.mjs';
import { membersOf, can } from '../src/core/groups.js';

const { placedOf } = await import('../src/core/storage.js');
const { cropsOf, plant, water, grow, CROPS } = await import('../src/core/crops.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');
const { roundPen, insidePen } = await import('../src/modes/farm/coop.js');
const { atBarnDoor } = await import('../src/modes/farm/jobs.js');
const L = TUNING.life;

const PEN = { id: 'pen-1', kind: 'pen', x: -200, z: 20, turn: 0 };
const BARN = { id: 'barn-1', kind: 'barn', x: 200, z: 0, turn: 0 }; // (its door in his way from the pen's gate)
const SCHOOL = { id: 'school-1', kind: 'school', x: -200, z: -390, turn: Math.PI };
const BEHIND = { id: 'school-1', kind: 'school', x: -30, z: 330, turn: 0 }; // (its door facing the pen's back: the way goes round it)
const chicken = (id, more) => ({ id, color: 2, xp: 0, age: 1, soldier: false, farmer: false, hunger: 0, thirst: 0, eggy: 0, home: PEN.id,
  at: 'station', roam: { station: 'x', x: PEN.x, z: PEN.z, pen: PEN.id }, ...more });
function world({ pen = {}, hens = [chicken('hen-1', { schooled: true })], school = null } = {}) {
  const w = visit(), { s } = w;
  placedOf(s.station).push({ ...PEN, food: 12, water: 12, ...pen }, { ...BARN }, ...(school ? [{ ...school }] : []));
  s.placed.refresh();
  for (const h of hens) s.save.chickens.push({ ...h, roam: { ...h.roam, station: s.station.id } });
  return w;
}
const hen = (s, id = 'hen-1') => s.save.chickens.find(c => c.id === id);
const node = (s, kind) => s.placed.nodes().find(n => n.kind === kind);
// A tap on hen-1 never picks it up (S418); he lifts it with the Force and lets go on the barn.
function toBarn(w) {
  const { s, place } = w;
  steps(place, 2);
  touch(w, 'tap', s.followers.node('hen-1'), s.followers.node('hen-1').position, 300);
  assert.equal(s.save.hands, null, 'a tap never picks a chicken up');
  forceDrag(w, s.followers.node('hen-1'), BARN);
}

run({
  'every chicken grows up, goes to school and gets a job (the chicken group, S321-S324)': () => {
    assert.deepEqual(membersOf('chicken'), ['chicken']);
    for (const kind of membersOf('chicken')) for (const standard of ['grow', 'school', 'job']) assert.ok(can(kind, standard), standard);
  },
  'a schooled chicken let go on the barn with the Force is offered military and farmer; a tap and it is a farmer (S324, S418)': () => {
    const w = world(), { s } = w;
    toBarn(w);
    assert.equal(s.save.hands, null, 'set down at the barn door');
    assert.ok(atBarnDoor(BARN, s.followers.node('hen-1').position), 'waiting in front of the door');
    const pads = s.farmyard.jobs.choices();
    assert.deepEqual(pads.map(p => p.job), ['military', 'farmer']);
    assert.ok(pads.every(p => p.position.z < BARN.z - 45), 'in front of the barn door');
    assert.equal(s.seedSpots.open, false, 'the barn’s seed spots stay shut');
    touch(w, 'tap', pads[1], pads[1].position, 10);
    assert.equal(hen(s).farmer, true);
    assert.equal(hen(s).soldier, false);
    assert.equal(hen(s).roam.pen, PEN.id, 'its pen is still its home');
    assert.ok(s.followers.has('hen-1'));
    assert.equal(s.farmyard.jobs.choices().length, 0);
  },
  'military makes it a soldier; an unschooled chicken is given no job (S324)': () => {
    const w = world();
    toBarn(w);
    touch(w, 'tap', w.s.farmyard.jobs.choices()[0], w.s.farmyard.jobs.choices()[0].position, 10);
    assert.equal(hen(w.s).soldier, true);
    const v = world({ hens: [chicken('hen-1', { schooled: false })] });
    toBarn(v);
    assert.equal(v.s.farmyard.jobs.choices().length, 0);
    assert.ok(v.s.force.active && v.s.save.hands?.who === 'hen-1', 'refused: it shakes and still floats');
  },
  'a farmer with its pen’s pail low fetches water from the stream (S323)': () => {
    const { s, place } = world({ pen: { water: 2 }, hens: [chicken('hen-1', { schooled: true, farmer: true })] });
    for (let i = 0; i < 300 && placedOf(s.station)[0].water < L.sips; i++) steps(place, 10);
    assert.equal(placedOf(s.station)[0].water, L.sips);
  },
  'the bank a farmer walks to has no tree on the way there, wherever the pen stands (S323)': () => {
    const { s } = visit();
    for (const x of [-120, -90, -60, 5]) {
      const from = { x, z: -260 }, bank = s.ground.bankNear(from), far = Math.hypot(bank.x - from.x, bank.z - from.z);
      for (let k = 0; k <= far; k += 5) {
        const at = [from.x + (bank.x - from.x) * k / far, from.z + (bank.z - from.z) * k / far];
        assert.ok(!s.blockers.blocked(...at), `from ${x}: something at ${at}`);
      }
    }
  },
  'a farmer with its pen’s trough low cuts ripe hay and carries it into the trough (S323)': () => {
    const { s, place } = world({ pen: { food: 1 }, hens: [chicken('hen-1', { schooled: true, farmer: true })] });
    const { i, j } = s.plan.grid.square(-100, -150), key = `${i},${j}`;
    plant(s.save, s.station, key, 'chicken-hay');
    water(s.station, key);
    grow(s.station, CROPS['chicken-hay'].growMs);
    for (let n = 0; n < 300 && placedOf(s.station)[0].food < L.sips; n++) steps(place, 10);
    assert.equal(cropsOf(s.station)[key], undefined, 'cut');
    assert.equal(placedOf(s.station)[0].food, L.sips);
  },
  'a farmer carries its pen’s chick to the school, where it studies and comes out schooled, behind the pen too (S323, S321)': () => {
    for (const school of [SCHOOL, BEHIND]) carriedToSchool(school);
  },
  'the way round a pen goes by its corners, and is nothing when the straight way misses it': () => {
    const pen = { ...PEN };
    assert.deepEqual(roundPen(pen, { x: -400, z: -250 }, { x: 0, z: -250 }), []);
    const way = roundPen(pen, { x: -200, z: -250 }, { x: -200, z: 300 });
    assert.equal(way.length, 2);
    assert.ok(way.every(p => !insidePen(pen, p)));
  },
});

function carriedToSchool(school) {
  {
    const hens = [chicken('hen-1', { schooled: true, farmer: true }), chicken('chick-1', { age: 0.3, roam: { x: -190, z: 30, pen: PEN.id } })];
    const { s, place } = world({ hens, school });
    let carried = false;
    for (let n = 0; n < 600 && !hen(s, 'chick-1').schooled; n++) {
      steps(place, 10);
      carried ||= !!hen(s, 'chick-1').roam.inside?.by;
    }
    assert.ok(carried, 'carried by the farmer');
    assert.equal(hen(s, 'chick-1').schooled, true);
    assert.equal(hen(s, 'chick-1').roam.pen, PEN.id);
  }
}
