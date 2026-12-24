// Tests the foundation (R2) with a fake Babylon and a fake page: core/stage.js (board size, fit, Escape and the
// edge swipe as Back, no iPad gestures), core/engine.js (scaling, the render loop, the frame cap), core/scene.js and
// core/places.js (20 trips in and out leave nothing behind, Back never freezes, a failing exit still cleans up),
// and core/ui.js (elements, and buttons that show an icon).
import fixture from './helpers/fixture.cjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';
import { install as installDom, fire } from './helpers/fake-dom.mjs';

const { run, assert } = fixture;
const live = installBabylon();
const { win, doc } = installDom();
const { boardSize, createStage } = await import('../src/core/stage.js');
const { createEngine } = await import('../src/core/engine.js');
const { createPlaces } = await import('../src/core/places.js');
const { el, button } = await import('../src/core/ui.js');

const stage = createStage(win, doc);
const engine = createEngine(stage);

// A place that builds two meshes and counts its visits, so leaks and calls can be seen.
const counts = { enter: 0, exit: 0, update: 0 };
const demo = {
  make: () => ({
    enter({ scene, ui }) {
      counts.enter++;
      BABYLON.MeshBuilder.CreateBox('a', {}, scene);
      BABYLON.MeshBuilder.CreateBox('b', {}, scene);
      ui.append(el('div', { class: 'thing' }));
    },
    update() { counts.update++; },
    exit() { counts.exit++; },
  }),
};
const broken = { make: () => ({ enter() {}, update() {}, exit() { throw Error('exit failed'); } }) };
const newPlaces = () => {
  const places = createPlaces({ engine, stage });
  places.add('demo', demo);
  places.add('other', demo);
  places.add('broken', broken);
  return places;
};

