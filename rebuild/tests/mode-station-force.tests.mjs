// Tests the Force bar (S249, S247): the measure in src/core/force.js, the bar over the player in src/kit/forcebar.js and the Force
// letting go when it is empty (src/kit/controls/force.js), with the weights the station gives (src/kit/site/lift.js): a building
// lasts RULES.forceSeconds, the ship half that, anything small four times as long; the bar fills again RULES.forceRefillSlower times
// slower, shows only while the Force holds something, and with it empty nothing lifts. Those are at level 1; at the top level, where
// every player starts (S264, RULES.forceLevel), holding costs nothing. The hologram panel (src/kit/controls/hologram.js) showing
// what the Force holds closes by itself when it is dropped, whatever it is. The Force lifts only kinds the scanner knows (S446,
// src/core/known.js): a new save's crates and cargo slots, not the jeep or a box of chickens until they are scanned.
import { run, assert, enter, RULES, upgrade, fromLegacy, lists, home } from './helpers/station-world.mjs';

const frames = s => Math.ceil(s * 1000 / 16);
const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
const bar = scene => scene.nodes.find(n => n.name === 'force-bar');
const held = 30 * 16 / 1000;
const { learn } = await import('../src/core/known.js'); // (the hold gesture itself runs 30 frames)

run({
  'a lifted building drops when the Force bar runs out after forceSeconds; the bar shows over him, then fills in 5 times that (S249)': () => {
    const { s, save, scene, place, gesture } = enter(), before = { ...s.layout.get('pen') };
    save.forceLevel = 1;
    assert.equal(bar(scene).enabled, false, 'full: no bar');
    gesture('hold', s.rooms.pen);
    assert.equal(s.force.active, true);
    assert.equal(bar(scene).enabled, true, 'the bar shows while he holds it');
    assert.ok(Math.abs(bar(scene).position.x - s.player.position.x) < 1 && bar(scene).position.y > s.player.position.y + 50, 'over his head');
    steps(place, frames(RULES.forceSeconds - held - 0.3));
    assert.equal(s.force.active, true, 'still floating just before the bar is empty');
    assert.ok(s.force.power > 0 && s.force.power < 0.1);
    steps(place, frames(0.5));
    assert.equal(s.force.active, false, 'empty: the Force lets go');
    assert.deepEqual({ x: s.layout.get('pen').x, z: s.layout.get('pen').z }, { x: before.x, z: before.z }, 'set down where it floated');
    s.force.power = 0;
    assert.equal(s.force.begin({ kind: 'building', id: 'pen', node: s.rooms.pen }), false, 'with no Force left nothing lifts');
    steps(place, frames(RULES.forceSeconds * RULES.forceRefillSlower - 1));
    assert.ok(s.force.power < 1, 'not full a second early');
    assert.equal(bar(scene).enabled, false, 'holding nothing: the bar is hidden while it fills (S259)');
    steps(place, frames(1.2));
    assert.equal(s.force.power, 1);
    assert.equal(bar(scene).enabled, false, 'full again: the bar is gone');
  },
  'the ship lasts half a building; a crate four times as long, and is put down where it floats (S249)': () => {
    const { s, save, place, gesture, byKind } = enter();
    save.forceLevel = 1;
    gesture('hold', s.ship);
    steps(place, frames(RULES.forceSeconds / 2 - held - 0.3));
    assert.equal(s.force.active, true);
    steps(place, frames(0.5));
    assert.equal(s.force.active, false, 'the ship drops at half a building’s time');
    s.force.power = 1;
    const i = save.ship.slots.findIndex(x => x && !x.who);
    gesture('hold', byKind('slot').find(n => n.slot === i));
    assert.ok(s.force.active && save.hands);
    steps(place, frames(RULES.forceSeconds * 4 - held - 0.3));
    assert.equal(s.force.active, true, 'a crate is still up after a building would have dropped');
    steps(place, frames(0.5));
    assert.equal(s.force.active, false);
    assert.equal(save.hands, null, 'put down, not lost');
  },
  'at the top Force level, where he starts, he holds the ship as long as he likes and the bar never runs down (S264)': () => {
    const { s, save, place, gesture } = enter();
    assert.equal(save.forceLevel, undefined, 'a new save has no level of its own');
    assert.equal(RULES.forceLevel, 'max');
    gesture('hold', s.ship);
    steps(place, frames(RULES.forceSeconds * 3));
    assert.equal(s.force.active, true, 'still holding it');
    assert.equal(s.force.power, 1);
  },
  'the hologram panel showing what the Force holds closes when it is dropped: the jeep, a crate, anything (owner 2026-12-13)': () => {
    const { s, save, place, moveTo, setDown, byKind } = enter(upgrade(fromLegacy({}, lists)));
    const facts = { title: 'THING', rows: [] }, jeep = s.jeepKit.jeep;
    learn(save, 'jeep'); // (scanned)
    s.hologram.open(jeep, facts);
    moveTo(jeep, -150, -330);
    assert.ok(s.force.active && s.hologram.isOpen, 'open while the jeep floats');
    setDown();
    steps(place, 10);
    assert.equal(s.hologram.isOpen, false, 'the jeep dropped: the panel closes');
    const slot = byKind('slot').find(n => save.ship.slots[n.slot] && !save.ship.slots[n.slot].who);
    s.hologram.open(slot, facts);
    moveTo(slot, -100, -300);
    assert.ok(s.force.active && s.hologram.isOpen, 'open while the crate floats (its held copy)');
    setDown();
    steps(place, 10);
    assert.equal(s.hologram.isOpen, false, 'the crate dropped: the panel closes');
  },
  'a new player’s Force lifts crates and cargo slots, but not the jeep or a box of chickens until they are scanned (S446)': () => {
    const { s, save, gesture, byKind } = enter(upgrade(fromLegacy({}, lists)));
    const crate = byKind('slot').find(n => save.ship.slots[n.slot] && !save.ship.slots[n.slot].who);
    gesture('hold', crate);
    assert.ok(s.force.active, 'a crate is known from the start');
    gesture('tap', byKind('held')[0]);
    assert.equal(s.force.active, false);
    gesture('hold', s.jeepKit.jeep);
    assert.equal(s.force.active, false, 'the jeep is not scanned yet: it shakes');
    const hens = byKind('slot').find(n => save.ship.slots[n.slot]?.who);
    if (hens) {
      gesture('hold', hens);
      assert.equal(s.force.active, false, 'nor a box of chickens');
    }
    assert.ok(learn(save, 'jeep'));
    gesture('hold', s.jeepKit.jeep);
    assert.ok(s.force.active, 'scanned: the jeep lifts');
    assert.ok(home.homeOf(save));
  },
});
