// Tests the lab (src/modes/station/lab.js, S454, S457-S459): a room as big as the station beside it on the right, through an open
// doorway in the station's right wall; a gridded area with glass round it that nothing gets through, a catwalk on top of the glass
// wrapping round its left, right and front, two ladders up to it on the outside, the terminal and the camera feeds on the back wall.
import { run, assert, enter, newSave } from './helpers/station-world.mjs';
import { LAB } from '../src/modes/station/lab.js';

const walk = (w, to, frames = 900) => {
  w.s.walker.goTo(to);
  for (let i = 0; i < frames; i++) w.place.update(16);
  return w.s.player.position;
};
const world = () => { const w = enter(newSave()); w.s = w.place.parts; return w; };

run({
  'the lab stands beside the station, through an open doorway in its right wall; the wall stops him elsewhere': () => {
    const w = world(), b = w.s.blockers;
    assert.ok(w.byKind('lab').length === 1, 'the lab is built (it is in the rooms list)');
    assert.equal(b.blocked(750, 0), false, 'the doorway is open');
    assert.equal(b.blocked(750, 400), true, 'the wall either side of it is not');
    assert.equal(b.blocked(750, -400), true);
    assert.equal(b.blocked(1100, 300), false, 'the lab floor');
    assert.equal(b.blocked(2300, 0), true, 'its far wall');
    w.s.player.position.set(600, 0, 0);
    const p = walk(w, { x: 1100, z: 0 });
    assert.ok(Math.hypot(p.x - 1100, p.z) < 20, `he walks in (${Math.round(p.x)}, ${Math.round(p.z)})`);
  },
  'glass round the grid keeps everything out of it, at any height; the back is the wall': () => {
    const b = world().s.blockers, { arena } = LAB;
    for (const y of [0, 120, 400]) {
      assert.equal(b.blocked(arena.x0, 0, y), true, `its left glass at ${y}`);
      assert.equal(b.blocked(arena.x1, 0, y), true, `its right glass at ${y}`);
      assert.equal(b.blocked((arena.x0 + arena.x1) / 2, arena.z0, y), true, `its front glass at ${y}`);
    }
  },
  'two ladders on the outside take him up to the catwalk, which he can also walk beneath': () => {
    const w = world(), b = w.s.blockers;
    assert.equal(w.s.ladders.filter(l => l.lab).length, 2);
    assert.equal(b.floorAt(1525, 0, LAB.deck), LAB.deck, 'up there, the catwalk is the floor');
    assert.equal(b.floorAt(1525, 0, 0), 0, 'down here it is overhead');
    assert.equal(b.blocked(1525, 0, 0), false, 'walked beneath');
    const left = w.s.ladders.find(l => l.lab && l.at.x < 1600);
    w.s.player.position.set(left.base.x - 60, 0, left.at.z);
    const p = walk(w, { x: left.top.x, z: left.at.z }, 1500);
    assert.ok(p.y >= LAB.deck - 2, `he climbs onto the catwalk (y ${Math.round(p.y)})`);
    assert.equal(b.blocked(1489, 300, LAB.deck), true, 'its outer rail keeps him on it');
  },
  'the back wall holds the terminal, its spawn button and two camera feed screens': () => {
    const w = world(), lab = w.byKind('lab')[0], names = new Set(w.scene.meshes.filter(m => m.parent === lab).map(m => m.name));
    for (const n of ['terminal-screens', 'spawn-button', 'feed-1-screen', 'feed-2-screen', 'arena-grid']) assert.ok(names.has(n), n);
  },
});