run({
  'stage: the short side is 834 and the long side follows the screen, within limits': () => {
    assert.deepEqual(boardSize(1194, 834), { W: 1194, H: 834 });
    assert.deepEqual(boardSize(834, 1194), { W: 1194, H: 834 }, 'a phone held upright still gets a landscape board');
    assert.deepEqual(boardSize(3000, 834), { W: 1835, H: 834 });
    assert.deepEqual(boardSize(900, 834), { W: 1084, H: 834 });
  },
  'stage: sizes the board and fits it to the window': () => {
    assert.equal(stage.W, 1194);
    assert.equal(doc.getElementById('stage').style.width, '1194px');
    assert.match(doc.getElementById('stage').style.transform, /scale\(1\)/);
    assert.equal(stage.pixelRatio(), 2);
  },
  'stage: landscape only; held upright the whole landscape board still shows, nothing covers it, and the first press asks for a lock': () => {
    const locks = [], board = doc.getElementById('stage');
    win.screen = { orientation: { lock: o => { locks.push(o); return Promise.resolve(); } } };
    Object.assign(win, { innerWidth: 834, innerHeight: 1194 });
    fire(win, 'resize');
    assert.match(board.style.transform, /scale\(0\.698/, 'as wide as the upright screen');
    assert.equal(doc.body.children.find(c => /turn/.test(c.className)), undefined, 'no picture over the game');
    fire(win, 'pointerdown', { clientX: 400, clientY: 400, pointerId: 9, pointerType: 'touch' });
    fire(win, 'pointercancel', { pointerId: 9 });
    assert.deepEqual(locks, ['landscape']);
    Object.assign(win, { innerWidth: 1194, innerHeight: 834 });
    fire(win, 'resize');
    assert.match(board.style.transform, /scale\(1\)/, 'turned, it fills the screen');
  },
  'stage: a phone\u2019s back swipe is held off and is Back, a touch goes full screen, and a small screen draws little buttons bigger': () => {
    const board = doc.getElementById('stage'), pushed = [], full = [], set = {};
    let backs = 0;
    board.style.setProperty = (k, v) => { set[k] = v; };
    win.history = { pushState: state => pushed.push(state) };
    doc.documentElement ??= {};
    doc.documentElement.requestFullscreen = () => { full.push(1); return Promise.resolve(); };
    Object.assign(win, { innerWidth: 844, innerHeight: 390 });
    fire(win, 'resize');
    assert.equal(Number(set['--ui-boost']), 1.8, 'a phone: bigger');
    Object.assign(win, { innerWidth: 1194, innerHeight: 834 });
    fire(win, 'resize');
    assert.equal(set['--ui-boost'], '1', 'a tablet: as they are');
    stage.onBack(() => backs++);
    fire(win, 'pointerup', { pointerType: 'mouse', pointerId: 5 });
    assert.equal(pushed.length + full.length, 0, 'a mouse needs neither');
    fire(win, 'pointerup', { pointerType: 'touch', pointerId: 6 });
    fire(win, 'pointerup', { pointerType: 'touch', pointerId: 7 });
    assert.equal(pushed.length, 1, 'one spare step');
    assert.ok(full.length >= 1);
    fire(win, 'popstate', {});
    assert.equal(backs, 1);
    assert.equal(pushed.length, 2, 'spare again');
  },
  'stage: Escape and a swipe in from the left edge are Back; a mouse at the edge is not': () => {
    let backs = 0;
    stage.onBack(() => backs++);
    fire(win, 'keydown', { key: 'Escape' });
    assert.equal(backs, 1);
    fire(win, 'pointerdown', { clientX: 10, clientY: 300, pointerId: 1, pointerType: 'touch' });
    fire(win, 'pointermove', { clientX: 70, clientY: 305, pointerId: 1 });
    fire(win, 'pointerup', { clientX: 120, clientY: 305, pointerId: 1 });
    assert.equal(backs, 2);
    fire(win, 'pointerdown', { clientX: 10, clientY: 300, pointerId: 2, pointerType: 'mouse' });
    fire(win, 'pointerup', { clientX: 200, clientY: 300, pointerId: 2 });
    assert.equal(backs, 2);
  },
  'stage: a touch on the game never brings up the iPad magnifier': () => {
    assert.equal(fire(doc, 'touchstart', { target: doc.body }).defaultPrevented, true);
  },
  'engine: sharp on retina (2x at most), draws the scene each frame, and caps a slow frame at 50 ms': () => {
    assert.equal(engine.engine.scaling, 0.5);
    const seen = [];
    const scene = new BABYLON.Scene(engine.engine);
    engine.start(dt => { seen.push(dt); return scene; });
    engine.engine.delta = 400;
    const before = live.renders;
    engine.engine.tick(2);
    assert.deepEqual(seen, [50, 50]);
    assert.equal(live.renders - before, 2);
    engine.stop();
    scene.dispose();
  },
  'places: 20 trips in and out leave one scene, its two meshes and one ui layer': () => {
    const places = newPlaces();
    for (let i = 0; i < 20; i++) places.go(i % 2 ? 'other' : 'demo');
    assert.equal(live.scenes, 1);
    assert.equal(live.meshes, 2);
    assert.equal(stage.ui.children.length, 1);
    assert.equal(counts.enter - counts.exit, 1);
    places.frame(16);
    assert.equal(counts.update, 1);
  },
  'places: Back returns to where you came from, and does nothing when there is nowhere to go': () => {
    const places = newPlaces();
    places.go('demo');
    places.go('other', { from: 'demo' });
    places.back();
    assert.equal(places.current, 'demo');
    assert.equal(places.depth, 0);
    places.back();
    assert.equal(places.current, 'demo');
  },
  'places: a place whose exit throws is still cleaned up': () => {
    const places = newPlaces();
    places.go('broken');
    const scenes = live.scenes;
    assert.throws(() => places.go('demo'), /exit failed/);
    assert.equal(live.scenes, scenes - 1);
    assert.equal(places.current, null);
  },
  'places: going to a place that does not exist says so': () => assert.throws(() => newPlaces().go('nowhere'), /No place called "nowhere"/),
  'ui: elements are built from parts, and a button shows an icon and runs on a tap': () => {
    let pressed = 0;
    const b = button('🚀', () => pressed++, { class: 'launch' });
    const box = el('div', { class: 'row', style: { left: '4px' }, attrs: { role: 'group' } }, b);
    assert.equal(box.className, 'row');
    assert.equal(box.style.left, '4px');
    assert.equal(box.getAttribute('role'), 'group');
    assert.equal(b.textContent, '🚀');
    assert.equal(b.className, 'btn launch');
    fire(b, 'click');
    assert.equal(pressed, 1);
  },
});
