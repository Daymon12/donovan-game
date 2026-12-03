// Tests the station's doors to the old game's levels (src/modes/station/doors.js, S208).
import { run, assert, enter } from './helpers/station-world.mjs';

run({
  'a door for each old level stands on the back wall, and tapping one takes him to that level (S208)': () => {
    const { s, tap } = enter(), went = [], doors = s.doors.nodes();
    assert.deepEqual(doors.map(d => d.level), ['zombie', 'logroad', 'mountain', 'chicken', 'rocks', 'bird']);
    const open = s.doors.open;
    s.doors.open = node => { went.push(node.level); return open(node); };
    tap(doors[2]);
    assert.deepEqual(went, ['mountain'], 'it opened and he went');
  },
});
