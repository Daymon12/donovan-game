// Tests setting down with the hologram's check (S475-S477; src/kit/controls/force.js, src/kit/controls/hologram.js,
// src/kit/site/site.js): whatever the Force lifts, by a long press too, has the hologram panel open; letting go of it floats it
// where it was dragged, and only the panel's X, turned into a check, sets it down; the rotate buttons beside the window turn it one
// way and the other; and zoomed in, the view pulls back to show what the Force holds far off, coming back in when it is set down.
import { run, assert, enter } from './helpers/site-world.mjs';
import { fire } from './helpers/fake-dom.mjs';
import { FRAME } from '../src/kit/camera.js';

const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
const find = (node, cls) => node.className?.split?.(' ').includes(cls) ? node : node.children?.map(c => find(c, cls)).find(Boolean);
const press = (ui, cls) => fire(find(ui, cls), 'click', { stopPropagation() {} });
// A station where setting down needs the check, with a crate lifted by a long press.
function lifted() {
  const w = enter();
  w.s.dropOnRelease = false;
  const i = w.save.ship.slots.findIndex(x => x && !x.who);
  w.gesture('hold', w.byKind('slot').find(n => n.slot === i));
  steps(w.place, 2);
  return w;
}

run({
  'a long press opens the panel; letting go floats it, and only the X turned into a check sets it down (S477)': () => {
    const { s, ui, save, moveTo, setDown, byKind, place } = lifted();
    assert.ok(s.force.active && s.hologram.holding, 'the panel is open on what it holds');
    assert.equal(find(ui, 'holo-close').textContent, '✓', 'its X is a check');
    moveTo(byKind('held')[0], -150, -350);
    setDown();
    steps(place, 10);
    assert.ok(s.force.active, 'let go: it still floats');
    assert.ok(save.hands, 'not set down');
    press(ui, 'holo-close');
    steps(place, 5);
    assert.equal(s.force.active, false, 'the check sets it down');
    assert.equal(save.hands, null);
    assert.ok(byKind('crate').some(n => Math.hypot(n.position.x + 150, n.position.z + 350) < 60), 'where it floated');
  },
  'the rotate buttons beside the window turn it one way and the other (S477)': () => {
    const { s, ui, save } = lifted();
    const before = save.hands.turn ?? 0;
    press(ui, 'holo-turn-right');
    const right = save.hands.turn;
    assert.notEqual(right, before, 'turned');
    press(ui, 'holo-turn-left');
    assert.ok(Math.abs(Math.sin(save.hands.turn - before)) < 1e-6 && Math.abs(Math.cos(save.hands.turn - before) - 1) < 1e-6, 'and back');
    assert.ok(s.force.active);
  },
  'zoomed in, the view pulls back to show what the Force holds far off, and comes back in when it is set down (S475)': () => {
    const { s, ui, moveTo, byKind, place } = lifted();
    s.actions.handle({ type: 'pinch', scale: 3 });
    steps(place, 200);
    const want = place.camera.distance, cam = () => place.camera.camera.radius;
    place.camera.camera.alpha = -0.4;
    const alphaBefore = place.camera.camera.alpha;
    moveTo(byKind('held')[0], -150, -350); // (open floor, away from him)
    steps(place, 400);
    assert.equal(place.camera.camera.alpha, alphaBefore, 'camera yaw stays steady while moving a Force-held item in close zoom');
    const held = byKind('held')[0].position, apart = Math.hypot(held.x - s.player.position.x, held.z - s.player.position.z);
    assert.ok(cam() > want + 150 && cam() >= Math.min(apart * FRAME, 1900) - 30, `pulled back to show it (${Math.round(want)} -> ${Math.round(cam())})`);
    assert.equal(place.camera.distance, want, 'the zoom kept is not changed');
    press(ui, 'holo-close');
    steps(place, 600);
    assert.equal(s.force.active, false, 'set down');
    assert.ok(Math.abs(cam() - want) < 20, `back in once it is set down (${Math.round(cam())})`);
  },
});
