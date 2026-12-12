// Tests the Blender maps' loading (src/core/maps.js, S397): every map loads from assets/ before a place opens, and a place asking
// for one that is not loaded is told so by name.
import fixture from './helpers/fixture.cjs';

const { run, assert } = fixture;
const { MAPS, loadMaps, mapBytes, setMap } = await import('../src/core/maps.js');

let before = null;
try { mapBytes('chicken-planet'); } catch (error) { before = error.message; }
const asked = [];
await loadMaps(async url => { asked.push(url); return { arrayBuffer: async () => new ArrayBuffer(4) }; });

run({
  'a map not loaded yet says which one': () => assert.match(before, /chicken-planet is not loaded/),
  'every map is under assets/maps/ and loads through the fetcher': () => {
    assert.deepStrictEqual(asked, Object.values(MAPS));
    assert.ok(Object.values(MAPS).every(url => url.startsWith('assets/maps/')));
    assert.strictEqual(mapBytes('chicken-planet').byteLength, 4);
  },
  'a map given as bytes (tests read it from disk) is the one a place gets': () => {
    setMap('chicken-planet', new ArrayBuffer(8));
    assert.strictEqual(mapBytes('chicken-planet').byteLength, 8);
  },
});
