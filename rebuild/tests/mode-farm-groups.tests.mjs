// Tests the items group on chicken planet (S265, S268, guardrail G29, src/core/groups.js): every kind in it goes into a storage, the
// same way, carried in his hands and tapped on it or let go on it with the Force (src/core/storage.js, src/kit/site/lift.js).
import { run, assert, visit, touch, forceDrag, stock } from './helpers/farm-world.mjs';
import { membersOf, can } from '../src/core/groups.js';

const { looseOf } = await import('../src/core/home.js');
const { storagesOf } = await import('../src/core/storage.js');

// One piece of item lying on the yard, and the node that shows it.
function lay(s, item) {
  const at = { x: s.plan.yard.left + 90, z: s.plan.yard.back - 200 };
  looseOf(s.station).push({ item, count: 1, single: true, x: at.x, z: at.z });
  s.cargo.refresh();
  return s.cargo.nodes().find(n => n.kind === 'loose-item' && n.item === item);
}
// A world with an empty storage built.
function withStorage() {
  const world = visit();
  stock(world.s, 0);
  storagesOf(world.s.station)[0].slots = [{ item: null, count: 0 }];
  return world;
}
const stored = (s, item) => storagesOf(s.station)[0].slots[0].item === item ? storagesOf(s.station)[0].slots[0].count : 0;

run({
  'on the planet every workshop stands with its workbench (S271)': () => {
    const { s } = visit();
    for (const kind of membersOf('workshop')) {
      assert.ok({ scaffold: s.scaffold?.root }[kind], `${kind}: on the planet`);
      assert.equal(s.workbench?.node?.kind, 'workbench', `${kind}: has its workbench`);
    }
  },
  'every item is picked up by a tap and tapped into a storage (S268)': () => {
    for (const item of membersOf('item').filter(k => can(k, 'store'))) {
      const world = withStorage(), { s } = world;
      touch(world, 'tap', lay(s, item));
      assert.equal(s.save.hands?.item, item, `${item}: in his hands`);
      touch(world, 'tap', s.storages.nodes()[0]);
      assert.equal(stored(s, item), 1, `${item}: in the storage`);
    }
  },
  'every item let go on a storage with the Force goes in (S268)': () => {
    for (const item of membersOf('item').filter(k => can(k, 'store'))) {
      const world = withStorage(), { s } = world, storage = s.storages.nodes()[0];
      forceDrag(world, lay(s, item), storage.position);
      assert.equal(stored(s, item), 1, `${item}: in the storage`);
    }
  },
});
