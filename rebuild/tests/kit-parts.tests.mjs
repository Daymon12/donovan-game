// Tests R5's kit with a fake Babylon: every model is built and disposed with nothing left behind (kit/paint.js,
// kit/hen.js, kit/person.js, kit/crate.js, kit/ship/parts.js, kit/ship/model.js, kit/ship/part-models.js), every kind
// of ship part has a model, the controls turn the same pointer moves into the same gestures from a finger and a mouse
// (kit/controls/gestures.js, guardrail G25), the action map finds the thing under the finger or falls back to the
// ground (kit/controls/actions.js), the jetpack's one way in (tap, then hold the floor: fly there, S97), and walking,
// the jetpack and the follow camera move (kit/walker.js, kit/camera.js).
import fixture from './helpers/fixture.cjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';

const { run, assert } = fixture;
const live = installBabylon();
const { makeHen } = await import('../src/kit/hen.js');
const { makePerson } = await import('../src/kit/person.js');
const { makeCrate } = await import('../src/kit/crate.js');
const { PARTS, starterShip, usable, hullSquares, bounds } = await import('../src/kit/ship/parts.js');
const { buildShip } = await import('../src/kit/ship/model.js');
const { createGestures, attachGestures } = await import('../src/kit/controls/gestures.js');
const { createActions, addJetpack } = await import('../src/kit/controls/actions.js');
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
    assert.deepEqual(sequence('touch'), ['tap@20,40']);
    assert.deepEqual(sequence('mouse'), sequence('touch'));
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
    assert.equal(actions.handle({ type: 'hold' }), 'ground');
    for (let i = 0; i < 20; i++) w.update(16);
    assert.ok(w.jetting && person.position.y > 0 && person.position.x > 0, 'lifting off toward the held spot');
    under = null;
    assert.equal(actions.handle({ type: 'holdEnd' }), 'jetpack', 'letting go off the floor still lands');
    assert.equal(w.jetting, false);
    canFly = false;
    under = { node: null, point: { x: 0, z: 0 } };
    actions.handle({ type: 'hold' });
    assert.equal(w.jetting, false);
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
    assert.equal(person.flame.enabled, false, 'the flame went out');
    w.jetpack(false);
    w.update(16);
    w.jetpack(true);
    assert.equal(w.jetting, false, 'no lighting it again in the air');
    for (let i = 0; i < 100; i++) w.update(16);
    assert.equal(person.position.y, 0, 'landed');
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
