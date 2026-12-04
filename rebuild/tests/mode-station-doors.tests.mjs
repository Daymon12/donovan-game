// Tests the station's doors (src/modes/station/doors.js): the old game's levels on the back wall (S208), and the levels moved into
// the new game on the left wall (S210), which go to their own place.
import { run, assert, enter, TUNING } from './helpers/station-world.mjs';

run({
  'a door for each old level stands on the back wall, and tapping one takes him to that level (S208)': () => {
    const { s, tap } = enter(), went = [], doors = s.doors.nodes().filter(d => d.position.z > 0 && d.level !== 'farm');
    assert.deepEqual(doors.map(d => d.level), ['zombie', 'logroad', 'mountain', 'chicken', 'rocks', 'bird']);
    const open = s.doors.open;
    s.doors.open = node => { went.push(node.level); return open(node); };
    tap(doors[2]);
    assert.deepEqual(went, ['mountain'], 'it opened and he went');
  },
  'the new chicken planet has its own door on the left wall, and opening it visits that level (S210)': () => {
    const world = enter();
    const farm = world.s.doors.nodes().find(d => d.level === 'farm');
    assert.ok(farm.position.x < -TUNING.room.width / 2 + 20, 'on the left wall');
    assert.ok(Math.abs(farm.rotation.y + Math.PI / 2) < 1e-9, 'facing into the room');
    world.s.doors.open(farm);
    const game = world.game;
    for (let i = 0; i < 40; i++) world.place.update(16);
    assert.deepEqual(game.visited, ['farm']);
  },
  'the standalone station has only the door to the rebuild farm and the update door': () => {
    const { s } = enter(undefined, { legacyDoors: false });
    assert.deepEqual(s.doors.nodes().map(d => d.level), ['farm', 'update']);
  },
  'the update door stands on the left wall beside the farm door, and going through it visits update (S326)': () => {
    const world = enter();
    const nodes = world.s.doors.nodes(), farm = nodes.find(d => d.level === 'farm'), door = nodes.find(d => d.level === 'update');
    assert.ok(door.position.x < -TUNING.room.width / 2 + 20, 'on the left wall');
    assert.ok(Math.abs(door.position.z - farm.position.z) >= TUNING.doors.gap - 1e-9, 'beside the farm door, not on it');
    world.s.doors.open(door);
    for (let i = 0; i < 40; i++) world.place.update(16);
    assert.deepEqual(world.game.visited, ['update']);
  },
});
