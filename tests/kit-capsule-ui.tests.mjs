// Tests the draggable capsule contents UI (src/kit/controls/capsule-ui.js):
// main swipeable preview, thumbnail grid below, count badge for duplicates, red X deleting one at a time,
// header X cancelling selection, and drag button moving the panel.
import fixture from './helpers/fixture.cjs';
import { install, fire } from './helpers/fake-dom.mjs';

const { run, assert } = fixture;
install();
const { createCapsuleUi, entriesOf } = await import('../src/kit/controls/capsule-ui.js');

const click = el => fire(el, 'click');
const find = (root, cls) => {
  if ((root.className || '').split(' ').includes(cls)) return root;
  for (const c of root.children ?? []) { const hit = find(c, cls); if (hit) return hit; }
  return null;
};
const findAll = (root, cls, out = []) => {
  if ((root.className || '').split(' ').includes(cls)) out.push(root);
  for (const c of root.children ?? []) findAll(c, cls, out);
  return out;
};

const sampleCap = () => ({ item: 'capsule', count: 1, single: true, holds: { kind: 'board',
  vehicles: { jeep: { at: 'floor', x: 0, z: 0 } },
  hens: [{ who: 1, x: 0, z: 0 }, { who: 2, x: 10, z: 0 }],
  loose: [{ item: 'crate', count: 1 }] } });

run({
  'shows grouped items, switches main via thumbnail or swipe, and drops one at a time': () => {
    const ui = document.createElement('div'), dropped = [];
    let changes = 0;
    const cap = sampleCap();
    const panel = createCapsuleUi({ ui, onDropItem: t => dropped.push(t), onChange: () => changes++ });
    panel.open(cap);
    const firstThumb = findAll(ui, 'cap-thumb')[0];
    panel.open(cap);
    assert.equal(findAll(ui, 'cap-thumb')[0], firstThumb, 'same capsule open keeps DOM stable for clicks');
    assert.equal(entriesOf(cap).length, 3);
    assert.equal(find(ui, 'cap-lbl').textContent, 'JEEP');
    click(findAll(ui, 'cap-thumb')[1]);
    assert.equal(find(ui, 'cap-lbl').textContent, 'CHICKEN');
    assert.equal(find(ui, 'cap-badge').textContent, '2');
    click(find(ui, 'cap-del'));
    assert.equal(changes, 1);
    assert.equal(dropped.length, 1);
    assert.equal(dropped[0].kind, 'chicken');
    assert.equal(cap.holds.hens.length, 1);
    assert.ok(find(ui, 'cap-badge').className.includes('hide'), 'count 1 hides badge');
    click(find(ui, 'cap-del'));
    assert.equal(cap.holds.hens.length, 0);
    const main = find(ui, 'cap-main'), before = find(ui, 'cap-lbl').textContent;
    fire(main, 'pointerdown', { pointerId: 1, clientX: 200 });
    fire(main, 'pointerup', { pointerId: 1, clientX: 120 });
    assert.notEqual(find(ui, 'cap-lbl').textContent, before, 'swipe cycles main preview');
  },
  'renames on title click, drags by handle, cancels on header X, and deletes capsule': () => {
    const ui = document.createElement('div'), cap = sampleCap();
    let cancelled = 0, deleted = 0;
    const panel = createCapsuleUi({ ui, onCancel: () => cancelled++, onDeleteCapsule: () => deleted++ });
    panel.open(cap);
    click(find(ui, 'cap-title'));
    const input = find(ui, 'cap-input');
    assert.ok(input, 'inline input opens on title click');
    input.value = 'Farm Pack';
    fire(input, 'keydown', { key: 'Enter' });
    assert.equal(cap.name, 'Farm Pack');
    assert.equal(find(ui, 'cap-title').textContent, 'FARM PACK');
    const drag = find(ui, 'cap-drag'), box = find(ui, 'cap-ui');
    box.getBoundingClientRect = () => ({ left: 400, top: 20 });
    fire(drag, 'pointerdown', { pointerId: 2, clientX: 410, clientY: 30 });
    fire(drag, 'pointermove', { pointerId: 2, clientX: 210, clientY: 130 });
    fire(drag, 'pointerup', { pointerId: 2, clientX: 210, clientY: 130 });
    assert.equal(box.style.left, '200px');
    assert.equal(box.style.top, '120px');
    click(find(ui, 'cap-close'));
    assert.equal(panel.isOpen, false);
    assert.equal(cancelled, 1);
    panel.open(cap);
    click(find(ui, 'cap-trash'));
    assert.equal(panel.isOpen, false);
    assert.equal(deleted, 1);
  },
});
