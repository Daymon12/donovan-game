// Tests R5's kit with a fake Babylon: every model is built and disposed with nothing left behind (kit/paint.js,
// kit/hen.js, kit/person.js, kit/crate.js, kit/ship/parts.js, kit/ship/model.js, kit/ship/part-models.js, kit/ship/bay.js, kit/ship/hangar.js,
// kit/grid.js, kit/jeep.js), every kind
// of ship part has a model, the controls turn the same pointer moves into the same gestures from a finger and a mouse
// (kit/controls/gestures.js, guardrail G25), the action map finds the thing under the finger or falls back to the
// ground (kit/controls/actions.js), solid things that stop a walker (kit/collide.js), the round pads (kit/pad.js), the
// jetpack's one way in (tap, then hold the floor: fly there, S97), and walking, the jetpack and the follow camera move
// (kit/walker.js, kit/camera.js).
import fixture from './helpers/fixture.cjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';
import { install as installDom, fire } from './helpers/fake-dom.mjs';

const { run, assert } = fixture;
const live = installBabylon();
installDom();
const { makeHen } = await import('../src/kit/hen.js');
const { makePerson } = await import('../src/kit/person.js');
const { makeCrate } = await import('../src/kit/crate.js');
const { PARTS, starterShip, usable, hullSquares, bounds } = await import('../src/kit/ship/parts.js');
const { buildShip } = await import('../src/kit/ship/model.js');
const { buildHangarShip } = await import('../src/kit/ship/hangar.js');
const { makeJeep, createDrive, TUNING: JEEP } = await import('../src/kit/jeep.js');
const { createBlockers } = await import('../src/kit/collide.js');
const { createGrid } = await import('../src/kit/grid.js');
const { makePad } = await import('../src/kit/pad.js');
const { createGestures, attachGestures } = await import('../src/kit/controls/gestures.js');
const { createActions, addJetpack } = await import('../src/kit/controls/actions.js');
const { addTouch, lightPad, lightModel, REST } = await import('../src/kit/controls/touch.js');
const { createForce, addForce } = await import('../src/kit/controls/force.js');
const { createChoices, ICONS } = await import('../src/kit/controls/choices.js');
const { createWalker, touches, TUNING: WALK } = await import('../src/kit/walker.js');
const { makeFollowCamera } = await import('../src/kit/camera.js');
const { glow } = await import('../src/kit/paint.js');

const scene = new BABYLON.Scene({});
// Builds a model, disposes it, and checks no mesh or plain material stayed behind.
const roundTrip = build => {
  const meshes = live.meshes, mats = live.materials - scene.materials.filter(m => m.isGlow).length;
  const model = build();
  assert.ok(live.meshes > meshes, 'it made meshes');
  model.dispose();
  assert.equal(live.meshes, meshes, 'its meshes are gone');
  assert.equal(live.materials - scene.materials.filter(m => m.isGlow).length, mats, 'its own materials are gone');
  return model;
};
// Every part on one ship, each in its own column of a tall grid, so every kind's model is built.
const everyPart = () => [{ id: 'core', col: 0, row: 0 }, ...Object.keys(PARTS).filter(id => id !== 'core').map((id, i) => ({ id, col: 2 + i * 2, row: 2 }))];

