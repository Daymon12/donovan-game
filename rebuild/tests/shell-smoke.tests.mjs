// Tests the smoke test itself (guardrail G3) with a fake engine and page: shell/smoke.js passes places that behave,
// and fails a place that throws or one that leaves something behind; shell/place-list.js lists every place.
import fixture from './helpers/fixture.cjs';
import './helpers/maps.mjs'; // (the Blender maps, as start-up loads them)
import { install as installBabylon } from './helpers/fake-babylon.mjs';
import { install as installDom } from './helpers/fake-dom.mjs';
import { fakeStorage } from './helpers/fake-storage.mjs';

const { run, assert } = fixture;
const live = installBabylon();
const { win, doc } = installDom();
const { smokeAll } = await import('../src/shell/smoke.js');
const { PLACES, FIRST } = await import('../src/shell/place-list.js');
const { createStage } = await import('../src/core/stage.js');
const { createEngine } = await import('../src/core/engine.js');
const { createPlaces } = await import('../src/core/places.js');
const { stockLists } = await import('../src/core/lists.js');
const { load } = await import('../src/core/save.js');
const { routeSpace } = await import('../src/shell/travel.js');

const stage = createStage(win, doc), engine = createEngine(stage);
const calm = { make: () => ({ enter() {}, update() {}, exit() {} }) };
const throws = { make: () => ({ enter() {}, update() { throw Error('boom in update'); }, exit() {} }) };
// Leaves an element on the stage itself, outside its own ui layer, so leaving the place does not remove it.
const leaks = { make: () => ({ enter({ ui }) { ui.parent.append(doc.createElement('div')); }, update() {}, exit() {} }) };
const lists = stockLists(), save = load(lists, fakeStorage());
const smoke = kinds => {
  const travel = routeSpace(save, () => places);
  const places = createPlaces({ engine, stage, game: { lists, save, keep: () => true, travel } });
  places.add(FIRST, PLACES[FIRST]);
  for (const [name, kind] of Object.entries(kinds)) places.add(name, kind);
  return smokeAll({ places, count: () => ({ scenes: live.scenes, ui: stage.ui.children.length }), names: Object.keys(kinds), frames: 5 });
};

run({
  'smoke: places that behave pass': () => {
    const report = smoke({ calm, also: calm });
    assert.equal(report.ok, true);
    assert.deepEqual(Object.keys(report.places), ['calm', 'also']);
  },
  'smoke: a place that throws fails, and the rest are still tried': () => {
    const report = smoke({ throws, calm });
    assert.equal(report.ok, false);
    assert.match(report.places.throws.error, /boom in update/);
    assert.equal(report.places.calm.ok, true);
  },
  'smoke: a place that leaves something behind fails': () => {
    const report = smoke({ leaks });
    assert.equal(report.ok, false);
    assert.deepEqual(report.places.leaks.left, { scenes: 0, ui: 1 });
  },
  'place list: the first place is in the list, and every place passes the smoke test': () => {
    assert.ok(PLACES[FIRST]);
    const report = smoke({ again: PLACES[FIRST], ...PLACES });
    assert.equal(report.ok, true, JSON.stringify(report.places));
  },
});
