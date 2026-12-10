// Tests the station's doors (src/modes/station/doors.js): the old game's levels on the back wall (S208), and the levels moved into
// the new game beside them on the back wall (S210, moved there S328), which go to their own place, the update door and the
// controls door (S386).
import { run, assert, enter, TUNING } from './helpers/station-world.mjs';

run({
  'a door for each old level stands on the back wall, and tapping one takes him to that level (S208)': () => {
    const { s, tap } = enter(), went = [], doors = s.doors.nodes().filter(d => d.position.z > 0 && !['farm', 'update', 'controls'].includes(d.level));
    assert.deepEqual(doors.map(d => d.level), ['zombie', 'logroad', 'mountain', 'chicken', 'rocks', 'bird']);
    const open = s.doors.open;
    s.doors.open = node => { went.push(node.level); return open(node); };
    tap(doors[2]);
    assert.deepEqual(went, ['mountain'], 'it opened and he went');
  },
  'the new chicken planet has its own door on the back wall, right of the changing booth, and opening it visits that level (S210, S328)': () => {
    const world = enter();
    const farm = world.s.doors.nodes().find(d => d.level === 'farm');
    assert.ok(farm.position.z > TUNING.room.depth / 2 - 20, 'on the back wall');
    assert.ok(farm.position.x > TUNING.changing.x + 100, 'right of the changing booth');
    assert.equal(farm.rotation.y, 0, 'facing into the room');
    world.s.doors.open(farm);
    const game = world.game;
    for (let i = 0; i < 40; i++) world.place.update(16);
    assert.deepEqual(game.visited, ['farm']);
  },
  'the standalone station has only the door to the rebuild farm, the update door and the controls door': () => {
    const { s } = enter(undefined, { legacyDoors: false });
    assert.deepEqual(s.doors.nodes().map(d => d.level), ['farm', 'update', 'controls']);
    for (const d of s.doors.nodes()) assert.ok(d.position.z > TUNING.room.depth / 2 - 20, ` on the back wall`);
  },
  'the update door stands on the back wall beside the farm door, and going through it visits update (S326, S328)': () => {
    const world = enter();
    const nodes = world.s.doors.nodes(), farm = nodes.find(d => d.level === 'farm'), door = nodes.find(d => d.level === 'update');
    assert.equal(door.position.z, farm.position.z, 'on the back wall too');
    assert.ok(Math.abs(door.position.x - farm.position.x) >= TUNING.doors.gap - 1e-9, 'beside the farm door, not on it');
    world.s.doors.open(door);
    for (let i = 0; i < 40; i++) world.place.update(16);
    assert.deepEqual(world.game.visited, ['update']);
  },
  'the controls door stands on the back wall beside the update door, and going through it visits controls (S386)': () => {
    const world = enter();
    const nodes = world.s.doors.nodes(), update = nodes.find(d => d.level === 'update'), door = nodes.find(d => d.level === 'controls');
    assert.equal(door.position.z, update.position.z, 'on the back wall too');
    assert.ok(door.position.x - update.position.x >= TUNING.doors.gap - 1e-9, 'right of the update door');
    world.s.doors.open(door);
    for (let i = 0; i < 40; i++) world.place.update(16);
    assert.deepEqual(world.game.visited, ['controls']);
  },
});
