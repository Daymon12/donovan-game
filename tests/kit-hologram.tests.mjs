// The hologram panel (S430, src/kit/controls/hologram.js): opened on what the scanner locks, it shows HOLOGRAM and an X, a turning view
// of the thing you can drag, DRAG TO ROTATE, its name and its facts; the X closes it, and a new lock shows the new thing. When
// the Force drops what it shows, it closes by itself.
import fixture from './helpers/fixture.cjs';
import { install as installDom, fire } from './helpers/fake-dom.mjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
installDom(); installBabylon();
const { createHologram, HOLO } = await import('../src/kit/controls/hologram.js');

const find = (node, cls) => node.className?.split?.(' ').includes(cls) ? node : node.children?.map(c => find(c, cls)).find(Boolean);
const texts = node => [node.textContent, ...(node.children ?? []).flatMap(texts)].filter(Boolean);
function world() {
  const ui = document.getElementById('ui'), scene = new BABYLON.Scene({}), main = { name: 'main' };
  ui.children.slice().forEach(c => c.remove()); // (a fresh screen for each test)
  scene.activeCamera = main; scene.activeCameras = [];
  scene.onAfterRenderObservable = { fns: [], add(fn) { this.fns.push(fn); return fn; }, remove(fn) { this.fns = this.fns.filter(f => f !== fn); },
    notify() { this.fns.forEach(f => f()); } };
  scene.onBeforeCameraRenderObservable = { fns: [], add(fn) { this.fns.push(fn); return fn; }, remove(fn) { this.fns = this.fns.filter(f => f !== fn); } };
  const hen = new BABYLON.TransformNode('hen', scene); hen.position.set(100, 0, 50);
  const body = { name: 'hen-body', layerMask: 0x0FFFFFFF };
  hen.getChildMeshes = () => [body];
  const held = { node: null };
  return { ui, scene, main, hen, body, held, holo: createHologram({ ui, scene, camera: () => main, held: () => held.node }) };
}
const grow = w => fire(find(w.ui, 'holo'), 'pointerup', { stopPropagation() {} }); // (a tap on the small panel)
const facts = { title: 'SOLDIER CHICKEN', rows: [['RANK', '★★★★'], ['JOB', 'SOLDIER']] };

