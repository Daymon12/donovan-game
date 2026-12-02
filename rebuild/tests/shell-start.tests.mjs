// Tests start-up (src/main.js) and the void place (shell/void.js) with a fake Babylon and a fake page: the game
// opens into the void, the render loop runs it, Back with nowhere to go does not freeze, and the void turns slowly.
import fixture from './helpers/fixture.cjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';
import { install as installDom, fire } from './helpers/fake-dom.mjs';

const { run, assert } = fixture;
const live = installBabylon();
const { win, doc } = installDom({ width: 2000, height: 900 });
const { start } = await import('../src/main.js');
const voidPlace = (await import('../src/shell/void.js')).default;

run({
  'start-up opens the void and the render loop draws it': () => {
    const game = start(win, doc);
    assert.equal(game.places.current, 'void');
    const before = live.renders;
    game.engine.engine.tick(3);
    assert.equal(live.renders - before, 3);
    fire(win, 'keydown', { key: 'Escape' });
    assert.equal(game.places.current, 'void');
    game.engine.stop();
  },
  'the void has a camera, a light and a floor, and turns slowly': () => {
    const scene = new BABYLON.Scene({});
    const place = voidPlace.make();
    place.enter({ scene });
    assert.equal(scene.cameras.length, 1);
    assert.equal(scene.lights.length, 1);
    assert.equal(scene.meshes.length, 1);
    const alpha = scene.cameras[0].alpha;
    place.update(1000);
    assert.ok(scene.cameras[0].alpha > alpha);
    place.exit();
  },
});
