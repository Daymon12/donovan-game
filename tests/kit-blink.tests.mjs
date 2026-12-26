// He blinks (src/kit/blink.js): his own eyelids are in his file, go all the way down and up again, never evenly, whatever he is doing,
// and narrow his eyes a little as he aims.
import fixture from './helpers/fixture.cjs';
import { readFileSync } from 'node:fs';
const { run, assert } = fixture;
const { createBlink, shutAt, BLINK } = await import('../src/kit/blink.js');

// The JSON part of a .glb file.
function glbJson(file) {
  const bytes = readFileSync(new URL(`../${file}`, import.meta.url));
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
}
const names = ['Blink_1', 'Blink_2', 'Blink_3', 'Blink_4'];
function lid() {
  const shapes = names.map(name => ({ name, influence: 0 }));
  return { shapes, morphTargetManager: { numTargets: shapes.length, getTarget: i => shapes[i] } };
}

run({
  'his file has his eyelids on his head, with their shapes'() {
    const gltf = glbJson('assets/characters/street-raider.glb'), mesh = gltf.meshes.find(m => m.name === 'StreetRaider2_Eyelids');
    assert.ok(mesh, 'eyelids'); assert.deepEqual(mesh.extras.targetNames, names);
    assert.ok(mesh.primitives.every(p => p.targets.length === names.length));
    assert.ok(gltf.nodes.some(n => n.name === 'StreetRaider2_Eyelids' && n.skin !== undefined), 'they move with him');
  },
  'a blink shuts them all the way and opens them again, quicker down than up'() {
    assert.deepEqual([shutAt(0), shutAt(BLINK.downMs + 1), shutAt(BLINK.downMs + BLINK.heldMs + BLINK.upMs)], [0, 1, 0]);
    assert.ok(BLINK.downMs < BLINK.upMs);
  },
  'he blinks every few seconds, not evenly, and his eyes are open in between'() {
    let seed = 7;
    const mesh = lid(), blink = createBlink([mesh, {}], () => (seed = seed * 16807 % 2147483647) / 2147483647), starts = [];
    let was = 0, open = 0;
    for (let t = 0; t < 60000; t += 16) {
      blink.update(16);
      if (blink.shut > 0.5 && was <= 0.5) starts.push(t);
      if (blink.shut === 0) { open++; assert.ok(mesh.shapes.every(s => s.influence === 0)); }
      if (blink.shut === 1) assert.equal(mesh.shapes[3].influence, 1);
      was = blink.shut;
    }
    assert.ok(starts.length >= 12 && starts.length <= 40, `${starts.length} in a minute`);
    assert.ok(open / 3750 > 0.8, 'open most of the time');
    const waits = starts.slice(1).map((t, i) => t - starts[i]);
    assert.ok(Math.max(...waits) - Math.min(...waits) > 800, 'never like a clock');
  },
  'aiming narrows his eyes a little and he still blinks; without eyelids there is nothing to do'() {
    const mesh = lid(), blink = createBlink([mesh], () => 0.5);
    blink.update(16, 1); assert.equal(blink.shut, BLINK.squint); assert.equal(mesh.shapes[0].influence, 1);
    let most = 0;
    for (let t = 0; t < 8000; t += 16) { blink.update(16, 1); most = Math.max(most, blink.shut); }
    assert.equal(most, 1); assert.equal(createBlink([{}]), null);
  },
});
