// Right-stick clicks through scanner-stick.js rotate Force-held cargo and buildings; cargo.js restores saved orientation.
import { run, assert, withStorage, enter } from './helpers/site-world.mjs';
import { thing } from '../src/kit/site/cargo.js';
run({
  'a right-stick click rotates held cargo once, keeps it floating, and records its orientation': () => {
    const { s, save, gesture, byKind, game, scene } = enter();
    const i = save.ship.slots.findIndex(slot => slot && !slot.who);
    gesture('hold', byKind('slot').find(node => node.slot === i));
    const held = s.cargo.nodes().find(node => node.kind === 'held');
    const click = () => { s.scannerStick.down(1100, 700); s.scannerStick.up(); };
    const before = held.rotation.y;
    click();
    assert.equal(held.rotation.y, (before + Math.PI / 2) % (Math.PI * 2));
    assert.equal(s.force.active, true, 'rotation never releases the object');
    assert.equal(save.hands.turn, held.rotation.y);
    click(); assert.equal(held.rotation.y, Math.PI);
    const redrawn = thing(scene, game.lists, save, save.hands);
    assert.equal(redrawn.rotation.y, Math.PI, 'saved cargo orientation survives redraw');
  },
  'right-stick clicks still rotate a building once and wrap after four clicks': () => {
    const { s, gesture } = withStorage(), node = s.storages.nodes()[0];
    gesture('hold', node);
    const before = node.rotation.y;
    for (let i = 0; i < 4; i++) { s.scannerStick.down(1100, 700); s.scannerStick.up(); }
    assert.equal(s.force.active, true);
    assert.ok(Math.abs(node.rotation.y - before) < 0.001);
  },
});
