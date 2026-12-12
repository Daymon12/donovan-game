// Tests the control areas (S386): kit/controls/areas.js (where the left stick, the right stick and the zoom strip answer, kept in the
// save, defaults when none) and kit/controls/area-editor.js (the screen behind the controls door: a coloured box for each area,
// dragged by its middle to move it and by a corner to resize it, a double tap puts it back, a tap outside the boxes or Back closes).
import fixture from './helpers/fixture.cjs';
import { install as installDom, fire } from './helpers/fake-dom.mjs';

const { run, assert } = fixture;
installDom();
const { AREAS, areaOf, setArea, inArea, dragBox, MIN } = await import('../src/kit/controls/areas.js');
const { openAreaEditor } = await import('../src/kit/controls/area-editor.js');
const { inZone, TUNING, RIGHT } = await import('../src/kit/controls/stick.js');
const { zoomLevels, setZoomLevel, GROUPS } = await import('../src/kit/zoom-levels.js');

// A ui layer 1000 x 800 on the page, at the page's top left.
const layer = () => {
  const ui = document.getElementById('ui');
  ui.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800 });
  return ui;
};
const ev = (x, y, id = 1) => ({ clientX: x, clientY: y, pointerId: id, stopPropagation() {}, preventDefault() {}, target: null });
const find = (node, cls) => node.className?.split?.(' ').includes(cls) ? node : node.children?.map(c => find(c, cls)).find(Boolean);

run({
  'areas: with nothing saved each area is its default; a saved one is used; a broken one falls back': () => {
    assert.deepEqual(areaOf({}, 'left'), AREAS.left);
    const save = {};
    setArea(save, 'right', { l: 0.6, t: 0.5, r: 0.9, b: 0.95 });
    assert.deepEqual(areaOf(save, 'right'), { l: 0.6, t: 0.5, r: 0.9, b: 0.95 });
    assert.deepEqual(areaOf(save, 'left'), AREAS.left, 'the others keep their defaults');
    assert.deepEqual(areaOf({ controls: { zoom: { l: 'x' } } }, 'zoom'), AREAS.zoom);
  },
  'areas: a spot is in a box by shares of the screen; the sticks answer only in theirs': () => {
    assert.ok(inArea({ l: 0, t: 0.5, r: 0.5, b: 1 }, 200, 700, 1000, 800));
    assert.ok(!inArea({ l: 0, t: 0.5, r: 0.5, b: 1 }, 600, 700, 1000, 800));
    const box = { l: 0.4, t: 0.1, r: 0.6, b: 0.3 };
    assert.ok(inZone(500, 150, 1000, 800, TUNING, box), 'a moved box is where the stick answers');
    assert.ok(!inZone(200, 700, 1000, 800, TUNING, box), 'and no longer in its old corner');
    assert.ok(inZone(900, 700, 1000, 800, RIGHT), 'the right stick keeps its own default');
  },
  'areas: dragging the middle moves a box and keeps it on the screen; a corner resizes it, never smaller than MIN': () => {
    const box = { l: 0.1, t: 0.6, r: 0.3, b: 0.9 };
    assert.deepEqual(dragBox(box, 'move', 0.1, -0.1), { l: 0.2, t: 0.5, r: 0.4, b: 0.8 });
    const off = dragBox(box, 'move', -0.5, 0.5);
    assert.ok(Math.abs(off.l) < 1e-9 && Math.abs(off.b - 1) < 1e-9 && Math.abs(off.r - off.l - 0.2) < 1e-9, 'stopped at the edges, same size');
    const big = dragBox(box, 'tl', -0.05, -0.1);
    assert.ok(Math.abs(big.l - 0.05) < 1e-9 && Math.abs(big.t - 0.5) < 1e-9 && big.r === 0.3 && big.b === 0.9, 'the top-left corner pulls out');
    const small = dragBox(box, 'br', -0.5, -0.5);
    assert.ok(small.r - small.l >= MIN - 1e-9 && small.b - small.t >= MIN - 1e-9, 'never smaller than MIN');
  },
  'editor: shows a box for each area; dragging one saves where it went; a double tap puts it back; a tap outside closes': () => {
    const save = {}, ui = layer(), saved = [];
    let closed = 0;
    const editor = openAreaEditor({ ui, get: n => areaOf(save, n), set: (n, b) => { setArea(save, n, b); saved.push(n); },
      onClose: () => closed++ });
    const sheet = find(ui, 'areas');
    assert.ok(sheet, 'the editor is on the ui layer');
    const left = find(sheet, 'area-left');
    assert.ok(left && find(sheet, 'area-right') && find(sheet, 'area-zoom'), 'one box for each area');
    fire(left, 'pointerdown', ev(150, 700));
    fire(sheet, 'pointermove', ev(250, 600));
    fire(sheet, 'pointerup', ev(250, 600));
    assert.deepEqual(saved, ['left']);
    assert.ok(Math.abs(areaOf(save, 'left').l - (AREAS.left.l + 0.1)) < 1e-9 || areaOf(save, 'left').l > AREAS.left.l, 'moved right');
    assert.ok(areaOf(save, 'left').t < AREAS.left.t, 'and up');
    assert.equal(left.style.left, `${(areaOf(save, 'left').l * 100).toFixed(2)}%`, 'the box shows where it is now');
    for (let i = 0; i < 2; i++) { fire(left, 'pointerdown', ev(250, 600)); fire(sheet, 'pointerup', ev(250, 600)); }
    assert.deepEqual(areaOf(save, 'left'), AREAS.left, 'a double tap puts it back');
    fire(sheet, 'pointerdown', ev(500, 300));
    fire(sheet, 'pointerup', ev(500, 300));
    assert.equal(closed, 1, 'a tap outside the boxes closes it');
    assert.ok(!find(ui, 'areas'), 'and it is gone');
    assert.equal(editor.close(), false, 'closing again does nothing');
  },
  'editor: Back closes it (close() says it did)': () => {
    const ui = layer(), editor = openAreaEditor({ ui, get: n => AREAS[n], set() {}, onClose() {} });
    assert.equal(editor.close(), true);
    assert.ok(!find(ui, 'areas'));
  },
  'editor: the zoom levels: for on foot, vehicle and ship a closest, a farthest and a speed slider, 0 to 10, each kept at once (S428)': () => {
    const save = {}, ui = layer();
    openAreaEditor({ ui, get: n => AREAS[n], set() {}, onClose() {},
      zoom: { get: g => zoomLevels(save, g), set: (g, which, v) => setZoomLevel(save, g, which, v) } });
    const panel = find(ui, 'zoom-levels');
    assert.ok(panel, 'a zoom panel over the areas');
    for (const g of GROUPS) for (const which of ['min', 'max', 'speed']) {
      const slider = find(panel, `zoom-${g}-${which}`);
      assert.ok(slider, `${g} ${which}`);
      assert.equal(Number(slider.value), zoomLevels(save, g)[which], 'it shows the level kept now');
    }
    const vMax = find(panel, 'zoom-vehicle-max');
    vMax.value = '8'; fire(vMax, 'input', { target: vMax });
    assert.equal(zoomLevels(save, 'vehicle').max, 8);
    const fMin = find(panel, 'zoom-foot-min');
    fMin.value = '9'; fire(fMin, 'input', { target: fMin });
    assert.equal(Number(find(panel, 'zoom-foot-max').value), 9, 'the farthest follows the closest up, on screen too');
    let stopped = false;
    fire(panel, 'pointerdown', { stopPropagation() { stopped = true; } });
    assert.ok(stopped, 'a finger on the panel does not close the screen');
  },
});