run({
  'it opens small with no model: just the name and the buttons that can be used; no second camera draws (S478)': () => {
    const w = world(), turns = [];
    w.holo.held = { left: () => turns.push(-1), right: () => turns.push(1), check() {} };
    w.holo.open(w.hen, facts, { capsulize: () => {} });
    const panel = find(w.ui, 'holo');
    assert.ok(panel.className.split(' ').includes('small'));
    assert.deepEqual(w.scene.activeCameras, [], 'no window camera while small');
    assert.equal(find(panel, 'holo-name').textContent, 'SOLDIER CHICKEN', 'its name along the top');
    w.held.node = w.hen; w.holo.update(16);
    for (const c of ['holo-close', 'holo-turn-left', 'holo-turn-right', 'holo-capsulize']) assert.ok(find(panel, c), c);
    assert.equal(find(panel, 'holo-close').textContent, '✓', 'the check');
    assert.deepEqual(w.scene.activeCameras, [], 'still none while held and small');
    grow(w);
    assert.deepEqual(w.scene.activeCameras.map(c => c.name), ['main', 'holo-camera'], 'grown, the model shows');
    assert.equal(find(panel, 'holo-name').textContent, 'HOLOGRAM');
    grow(w);
    assert.deepEqual(w.scene.activeCameras, [], 'shrunk, it goes again');
  },
  'grown, the panel shows HOLOGRAM, the turning view, DRAG TO ROTATE, its name and facts': () => {
    const w = world();
    w.holo.open(w.hen, facts);
    grow(w);
    const panel = find(w.ui, 'holo');
    assert.ok(panel && w.holo.isOpen);
    const words = texts(panel);
    for (const word of ['HOLOGRAM', 'DRAG TO ROTATE', 'SOLDIER CHICKEN', 'RANK', '★★★★', 'JOB', 'SOLDIER']) assert.ok(words.includes(word), word);
    assert.ok(find(panel, 'holo-view'));
    assert.deepEqual(w.scene.activeCameras.map(c => c.name), ['main', 'holo-camera'], 'a second camera shows it in the window');
    assert.equal(w.scene.cameraToUseForPointers, w.main, 'fingers still go to the game camera');
    w.scene.activeCamera = w.scene.activeCameras[1]; w.scene.onAfterRenderObservable.notify();
    assert.equal(w.scene.activeCamera, w.main, 'after each frame the game camera is the active one again');
  },
  'the view never turns by itself (it shows the way the thing faces, owner 2026-12-13); a drag turns it, and it stays on the thing': () => {
    const w = world();
    w.holo.open(w.hen, facts); grow(w);
    const cam = w.scene.activeCameras[1], a0 = cam.alpha;
    w.holo.update(1000);
    assert.equal(cam.alpha, a0, 'still');
    const view = find(w.ui, 'holo-view'), a1 = cam.alpha;
    fire(view, 'pointerdown', { clientX: 100, clientY: 50, pointerId: 3 });
    fire(view, 'pointermove', { clientX: 160, clientY: 50, pointerId: 3 });
    assert.ok(Math.abs(cam.alpha - a1 - 60 * HOLO.drag) < 1e-9, 'a drag right turns it');
    fire(view, 'pointerup', { clientX: 160, clientY: 50, pointerId: 3 });
    w.hen.position.x = 300; w.holo.update(16);
    assert.equal(cam.target.x, 300, 'it follows the thing as it moves');
  },
  'lifting it swaps its model for a held copy: the view follows the copy; a thing that is just gone closes the panel': () => {
    const w = world();
    w.holo.open(w.hen, facts); grow(w);
    const copy = new BABYLON.TransformNode('held', w.scene); copy.position.set(500, 40, 0);
    w.held.node = copy; w.hen.isDisposed = () => true; w.holo.update(16);
    assert.ok(w.holo.isOpen); assert.equal(w.scene.activeCameras[1].target.x, 500);
    copy.isDisposed = () => true; w.held.node = null; w.holo.update(16);
    assert.ok(!w.holo.isOpen);
  },
  'the window shows only the thing, on a plain hologram backdrop, never what is around it (S434)': () => {
    const w = world();
    w.holo.open(w.hen, facts); grow(w);
    const cam = w.scene.activeCameras[1];
    assert.equal(cam.layerMask, HOLO.layer, 'the window camera sees one layer only');
    assert.ok(w.body.layerMask & HOLO.layer, 'the thing is put on that layer');
    assert.equal(w.body.layerMask & 0x0FFFFFFF, 0x0FFFFFFF, 'and the game camera still sees it');
    assert.equal(w.scene.onBeforeCameraRenderObservable.fns.length, 1, 'the window is cleared to the backdrop before it is drawn');
    w.holo.close();
    assert.equal(w.body.layerMask, 0x0FFFFFFF, 'closed, the thing is back as it was');
    assert.equal(w.scene.onBeforeCameraRenderObservable.fns.length, 0);
  },
  'when the Force drops what the panel shows, any kind, it closes by itself; a thing only looked at stays open until the X': () => {
    const w = world();
    w.holo.open(w.hen, facts);
    w.held.node = w.hen; // (the Force holds it)
    w.holo.update(16);
    assert.ok(w.holo.isOpen, 'open while it is held');
    w.held.node = null; // (let go: dropped)
    w.holo.update(16);
    assert.equal(w.holo.isOpen, false, 'dropped: the panel closes');
    const v = world(), crate = new BABYLON.TransformNode('crate', v.scene);
    v.holo.open(v.hen, facts); // (a zombie, say: looked at, never lifted)
    v.held.node = crate; // (the Force lifts something else, then drops it)
    v.holo.update(16);
    v.held.node = null;
    for (let i = 0; i < 5; i++) v.holo.update(16);
    assert.ok(v.holo.isOpen, 'what is only looked at stays open');
  },
  'the X closes it (S433)': () => {
    const w = world();
    w.holo.open(w.hen, facts);
    const x = find(w.ui, 'holo-close');
    assert.ok(x, 'an X on the panel');
    fire(x, 'click', { stopPropagation() {} });
    assert.ok(!w.holo.isOpen && !find(w.ui, 'holo'));
  },
  'it opens small; a tap on it grows it to the full panel and another shrinks it back; it sits in its boxes (S467, S470)': () => {
    const w = world(), small = { l: 0.7, t: 0.1, r: 0.85, b: 0.3 }, big = { l: 0.6, t: 0.05, r: 0.88, b: 0.9 };
    w.holo.boxes = () => ({ small, big });
    w.holo.open(w.hen, facts);
    const panel = () => find(w.ui, 'holo');
    assert.ok(panel().className.split(' ').includes('small'), 'small at first');
    w.holo.update(16);
    assert.equal(panel().style.left, '70%');
    assert.equal(panel().style.width, '15%');
    fire(panel(), 'pointerup', { stopPropagation() {} });
    assert.ok(w.holo.isOpen && !panel().className.split(' ').includes('small'), 'a tap grows it, it stays open');
    w.holo.update(16);
    assert.equal(panel().style.left, '60%');
    fire(panel(), 'pointerup', { stopPropagation() {} });
    assert.ok(panel().className.split(' ').includes('small'), 'and back');
  },
  'the X closes it, the second camera goes, and a new lock shows the new thing, small again': () => {
    const w = world();
    w.holo.open(w.hen, facts);
    fire(find(w.ui, 'holo'), 'pointerup', { stopPropagation() {} });
    fire(find(w.ui, 'holo-close'), 'click', { stopPropagation() {} });
    assert.ok(!find(w.ui, 'holo') && !w.holo.isOpen);
    assert.deepEqual(w.scene.activeCameras, [], 'back to the game camera alone');
    w.holo.open(w.hen, facts);
    w.holo.open(w.hen, { title: 'ZOMBIE BOSS', rows: [['DANGER', 'EXTREME']] });
    const panels = w.ui.children.filter(c => c.className.split(' ').includes('holo'));
    assert.equal(panels.length, 1, 'one panel');
    assert.ok(texts(panels[0]).includes('ZOMBIE BOSS') && !texts(panels[0]).includes('SOLDIER CHICKEN'));
    assert.ok(panels[0].className.split(' ').includes('small'));
  },
  'a tap on its rotate buttons turns the held thing and never grows or shrinks the panel': () => {
    const w = world(), turns = [];
    w.holo.held = { left: () => turns.push(-1), right: () => turns.push(1), check() {} };
    w.holo.open(w.hen, facts);
    w.held.node = w.hen; w.holo.update(16);
    const panel = find(w.ui, 'holo'), right = find(w.ui, 'holo-turn-right'), small = panel.className.includes('small');
    fire(right, 'click', { stopPropagation() {} });
    fire(panel, 'pointerup', { target: right, stopPropagation() {} }); // (the same tap reaching the panel)
    assert.deepEqual(turns, [1]);
    assert.equal(panel.className.includes('small'), small, 'the same size');
  },
});
