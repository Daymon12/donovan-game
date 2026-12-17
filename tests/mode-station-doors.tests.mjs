// Tests the station's doors (src/modes/station/doors.js): on the back wall, one to each level (S210,
// S328), which goes to its own place, then the update door (S326) and the controls door (S386).
import { run, assert, enter, TUNING } from './helpers/station-world.mjs';

run({
  'tapping a door opens it from wherever he stands, and he goes to that level (S208)': () => {
    const { s, tap, game } = enter(), went = [], open = s.doors.open;
    s.doors.open = node => { went.push(node.level); return open(node); };
    tap(s.doors.nodes().find(d => d.level === 'farm'));
    assert.deepEqual(went, ['farm'], 'it opened');
    assert.deepEqual(game.visited, ['farm'], 'and he went');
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
  'the orbit door goes to the big ship over the planet (S520)': () => {
    const world = enter();
    world.s.doors.open(world.s.doors.nodes().find(d => d.level === 'orbit'));
    for (let i = 0; i < 40; i++) world.place.update(16);
    assert.deepEqual(world.game.visited, ['orbit']);
  },
  'the station has only the doors to the farm and the orbit view, the update door and the controls door': () => {
    const { s } = enter();
    assert.deepEqual(s.doors.nodes().map(d => d.level), ['farm', 'orbit', 'update', 'controls']);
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
