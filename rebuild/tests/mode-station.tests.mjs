// Tests the space station (src/modes/station/index.js, src/modes/station/room.js, src/kit/site/pen.js,
// src/kit/site/cargo.js, src/modes/station/launch.js, src/kit/site/tuning.js, src/kit/site/taps.js,
// src/kit/site/feel.js, src/kit/site/dock.js, src/kit/site/solids.js, src/kit/site/touch.js,
// src/kit/site/lift.js, src/kit/site/inspection.js, src/kit/site/layout.js, src/kit/site/scaffold.js,
// src/kit/site/ladders.js) and the moves it makes in the save
// (src/core/home.js) with a fake Babylon and page: every
// room in the rooms list is built (G8), the ship is parked, Launch is dark, taps move crates between the ship's slots
// and the floor spots, chickens go from the ship to the pen and back, the pen holds five, the changing room changes
// the look, the jetpack flies to a held spot, and nothing moves for a non-member.
import {
  run, assert, fire, station, TUNING, spotInPen, gatewayAt, stationBlockers, penRoute, standBy, stationSignals, createLayout, IDS,
  ROOM_BUILDERS, lists, newSave, enter, fromLegacy, upgrade, RULES, put, home,
} from './helpers/station-world.mjs';

run({
  'the station builds every room in the rooms list, parks the ship and shows Launch dark': () => {
    const { s, ui, byKind } = enter();
    for (const room of lists.all('rooms')) assert.ok(ROOM_BUILDERS[room.id], `a builder for room ${room.id}`);
    assert.equal(byKind('spot').length, RULES.stationSpotsAtFirst);
    assert.equal(byKind('pen').length, 1);
    assert.equal(byKind('changing-room').length, 1);
    assert.equal(byKind('dock').length, 1);
    assert.equal(s.ship.position.x, TUNING.ship.x);
    const launch = ui.children.find(c => c.className.includes('launch'));
    assert.ok(launch.className.includes('dark') && launch.getAttribute('disabled') !== null, 'Launch is dark until space exists');
  },
  'a brand-new save: crates wait in view by the ship, and one taps across to a white square': () => {
    const { save, tap, doubleTap, byKind } = enter(upgrade(fromLegacy({}, lists)));
    const slots = byKind('slot');
    assert.equal(slots.length, save.ship.slots.length, 'the slots are in view without tapping the ship first');
    const full = slots.find(n => save.ship.slots[n.slot]);
    assert.ok(full, 'a new ship has something in it to carry');
    doubleTap(full);
    assert.ok(save.hands, 'the player picked the crate up');
    const free = byKind('spot').find(n => !home.homeOf(save).floor.slots[n.spot]);
    tap(free);
    assert.equal(save.hands, null);
    assert.ok(home.homeOf(save).floor.slots[free.spot], 'the crate sits on the white square');
  },
  'a tap on the floor in the gap beside a white square still puts the crate there': () => {
    const { save, tap, doubleTap, byKind } = enter(upgrade(fromLegacy({}, lists)));
    doubleTap(byKind('slot').find(n => save.ship.slots[n.slot]));
    const spot = byKind('spot')[0], near = { x: spot.position.x - TUNING.spots.pad / 2 - 10, z: spot.position.z }; // (the gap on its free side)
    tap({ position: near }, near);
    assert.ok(home.homeOf(save).floor.slots[0], 'the crate went on the nearest square');
  },
  'take the crate out of a ship slot, set it on a floor spot, pick it up and tap the ship to put it back': () => {
    const { s, save, kept, tap, doubleTap, byKind } = enter();
    const back = s.layout.local('ship', [0, -40]);
    assert.equal(byKind('slot').length, save.ship.slots.length, 'the bin starts open: the circles are in view');
    tap(s.ship, back);
    assert.equal(byKind('slot').length, 0, 'a tap on the back of the ship shuts the bin and the circles go');
    assert.equal(s.ship.bay.open, false);
    tap(s.ship, back);
    const slots = byKind('slot');
    assert.equal(slots.length, save.ship.slots.length, 'and another opens it: they come back');
    const rockSlot = save.ship.slots.findIndex(x => x?.item === 'rock');
    doubleTap(slots.find(n => n.slot === rockSlot));
    assert.deepEqual(save.hands, { item: 'rock', count: 4 });
    const held = byKind('held')[0];
    assert.ok(held.position.z > 10 && held.position.y < 40, 'the crate is held out in front of his chest, not over his head');
    assert.ok(s.player.carrying, 'both arms are out to hold it');
    tap(byKind('spot')[2]);
    assert.equal(save.hands, null);
    assert.deepEqual(home.homeOf(save).floor.slots[2], { item: 'rock', count: 4 });
    assert.equal(kept.at(-1).stations[0].floor.slots[2].count, 4, 'every move is saved');
    doubleTap(byKind('crate')[0]);
    assert.equal(save.hands.item, 'rock');
    tap(s.ship);
    assert.equal(save.hands, null);
    assert.equal(save.ship.slots.filter(x => x?.item === 'rock').length, 1);
  },
  'chickens: from the ship into the pen, where they walk home; pick one up and put it back': () => {
    const { s, save, tap, byKind } = enter();
    const who = save.ship.slots.find(x => x?.who).who, i = save.ship.slots.findIndex(x => x?.who === who);
    tap(byKind('slot').find(n => n.slot === i));
    assert.equal(save.hands.who, who);
    tap(byKind('pen')[0], { x: TUNING.pen.x, z: TUNING.pen.z });
    assert.deepEqual(home.homeOf(save).pen, [who]);
    assert.equal(save.chickens.find(c => c.id === who).at, 'pen');
    const hen = byKind('chicken').find(n => n.who === who);
    const { x, z, width, depth } = TUNING.pen;
    assert.ok(Math.abs(hen.position.x - x) <= width / 2 && Math.abs(hen.position.z - z) <= depth / 2, 'the hen is inside the fence');
    tap(hen);
    assert.equal(save.hands.who, who);
    tap({ position: { x: 0, z: 0 } }, { x: 0, z: 0 });
    assert.deepEqual(home.homeOf(save).pen, [who], 'put down on the floor, it goes home to the pen');
  },
  'the pen holds five chickens; a crate never goes in the pen and a chicken never sits on a spot': () => {
    const save = newSave(), here = home.homeOf(save);
    for (let i = 0; i < 7; i++) save.chickens.push({ id: `p${i}`, color: 0, at: 'pen' });
    here.pen = save.chickens.filter(c => c.at === 'pen').slice(0, RULES.penAtFirst).map(c => c.id);
    save.hands = { item: 'chicken', count: 1, who: 'p6' };
    assert.equal(home.intoPen(save), false);
    assert.equal(home.ontoSpot(save, 0), false);
    save.hands = { item: 'rock', count: 1 };
    assert.equal(home.intoPen(save), false);
    assert.equal(home.ontoSpot(save, 0), true);
  },
  'a crate too big for the ship stays in the arms, and nothing moves for a non-member or while away': () => {
    const save = newSave();
    save.ship.slots = save.ship.slots.map(() => ({ item: 'rock', count: 5 }));
    save.hands = { item: 'rock', count: 3 };
    assert.equal(home.intoShip(save, lists), false);
    assert.deepEqual(save.hands, { item: 'rock', count: 3 });
    assert.ok(save.ship.slots.every(x => x.count === 5), 'nothing half went in');
    const stranger = { ...home.homeOf(save), members: ['someone-else'] };
    assert.equal(home.ontoSpot(save, 0, stranger), false);
    save.trip = { ship: save.ship };
    assert.equal(home.ontoSpot(save, 0), false);
  },
  'tap the ship with empty hands to climb in; tapping the ship again climbs back out': () => {
    const { s, tap } = enter(upgrade(fromLegacy({}, lists)));
    tap(s.ship);
    assert.equal(s.aboard, true);
    assert.equal(s.player.enabled, false, 'the player is inside the ship');
    tap(s.ship);
    for (let i = 0; i < 400; i++) s.flight.update(16);
    assert.equal(s.aboard, false, 'tapping the ship again climbs out (a tap elsewhere flies it, S172)');
  },
  'a Force-held crate has no delete choice and tapping it restores the crate': () => {
    const { s, save, place, gesture, byKind, ui } = enter(upgrade(fromLegacy({}, lists)));
    const i = save.ship.slots.findIndex(x => x && !x.who);
    gesture('hold', byKind('slot').find(n => n.slot === i));
    assert.ok(s.force.active && save.hands && !save.hands.who, 'lifted out of the ship');
    assert.equal(s.player.pointing, true, 'pointing at it');
    assert.equal(s.player.carrying, false, 'not carrying it in his hands');
    const floating = byKind('held')[0];
    assert.equal(floating.parent, null, 'it floats on its own');
    for (let k = 0; k < 120; k++) place.update(16);
    assert.ok(floating.position.y > 30, 'up in the air');
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    assert.equal(s.force.active, true, 'still floating after a hold with no drag');
    const choices = ui.children.filter(c => c.className.includes('choice'));
    assert.deepEqual(choices, [], 'cargo has no X');
    gesture('tap', floating);
    assert.equal(s.force.active, false);
    assert.equal(save.hands, null);
    assert.equal(save.ship.slots[i]?.item, 'rock');
    assert.equal(s.player.pointing, false);
    assert.equal(ui.children.filter(c => c.className.includes('choice')).length, 0, 'and the emblem is gone');
  },
  'tapping the floating crate itself puts it down where it is, not deletes it (S117)': () => {
    const { s, save, place, gesture, byKind } = enter(upgrade(fromLegacy({}, lists)));
    gesture('hold', byKind('slot').find(n => save.ship.slots[n.slot] && !save.ship.slots[n.slot].who));
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    for (let k = 0; k < 120; k++) place.update(16);
    gesture('tap', byKind('held')[0]);
    assert.equal(s.force.active, false);
    const crates = home.looseOf(home.homeOf(save)).length + home.homeOf(save).floor.slots.filter(Boolean).length;
    assert.ok(crates + save.ship.slots.filter(x => x && !x.who).length >= 2, 'the crate is still there');
  },
  'hold a crate on a white square, then tap another square: it moves there without him walking (S111)': () => {
    const { s, save, scene, place, tap, doubleTap, gesture, byKind } = enter(upgrade(fromLegacy({}, lists)));
    doubleTap(byKind('slot').find(n => save.ship.slots[n.slot]));
    tap(byKind('spot')[0]);
    const start = [s.player.position.x, s.player.position.z];
    gesture('hold', byKind('crate')[0]);
    assert.ok(s.force.active && save.hands, 'lifted off the spot');
    const target = byKind('spot')[3], floor = scene.meshes.find(m => m.name === 'floor');
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: target.position.x + 10, y: 0, z: target.position.z } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    for (let k = 0; k < 50; k++) place.update(16);
    assert.equal(s.force.active, false);
    assert.ok(home.homeOf(save).floor.slots[3], 'it snapped onto the spot near the tap');
    assert.deepEqual([s.player.position.x, s.player.position.z], start, 'he never walked there');
  },
  'the jetpack: a press and hold while he stands still only walks him after the finger; one while he is already moving lights the jetpack (B22)': () => {
    const { s, scene, place } = enter();
    const floor = scene.meshes.find(m => m.name === 'floor');
    const finger = (x, z) => { scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x, y: 0, z } }; };
    const run = frames => { for (let i = 0; i < frames; i++) place.update(16); };
    const start = [s.player.position.x, s.player.position.z];
    finger(-400, -300);
    s.actions.handle({ type: 'hold', x: 5, y: 5 });
    run(40);
    assert.equal(s.player.position.y, 0, 'standing still, the first press and hold does not force the jetpack on');
    assert.equal(s.player.flame.enabled, false, 'no flame');
    assert.ok(s.player.position.x < start[0], 'he walks after the finger instead');
    finger(-500, 100);
    s.actions.handle({ type: 'holdMove', x: 6, y: 6 });
    run(10);
    s.actions.handle({ type: 'holdEnd', x: 6, y: 6 });
    assert.equal(s.player.position.y, 0);
    run(10);
    const going = s.player.position.x;
    finger(-100, 200);
    s.actions.handle({ type: 'hold', x: 5, y: 5 });
    run(25);
    assert.ok(s.player.position.y > 0 && s.player.flame.enabled, 'pressing and holding again while he is still going lights the jetpack');
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    run(300);
    assert.equal(s.player.position.y, 0, 'letting go lands him');
    assert.ok(going !== s.player.position.x, 'and he kept moving');
    run(800);
    finger(300, 100);
    s.actions.handle({ type: 'hold', x: 5, y: 5 });
    run(25);
    assert.equal(s.player.position.y, 0, 'once he has stopped, a press and hold only walks him again');
  },
  'click then click again fast and hold it down lights the jetpack even from a standstill (S123)': () => {
    const { s, scene, place } = enter();
    const floor = scene.meshes.find(m => m.name === 'floor');
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: -300, y: 0, z: -100 } };
    s.actions.handle({ type: 'hold', x: 5, y: 5, again: true });
    for (let i = 0; i < 25; i++) place.update(16);
    assert.ok(s.player.position.y > 0 && s.player.flame.enabled, 'standing still, a press right after a click, held, lights it');
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    for (let i = 0; i < 300; i++) place.update(16);
    assert.equal(s.player.position.y, 0);
  },
  'through the real pointer pipeline: the first press and hold walks him, a second while he is moving lights the jetpack': async () => {
    const { s, scene, place, listeners } = enter();
    const floor = scene.meshes.find(m => m.name === 'floor'), wait = ms => new Promise(f => setTimeout(f, ms));
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: -400, y: 0, z: -300 } };
    listeners.pointerdown({ pointerId: 1, clientX: 5, clientY: 5 });
    await wait(560);
    for (let i = 0; i < 20; i++) place.update(16);
    const first = s.player.position.y;
    listeners.pointerup({ pointerId: 1, clientX: 5, clientY: 5 });
    for (let i = 0; i < 5; i++) place.update(16);
    listeners.pointerdown({ pointerId: 2, clientX: 5, clientY: 5 });
    await wait(560);
    for (let i = 0; i < 20; i++) place.update(16);
    const second = s.player.position.y;
    listeners.pointerup({ pointerId: 2, clientX: 5, clientY: 5 });
    assert.equal(first, 0, 'the first press and hold does not turn the jetpack on');
    assert.ok(second > 0, 'the second one does');
  },
  'a lifted crate starts floating exactly where it was, whether it sat on a circle, in a slot or loose: no jump to a default place first (S115)': () => {
    const { s, save, scene, tap, doubleTap, gesture, byKind } = enter(upgrade(fromLegacy({}, lists)));
    doubleTap(byKind('slot').find(n => save.ship.slots[n.slot]));
    tap(byKind('spot')[2]);
    const spot = byKind('spot')[2], world = { x: spot.position.x, z: spot.position.z };
    gesture('hold', byKind('crate').find(n => n.spot === 2));
    const floating = byKind('held')[0];
    const gap = Math.hypot(floating.position.x - world.x, floating.position.z - world.z);
    assert.ok(gap < 5, 'it floats up from the circle it sat on, not from the middle of the room');
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    const floor = scene.meshes.find(m => m.name === 'floor');
    const at = (x, z) => { scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x, y: 0, z } }; };
    at(world.x, world.z);
    s.actions.handle({ type: 'tap', x: 5, y: 5 }); // (a tap on the circle itself: it goes back onto it)
    assert.equal(s.force.active, false);
    gesture('hold', byKind('crate').find(n => n.spot !== undefined || n.loose !== undefined));
    at(-100, 100);
    s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
    at(-150, 100);
    s.actions.handle({ type: 'holdMove', x: 6, y: 6 });
    s.actions.handle({ type: 'holdEnd', x: 6, y: 6 });
    const loose = byKind('crate').find(n => n.loose === 0);
    assert.ok(loose, 'put down loose on the open floor');
    gesture('hold', loose);
    const again = byKind('held')[0];
    const lay = home.looseOf(home.homeOf(save))[0] ?? { x: loose.position.x, z: loose.position.z };
    assert.ok(Math.hypot(again.position.x - loose.position.x, again.position.z - loose.position.z) < 5 && lay, 'a loose crate floats up from where it lay');
  },
  'a dragged crate can land on the floor or in the ship, and dropping off the room returns it to its slot': () => {
    const { s, save, scene, gesture, byKind } = enter(upgrade(fromLegacy({}, lists)));
    const slot = () => byKind('slot').find(n => save.ship.slots[n.slot]);
    const floor = scene.meshes.find(m => m.name === 'floor');
    const at = (x, z) => { scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x, y: 0, z } }; };
    const drag = (node, x, z, off = false) => {
      gesture('hold', node);
      at(-300, -200);
      s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
      at(x, z);
      s.actions.handle({ type: 'holdMove', x: 6, y: 6 });
      if (off) scene.pickResult = { hit: false };
      s.actions.handle({ type: 'holdEnd', x: 6, y: 6 });
    };
    gesture('hold', slot());
    assert.ok(s.force.active);
    at(-300, -200);
    s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
    at(-250, -250);
    s.actions.handle({ type: 'holdMove', x: 6, y: 6 });
    s.actions.handle({ type: 'holdEnd', x: 6, y: 6 });
    assert.equal(home.looseOf(home.homeOf(save)).length, 1, 'a loose crate on the open floor');
    assert.deepEqual([home.looseOf(home.homeOf(save))[0].x, home.looseOf(home.homeOf(save))[0].z], [-250, -250]);
    assert.equal(save.hands, null);
    const loose = byKind('crate').find(n => n.loose === 0);
    drag(loose, TUNING.ship.x, TUNING.ship.z);
    assert.equal(home.looseOf(home.homeOf(save)).length, 0, 'picked up off the floor');
    assert.equal(s.force.active, false);
    assert.equal(save.ship.slots.filter(x => x?.item === 'rock').length >= 1, true, 'and it went into the ship');
    const crate = byKind('slot').find(n => save.ship.slots[n.slot] && !save.ship.slots[n.slot].who);
    const before = structuredClone(save.ship.slots[crate.slot]);
    drag(crate, 0, 0, true);
    assert.equal(s.force.active, false);
    assert.equal(save.hands, null);
    assert.deepEqual(save.ship.slots[crate.slot], before, 'the crate returns to the same slot');
  },
  'a chicken lifted with the force goes into the pen or the ship, is never thrown away, and a tap elsewhere settles it back (S111, S118)': () => {
    const { s, save, scene, place, gesture, byKind, ui } = enter();
    const i = save.ship.slots.findIndex(x => x?.who), who = save.ship.slots[i].who, floor = scene.meshes.find(m => m.name === 'floor');
    gesture('hold', byKind('slot').find(n => n.slot === i));
    assert.equal(save.hands.who, who);
    const floating = byKind('held')[0];
    assert.equal(ui.children.filter(c => c.className.includes('choice')).length, 0, 'a chicken has no X to delete it');
    gesture('tap', floating);
    assert.equal(s.force.active, false, 'a tap that is not a place it can go cancels');
    assert.equal(save.ship.slots[i]?.who, who, 'and the chicken settles back in the very slot it came from');
    assert.equal(save.hands, null);
    gesture('hold', byKind('slot').find(n => n.slot === i));
    assert.equal(save.hands.who, who);
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: 0, y: 0, z: -300 } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    assert.equal(s.force.active, false, 'a tap on open floor cancels: a chicken is never put on the floor');
    assert.equal(save.ship.slots[i]?.who, who, 'it is back in its slot');
    gesture('hold', byKind('slot').find(n => n.slot === i));
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: TUNING.pen.x, y: 0, z: TUNING.pen.z } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    for (let k = 0; k < 30; k++) place.update(16);
    assert.equal(s.force.active, false);
    assert.deepEqual(home.homeOf(save).pen, [who], 'it went into the pen');
  },
  'long press a crate and let go: it floats; a tap on bare floor settles it back exactly where it was; a tap on a circle sends it there (S118)': () => {
    const { s, save, scene, place, tap, doubleTap, gesture, byKind } = enter(upgrade(fromLegacy({}, lists)));
    const before = structuredClone(save.ship.slots), floor = scene.meshes.find(m => m.name === 'floor');
    const slotIndex = save.ship.slots.findIndex(x => x && !x.who);
    gesture('hold', byKind('slot').find(n => n.slot === slotIndex));
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    assert.equal(s.force.active, true, 'floating after the long press');
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: -150, y: 0, z: -400 } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    for (let k = 0; k < 30; k++) place.update(16);
    assert.equal(s.force.active, false);
    assert.deepEqual(save.ship.slots, before, 'a tap on bare floor: back in the same slot, nothing changed');
    assert.equal(home.looseOf(home.homeOf(save)).length, 0, 'and not left on the floor');
    doubleTap(byKind('slot').find(n => n.slot === slotIndex));
    tap(byKind('spot')[2]);
    gesture('hold', byKind('crate').find(n => n.spot === 2));
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: -150, y: 0, z: -400 } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    assert.ok(home.homeOf(save).floor.slots[2], 'a crate from a circle settles back on that circle');
    gesture('hold', byKind('crate').find(n => n.spot === 2));
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    const target = byKind('spot')[4];
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: target.position.x, y: 0, z: target.position.z } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    assert.ok(home.homeOf(save).floor.slots[4] && !home.homeOf(save).floor.slots[2], 'a tap on another circle sends it there');
  },
  'a move that cannot happen shakes what refused it: a full ship': () => {
    const save = upgrade(fromLegacy({}, lists));
    save.ship.slots = save.ship.slots.map(() => ({ item: 'rock', count: 5 }));
    save.hands = { item: 'rock', count: 2 };
    const { s, scene, place } = enter(save);
    const ofShip = m => {
      let inside = false;
      for (let n = m; n; n = n.parent) { if (n.kind === 'pad') return false; inside = inside || n === s.ship; }
      return inside;
    };
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(ofShip), pickedPoint: s.ship.position };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    let shook = false;
    for (let i = 0; i < 400; i++) { place.update(16); shook = shook || s.feel.shaking(s.ship); }
    assert.ok(shook, 'the ship shook');
    assert.deepEqual(save.hands, { item: 'rock', count: 2 }, 'the crate stays in the arms');
  },
  'the changing room changes the look to the next skin in the list': () => {
    const { s, save, tap, byKind } = enter();
    tap(byKind('changing-room')[0]);
    assert.equal(save.skin, 'orange');
    assert.equal(s.player.jacket.diffuseColor.hex, lists.get('skins', 'orange').jacket);
    tap(byKind('changing-room')[0]);
    assert.equal(save.skin, 'classic');
  },
  'spots in the pen are inside the fence': () => {
    for (const r of [0, 0.5, 1]) {
      const p = spotInPen(() => r);
      assert.ok(Math.abs(p.x - TUNING.pen.x) < TUNING.pen.width / 2 && Math.abs(p.z - TUNING.pen.z) < TUNING.pen.depth / 2);
    }
  },
  'the dock gate slides open as the player comes up, with a thump, and shuts when they walk off (S95)': () => {
    const { s, place } = enter();
    const [left, right] = s.rooms.dock.gate, shut = right.position.x, at = gatewayAt(), thumps = [];
    s.sound = { drum: () => thumps.push(1) };
    s.player.position.x = at.x + 40;
    s.player.position.z = at.z;
    for (let i = 0; i < 40; i++) place.update(16);
    assert.equal(s.dockGate.open, 1);
    assert.ok(right.position.x > shut && left.position.x < -shut, 'the panels slid apart');
    assert.equal(thumps.length, 1, 'one thump as it starts to slide');
    s.player.position.x = at.x + 600;
    for (let i = 0; i < 40; i++) place.update(16);
    assert.equal(s.dockGate.open, 0);
    assert.equal(right.position.x, shut);
  },
  'the jetpack: hold the floor and he flies after the finger; letting go lands him (S101); holding him opens his backpack instead (S236)': () => {
    const { s, scene, place, gesture } = enter();
    const floorFirst = scene.meshes.find(m => m.name === 'floor');
    scene.pickResult = { hit: true, pickedMesh: floorFirst, pickedPoint: { x: -600, y: 0, z: -400 } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 }); // (sent off across the room: he is already going)
    gesture('hold', s.player);
    assert.equal(s.player.position.y, 0, 'holding him does not lift off');
    assert.equal(s.backpack.open, true, 'it opens his backpack');
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    for (let i = 0; i < 200; i++) place.update(16);
    assert.equal(s.player.position.y, 0);
    const floorMesh = scene.meshes.find(m => m.name === 'floor'), to = { x: -100, y: 0, z: -150 };
    scene.pickResult = { hit: true, pickedMesh: floorMesh, pickedPoint: { x: 500, y: 0, z: -400 } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 }); // (going again)
    scene.pickResult = { hit: true, pickedMesh: floorMesh, pickedPoint: to };
    s.actions.handle({ type: 'hold', x: 5, y: 5 });
    for (let i = 0; i < 30; i++) place.update(16);
    assert.ok(s.player.position.y > 0, 'up in the air');
    for (let i = 0; i < 200; i++) place.update(16);
    assert.equal(s.player.position.x, to.x);
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    for (let i = 0; i < 100; i++) place.update(16);
    assert.equal(s.player.position.y, 0, 'down again');
  },
  'the slots and the floor spots are only rings floating on the ground, nothing filling the middle, and nothing is blue (S105, S114)': () => {
    const { byKind, scene } = enter(upgrade(fromLegacy({}, lists)));
    assert.equal(scene.meshes.filter(m => m.name === 'padRing').length, byKind('slot').length + byKind('spot').length);
    assert.equal(scene.meshes.filter(m => m.name === 'padMiddle').length, 0, 'the ground shows through the middle');
    assert.equal(scene.meshes.filter(m => m.name === 'padRing' && m.material.emissiveColor.r !== m.material.emissiveColor.b).length, 0, 'white, never tinted');
  },
  'solid things stop the player: the ship, the booth, the pen fence and a shut dock gate; the pen and booth have open fronts (S104)': () => {
    const gate = { open: 0 }, blockers = stationBlockers(() => gate), { pen, dock, ship, changing } = TUNING;
    assert.equal(blockers.blocked(ship.x, ship.z), true, 'the ship');
    assert.equal(blockers.blocked(changing.x, changing.z + 40), true, 'the back of the booth');
    assert.equal(blockers.blocked(changing.x, changing.z - 20), false, 'inside the booth, through its open front');
    assert.equal(blockers.blocked(pen.x - pen.width / 2, pen.z), true, 'the pen fence');
    assert.equal(blockers.blocked(pen.x + pen.width / 2, pen.z), false, 'the gap in the pen fence');
    assert.equal(blockers.blocked(pen.x, pen.z - pen.depth / 2, 60), false, 'a low fence can be flown over');
    assert.equal(blockers.blocked(dock.x, dock.z + dock.size / 2), true, 'the back of the dock fence');
    const gateway = gatewayAt();
    assert.equal(blockers.blocked(gateway.x, gateway.z), true, 'the dock gate is shut');
    gate.open = 1;
    assert.equal(blockers.blocked(gateway.x, gateway.z), false, 'and open when it has slid apart');
    assert.equal(blockers.blocked(TUNING.room.width, 0, 500), true, 'the walls are the edge of the room');
  },
  'the player cannot walk through the ship or the pen fence, and goes through the pen gap to a chicken in the pen (S104)': () => {
    const { s, save, tap, byKind } = enter();
    tap({ position: { x: TUNING.ship.x - 200, z: TUNING.ship.z } }, { x: TUNING.ship.x - 200, z: TUNING.ship.z });
    tap({ position: { x: TUNING.ship.x, z: TUNING.ship.z } }, { x: TUNING.ship.x, z: TUNING.ship.z });
    assert.ok(s.player.position.x < TUNING.ship.x - 37, 'stopped at the ship');
    assert.deepEqual(penRoute({ x: 0, z: 0 }, { x: TUNING.pen.x, z: TUNING.pen.z }).length, 2, 'two waypoints through the gap');
    assert.deepEqual(penRoute({ x: 0, z: 0 }, { x: 10, z: 10 }), [], 'none when both are outside');
    const who = save.ship.slots.find(x => x?.who)?.who;
    tap(byKind('slot').find(n => save.ship.slots[n.slot]?.who === who));
    tap(byKind('pen')[0], { x: TUNING.pen.x, z: TUNING.pen.z });
    const hen = byKind('chicken').find(n => n.who === who);
    tap(hen);
    assert.equal(save.hands.who, who, 'walked round to the gap, in, and picked the chicken up');
    tap(byKind('spot')[0]);
    assert.ok(s.player.position.x > TUNING.pen.x + TUNING.pen.width / 2 - 100, 'and out through the gap again');
  },
  'every kind in the station\'s action map has a touch signal (G26), and pressing a pad brightens its ring (S108)': () => {
    const { s, scene } = enter(), signals = stationSignals(scene);
    for (const kind of s.actions.kinds()) assert.ok(kind in signals, `a touch signal for ${kind}`);
    const slot = scene.nodes.find(n => n.kind === 'slot'), before = slot.ring.material.emissiveColor.r;
    scene.pickResult = { hit: true, pickedMesh: slot.ring, pickedPoint: slot.position };
    s.actions.handle({ type: 'press', x: 5, y: 5 });
    assert.ok(slot.ring.material.emissiveColor.r > before, 'brighter under the finger');
    s.actions.handle({ type: 'release', x: 5, y: 5 });
    for (let i = 0; i < 30; i++) s.actions.touch.update(16);
    assert.equal(slot.ring.material.emissiveColor.r, before, 'and back to resting dim');
  },
  'a lifted crate over a circle turns its ring white, and only that one; letting go puts it back (S114)': () => {
    const { s, save, scene, place, gesture, byKind } = enter(upgrade(fromLegacy({}, lists)));
    const spot = byKind('spot')[3], other = byKind('spot')[5], rest = spot.ring.material.emissiveColor.r;
    gesture('hold', byKind('slot').find(n => save.ship.slots[n.slot]));
    const floor = scene.meshes.find(m => m.name === 'floor');
    const at = (x, z) => { scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x, y: 0, z } }; };
    at(-300, -200);
    s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
    for (let i = 0; i < 20; i++) place.update(16);
    assert.equal(spot.ring.material.emissiveColor.r, rest, 'far from every circle: all at rest');
    at(spot.position.x + 10, spot.position.z);
    s.actions.handle({ type: 'holdMove', x: 6, y: 6 });
    for (let i = 0; i < 600; i++) place.update(16);
    assert.equal(spot.ring.material.emissiveColor.r, 1, 'over a circle: its ring is bright white');
    assert.equal(other.ring.material.emissiveColor.r, rest, 'the others stay at rest');
    s.actions.handle({ type: 'holdEnd', x: 6, y: 6 });
    place.update(16);
    assert.equal(byKind('spot')[3].ring.material.emissiveColor.r, rest, 'back to resting once it is put down');
  },
  'a floor crate opens and closes with one tap and repacks on a station or ship circle': () => {
    const { s, save, scene, tap, gesture, moveTo, byKind } = enter();
    const source = byKind('slot').find(n => save.ship.slots[n.slot]?.item === 'rock');
    const ground = scene.meshes.find(n => n.name === 'floor');
    const shownRocks = () => byKind('crate-item').filter(n => n.occupied).length;
    const inspection = () => scene.nodes.find(n => n.name === 'crate-inspection');
    const release = (x, z) => {
      scene.pickResult = { hit: true, pickedMesh: ground, pickedPoint: { x, y: 0, z } };
      s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    };
    gesture('hold', source);
    assert.equal(inspection().enabled, false, 'lifting a closed crate leaves the circles hidden');
    const square = s.layout.jeepSpot();
    moveTo(byKind('held')[0], square.x, square.z);
    release(square.x, square.z);
    assert.equal(s.force.active, true, 'the jeep square cannot be used for unpacking');
    assert.deepEqual(save.hands, { item: 'rock', count: 4 });

    moveTo(byKind('held')[0], 330, -245);
    release(330, -245);
    const crate = byKind('crate').find(n => n.loose === 0);
    assert.ok(crate);
    assert.deepEqual(home.looseOf(s.station)[0], { item: 'rock', count: 4, x: 330, z: -245 });
    tap(crate);
    assert.equal(inspection().enabled, true);
    assert.equal(shownRocks(), 4);
    gesture('tap', crate);
    assert.equal(inspection().enabled, false);
    gesture('hold', crate);
    gesture('tap', byKind('spot')[0]);
    assert.equal(inspection().enabled, false);
    assert.deepEqual(s.station.floor.slots[0], { item: 'rock', count: 4 });

    gesture('hold', byKind('crate').find(n => n.spot === 0));
    const other = byKind('slot').find(n => n.slot !== source.slot && save.ship.slots[n.slot] === null);
    gesture('tap', other);
    assert.deepEqual(save.ship.slots[other.slot], { item: 'rock', count: 4 });
    assert.equal(save.ship.slots[source.slot], null);
    assert.equal(inspection().enabled, false);
  },
  'double-click and Force move one exposed item at a time without losing the contents': () => {
    const save = newSave(), here = home.homeOf(save);
    const box = { item: 'rock', count: 3, x: 275, z: -330 };
    home.looseOf(here).push(box);
    const { s, place, gesture, doubleTap, byKind, ui } = enter(save);
    gesture('tap', byKind('crate').find(n => n.loose === 0));
    const items = () => byKind('crate-item').filter(n => n.occupied);
    assert.equal(items().length, 3);
    gesture('tap', items()[0]);
    assert.equal(save.hands, null, 'one click leaves the item in place');
    doubleTap(items()[0]);
    assert.deepEqual(save.hands, { item: 'rock', count: 1, single: true });
    assert.equal(box.count, 2);
    assert.equal(byKind('held')[0].name, 'cargo-item');
    gesture('tap', byKind('spot')[0]);
    for (let i = 0; i < 400; i++) place.update(16);
    assert.equal(save.hands, null);
    gesture('hold', items()[0]);
    assert.ok(s.force.active);
    assert.equal(box.count, 1);
    assert.equal(ui.children.some(c => c.className.split(' ').includes('delete')), false);
    gesture('tap', byKind('held')[0]);
    assert.equal(box.count, 2, 'cancelling returns the exact unit to the box');
    gesture('hold', items()[0]);
    gesture('tap', byKind('spot')[1]);
    assert.equal(s.force.active, false);
    assert.equal(box.count, 1);
    assert.equal(here.floor.slots[1]?.count, 1, 'Force moved one unit');
    gesture('hold', items()[0]);
    assert.equal(home.looseOf(here).length, 0);
    gesture('tap', byKind('held')[0]);
    assert.equal(home.looseOf(here)[0], box, 'cancelling the final unit restores its box');
    assert.equal(box.count, 1);
  },
  'an individual egg or rock taken from a box stays visible on its own ship slot': () => {
    for (const item of ['egg', 'rock']) {
      const save = newSave(), here = home.homeOf(save);
      home.looseOf(here).push({ item, count: 2, x: 275, z: -330 });
      const { s, scene, gesture, byKind } = enter(save);
      gesture('tap', byKind('crate').find(n => n.loose === 0));
      gesture('hold', byKind('crate-item').find(n => n.occupied));
      const vacancy = byKind('slot').find(n => save.ship.slots[n.slot] === null);
      gesture('tap', vacancy);
      const slot = save.ship.slots[vacancy.slot];
      assert.deepEqual(slot, { item, count: 1, single: true });
      assert.equal(s.force.active, false);
      const pad = byKind('slot').find(n => n.slot === vacancy.slot);
      assert.ok(scene.meshes.some(n => n.name === `unpacked-${item}` && n.parent === pad.item));
      const reopened = enter(structuredClone(save));
      const savedPad = reopened.byKind('slot').find(n => n.slot === vacancy.slot);
      assert.ok(reopened.scene.meshes.some(n => n.name === `unpacked-${item}` && n.parent === savedPad.item));
    }
  },
  'a whole crate cannot occupy an empty circle inside another crate': () => {
    const save = newSave(), here = home.homeOf(save);
    const box = { item: 'rock', count: 3, x: 275, z: -330 };
    home.looseOf(here).push(box);
    const { s, gesture, moveTo, byKind } = enter(save);
    gesture('tap', byKind('crate').find(n => n.loose === 0));
    const pad = byKind('crate-item').find(n => !n.occupied);
    const slot = byKind('slot').find(n => save.ship.slots[n.slot]?.item === 'rock');
    gesture('hold', slot);
    moveTo(byKind('held')[0], pad.position.x, pad.position.z);
    assert.equal(s.inspection.canPut(pad), false);
    gesture('tap', pad);
    assert.equal(s.force.active, true);
    assert.deepEqual(save.hands, { item: 'rock', count: 4 });
    assert.deepEqual(home.looseOf(here), [box]);
    assert.equal(box.count, 3);
    assert.equal(pad.occupied, false);
  },
  'crate circles use grey and white pad feedback and accept a Force drop into a vacancy': () => {
    const save = newSave(), here = home.homeOf(save);
    const box = { item: 'rock', count: 4, x: 275, z: -330 };
    const rock = { item: 'rock', count: 1, single: true, x: 115, z: -385 };
    home.looseOf(here).push(box, rock);
    const { s, place, scene, gesture, moveTo, byKind } = enter(save);
    gesture('tap', byKind('crate').find(n => n.loose === 0));
    const pads = byKind('crate-item');
    const empty = pads.find(p => !p.occupied), filled = pads.find(p => p.occupied);
    const gray = byKind('spot')[0].ring.material.emissiveColor;
    const color = node => node.ring.material.emissiveColor;
    assert.equal(pads.length, 5);
    assert.deepEqual(color(empty), gray);
    assert.deepEqual(color(filled), gray);
    const press = type => {
      scene.pickResult = { hit: true, pickedMesh: empty.ring, pickedPoint: empty.position };
      s.actions.handle({ type, x: 5, y: 5 });
    };
    press('press');
    assert.equal(color(empty).r, 1);
    press('release');
    for (let i = 0; i < 30; i++) place.update(16);
    assert.deepEqual(color(empty), gray);
    gesture('hold', byKind('loose-item')[0]);
    const lifted = byKind('held')[0];
    moveTo(lifted, filled.position.x, filled.position.z);
    assert.deepEqual(color(filled), gray, 'the Force does not mark an occupied circle as a drop target');
    moveTo(lifted, empty.position.x, empty.position.z);
    assert.equal(color(empty).r, 1);
    press('holdEnd');
    place.update(16);
    assert.equal(s.force.active, false);
    assert.equal(save.hands, null);
    assert.deepEqual(home.looseOf(here), [box]);
    assert.equal(box.count, 5);
    assert.equal(empty.occupied, true);
    assert.deepEqual(color(empty), gray);
  },
  'crate circles reserve floor space and the box shakes when its rings cannot all fit': () => {
    const { s, gesture, byKind } = enter();
    // Babylon's vectors expose x and z as getters rather than own fields.
    for (const pad of s.rooms.floor) {
      const at = pad.position;
      pad.position = Object.create({ get x() { return at.x; }, get z() { return at.z; } });
    }
    s.station.floor.slots[2] = { item: 'rock', count: 4 };
    s.cargo.refresh();
    const crate = byKind('crate').find(n => n.spot === 2);
    assert.equal(s.inspection.toggle(crate), true);
    const pads = byKind('crate-item');
    assert.equal(pads.length, 5);
    const fixed = [...byKind('spot'), ...byKind('slot')];
    const gap = (a, b) => Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
    const clearance = (TUNING.inspection.pad + TUNING.spots.pad) / 2 + 4;
    assert.ok(pads.every(pad => fixed.every(slot => gap(pad, slot) >= clearance)));
    assert.ok(s.feel.shaking(crate), 'opening uses the box’s brief shake');
    gesture('tap', crate);
    s.blockers.add({ contains: () => true, h: 100 });
    assert.equal(s.inspection.toggle(crate), false);
    assert.ok(s.feel.shaking(crate));
    assert.equal(s.inspection.nodes().length, 0);
  },
  'ship slots are tight storage and a crate can be opened only after taking it out': () => {
    const { s, save, scene, gesture, moveTo, byKind } = enter();
    const slot = byKind('slot').find(n => save.ship.slots[n.slot]?.item === 'rock');
    gesture('tap', slot);
    assert.equal(s.inspection.nodes().length, 0);
    assert.ok(!scene.nodes.some(n => n.name === 'open-crate' && n.parent === slot.item));
    gesture('hold', slot);
    assert.ok(s.force.active);
    const crate = byKind('held')[0];
    moveTo(crate, 275, -330);
    assert.ok(scene.nodes.some(n => n.name === 'open-crate' && n.parent === crate && n.enabled));
    gesture('tap', slot);
    assert.equal(s.force.active, false);
    assert.equal(s.inspection.nodes().length, 0);
    assert.equal(save.ship.slots[slot.slot]?.count, 4);
  },
  'moving a box previews five rings in red where they cannot fit and refuses that placement': () => {
    const { s, save, scene, place, gesture, moveTo, byKind } = enter();
    const source = byKind('slot').find(n => save.ship.slots[n.slot]?.item === 'rock');
    gesture('hold', source);
    const crate = byKind('held')[0], at = { x: 275, z: -330 };
    moveTo(crate, at.x, at.z);
    const preview = scene.nodes.filter(n => n.name === 'crate-placement-circle');
    assert.equal(preview.length, 5);
    assert.ok(preview.every(n => n.ring.material.emissiveColor.g === 1), 'the clear layout is white');
    const mixed = { x: 260, z: -336 };
    for (const [dx, dz] of [[-52, 0], [52, 0], [0, -52], [0, 52]]) s.blockers.add({ x: mixed.x + dx, z: mixed.z + dz, r: 4, h: 100 });
    moveTo(crate, mixed.x, mixed.z);
    assert.ok(preview.some(n => n.ring.material.emissiveColor.g < 0.5), 'only blocked rings turn red');
    assert.ok(preview.some(n => n.ring.material.emissiveColor.g === 1), 'the clear rings stay white');
    assert.ok(scene.nodes.some(n => n.name === 'closed-crate' && n.parent === crate && n.enabled));
    const bad = { x: -90, z: -405 };
    s.blockers.add({ h: 100, contains: (x, z) => {
      const d = Math.hypot(x - bad.x, z - bad.z);
      return d > 26 && d < 210;
    } });
    moveTo(crate, bad.x, bad.z);
    assert.ok(preview.every(n => n.ring.material.emissiveColor.g < 0.5), 'the crate fits but its rings are blocked');
    const floor = scene.meshes.find(m => m.name === 'floor');
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: bad };
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    place.update(16);
    assert.equal(s.force.active, true);
    assert.equal(home.looseOf(s.station).length, 0);
    assert.ok(s.feel.shaking(crate));
  },
  'the player stops in front of a spot to put a crate down, never inside it, and cannot walk into a crate on a spot (S110)': () => {
    const { s, save, tap, doubleTap, byKind } = enter(upgrade(fromLegacy({}, lists)));
    doubleTap(byKind('slot').find(n => save.ship.slots[n.slot]));
    const spot = byKind('spot')[0];
    tap(spot);
    assert.ok(home.homeOf(save).floor.slots[0], 'the crate went on the spot');
    const stand = standBy(spot.position, TUNING.spots.stand);
    assert.ok(Math.hypot(s.player.position.x - stand.x, s.player.position.z - stand.z) < 10, 'he stands in front of it');
    assert.ok(Math.hypot(s.player.position.x - spot.position.x, s.player.position.z - spot.position.z) > TUNING.spots.crateR, 'not inside the crate');
    const blockers = stationBlockers(() => null, () => home.homeOf(save).floor.slots);
    assert.equal(blockers.blocked(spot.position.x, spot.position.z), true, 'a crate on a spot is solid');
    assert.equal(blockers.blocked(spot.position.x, spot.position.z, 90), false, 'but he can jet over it');
    assert.equal(blockers.blocked(byKind('spot')[1].position.x, byKind('spot')[1].position.z), false, 'an empty spot is not solid');
    doubleTap(spot);
    assert.ok(save.hands, 'double-tapping the crate picks it up again');
    assert.ok(Math.hypot(s.player.position.x - stand.x, s.player.position.z - stand.z) < 10, 'from in front of it');
  },
  'the back and side walls stand tall, the front is a low lip, and a pinch pulls the camera back (S113)': () => {
    const { s, place } = enter();
    s.actions.handle({ type: 'pinch', scale: 0.2, x: 1, y: 1 });
    assert.equal(place.camera.distance, TUNING.camera.farthest, 'zoomed out to see the whole room');
    for (let i = 0; i < 200; i++) place.update(16);
    assert.ok(Math.abs(place.camera.camera.radius - TUNING.camera.farthest) < 5);
    s.actions.handle({ type: 'pinch', scale: 4, x: 1, y: 1 });
    assert.equal(place.camera.distance, TUNING.camera.distance, 'and back in');
    assert.ok(TUNING.room.tall > TUNING.room.wall * 3, 'the back and side walls are much taller than the front lip');
  },
  'the layout: every building stands clear of the others and inside the room, turns are quarter-turns, and what was moved is what is read (S122)': () => {
    const L = createLayout({}), moved = createLayout({ layout: { pen: { x: 100, z: 100, turn: Math.PI / 2 } } });
    for (const id of IDS) assert.equal(L.fits(id, L.get(id)), true, `${id} fits where it stands by default`);
    assert.deepEqual(moved.get('pen'), { x: 100, z: 100, turn: Math.PI / 2 }, 'a moved building is read from the saved layout');
    assert.deepEqual(moved.get('dock'), L.get('dock'), 'and the others stay where tuning puts them');
    const a = L.box('pen', { x: 0, z: 0, turn: 0 }), b = L.box('pen', { x: 0, z: 0, turn: Math.PI / 2 });
    assert.deepEqual([a.w, a.d], [b.d, b.w], 'a quarter-turn swaps its footprint');
    const front = moved.local('pen', [10, 0]), spot = L.local('ship', [0, 0]);
    assert.ok(Math.abs(front.x - 100) < 1e-9 && Math.abs(front.z - 90) < 1e-9, 'a spot in its own frame is turned with it');
    assert.deepEqual([spot.x, spot.z], [L.get('ship').x, L.get('ship').z]);
    assert.equal(L.fits('pen', { x: 0, z: 0, turn: 0 }), false, 'not on top of the floor spots');
    assert.equal(L.fits('pen', { x: 700, z: 0, turn: 0 }), false, 'not out through the wall');
    const d = L.get('dock');
    assert.equal(L.fits('pen', { x: d.x, z: d.z, turn: 0 }), false, 'not on top of another building');
    assert.equal(L.quarter(0), Math.PI / 2);
    assert.equal(L.quarter(Math.PI * 1.5), 0, 'four quarter-turns make a full turn');
  },
  'long press the pen: rotate emblem and no delete; set it down on clear floor: saved, the fence and chickens follow (S122)': () => {
    const { s, save, scene, place, gesture, moveTo, emblem, ui } = enter();
    const floor = scene.meshes.find(m => m.name === 'floor'), before = s.layout.get('pen');
    const emblems = () => ui.children.filter(c => c.className.includes('choice'));
    gesture('hold', s.rooms.pen);
    assert.equal(s.force.active, true, 'the pen is lifted');
    assert.deepEqual(emblems().map(c => c.className.split(' ').pop()), ['rotate', 'confirm'], 'a building can be turned and set down, never deleted');
    fire(emblems()[0], 'click');
    assert.ok(Math.abs(s.rooms.pen.rotation.y - (before.turn + Math.PI / 2)) < 1e-9, 'the rotate emblem turns it a quarter-turn');
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    for (let k = 0; k < 60; k++) place.update(16);
    moveTo(s.rooms.pen, 0, 0);
    fire(emblem('confirm'), 'click');
    assert.equal(s.force.active, true, 'it does not fit on the floor spots: the check mark does not set it down');
    s.force.power = 1; // (a fresh Force bar: the frames so far add up to nearly a building's 10 s, S249)
    moveTo(s.rooms.pen, -500, 160);
    fire(emblem('confirm'), 'click');
    assert.equal(s.force.active, false, 'the check mark sets it down on clear floor');
    assert.deepEqual(home.layoutOf(home.homeOf(save)).pen, { x: -500, z: 160, turn: Math.PI / 2 }, 'saved with the station');
    assert.deepEqual([s.rooms.pen.position.x, s.rooms.pen.position.z], [-500, 160]);
    assert.equal(s.blockers.blocked(-630, 160), false, 'the old fence is gone');
    assert.equal(s.blockers.blocked(-500, 350), true, 'the fence stands where the pen does now, turned');
    const inside = spotInPen(() => 0.5, s.layout);
    assert.ok(Math.hypot(inside.x + 500, inside.z - 160) < 1, 'the chickens walk about the pen where it is now');
    assert.equal(emblems().length, 0, 'and the emblem is gone');
  },
  'long press the ship: it lifts like a crate, its row of slots follows where it is set down, and the ship cannot be deleted (S122)': () => {
    const { s, scene, place, gesture, moveTo, emblem, ui, byKind } = enter();
    const slotZ = () => byKind('slot')[0].position.z;
    const rowBefore = slotZ();
    gesture('hold', s.ship);
    assert.equal(s.force.active, true, 'the ship is lifted');
    const emblems = ui.children.filter(c => c.className.includes('choice')).map(c => c.className.split(' ').pop());
    assert.deepEqual(emblems, ['rotate', 'confirm'], 'rotate and the check mark, never delete');
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    moveTo(s.ship, 520, 90);
    fire(emblem('confirm'), 'click');
    for (let k = 0; k < 20; k++) place.update(16);
    assert.equal(s.force.active, false);
    assert.deepEqual([s.ship.position.x, s.ship.position.z], [520, 90]);
    assert.equal(s.ship.position.y, TUNING.ship.y, 'and it hovers where it did');
    assert.ok(Math.abs(slotZ() - (rowBefore - 130)) < 1e-6, 'the row of slots moved with it');
    assert.equal(s.blockers.blocked(520, 90), true, 'and it is solid where it is now');
    assert.equal(s.blockers.blocked(585, 150), false, 'the old pod position is clear');
    assert.ok(gatewayAt(s.layout).x !== undefined, 'the dock gate still finds its gateway');
  },
  'leaving the station leaves nothing behind': () => {
    const { scene, place } = enter();
    place.exit();
    scene.dispose();
    assert.equal(scene.nodes.length, 0);
  },
});
