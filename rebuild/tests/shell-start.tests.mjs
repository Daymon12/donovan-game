// Tests start-up (src/main.js) with a fake Babylon and a fake page: the game loads the save and opens straight into
// the station with no title screen (S2), the render loop draws it, Back with nowhere to go does not freeze, and keep()
// writes the save (shell/place-list.js names the station first).
import fixture from './helpers/fixture.cjs';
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
});
