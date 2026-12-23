// Tests start-up (src/main.js) with a fake Babylon and a fake page: the game loads the save and opens straight into
// the big ship in orbit with no title screen (S2, S539), the render loop draws it, Back with nowhere to go does not freeze, and keep()
// writes the save (shell/place-list.js names it first); ?reset starts over there (S168).
import fixture from './helpers/fixture.cjs';
import './helpers/maps.mjs'; // (the Blender maps, as start-up loads them)
import { install as installBabylon } from './helpers/fake-babylon.mjs';
import { install as installDom, fire } from './helpers/fake-dom.mjs';
import { fakeStorage } from './helpers/fake-storage.mjs';

const { run, assert } = fixture;
const live = installBabylon();
const { win, doc } = installDom({ width: 2000, height: 900 });
const { start } = await import('../src/main.js');
const { SAVE_KEY } = await import('../src/core/save.js');
const { RULES } = await import('../src/core/rules.js');

run({
  'start-up loads the save, opens the big ship (S539) and the render loop draws it': () => {
    const storage = fakeStorage();
    const game = start(win, doc, { storage });
    assert.equal(game.places.current, 'orbit');
    assert.equal(game.game.save.wallet.stars, RULES.startingStars, 'a brand-new save');
    assert.ok(storage.getItem(SAVE_KEY), 'the first load wrote the save');
    const before = live.renders;
    game.engine.engine.tick(3);
    assert.equal(live.renders - before, 3);
    fire(win, 'keydown', { key: 'Escape' });
    assert.equal(game.places.current, 'orbit');
    game.game.save.wallet.stars = 5;
    assert.equal(game.game.keep(), true);
    assert.equal(JSON.parse(storage.getItem(SAVE_KEY)).wallet.stars, 5);
    game.engine.stop();
  },
  'a door leads only to a place of this game: a name it does not know goes nowhere, whatever the address says': () => {
    for (const search of ['', '?go=mountain']) {
      const left = [];
      const page = Object.assign(Object.create(win), { location: { search, assign: url => left.push(url) } });
      const game = start(page, doc, { storage: fakeStorage() });
      game.game.visit('mountain');
      assert.equal(game.places.current, 'orbit', 'still here');
      assert.deepEqual(left, [], 'the page is never left');
      game.game.visit('farm');
      assert.equal(game.places.current, 'farm');
      game.engine.stop();
    }
  },
  'the update door keeps the save, then reloads the page so the newest version loads (S326)': () => {
    const storage = fakeStorage(), reloads = [];
    const page = Object.assign(Object.create(win), { location: { search: '', reload: () => reloads.push(1) } });
    const game = start(page, doc, { storage });
    game.game.save.wallet.stars = 7;
    game.game.visit('update');
    assert.equal(reloads.length, 1, 'reloaded once');
    assert.equal(JSON.parse(storage.getItem(SAVE_KEY)).wallet.stars, 7, 'saved before the reload');
    game.engine.stop();
  },
  '?reset on the address starts over with a fresh save, straight into the big ship, and puts the address back (S168)': () => {
    const storage = fakeStorage();
    storage.setItem(SAVE_KEY, JSON.stringify({ version: 4, wallet: { stars: 999 } }));
    const replaced = [];
    const history = { replaceState: (a, b, url) => replaced.push(url) };
    const page = Object.assign(Object.create(win), { location: { search: '?reset', pathname: '/game/' }, history });
    const game = start(page, doc, { storage });
    assert.equal(game.places.current, 'orbit', 'straight into the big ship');
    assert.equal(game.game.save.wallet.stars, RULES.startingStars, 'a fresh save, not the old one');
    assert.deepEqual(replaced, ['/game/'], 'the address is put back so a reload does not reset again');
    game.engine.stop();
  },
  'the pause menu Controller option opens the control areas from anywhere; what is moved there is saved; Back closes it (S386)': () => {
    const storage = fakeStorage(), page = Object.assign(Object.create(win), { location: { search: '' } });
    const game = start(page, doc, { storage }), ui = doc.getElementById('ui');
    ui.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 });
    const sheet = () => ui.children.find(c => c.className === 'areas');
    const topHud = ui.children.findLast(c => c.className === 'top-hud');
    const modal = ui.children.findLast(c => c.className === 'pause-modal');
    assert.ok(topHud && modal, 'top-right HUD and pause modal are mounted on stage.ui');
    const pauseBtn = topHud.children.find(c => c.className === 'pause-btn');
    const ctrlBtn = modal.children.find(c => c.className === 'pause-menu').children[0];
    fire(pauseBtn, 'click');
    assert.equal(modal.getAttribute('open'), '', 'pause button opens modal');
    fire(ctrlBtn, 'click');
    assert.equal(modal.getAttribute('open'), null, 'choosing Controller closes pause modal');
    assert.ok(sheet(), 'the control areas are open');
    game.game.visit('controls');
    assert.equal(ui.children.filter(c => c.className === 'areas').length, 1, 'only once');
    const left = sheet().children.find(c => c.className === 'area area-left');
    fire(left, 'pointerdown', { clientX: 50, clientY: 400, pointerId: 1, stopPropagation() {} });
    fire(sheet(), 'pointermove', { clientX: 150, clientY: 400, pointerId: 1 });
    fire(sheet(), 'pointerup', { clientX: 150, clientY: 400, pointerId: 1 });
    assert.ok(JSON.parse(storage.getItem(SAVE_KEY)).controls.left.l > 0, 'moved off the left edge, kept in the save on the device');
    fire(win, 'keydown', { key: 'Escape' });
    assert.ok(!sheet(), 'Back closes it');
    assert.equal(game.places.current, 'orbit', 'and the game is where it was');
    game.places.go('farm');
    fire(pauseBtn, 'click');
    fire(ctrlBtn, 'click');
    assert.ok(sheet(), 'Controller overlay also opens from Chicken Planet');
    fire(win, 'keydown', { key: 'Escape' });
    assert.ok(!sheet());
    game.engine.stop();
  },
  'the splash screen stays up while the first place loads, then fades out and removes itself as soon as it is ready': () => {
    const splash = doc.createElement('div');
    doc.body.append(splash);
    const prevGet = doc.getElementById;
    doc.getElementById = id => (id === 'splash' ? splash : prevGet(id));
    try {
      const game = start(win, doc, { storage: fakeStorage() });
      game.engine.engine.delta = 50;
      game.engine.engine.tick(3); // (orbit is still loading: not ready yet)
      assert.equal(splash.className, '', 'still showing while loading');
      game.places.go('farm'); // (ready at once)
      game.engine.engine.tick(2); // (2 settled frames: fades out immediately, no extra wait)
      assert.equal(splash.className, 'splash-fade', 'fades out as soon as ready');
      assert.equal(splash.style.opacity, '0');
      assert.equal(splash.style.pointerEvents, 'none');
      game.engine.engine.tick(15); // (750ms of fade)
      assert.equal(splash.parent, null, 'removed after the fade completes');
      game.engine.stop();
    } finally {
      doc.getElementById = prevGet;
      splash.remove();
    }
  },
});