run({
  'models: a hen, the player, a crate and the starter ship are built and leave nothing behind': () => {
    assert.equal(roundTrip(() => makeHen(scene, { color: 2 })).kind, 'chicken');
    const person = roundTrip(() => makePerson(scene, { jacket: '#ff7a45' }));
    assert.equal(person.kind, 'person');
    assert.equal(person.legs.length, 2);
    assert.equal(roundTrip(() => makeCrate(scene, { item: { id: 'rock' }, count: 5 })).item, 'rock');
    assert.equal(roundTrip(() => buildShip(scene, starterShip())).kind, 'ship');
  },
  'ship: every kind of part has a model, and a ship only counts as usable with a cockpit and known parts': () => {
    const ship = roundTrip(() => buildShip(scene, everyPart(), { cell: 20 }));
    assert.equal(ship.parts.length, Object.keys(PARTS).length);
    assert.equal(usable(starterShip()), true);
    assert.equal(usable([{ id: 'hull1', col: 0, row: 0 }]), false);
    assert.equal(usable([{ id: 'core', col: 0, row: 0 }, { id: 'warpdrive', col: 1, row: 0 }]), false);
  },
  'ship: hull squares give the room for slots, and bounds measure the ship': () => {
    assert.equal(hullSquares(starterShip()), 1);
    assert.equal(hullSquares([{ id: 'core', col: 3, row: 3 }, { id: 'hull4', col: 1, row: 1 }, { id: 'tank', col: 4, row: 3 }]), 6);
    assert.deepEqual(bounds(starterShip()).w, 3);
  },
  'gestures: tap, double tap, hold and drag': () => {
    const seen = [], g = createGestures(e => seen.push(e.type));
    g.down(10, 10, 0); g.up(11, 10, 100);
    g.down(12, 10, 200); g.up(12, 10, 300);
    g.down(50, 50, 1000); g.tick(1500); g.up(50, 50, 1700);
    g.down(80, 80, 2000); g.move(120, 80, 2050); g.move(160, 80, 2100); g.up(160, 80, 2150);
    g.down(5, 5, 3000); g.up(5, 5, 3400);
    assert.deepEqual(seen, ['tap', 'doubleTap', 'hold', 'holdEnd', 'dragStart', 'drag', 'drag', 'dragEnd']);
  },
  'the same gesture from touch and from a mouse runs the same action': () => {
    const sequence = pointerType => {
      const listeners = {}, seen = [];
      const canvas = { clientWidth: 100, clientHeight: 100, getBoundingClientRect: () => ({ left: 0, top: 0, width: 50, height: 50 }),
        addEventListener: (t, fn) => { listeners[t] = fn; }, removeEventListener: t => { delete listeners[t]; } };
      let t = 0;
      const stop = attachGestures(canvas, e => seen.push(`${e.type}@${e.x},${e.y}`), { now: () => t });
      const send = (type, x, y) => listeners[type]({ pointerId: 1, pointerType, clientX: x, clientY: y });
      send('pointerdown', 10, 20); t = 80; send('pointerup', 10, 20);
      stop();
      assert.deepEqual(Object.keys(listeners), []);
      return seen;
    };
    assert.deepEqual(sequence('touch'), ['press@20,40', 'tap@20,40', 'release@20,40'], 'a press, the tap, then the release');
    assert.deepEqual(sequence('mouse'), sequence('touch'));
  },
  'gestures: a press right after a click, held, says again: the click then click-and-hold (S123)': () => {
    const seen = [], g = createGestures(e => seen.push(`${e.type}${e.again ? ':again' : ''}`));
    g.down(10, 10, 0); g.up(10, 10, 90); // (a click)
    g.down(12, 11, 200); g.tick(700);
    assert.deepEqual(seen, ['tap', 'hold:again'], 'the second click, held down');
    g.up(12, 11, 900);
    seen.length = 0;
    g.down(10, 10, 5000); g.tick(5600);
    assert.deepEqual(seen, ['hold'], 'a plain press and hold is not again');
    g.up(10, 10, 5800);
    seen.length = 0;
    g.down(10, 10, 8000); g.up(10, 10, 8080);
    g.down(300, 300, 8200); g.tick(8800); // (the second click, somewhere else)
    assert.deepEqual(seen.slice(-1), ['hold:again'], 'the second click can be anywhere: a fast press elsewhere is again too');
    g.up(300, 300, 8900);
    seen.length = 0;
    g.down(10, 10, 12000); g.up(10, 10, 12080);
    g.down(10, 10, 12150); g.up(10, 10, 12230); // (a double click)
    g.down(10, 10, 12350); g.tick(12900);
    assert.deepEqual(seen, ['tap', 'doubleTap', 'hold:again'], 'a hold right after a double click is again too');
    g.up(10, 10, 13000);
    seen.length = 0;
    g.down(10, 10, 20000); g.up(10, 10, 20080);
    g.down(10, 10, 20600); g.tick(21200);
    assert.deepEqual(seen.slice(-1), ['hold'], 'too long after the click: not again');
  },
  'actions: a gesture goes to the kind of thing under the finger, else to the ground': () => {
    const ship = new BABYLON.TransformNode('ship', scene), hull = new BABYLON.TransformNode('hull', scene);
    ship.kind = 'ship';
    hull.parent = ship;
    let under = { node: hull, point: { x: 1, z: 2 } };
    const actions = createActions(() => under), seen = [];
    actions.on('ship', { tap: t => seen.push(`ship:${t.node.name}`) });
    actions.on('ground', { tap: t => seen.push(`ground:${t.point.x}`), hold: () => seen.push('ground-hold') });
    assert.equal(actions.handle({ type: 'tap' }), 'ship');
    assert.equal(actions.handle({ type: 'hold' }), 'ground');
    under = null;
    assert.equal(actions.handle({ type: 'tap' }), null);
    assert.deepEqual(seen, ['ship:ship', 'ground-hold']);
  },
  'the jetpack: hold the floor to fly to that spot, let go anywhere to come down, and never while you cannot fly (S101)': () => {
    const person = makePerson(scene), w = createWalker(person);
    let under = { node: null, point: { x: 200, z: 0 } }, canFly = true;
    const actions = addJetpack(createActions(() => under), w, { canFly: () => canFly });
    w.goTo({ x: 50, z: 0 }); // (he is already going: this is the press and hold that lights the jetpack, S121)
    assert.equal(actions.handle({ type: 'hold' }), 'ground');
    for (let i = 0; i < 20; i++) w.update(16);
    assert.ok(w.jetting && person.position.y > 0 && person.position.x > 0, 'lifting off toward the held spot');
    under = null;
    assert.equal(actions.handle({ type: 'holdEnd' }), 'jetpack', 'letting go off the floor still lands');
    assert.equal(w.jetting, false);
    canFly = false;
    under = { node: null, point: { x: 0, z: 0 } };
    w.goTo({ x: 300, z: 0 });
    actions.handle({ type: 'hold' });
    assert.equal(w.jetting, false, 'never while he cannot fly, even when he is moving');
    person.dispose();
  },
  'the jetpack from a standstill: a press and hold that is again (click then click and hold) lights it; a plain one only walks (S123)': () => {
    const person = makePerson(scene), w = createWalker(person);
    const under = { node: null, point: { x: 300, z: 0 } };
    const actions = addJetpack(createActions(() => under), w);
    actions.handle({ type: 'hold' });
    for (let i = 0; i < 20; i++) w.update(16);
    assert.equal(w.jetting, false, 'standing still, a plain hold does not light it');
    actions.handle({ type: 'holdEnd' });
    for (let i = 0; i < 300; i++) w.update(16);
    person.position.set(0, 0, 0);
    w.stop();
    actions.handle({ type: 'hold', again: true });
    for (let i = 0; i < 20; i++) w.update(16);
    assert.ok(w.jetting && person.position.y > 0, 'click then click and hold lights it from standing still');
    actions.handle({ type: 'holdEnd' });
    for (let i = 0; i < 300; i++) w.update(16);
    w.stop();
    actions.handle({ type: 'dragStart', again: true });
    assert.equal(w.jetting, true, 'and a slide right after a click does too');
    person.dispose();
  },
  'the held finger steers the jetpack: slide it and the player jets toward it (S99)': () => {
    const person = makePerson(scene), w = createWalker(person), seen = [];
    const g = createGestures(e => seen.push(e.type));
    g.down(0, 0, 0);
    g.tick(500);
    g.move(40, 0, 520);
    g.up(40, 0, 600);
    assert.deepEqual(seen, ['hold', 'holdMove', 'holdEnd']);
    let under = { node: null, point: { x: 200, z: 0 } };
    const actions = addJetpack(createActions(() => under), w);
    actions.handle({ type: 'hold' });
    under = { node: null, point: { x: 0, z: 200 } };
    actions.handle({ type: 'holdMove' });
    for (let i = 0; i < 100; i++) w.update(16);
    assert.ok(person.position.z > 100 && Math.abs(person.position.x) < 1, 'went where the finger slid');
    person.dispose();
  },
  'in the air the legs dangle and keep kicking, even hovering in one spot; on the ground they stand still (S100)': () => {
    const person = makePerson(scene), w = createWalker(person);
    w.jetpack(true);
    for (let i = 0; i < 60; i++) w.update(16);
    assert.ok(person.position.y > 0 && !w.walking, 'hovering');
    const legs = [];
    for (let i = 0; i < 30; i++) { w.update(16); legs.push(person.legs[0].rotation.x); }
    assert.ok(Math.max(...legs) - Math.min(...legs) > 0.2, 'the legs keep kicking while hovering');
    assert.ok(legs.every(a => a > -0.1), 'and hang forward, not running');
    w.jetpack(false);
    for (let i = 0; i < 100; i++) w.update(16);
    assert.equal(person.legs[0].rotation.x, 0, 'standing on the ground');
    person.dispose();
  },
  'the jetpack follows the finger from a hold or a slide, and letting go runs on to where it was (S101)': () => {
    const person = makePerson(scene), w = createWalker(person);
    let under = { node: null, point: { x: 300, z: 0 } };
    const actions = addJetpack(createActions(() => under), w);
    w.goTo({ x: 300, z: 0 }); // (walking somewhere after a tap)
    under = { node: null, point: { x: -300, z: 0 } };
    actions.handle({ type: 'dragStart' }); // (a finger that moved before the hold still flies)
    for (let i = 0; i < 10; i++) w.update(16);
    assert.ok(w.jetting && person.position.x < 0, 'flying after the finger, not to the old spot');
    under = { node: null, point: { x: -100, z: 150 } };
    actions.handle({ type: 'drag' });
    actions.handle({ type: 'dragEnd' });
    for (let i = 0; i < 200; i++) w.update(16);
    assert.equal(person.position.y, 0, 'landed');
    assert.deepEqual([person.position.x, person.position.z], [-100, 150], 'and ran on to where the finger was');
    person.dispose();
  },
  'the jetpack cuts out at its top height above the take-off spot and lights again only after landing (S102)': () => {
    const person = makePerson(scene), w = createWalker(person);
    w.jetpack(true);
    let frames = 0, top = 0;
    while (w.jetting && frames++ < 400) { w.update(16); top = Math.max(top, person.position.y); }
    assert.ok(frames < 400, 'it cut out by itself, with the finger still down');
    assert.equal(top, WALK.jetHeight, 'right at the top height');
    assert.equal(WALK.jetHeight, 180, 'twice as high as it was (S124)');
    w.jetpack(false);
    w.update(16);
    w.jetpack(true);
    assert.equal(w.jetting, false, 'no lighting it again in the air');
    for (let i = 0; i < 100; i++) w.update(16);
    assert.equal(person.position.y, 0, 'landed');
    assert.equal(person.flame.enabled, false, 'the flame went out for good');
    w.jetpack(true);
    assert.equal(w.jetting, true, 'lights again from the ground');
    w.update(16);
    w.jetpack(false);
    w.update(16);
    w.jetpack(true); // (let go and pressed again low down: still the same top)
    for (let i = 0; i < 400 && w.jetting; i++) w.update(16);
    assert.ok(person.position.y <= WALK.jetHeight);
    person.dispose();
  },
  'floors above the ground: he walks up a ramp, lands on a pad, cannot step onto a high one, and walks beneath a deck (S125)': () => {
    const b = createBlockers();
    b.surface({ x: 0, z: 0, w: 100, d: 100, top: 36 });
    b.surface({ x: 200, z: 0, w: 200, d: 100, top: x => (x - 100) * 0.3 });
    b.surface({ x: 0, z: 300, w: 400, d: 100, top: 260, under: true });
    assert.equal(b.floorAt(0, 0, 0), 0, 'too high to step onto from the ground');
    assert.equal(b.blocked(0, 0, 0), true, 'so a pad is a wall from the ground');
    assert.equal(b.floorAt(0, 0, 30), 36, 'but not for one already up there');
    assert.equal(b.blocked(0, 0, 36), false);
    assert.equal(b.blocked(0, 300, 0), false, 'a deck is walked beneath');
    assert.equal(b.floorAt(0, 300, 260), 260, 'and stood on from above it');
    b.add({ x: 0, z: 300, w: 20, d: 20, h: 300, y0: 250 });
    assert.equal(b.blocked(0, 300, 0), false, 'a railing only stops what is up at the deck');
    assert.equal(b.blocked(0, 300, 260), true);
    const person = makePerson(scene), w = createWalker(person, { blockers: b });
    person.position.set(110, 0, 0);
    w.goTo({ x: 280, z: 0 });
    for (let i = 0; i < 200; i++) w.update(16);
    assert.ok(Math.abs(person.position.y - (280 - 100) * 0.3) < 1e-6, 'he walked up the ramp, his feet on it');
    person.dispose();
  },
  'the emblems float by the thing the force holds, not the player (S117)': () => {
    const ui = document.createElement('div'), player = makePerson(scene), held = makeCrate(scene, {});
    const choices = createChoices({ ui, scene, canvas: { clientWidth: 100, clientHeight: 100 }, target: player });
    let shownBy = null;
    const spy = { show: (list, node) => { shownBy = node; choices.show(list, node); }, hide: () => choices.hide(), update: () => choices.update() };
    const walker = createWalker(player);
    const force = createForce({ player, walker, find: () => null, pickFloor: () => ({ x: 0, z: 0 }), choices: spy,
      rules: { lift: () => ({ node: held, from: { x: 5, z: 5 } }), put: () => true, discard: () => true, refuse: () => {}, done: () => {},
        canDiscard: () => true } });
    force.begin({ node: held });
    assert.equal(shownBy, held, 'beside what is held');
    choices.hide();
    held.dispose();
    player.dispose();
  },
  'an emblem presses the moment the finger lands, and the click after it is the same press, so a moving emblem is never missed (S117)': () => {
    const ui = document.createElement('div'), player = makePerson(scene);
    const choices = createChoices({ ui, scene, canvas: { clientWidth: 100, clientHeight: 100 }, target: player });
    let pressed = 0;
    choices.show([{ id: 'rotate', press: () => { pressed++; } }]);
    fire(ui.children[0], 'pointerdown');
    assert.equal(pressed, 1, 'it counts on the finger going down');
    fire(ui.children[0], 'click');
    assert.equal(pressed, 1, 'and the click that follows is not a second press');
    choices.hide();
    player.dispose();
  },
  'the placement grid: white lines round the squares, red on the edges of a bad square, one line per edge, gone when hidden (S130)': () => {
    const grid = createGrid(scene), lines = () => scene.meshes.filter(m => m.name === 'grid' && m.enabled !== false);
    const color = m => m.material.emissiveColor.hex;
    grid.show([{ x: 25, z: 25, w: 50, d: 50, bad: false }, { x: 75, z: 25, w: 50, d: 50, bad: true }]);
    assert.equal(lines().length, 7, 'two squares share one edge: 4 + 4 - 1');
    assert.equal(lines().filter(m => color(m) === '#ff3b3b').length, 4, 'the bad square has red edges (the shared one too)');
    assert.equal(lines().filter(m => color(m) === '#ffffff').length, 3, 'and the good square keeps white on its other three');
    assert.ok(lines().every(m => m.isPickable === false), 'a tap goes through the lines');
    grid.show([{ x: 25, z: 25, w: 50, d: 50, bad: false }]);
    assert.equal(lines().length, 4, 'a new set redraws');
    grid.hide();
    assert.equal(lines().length, 0, 'and it can be taken away');
  },
  'the hangar ship (the starter look): built and disposed cleanly, a ship like any other, with a ramp and a canopy that open and shut (S136)': () => {
    const ship = roundTrip(() => buildHangarShip(scene, { cell: 40, drop: 24 }));
    assert.equal(ship.kind, 'ship');
    assert.ok(ship.size.w > 100 && ship.size.h > 100, 'a ship-sized model');
    assert.deepEqual([ship.bay.open, ship.canopy.open], [false, false]);
    ship.bay.set(true, true);
    ship.canopy.set(true, true);
    assert.deepEqual([ship.bay.amount, ship.canopy.amount], [1, 1]);
    const again = buildHangarShip(scene, { cell: 20 });
    assert.ok(Math.abs(again.size.h - ship.size.h / 2) < 1e-9, 'it scales with the grid square');
    again.dispose();
  },
  'every ship has a cargo bay with a ramp and a hinged canopy over a seat and buttons, shut at first, that swing open and shut (S129)': () => {
    for (const parts of [starterShip(), everyPart()]) {
      const ship = buildShip(scene, parts, { cell: 40 }), { bay, canopy } = ship;
      assert.ok(bay && canopy, 'both are on every ship');
      assert.deepEqual([bay.open, bay.amount, canopy.open, canopy.amount], [false, 0, false, 0], 'shut at first');
      const ramp = ship.getChildren?.().find(n => n.name === 'ramp') || null;
      bay.set(true);
      canopy.set(true);
      assert.equal(bay.open, true);
      for (let i = 0; i < 10; i++) { bay.update(100); canopy.update(100); }
      assert.deepEqual([bay.amount, canopy.amount], [1, 1], 'they swing all the way open in under a second');
      if (ramp) assert.ok(ramp.rotation.x < 0, 'the ramp is folded down');
      bay.set(false);
      canopy.set(false, true);
      assert.equal(canopy.amount, 0, 'instant');
      for (let i = 0; i < 10; i++) bay.update(100);
      assert.equal(bay.amount, 0, 'and shut again');
    }
  },
  'the jeep: built and disposed cleanly, a driver sits in it only while someone drives (S139)': () => {
    const jeep = roundTrip(() => makeJeep(scene));
    assert.equal(jeep.kind, 'jeep');
    assert.equal(jeep.wheels.length, 4);
    assert.ok(jeep.turret && jeep.turret.parent === jeep, 'the machine gun on its post, as in the old game');
    assert.ok(jeep.hen && jeep.hen.parent === jeep.turret && typeof jeep.henWorld === 'function', 'a chicken sits on the gun, as in the games');
    const bare = makeJeep(scene, { gunner: false });
    assert.ok(bare.turret && !bare.hen, 'the gun without its chicken is still there');
    bare.dispose();
    assert.ok(jeep.driver.position.y < 5, 'the driver sits on the seat, his feet low, not floating above it');
    assert.equal(jeep.driver.enabled, false, 'nobody in it');
    jeep.setDriver('#ff0000');
    assert.equal(jeep.driver.enabled, true);
    jeep.setDriver(null);
    assert.equal(jeep.driver.enabled, false);
    jeep.dispose();
  },
  'the jeep drives like the old Zombie Jeep: it turns toward the point, speeds up, slows as it gets there and stops, its wheels turn (S139)': () => {
    const jeep = makeJeep(scene), drive = createDrive(jeep);
    drive.goTo({ x: 400, z: 0 }); // (off to its right: heading 0 faces +z)
    jeep.wheels.forEach(w => assert.equal(w.rotation.x, 0));
    let fastest = 0, turned = false;
    for (let i = 0; i < 600 && drive.moving; i++) {
      drive.update(16);
      fastest = Math.max(fastest, drive.speed);
      turned = turned || Math.abs(drive.heading) > 0.5;
    }
    assert.ok(turned, 'it swung round toward the point');
    assert.ok(fastest > 100 && fastest <= JEEP.speed + 1e-9, 'it sped up, never past the top speed');
    assert.ok(Math.hypot(jeep.position.x - 400, jeep.position.z) < 40, 'and stopped near it');
    assert.ok(jeep.wheels[0].rotation.x > 0, 'the wheels spun');
    assert.ok(Math.abs(jeep.rotation.y - drive.heading) < 1e-9, 'it faces where it is going');
    const walls = createBlockers();
    walls.add({ x: 200, z: 0, w: 20, d: 400, h: 100 });
    const other = makeJeep(scene), stuck = createDrive(other, { blockers: walls });
    stuck.goTo({ x: 400, z: 0 });
    for (let i = 0; i < 400; i++) stuck.update(16);
    assert.ok(other.position.x < 200, 'a wall stops it: it never gets through');
    jeep.dispose();
  },
  'a ladder: running into its foot climbs it, the top edge climbs down, and the jetpack to its side grabs it (S125)': () => {
    const at = z => ({ x: 0, z }), ladder = { at: at(10), base: at(-10), edge: at(40), top: at(70), bottom: at(-40), height: 260, r: 24, face: 0 };
    const deck = createBlockers();
    deck.surface({ x: 0, z: 100, w: 200, d: 150, top: 260, under: true });
    const person = makePerson(scene), w = createWalker(person, { ladders: [ladder], blockers: deck });
    person.position.set(0, 0, -100);
    w.goTo({ x: 0, z: -10 });
    for (let i = 0; i < 100 && !w.climbing; i++) w.update(16);
    assert.equal(w.climbing, true, 'he started to climb by running into the foot');
    for (let i = 0; i < 20; i++) w.update(16);
    assert.ok(person.position.y > 0 && person.position.y < 260, 'on his way up');
    for (let i = 0; i < 400 && w.climbing; i++) w.update(16);
    assert.deepEqual([person.position.y, person.position.z], [260, 70], 'he got off at the top, on the deck');
    for (let i = 0; i < 20; i++) w.update(16);
    assert.equal(w.climbing, false, 'standing at the top does not send him back down');
    w.goTo({ x: 0, z: 40 });
    for (let i = 0; i < 100 && !w.climbing; i++) w.update(16);
    assert.equal(w.climbing, true, 'running into the top edge climbs down');
    for (let i = 0; i < 400 && w.climbing; i++) w.update(16);
    assert.deepEqual([person.position.y, person.position.z], [0, -40], 'and he is on the floor at the bottom');
    person.position.set(0, 0, -10);
    w.jetpack(true);
    for (let i = 0; i < 60 && !w.climbing; i++) w.update(16);
    assert.equal(w.climbing, true, 'the jetpack grabs the ladder going up');
    assert.equal(w.jetting, false, 'and the flame goes out');
    person.dispose();
  },
  'on a ladder he can change his mind: reverse, climb faster, or let go and fall without being grabbed again (S125)': () => {
    const at = z => ({ x: 0, z }), ladder = { at: at(10), base: at(-10), edge: at(40), top: at(70), bottom: at(-40), height: 260, r: 24, face: 0 };
    const person = makePerson(scene), w = createWalker(person, { ladders: [ladder], blockers: createBlockers() });
    w.climb(ladder);
    for (let i = 0; i < 30; i++) w.update(16);
    const high = person.position.y;
    w.climbWay(-1);
    for (let i = 0; i < 10; i++) w.update(16);
    assert.ok(person.position.y < high, 'a tap below turns him round, mid climb');
    const slow = high - person.position.y;
    w.climbWay(1);
    w.climbFast(true);
    const before = person.position.y;
    for (let i = 0; i < 10; i++) w.update(16);
    assert.ok(person.position.y - before > slow * 1.4, 'held at the top he climbs faster');
    w.climbFast(false);
    w.leave();
    assert.equal(w.climbing, false);
    for (let i = 0; i < 60; i++) w.update(16);
    assert.equal(w.climbing, false, 'the ladder does not grab him again as he falls past it');
    assert.equal(person.position.y, 0, 'he fell to the floor');
    w.climb(ladder);
    w.goTo({ x: 300, z: 0 });
    assert.equal(w.climbing, false, 'a new place to go lets go of the ladder');
    assert.equal(w.jetting, true, 'and the jetpack lights: he jets off, he does not just drop');
    const off = person.position.y;
    for (let i = 0; i < 10; i++) w.update(16);
    assert.ok(person.position.y > off, 'rising for a moment');
    for (let i = 0; i < 60; i++) w.update(16);
    assert.equal(w.jetting, false, 'the jump is over after a moment with no finger holding it');
    person.dispose();
  },
  'a tap on a ladder sends him to that height and he stays there; the ends of the ladder get him off (S125)': () => {
    const at = z => ({ x: 0, z }), ladder = { at: at(10), base: at(-10), edge: at(40), top: at(70), bottom: at(-40), height: 260, r: 24, face: 0 };
    const person = makePerson(scene), w = createWalker(person, { ladders: [ladder], blockers: createBlockers() });
    w.climb(ladder, 120);
    for (let i = 0; i < 200; i++) w.update(16);
    assert.equal(person.position.y, 120, 'he went up to where he was sent');
    assert.equal(w.climbing, true, 'and is still on the ladder, standing there');
    w.climbTo(50);
    for (let i = 0; i < 200; i++) w.update(16);
    assert.equal(person.position.y, 50, 'sent lower, he goes down and stops');
    w.climbTo(260);
    for (let i = 0; i < 300 && w.climbing; i++) w.update(16);
    assert.equal(person.position.y, 260, 'sent to the top end he gets off at the top');
    assert.deepEqual([person.position.z], [70]);
    assert.equal(w.climbing, false);
    person.dispose();
  },
  'at the top the jetpack sputters: the flame flickers while he starts to sink, then it cuts out and he falls fast (S107)': () => {
    const person = makePerson(scene), w = createWalker(person);
    w.jetpack(true);
    while (w.jetting) w.update(16);
    const top = person.position.y, seen = new Set();
    for (let i = 0; i < 20; i++) { w.update(16); seen.add(person.flame.enabled); }
    assert.deepEqual([...seen].sort(), [false, true], 'the flame spits on and off');
    assert.ok(person.position.y < top, 'sinking while it sputters');
    for (let i = 0; i < 60; i++) w.update(16);
    assert.equal(person.flame.enabled, false);
    // A fall speeds up like gravity: the second half of a drop is quicker than the first.
    const q = createWalker(makePerson(scene)), start = 80;
    q.node.position.y = start;
    const heights = [];
    for (let i = 0; i < 40 && q.node.position.y > 0; i++) { q.update(16); heights.push(q.node.position.y); }
    const half = heights.findIndex(h => h <= start / 2);
    assert.ok(half > 0 && heights.length < 2 * half, 'the second half takes less time than the first');
    assert.ok(heights.length * 16 < 450, 'a quick drop, not a float');
    person.dispose();
  },
  'collision: solid things stop a walker, who slides along them; low ones can be flown over, tall ones never (S104)': () => {
    const blockers = createBlockers({ minX: -500, maxX: 500, minZ: -500, maxZ: 500 });
    blockers.add({ x: 100, z: 0, w: 20, d: 200, h: 34 }); // (a low fence)
    blockers.add({ x: 0, z: 300, r: 40, h: 70 });
    let open = false;
    blockers.add({ x: -100, z: 0, w: 20, d: 100, h: 34, open: () => open }); // (a gate)
    const person = makePerson(scene), w = createWalker(person, { blockers });
    w.goTo({ x: 300, z: 20 });
    for (let i = 0; i < 100; i++) w.update(16);
    assert.ok(person.position.x < 100, 'stopped by the fence');
    assert.equal(w.walking, false);
    person.position.set(0, 0, 90);
    w.goTo({ x: 300, z: 140 }); // (slides along the fence instead of sticking: it ends up past the fence's end)
    for (let i = 0; i < 400; i++) w.update(16);
    assert.ok(person.position.x >= 99 || person.position.z > 90, 'kept sliding along the fence');
    person.position.set(0, 60, 0);
    w.goTo({ x: 300, z: 0 });
    for (let i = 0; i < 200; i++) { w.jetpack(true); w.update(16); }
    assert.equal(blockers.blocked(100, 0, 60), false, 'flying higher than the fence goes over it');
    assert.equal(blockers.blocked(0, 300, 60), true, 'but not a tall thing');
    assert.equal(blockers.blocked(-100, 0), true, 'a shut gate is solid');
    open = true;
    assert.equal(blockers.blocked(-100, 0), false, 'and open it is not');
    assert.equal(blockers.blocked(600, 0, 500), true, 'the edge of the room is never passable');
    person.dispose();
  },
  'collision: a goal inside a solid (the ship) is reached by touching it; a waypoint is passed on the way (S104)': () => {
    const blockers = createBlockers();
    blockers.add({ x: 200, z: 0, r: 50, h: 70 });
    const person = makePerson(scene), w = createWalker(person, { blockers });
    let arrived = 0;
    w.goTo({ x: 200, z: 0 }, () => arrived++);
    for (let i = 0; i < 200; i++) w.update(16);
    assert.equal(arrived, 1, 'touching the solid counts as getting there');
    assert.ok(Math.hypot(person.position.x - 200, person.position.z) >= 49, 'and not inside it');
    person.position.set(0, 0, 0);
    w.goTo({ x: 0, z: 300 }, () => arrived++, [{ x: 100, z: 0 }]);
    w.update(16);
    assert.ok(person.position.x > 0 && person.position.z === 0, 'going to the waypoint first');
    for (let i = 0; i < 400; i++) w.update(16);
    assert.equal(arrived, 2);
    person.dispose();
  },
  'a pad is only a white ring floating on the ground, resting dim and bright when lit (S105, S114)': () => {
    const root = new BABYLON.TransformNode('padRoot', scene);
    root.material = () => new BABYLON.StandardMaterial('m', scene);
    const meshes = live.meshes, ring = makePad(scene, root, 60);
    assert.equal(live.meshes - meshes, 1, 'just the ring: nothing fills the middle');
    assert.equal(ring.material.emissiveColor.r, REST, 'the border is white, resting dim');
    lightPad(root, 1);
    assert.equal(ring.material.emissiveColor.r, 1, 'and full bright when lit');
    lightPad(root, 0);
    root.dispose();
    scene.meshes.filter(m => m.name === 'padRing').forEach(m => m.dispose());
  },
  'touch signals: a finger on a thing lights it by its kind, it settles back after the finger lifts, and other kinds are left alone (S108)': () => {
    const crate = makeCrate(scene), ground = new BABYLON.TransformNode('g', scene);
    const shown = [];
    let under = { node: crate, point: { x: 0, z: 0 } };
    const actions = createActions(() => under);
    actions.on('crate', { tap: () => shown.push('tap') });
    const touch = addTouch(actions, { crate: (n, level) => shown.push(`crate:${level}`), ground: () => {} }, { holdMs: 100 });
    actions.handle({ type: 'press', x: 1, y: 1 });
    assert.deepEqual(shown, ['crate:1'], 'lit at once on press');
    actions.handle({ type: 'tap', x: 1, y: 1 });
    actions.handle({ type: 'release', x: 1, y: 1 });
    touch.update(50);
    assert.equal(shown.at(-1), 'tap', 'still lit a moment after the finger lifts');
    touch.update(60);
    assert.deepEqual(shown, ['crate:1', 'tap', 'crate:0'], 'then it settles back');
    under = { node: ground, point: { x: 0, z: 0 } };
    actions.handle({ type: 'press', x: 1, y: 1 });
    assert.equal(touch.lit, null, 'the ground has nothing to light');
    crate.dispose();
    ground.dispose();
  },
  'touch signals: a model glows a little while touched and goes back to how it was (S108)': () => {
    const hen = makeHen(scene), mesh = scene.meshes.find(m => { for (let n = m; n; n = n.parent) if (n === hen) return !m.material?.isGlow; return false; });
    const before = mesh.material.emissiveColor ? mesh.material.emissiveColor.r : 0;
    lightModel(scene, hen, 1);
    assert.ok(mesh.material.emissiveColor.r > before, 'brighter while touched');
    lightModel(scene, hen, 0);
    assert.equal(mesh.material.emissiveColor.r, before, 'and back to how it was');
    hen.dispose();
  },
  'the force (S112, S118): it lifts and floats, follows a held finger, lands where it is let go, a tap on a target sends it, any other cancels': () => {
    const player = makePerson(scene), thing = new BABYLON.TransformNode('thing', scene), log = [];
    const walker = createWalker(player);
    let floor = { x: 0, y: 0, z: 0 }, under = null;
    const rules = {
      lift: src => (src.ok ? { node: thing, from: { x: 5, z: 5 } } : null),
      put: pt => (pt.x < 100 ? (log.push(`put:${pt.x}`), true) : false),
      discard: () => (log.push('discard'), true),
      refuse: () => log.push('refuse'),
      done: how => log.push(`done:${how}`),
      isTarget: pt => pt.x < 100,
      settle: () => (log.push('settle'), true),
    };
    const force = createForce({ player, walker, find: () => under, pickFloor: () => floor, rules });
    const actions = addForce(createActions(() => null), force);
    assert.equal(force.begin({ ok: false, node: thing }), false);
    assert.deepEqual(log, ['refuse'], 'something that cannot be lifted is refused');
    log.length = 0;
    assert.equal(force.begin({ ok: true, node: thing }), true);
    assert.equal(player.pointing, true, 'he points at it');
    assert.equal(thing.parent, null);
    for (let i = 0; i < 100; i++) force.update(16);
    assert.ok(thing.position.y > 30, 'it floats up');
    actions.handle({ type: 'holdEnd', x: 1, y: 1 });
    assert.equal(force.active, true, 'held still: it stays floating');
    actions.handle({ type: 'hold', x: 1, y: 1 });
    under = { node: thing };
    actions.handle({ type: 'hold', x: 1, y: 1 });
    floor = { x: 10, z: 0 };
    actions.handle({ type: 'holdMove', x: 2, y: 2 });
    floor = { x: 60, z: 0 };
    actions.handle({ type: 'holdMove', x: 3, y: 3 });
    for (let i = 0; i < 300; i++) force.update(16);
    assert.ok(Math.abs(thing.position.x - 65) < 1, 'it followed the finger by how far it moved, keeping its grip (5 off the finger)');
    actions.handle({ type: 'holdEnd', x: 3, y: 3 });
    assert.deepEqual(log, ['put:65', 'done:put'], 'dropped where it is, not where the finger is');
    assert.equal(player.pointing, false);
    log.length = 0;
    force.begin({ ok: true, node: thing });
    floor = { x: 500, z: 0 };
    under = null;
    actions.handle({ type: 'tap', x: 1, y: 1 });
    assert.deepEqual(log, ['settle', 'done:put'], 'a tap that is not a place it can go cancels: it settles back where it came from');
    assert.equal(force.active, false);
    log.length = 0;
    force.begin({ ok: true, node: thing });
    floor = { x: 50, z: 0 };
    actions.handle({ type: 'tap', x: 1, y: 1 });
    assert.deepEqual(log, ['put:50', 'done:put'], 'a tap on a place it can go sends it there');
    log.length = 0;
    force.begin({ ok: true, node: thing });
    under = { node: thing };
    actions.handle({ type: 'tap', x: 1, y: 1 });
    assert.deepEqual(log, ['settle', 'done:put'], 'a tap on the floating thing itself, not moved, cancels too');
    assert.equal(force.active, false);
    player.dispose();
    thing.dispose();
  },
  'the force keeps the spot it was grabbed by: it never jumps to one place before following the finger (S115)': () => {
    const player = makePerson(scene), thing = new BABYLON.TransformNode('thing', scene), walker = createWalker(player);
    let finger = { x: 100, z: 100 }; // (the floor point under the finger: behind the thing, because the thing is lifted)
    const rules = { lift: () => ({ node: thing, from: { x: 5, z: 5 } }), put: () => true, discard: () => true, refuse: () => {}, done: () => {} };
    const force = createForce({ player, walker, find: () => ({ node: thing }), pickFloor: () => finger, rules });
    force.begin({}, { x: 1, y: 1 });
    const seen = [];
    for (let i = 0; i < 20; i++) { force.update(16); seen.push([thing.position.x, thing.position.z]); }
    assert.ok(seen.every(([x, z]) => Math.abs(x - 5) < 1 && Math.abs(z - 5) < 1), 'it waits where it is until the finger moves');
    finger = { x: 100, z: 100 };
    force.move({ x: 2, y: 2 });
    for (let i = 0; i < 100; i++) force.update(16);
    assert.ok(Math.abs(thing.position.x - 5) < 1 && Math.abs(thing.position.z - 5) < 1, 'a finger that has not moved does not move it');
    finger = { x: 160, z: 100 };
    force.move({ x: 3, y: 3 });
    const path = [];
    for (let i = 0; i < 200; i++) { force.update(16); path.push(thing.position.x); }
    assert.ok(Math.abs(thing.position.x - 65) < 1, 'it moved by how far the finger moved, keeping the grip');
    assert.ok(path.every(x => x >= 5 - 0.5 && x <= 65 + 0.5), 'and never went anywhere else on the way');
    player.dispose();
    thing.dispose();
  },
  'choices (S117): emblems pop up beside the player while the force holds something: X to delete when allowed, rotate when it can turn': () => {
    const ui = document.createElement('div'), player = makePerson(scene), thing = new BABYLON.TransformNode('thing', scene), walker = createWalker(player);
    const choices = createChoices({ ui, scene, canvas: { clientWidth: 100, clientHeight: 100 }, target: player }), log = [];
    const base = {
      lift: () => ({ node: thing, from: { x: 0, z: 0 } }), put: () => true, refuse: () => {},
      discard: () => (log.push('discard'), true), done: how => log.push(`done:${how}`),
    };
    const make = rules => createForce({ player, walker, find: () => null, pickFloor: () => ({ x: 0, z: 0 }), rules, choices });
    let force = make({ ...base, canDiscard: () => true });
    force.begin({}, null);
    assert.deepEqual(choices.ids, ['delete'], 'cargo: just the X');
    assert.equal(ui.children[0].textContent, ICONS.delete, 'an emblem, no words');
    fire(ui.children[0], 'click');
    assert.deepEqual(log, ['discard', 'done:discard'], 'the X deletes it');
    assert.equal(ui.children.length, 0, 'and the emblems are gone');
    log.length = 0;
    force = make({ ...base, canDiscard: () => false });
    force.begin({}, null);
    assert.deepEqual(choices.ids, [], 'a chicken: no X');
    force.tap({ x: 1, y: 1 });
    force = make({ ...base, canDiscard: () => true, rotate: () => log.push('rotate'), canRotate: () => true });
    force.begin({}, null);
    assert.deepEqual(choices.ids, ['rotate', 'delete'], 'a building: rotate and delete');
    fire(ui.children[0], 'click');
    assert.deepEqual(log.slice(-1), ['rotate'], 'the rotate emblem turns it');
    assert.equal(force.active, true, 'and it keeps floating');
    force.tap({ x: 1, y: 1 });
    assert.equal(ui.children.length, 0, 'the emblems go when it is put down');
    player.dispose();
    thing.dispose();
  },
  'G27: mechanics live in kit and a mode only supplies rules: no mode has its own gestures, lifting or pointing': async () => {
    const fs = await import('node:fs'), path = await import('node:path'), { fileURLToPath } = await import('node:url');
    const dir = fileURLToPath(new URL('../src/modes/', import.meta.url));
    const files = fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.js')).map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]);
    assert.ok(files.length > 3, 'the mode files were read');
    for (const [name, text] of files) {
      const code = text.replace(/\/\/.*$/gm, ''); // (comments are not code)
      assert.ok(!/addEventListener|pointerdown|\.pointing\s*=/.test(code), `${name} has no mechanic of its own`);
    }
  },
  'pinch: two fingers apart or together, or the mouse wheel, is a pinch with a scale, and cancels the one-finger gesture (S113)': () => {
    const listeners = {}, seen = [];
    const canvas = { clientWidth: 100, clientHeight: 100, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
      addEventListener: (t, fn) => { listeners[t] = fn; }, removeEventListener: t => { delete listeners[t]; } };
    let t = 0;
    const stop = attachGestures(canvas, e => seen.push(e.type === 'pinch' ? `pinch:${e.scale.toFixed(1)}` : e.type), { now: () => t });
    const send = (type, id, x, y) => listeners[type]({ pointerId: id, clientX: x, clientY: y });
    send('pointerdown', 1, 40, 50);
    send('pointerdown', 2, 60, 50);
    send('pointermove', 2, 80, 50);
    send('pointermove', 1, 20, 50);
    send('pointerup', 2, 80, 50);
    send('pointerup', 1, 20, 50);
    assert.deepEqual(seen, ['press', 'release', 'pinch:2.0', 'pinch:1.5'], 'the first finger is cancelled, then the pinch, and no tap or hold after');
    seen.length = 0;
    listeners.wheel({ deltaY: -200, clientX: 10, clientY: 10, preventDefault: () => seen.push('prevented') });
    listeners.wheel({ deltaY: 200, clientX: 10, clientY: 10 });
    assert.deepEqual(seen, ['prevented', 'pinch:1.3', 'pinch:0.7'], 'the wheel up zooms in, down zooms out');
    send('pointerdown', 3, 10, 10); t = 80; send('pointerup', 3, 10, 10);
    assert.deepEqual(seen.slice(3), ['press', 'tap', 'release'], 'a single finger works again after a pinch');
    stop();
  },
  'camera zoom: fingers together pull back, apart come in, limited between the closest and farthest, and eased (S113)': () => {
    const target = new BABYLON.TransformNode('t', scene), cam = makeFollowCamera(scene, target, { tuning: { distance: 900, farthest: 1500 } });
    cam.zoom(0.5);
    assert.equal(cam.distance, 1500, 'pulled back, no further than the farthest');
    for (let i = 0; i < 200; i++) cam.update(16);
    assert.ok(Math.abs(cam.camera.radius - 1500) < 5, 'eased out to it');
    cam.zoom(10);
    assert.equal(cam.distance, 900, 'and not closer than the usual distance');
    const actions = createActions(() => null), zooms = [];
    actions.pinch(g => zooms.push(g.scale));
    assert.equal(actions.handle({ type: 'pinch', scale: 0.8, x: 1, y: 1 }), 'pinch');
    assert.deepEqual(zooms, [0.8], 'a pinch goes to the view, not to a thing');
    target.dispose();
  },
  'the jetpack builds speed: walking pace at first, double the longer it burns, kept in the air, lost on the ground (S116)': () => {
    const high = createWalker(makePerson(scene), { tuning: { ...WALK, jetHeight: 100000 } }), person = high.node;
    const pace = (w, frames) => {
      const x0 = w.node.position.x;
      for (let i = 0; i < frames; i++) w.update(16);
      return (w.node.position.x - x0) / (frames * 16);
    };
    high.goTo({ x: 1e7, z: 0 });
    assert.ok(Math.abs(pace(high, 20) - WALK.speed) < 1e-9, 'walking pace without the jetpack');
    high.jetpack(true);
    const early = pace(high, 8), middle = pace(high, 20), late = pace(high, 20), top = pace(high, 20);
    assert.ok(early < middle && middle < late, 'it keeps picking up speed');
    assert.ok(early < WALK.speed * 1.25, 'slowly at first');
    assert.ok(Math.abs(top - WALK.speed * WALK.jetSpeed) < 0.001, 'topping out at double the walking speed');
    high.jetpack(false);
    const coasting = pace(high, 5);
    assert.ok(coasting > WALK.speed * 1.8, 'he keeps his speed as momentum while still in the air');
    person.position.y = 0;
    const slowing = [pace(high, 8), pace(high, 8), pace(high, 8), pace(high, 8)];
    assert.ok(slowing.every((v, i) => i === 0 || v < slowing[i - 1]), 'on the ground it falls away');
    assert.ok(Math.abs(slowing[3] - WALK.speed) < 0.01, 'back to walking pace');
    person.dispose();
  },
  'a tap just beside a small thing still reaches it': () => {
    const hen = new BABYLON.TransformNode('hen', scene), floor = new BABYLON.TransformNode('floor', scene);
    hen.kind = 'chicken';
    hen.position.set(100, 0, 0);
    const seen = [];
    const actions = createActions(() => ({ node: floor, point: { x: 140, z: 20 } }), { nearby: () => [hen] });
    actions.on('chicken', { tap: () => seen.push('chicken') });
    actions.on('ground', { tap: () => seen.push('ground') });
    actions.handle({ type: 'tap' });
    const far = createActions(() => ({ node: floor, point: { x: 400, z: 0 } }), { nearby: () => [hen] });
    far.on('chicken', { tap: () => seen.push('chicken') });
    far.on('ground', { tap: () => seen.push('ground') });
    far.handle({ type: 'tap' });
    assert.deepEqual(seen, ['chicken', 'ground']);
  },
  'a quick second tap on something with no double-tap action is still a tap': () => {
    const ship = new BABYLON.TransformNode('ship', scene);
    ship.kind = 'ship';
    const seen = [], actions = createActions(() => ({ node: ship, point: { x: 0, z: 0 } }));
    actions.on('ship', { tap: () => seen.push('tap') });
    actions.on('ground', { tap: () => seen.push('ground') });
    actions.handle({ type: 'tap' });
    actions.handle({ type: 'doubleTap' });
    assert.deepEqual(seen, ['tap', 'tap']);
  },
  'walker: tap-to-go arrives once, the jetpack lifts and lets you down, and touching is a distance': () => {
    const person = makePerson(scene), w = createWalker(person);
    let arrived = 0;
    w.goTo({ x: 100, z: 0 }, () => arrived++);
    for (let i = 0; i < 100; i++) w.update(16);
    assert.equal(person.position.x, 100);
    assert.equal(arrived, 1);
    w.jetpack(true);
    for (let i = 0; i < 10; i++) w.update(16);
    assert.ok(person.position.y > 0 && person.flame.enabled);
    w.jetpack(false);
    for (let i = 0; i < 100; i++) w.update(16);
    assert.equal(person.position.y, 0);
    const hen = makeHen(scene);
    hen.position.set(110, 0, 0);
    assert.equal(touches(person, hen, 20), true);
    assert.equal(touches(person, hen, 5), false);
    person.dispose();
    hen.dispose();
  },
  'camera: follows what it is pointed at': () => {
    const target = new BABYLON.TransformNode('t', scene), follow = makeFollowCamera(scene, target);
    target.position.set(500, 0, 300);
    for (let i = 0; i < 200; i++) follow.update(16);
    assert.ok(Math.abs(follow.camera.target.x - 500) < 1 && Math.abs(follow.camera.target.z - 300) < 1);
  },
  'paint: one glow material per colour per scene': () => assert.equal(glow(scene, '#123456'), glow(scene, '#123456')),
});
