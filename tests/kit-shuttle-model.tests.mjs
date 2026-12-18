// The blue small ship's model (src/kit/shuttle-model.js, S606, S608), its real file (assets/vehicles/shuttle.glb,
// tools/blender/export-shuttle.py) in the real Babylon: it loads whole, nose ahead (+z), the middle of its underside at its node, at
// the size it is designed in metres; its back door (the ramp) opens down behind it to the floor and shuts again, and its hold is
// big enough for the full-size UTV.
import fixture from './helpers/fixture.cjs';
import real from './helpers/real-kid.cjs';
const { assert } = fixture;
const { makeShuttleModel, SHUTTLE } = await import('../src/kit/shuttle-model.js');

async function ship() {
  const w = await real.kidWorld(), model = makeShuttleModel(w.scene);
  assert.equal(await model.ready, true, model.error);
  return { ...w, model };
}
const box = (node, keep = () => true) => {
  node.computeWorldMatrix(true);
  for (const n of node.getDescendants(false)) n.computeWorldMatrix(true);
  return node.getHierarchyBoundingVectors(true, m => m.isEnabled() && keep(m));
};

const cases = {
  async 'it loads whole, its size as designed, centred over its node, hovering over the ground there as modelled'() {
    const w = await ship(), { min, max } = box(w.model.node);
    assert.ok(Math.abs(max.x - min.x - SHUTTLE.wide) < 0.05, `${(max.x - min.x).toFixed(2)} m across`);
    assert.ok(Math.abs(max.z - min.z - SHUTTLE.long) < 0.05, `${(max.z - min.z).toFixed(2)} m long, shut`);
    assert.ok(Math.abs(min.y - SHUTTLE.hover) < 0.02 && Math.abs(min.x + max.x) < 0.05 && Math.abs(min.z + max.z) < 0.05,
      `centred, its belly over the ground (${[min.x, max.x, min.y, min.z, max.z].map(v => v.toFixed(2))})`);
    w.dispose();
  },
  async 'its back door opens down behind it to the floor, and shuts again (S608)'() {
    const w = await ship(), { model } = w, ramp = model.ramp;
    const shut = box(ramp);
    assert.ok(shut.max.z < 0 && shut.max.y > 2, 'shut: standing up at the back');
    model.door(1);
    const open = box(ramp);
    assert.ok(open.min.z < -SHUTTLE.long / 2 - 2, `open: it reaches out behind (${open.min.z.toFixed(2)})`);
    assert.ok(open.min.y < 0.15, `down to the floor (${open.min.y.toFixed(2)})`);
    model.door(0);
    const again = box(ramp);
    assert.ok(Math.abs(again.min.z - shut.min.z) < 1e-3, 'and shut again');
    w.dispose();
  },
  async 'its hold takes the full-size UTV: 4.66 m long, 2.84 wide, 1.73 high (S606)'() {
    assert.ok(SHUTTLE.hold.long > 4.66 && SHUTTLE.hold.wide > 2.84 && SHUTTLE.hold.high > 1.73);
  },
};

let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
