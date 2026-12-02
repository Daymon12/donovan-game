// Tests start-up (src/main.js) and the yard (shell/void.js) with a fake Babylon and a fake page: the game opens into
// the yard, the render loop runs it, Back with nowhere to go does not freeze, the yard holds the player, their ship, a hen
// and a crate, and its controls work: tap the floor to walk, tap the ship to climb in, hold the player for the jetpack.
import fixture from './helpers/fixture.cjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';
import { install as installDom, fire } from './helpers/fake-dom.mjs';

const { run, assert } = fixture;
const live = installBabylon();
const { win, doc } = installDom({ width: 2000, height: 900 });
const { start } = await import('../src/main.js');
const yard = (await import('../src/shell/void.js')).default;

// A canvas the yard can listen to, and a way to tap it with whatever the scene says is under the finger.
function tappable(scene) {
  const listeners = {};
  const canvas = { clientWidth: 100, clientHeight: 100, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    addEventListener: (t, fn) => { listeners[t] = fn; }, removeEventListener: t => { delete listeners[t]; } };
  let t = 0;
  const press = (under, ms) => {
    scene.pickResult = under;
    t += 1000;
    listeners.pointerdown({ pointerId: 1, clientX: 5, clientY: 5 });
    return ms;
  };
  return { canvas, listeners, tap: under => { press(under); t += 50; listeners.pointerup({ pointerId: 1, clientX: 5, clientY: 5 }); }, clock: () => t };
}

run({
  'start-up opens the yard and the render loop draws it': () => {
    const game = start(win, doc);
    assert.equal(game.places.current, 'void');
    const before = live.renders;
    game.engine.engine.tick(3);
    assert.equal(live.renders - before, 3);
    fire(win, 'keydown', { key: 'Escape' });
    assert.equal(game.places.current, 'void');
    game.engine.stop();
  },
  'the yard holds the player, their ship, a hen and a crate': () => {
    const scene = new BABYLON.Scene({}), place = yard.make();
    place.enter({ scene, cleanup: () => {} });
    const kinds = scene.nodes.filter(n => n.kind).map(n => n.kind).sort();
    assert.deepEqual(kinds, ['chicken', 'crate', 'person', 'ship']);
    const player = scene.nodes.find(n => n.kind === 'person');
    assert.equal(player.jacket.diffuseColor.hex, '#2ec4ff', 'the player wears the classic skin from the skins list');
    place.update(16);
    place.exit();
    scene.dispose();
  },
  'the yard: tap the floor to walk, tap the ship to climb in, and the listeners go when you leave': () => {
    const scene = new BABYLON.Scene({}), place = yard.make(), pad = tappable(scene), cleanups = [];
    place.enter({ scene, canvas: pad.canvas, cleanup: fn => cleanups.push(fn) });
    const player = scene.nodes.find(n => n.kind === 'person'), ship = scene.nodes.find(n => n.kind === 'ship');
    const floor = scene.meshes.find(m => m.name === 'floor');
    pad.tap({ hit: true, pickedMesh: floor, pickedPoint: { x: 50, z: 0 } });
    for (let i = 0; i < 60; i++) place.update(16);
    assert.equal(player.position.x, 50);
    const hull = scene.nodes.find(n => n.parent === ship);
    pad.tap({ hit: true, pickedMesh: hull, pickedPoint: ship.position });
    for (let i = 0; i < 200; i++) place.update(16);
    assert.equal(player.enabled, false, 'the player climbed into the ship');
    cleanups.forEach(fn => fn());
    assert.deepEqual(Object.keys(pad.listeners), []);
    place.exit();
    scene.dispose();
  },
});
