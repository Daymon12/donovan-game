// Tests that every asset in a group does what its group can, in the real station (guardrail G29, S265, S266): each member of the
// buildings group (src/core/groups.js) is lifted by the Force from a long press and shows the rotate emblem, which turns it a
// quarter; the storage, the first to get this from its group, is moved and turned and stays there (src/kit/site/lift.js,
// src/kit/site/storage.js, src/core/storage.js's moveStorage).
import { run, assert, enter, fire } from './helpers/station-world.mjs';
import { membersOf, can } from '../src/core/groups.js';
import { storagesOf } from '../src/core/storage.js';

const QUARTER = Math.PI / 2;
// The station with a storage standing on the open floor.
function withStorage() {
  const world = enter(), { s } = world;
  storagesOf(s.station).push({ x: -300, z: -300, turn: 0, slots: [{ item: 'log', count: 3 }] });
  s.station.freeStorageUsed = true;
  s.storages.refresh();
  return world;
}
// The node for each kind of building in the station.
const nodeOf = (s, kind) => (kind === 'storage' ? s.storages.nodes()[0] : s.rooms[kind]);

run({
  'every building in the station is lifted by the Force and turned with the rotate emblem (G29)': () => {
    for (const kind of membersOf('building')) {
      const { s, gesture, emblem } = withStorage(), node = nodeOf(s, kind);
      assert.ok(node, `${kind}: found in the station`);
      const turn = node.rotation.y;
      if (can(kind, 'lift')) {
        gesture('hold', node);
        assert.equal(s.force.active, true, `${kind}: the Force lifts it`);
      }
      if (can(kind, 'rotate')) {
        assert.ok(emblem('rotate'), `${kind}: the rotate emblem shows`);
        fire(emblem('rotate'), 'click');
        assert.ok(Math.abs(node.rotation.y - turn - QUARTER) < 1e-6 || Math.abs(node.rotation.y - turn + 3 * QUARTER) < 1e-6,
          `${kind}: turned a quarter`);
      }
    }
  },
  'the storage is lifted, moved, turned and set down with the check mark, and stays there in the save (S265)': () => {
    const { s, gesture, moveTo, emblem, place, kept } = withStorage(), node = s.storages.nodes()[0];
    gesture('hold', node);
    fire(emblem('rotate'), 'click');
    moveTo(node, -200, -320);
    fire(emblem('confirm'), 'click');
    for (let i = 0; i < 20; i++) place.update(16);
    assert.equal(s.force.active, false);
    const saved = storagesOf(s.station)[0];
    assert.deepEqual([saved.x, saved.z, saved.turn], [-200, -320, QUARTER]);
    assert.deepEqual(saved.slots, [{ item: 'log', count: 3 }], 'what it holds comes with it');
    const shown = s.storages.nodes()[0];
    assert.deepEqual([shown.position.x, shown.position.z, shown.rotation.y], [-200, -320, QUARTER]);
    assert.ok(kept.length > 0, 'kept');
  },
  'a lifted storage let go where it does not fit, or cancelled, goes back where it stood': () => {
    const { s, gesture, tap, place } = withStorage(), node = s.storages.nodes()[0];
    gesture('hold', node);
    tap(s.rooms.pen); // (a tap on something that is not a place for it cancels)
    for (let i = 0; i < 20; i++) place.update(16);
    assert.equal(s.force.active, false);
    const saved = storagesOf(s.station)[0];
    assert.deepEqual([saved.x, saved.z, saved.turn], [-300, -300, 0]);
    assert.deepEqual([node.position.x, node.position.z, node.rotation.y], [-300, -300, 0]);
  },
});
