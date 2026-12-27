// Tests school and fences on chicken planet (S321, S322): a chick let go on the school with the Force (S418) goes in, studies a while and comes out
// schooled (src/modes/farm/coop.js); a schooled chicken walks out of its pen through the gate, wanders the ground the fences hold and
// never crosses a fence (src/modes/farm/fenced.js), and walks back in through the gate to eat; where the gate opens onto ground no
// fence goes round, it runs off.
import { run, assert, visit, touch, steps, forceDrag } from './helpers/farm-world.mjs';

const { placedOf, fencesOf } = await import('../src/core/storage.js');
const { fencedGround, fenceEdges } = await import('../src/modes/farm/fenced.js');
const { insidePen } = await import('../src/modes/farm/coop.js');
const { landPlan } = await import('../src/modes/farm/land.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');
const L = TUNING.life, S = TUNING.tile;

const PEN = { id: 'pen-1', kind: 'pen', x: -200, z: 20, turn: 0 };
const SCHOOL = { id: 'school-1', kind: 'school', x: -200, z: -390, turn: Math.PI }; // (its door facing the pen's gate)
// Fence sections all round the squares from column i0 to i1 and row j0 to j1 (each a square's edge, as the fence tool lays them).
function ring(grid, [i0, i1], [j0, j1]) {
  const m = grid.middle(0, 0), left = m.x - S / 2, back = m.z + S / 2, out = [];
  for (let i = i0; i <= i1; i++) for (const j of [j0, j1 + 1]) out.push({ x: grid.middle(i, 0).x, z: back - j * S, turn: 0 });
  for (let j = j0; j <= j1; j++) for (const i of [i0, i1 + 1]) out.push({ x: left + i * S, z: grid.middle(0, j).z, turn: Math.PI / 2 });
  return out;
}
const FENCED = { cols: [2, 9], rows: [4, 12] };
function world({ fenced = true, hen = {} } = {}) {
  const w = visit(), { s } = w;
  placedOf(s.station).push({ ...PEN, food: 12, water: 12 }, { ...SCHOOL });
  if (fenced) fencesOf(s.station).push(...ring(s.plan.grid, FENCED.cols, FENCED.rows));
  s.fences?.refresh?.();
  s.placed.refresh();
  s.save.chickens.push({ id: 'hen-1', color: 2, xp: 0, age: 1, soldier: false, farmer: false, hunger: 0, thirst: 0, eggy: 0, home: PEN.id,
    at: 'station', roam: { station: s.station.id, x: PEN.x, z: PEN.z, pen: PEN.id }, ...hen });
  return w;
}
const hen = s => s.save.chickens.find(c => c.id === 'hen-1');
const where = s => s.followers.node('hen-1')?.position;
const squareOf = (s, p) => s.plan.grid.square(p.x, p.z);
const inFence = sq => sq.i >= FENCED.cols[0] && sq.i <= FENCED.cols[1] && sq.j >= FENCED.rows[0] && sq.j <= FENCED.rows[1];

run({
  'fences all round some squares hold them; one section short and the ground is open (S322)': () => {
    const { grid } = landPlan(), fences = ring(grid, [3, 5], [3, 5]);
    const held = fencedGround(grid, fences, { i: 4, j: 4 });
    assert.equal(held.enclosed, true);
    assert.equal(held.squares.length, 9);
    assert.equal(fenceEdges(grid, fences).size, 12);
    assert.equal(fencedGround(grid, fences.slice(1), { i: 4, j: 4 }).enclosed, false, 'a gap: open');
  },
  'a chick let go on the school with the Force goes in, studies a while and comes out schooled; never out of the pen before (S321, S418)': () => {
    const w = world({ hen: { age: 0.3 } }), { s, place } = w;
    for (let i = 0; i < 10; i++) {
      steps(place, 100);
      assert.ok(insidePen(PEN, where(s)), 'a chick stays in the pen');
    }
    touch(w, 'tap', s.followers.node('hen-1'), where(s), 300);
    assert.equal(s.save.hands, null, 'a tap never picks a chicken up');
    forceDrag(w, s.followers.node('hen-1'), SCHOOL);
    assert.equal(s.save.hands, null);
    assert.ok(hen(s).roam.inside, 'inside the school');
    assert.equal(s.followers.has('hen-1'), false, 'not seen while it studies');
    steps(place, Math.ceil(L.schoolMs / 16) + 30);
    assert.equal(hen(s).schooled, true);
    assert.equal(hen(s).roam.pen, PEN.id, 'its pen is still its home');
    assert.ok(s.followers.has('hen-1'), 'out of the school door');
  },
  'a schooled chicken goes out through the gate, wanders inside the fences and never crosses one (S321, S322)': () => {
    const { s, place } = world({ hen: { schooled: true } });
    let outside = 0;
    for (let i = 0; i < 400 && (i < 60 || !outside); i++) { // (it goes where it likes: long enough for it to like going out)
      steps(place, 50);
      const p = where(s);
      if (!insidePen(PEN, p)) outside++;
      assert.ok(inFence(squareOf(s, p)), `inside the fences: ${Math.round(p.x)}, ${Math.round(p.z)}`);
    }
    assert.ok(outside > 0, 'it went out of the pen');
    assert.equal(hen(s).roam.pen, PEN.id);
  },
  'a hungry schooled chicken out in the yard walks back in through the gate to eat (S321)': () => {
    const { s, place } = world({ hen: { schooled: true } });
    s.followers.remove('hen-1');
    Object.assign(hen(s).roam, { x: -200, z: -200 });
    hen(s).hunger = 0.8;
    steps(place, 1500);
    assert.ok(hen(s).hunger < L.wants, 'fed');
    assert.equal(placedOf(s.station).find(b => b.kind === 'pen').food, 11, 'from the pen’s trough');
  },
  'with no fence round the gate’s ground a schooled chicken runs off; a chick still never leaves (S322)': () => {
    const { s, place } = world({ fenced: false, hen: { schooled: true } });
    steps(place, 900);
    assert.equal(hen(s).roam.pen, undefined, 'run off: free');
    assert.ok(!insidePen(PEN, where(s)));
  },
});
