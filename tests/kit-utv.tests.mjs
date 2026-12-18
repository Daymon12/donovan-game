// The jeep is the owner's UTV (src/kit/jeep.js, S597, S602), its real file (assets/vehicles/utv.glb, tools/blender/export-utv.py) in
// the real Babylon: it loads whole (every part baked, B76's lesson), it is as long as the jeep was (to fit the ship) and stands on
// the floor it says it takes, its turret is the UTV's own and swings its modelled gun, and no chicken sits on the gun.
import fixture from './helpers/fixture.cjs';
import real from './helpers/real-kid.cjs';
const { assert } = fixture;
const { makeJeep, SIZE } = await import('../src/kit/jeep.js');
const { HEIGHT } = await import('../src/kit/person.js');

async function utv() {
  const w = await real.kidWorld(), jeep = makeJeep(w.scene);
  assert.equal(await jeep.ready, true, jeep.error);
  return { ...w, jeep };
}
const box = (node, keep = () => true) => {
  node.computeWorldMatrix(true);
  return node.getHierarchyBoundingVectors(true, m => m.isEnabled() && m.name !== 'jeep-touch' && keep(m));
};

const cases = {
  async 'it is the UTV, loaded whole: its body and its gun, every part there'() {
    const w = await utv();
    const names = w.jeep.getChildMeshes(false).map(m => m.name);
    assert.ok(names.some(n => n.startsWith('UTV_Body')), 'the body');
    assert.ok(names.some(n => n.startsWith('UTV_Gun')), 'the gun');
    const verts = w.jeep.getChildMeshes(false).filter(m => m.name.startsWith('UTV_')).reduce((n, m) => n + m.getTotalVertices(), 0);
    assert.ok(verts > 5000, `all of it (${verts} points)`);
    w.dispose();
  },
  async 'it is the old jeep’s length, on the floor, inside the floor it says it takes (S597, S154)'() {
    const w = await utv(), { min, max } = box(w.jeep, m => !w.jeep.driver.getChildMeshes(false).includes(m));
    const willys = 132.25 * HEIGHT / 68;
    assert.ok(Math.abs(max.z - min.z - willys) < 4, `as long as the Willys (${(max.z - min.z).toFixed(1)} of ${willys.toFixed(1)})`);
    assert.ok(max.y > 35 && max.y < 60 && Math.abs(min.y) < 2, `on the floor (${min.y.toFixed(1)} to ${max.y.toFixed(1)})`);
    assert.ok(max.z < SIZE.front + 2 && min.z > -SIZE.rear - 2 && max.x < SIZE.w / 2 + 2 && min.x > -SIZE.w / 2 - 2, 'within SIZE');
    assert.ok(max.z - SIZE.front > -6 && -SIZE.rear - min.z > -6, 'and SIZE is its own, not a bigger box');
    w.dispose();
  },
  async 'its turret is the UTV’s own: it swings the modelled gun, which points the way the turret aims (S602)'() {
    const w = await utv(), { jeep } = w;
    const gun = jeep.getDescendants(false).find(m => m.name === 'UTV_Gun');
    assert.ok(gun.isDescendantOf(jeep.turret), 'the gun is on the turret');
    assert.ok(jeep.turret.position.z < -30, 'at the back, on its swivel');
    const ahead = () => {
      [jeep.turret, gun.parent, gun, ...gun.getDescendants(false)].forEach(n => n.computeWorldMatrix(true));
      const { min, max } = box(gun);
      return { front: max.z - jeep.turret.position.z, back: jeep.turret.position.z - min.z };
    };
    jeep.turret.rotation.y = 0;
    assert.ok(ahead().front > 17 && ahead().back < 12, `aimed ahead, its gun reaches ahead of the swivel (${ahead().front.toFixed(1)})`);
    jeep.turret.rotation.y = Math.PI;
    assert.ok(ahead().back > 17 && ahead().front < 12, 'turned round, it points back, as modelled');
    for (const seat of ['driver', 'passenger', 'gunner']) {
      jeep.henAt(seat);
      assert.ok(!jeep.hen.isDescendantOf(jeep.turret), `its chicken (${seat}) is never on the gun`);
    }
    w.dispose();
  },
};

let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
