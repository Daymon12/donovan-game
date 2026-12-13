// Tests start-up (src/main.js) with a fake Babylon and a fake page: the game loads the save and opens straight into
// the station with no title screen (S2), the render loop draws it, Back with nowhere to go does not freeze, and keep()
// writes the save (shell/place-list.js names the station first); ?reset starts over in the station (S168).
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

run({
  'start-up loads the save, opens the station and the render loop draws it': () => {
    const storage = fakeStorage({ 'oldgame-stars': '77' });
    const game = start(win, doc, { storage });
    assert.equal(game.places.current, 'station');
    assert.equal(game.game.save.wallet.stars, 77, 'the stars of the old game came in');
    assert.ok(storage.getItem(SAVE_KEY), 'the first load wrote the save');
    const before = live.renders;
    game.engine.engine.tick(3);
    assert.equal(live.renders - before, 3);
    fire(win, 'keydown', { key: 'Escape' });
    assert.equal(game.places.current, 'station');
    game.game.save.wallet.stars = 5;
    assert.equal(game.game.keep(), true);
    assert.equal(JSON.parse(storage.getItem(SAVE_KEY)).wallet.stars, 5);
    game.engine.stop();
  },
  'the doors to the old levels show with ?legacy=1 or when the old game was found beside it, and not otherwise (S330)': () => {
    for (const [search, beside] of [['', false], ['?legacy=1', false], ['', true]]) {
      const visited = [];
      const page = Object.assign(Object.create(win), { location: { search, assign: url => visited.push(url) } });
      const game = start(page, doc, { storage: fakeStorage(), oldGame: beside }), shown = !!search || beside;
      assert.equal(game.game.legacyDoors, shown);
      game.game.visit('mountain');
      assert.deepEqual(visited, shown ? ['../?play=mountain'] : []);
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
  '?reset on the address starts over with a fresh save, straight into the station, and puts the address back (S168)': () => {
    const storage = fakeStorage({ 'oldgame-stars': '12' });
    storage.setItem(SAVE_KEY, JSON.stringify({ version: 4, wallet: { stars: 999 } }));
    const replaced = [];
    const history = { replaceState: (a, b, url) => replaced.push(url) };
    const page = Object.assign(Object.create(win), { location: { search: '?reset', pathname: '/rebuild/' }, history });
    const game = start(page, doc, { storage });
    assert.equal(game.places.current, 'station', 'straight into the station');
    assert.equal(game.game.save.wallet.stars, 12, 'a fresh save, not the old one');
    assert.deepEqual(replaced, ['/rebuild/'], 'the address is put back so a reload does not reset again');
    game.engine.stop();
  },
  'the controls door opens the control areas over the game; what is moved there is saved; Back closes it (S386)': () => {
    const storage = fakeStorage(), page = Object.assign(Object.create(win), { location: { search: '' } });
    const game = start(page, doc, { storage }), ui = doc.getElementById('ui');
    ui.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 });
    const sheet = () => ui.children.find(c => c.className === 'areas');
    game.game.visit('controls');
    assert.ok(sheet(), 'the control areas are open');
    game.game.visit('controls');
    assert.equal(ui.children.filter(c => c.className === 'areas').length, 1, 'only once');
    const zoom = sheet().children.find(c => c.className === 'area area-zoom');
    fire(zoom, 'pointerdown', { clientX: 50, clientY: 150, pointerId: 1, stopPropagation() {} });
    fire(sheet(), 'pointermove', { clientX: 150, clientY: 150, pointerId: 1 });
    fire(sheet(), 'pointerup', { clientX: 150, clientY: 150, pointerId: 1 });
    assert.ok(JSON.parse(storage.getItem(SAVE_KEY)).controls.zoom.l > 0, 'moved off the left edge, kept in the save on the device');
    fire(win, 'keydown', { key: 'Escape' });
    assert.ok(!sheet(), 'Back closes it');
    assert.equal(game.places.current, 'station', 'and the game is where it was');
    game.engine.stop();
  },
});
