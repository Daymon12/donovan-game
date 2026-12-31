// Tests the 3D orbit TV capsule picker (src/modes/orbit/tv-menu.js).
import fixture from './helpers/fixture.cjs';
import { emblemKeyOf, tvEntries } from '../src/modes/orbit/tv-menu.js';
const { run, assert } = fixture;

run({
  'emblemKeyOf identifies chicken, wheel, globe, and fallback capsules': () => {
    assert.equal(emblemKeyOf({ emblem: 'chicken' }), 'chicken');
    assert.equal(emblemKeyOf({ holds: { hens: [{ who: 'c1' }] } }), 'chicken');
    assert.equal(emblemKeyOf({ holds: { vehicles: { jeep: {} } } }), 'wheel');
    assert.equal(emblemKeyOf({ emblem: 'globe' }), 'globe');
    assert.equal(emblemKeyOf({ item: 'capsule' }), 'capsule');
  },
  'tvEntries lists pod (active), backpack, and floor capsules up to 6 and swaps on tap': () => {
    const swapped = [];
    const save = { backpack: [{ item: 'capsule', count: 1, single: true, emblem: 'globe' }, null, null, null, null] };
    const station = { pod: { item: 'capsule', count: 1, single: true, emblem: 'chicken' },
      floor: { loose: [{ item: 'capsule', count: 1, single: true, emblem: 'wheel', x: 0, z: 0 }] } };
    const pod = { swapFromBackpack: i => swapped.push(`pack:${i}`), swapFromFloor: i => swapped.push(`floor:${i}`) };
    const list = tvEntries(save, station, pod);
    assert.equal(list.length, 3);
    assert.equal(list[0].emblem, 'chicken');
    assert.equal(list[0].active, true);
    assert.equal(list[1].emblem, 'globe');
    assert.equal(list[2].emblem, 'wheel');
    list[1].tap();
    list[2].tap();
    assert.deepEqual(swapped, ['pack:0', 'floor:0']);
  },
  'tvEntries keeps distinct emblems like zombie visible even when 6+ duplicate capsules exist': () => {
    const cap = emblem => ({ item: 'capsule', count: 1, single: true, emblem });
    const save = { backpack: [cap('chicken'), cap('globe'), cap('globe'), cap('globe'), cap('wheel')] };
    const station = { pod: cap('globe'), floor: { loose: [cap('zombie')] } };
    const pod = { swapFromBackpack: () => {}, swapFromFloor: () => {} };
    const list = tvEntries(save, station, pod);
    assert.equal(list.length, 6);
    assert.ok(list.some(e => e.emblem === 'zombie'), 'zombie capsule is shown on the TV');
  },
});
