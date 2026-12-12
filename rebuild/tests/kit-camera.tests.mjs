// The smart zoom of src/kit/camera.js (S425): close while he stands still, easing out as he walks, runs, jets or drives,
// pulling back to keep what the Force holds in view, and the pinch setting how close or far he likes it in every state.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { makeFollowCamera, AUTO } = await import('../src/kit/camera.js');

function world(start = 'still') {
  const scene = new BABYLON.Scene({}), target = new BABYLON.TransformNode('kid', scene);
  let mood = { state: start, keep: [] };
  const follow = makeFollowCamera(scene, target, { tuning: { distance: 500, closest: 220, farthest: 1900 }, mood: () => mood });
  const frames = (ms, step = 16) => { for (let t = 0; t < ms; t += step) follow.update(step); };
  return { follow, cam: follow.camera, frames, set: m => { mood = { keep: [], ...m }; } };
}

run({
  'standing still the view is close; running it eases out, not in a jump, and walking sits in between': () => {
    const w = world();
    w.frames(3000);
    const still = w.cam.radius;
    assert.ok(Math.abs(still - 500) < 5, `standing: close (${still})`);
    w.set({ state: 'run' }); w.frames(100);
    assert.ok(w.cam.radius > still && w.cam.radius < still * 1.15, `it starts to ease out, slowly (${w.cam.radius})`);
    w.frames(4000);
    const run = w.cam.radius;
    assert.ok(Math.abs(run - 500 * AUTO.run) < 10, `running: farther (${run})`);
    w.set({ state: 'walk' }); w.frames(4000);
    assert.ok(w.cam.radius > still + 20 && w.cam.radius < run - 20, 'walking: in between');
  },
  'stopping waits a moment before easing back in, so a short pause does not bob the view': () => {
    const w = world('run');
    w.frames(4000);
    const run = w.cam.radius;
    w.set({ state: 'still' }); w.frames(AUTO.settleMs - 100);
    assert.ok(Math.abs(w.cam.radius - run) < 1, 'a short pause: it holds');
    w.set({ state: 'run' }); w.frames(500); w.set({ state: 'still' }); w.frames(AUTO.settleMs + 4000);
    assert.ok(Math.abs(w.cam.radius - 500) < 10, 'a real stop: it comes back close');
  },
  'the jetpack and driving pull farther out than running': () => {
    for (const state of ['fly', 'drive']) {
      const w = world(state); w.frames(5000);
      assert.ok(w.cam.radius > 500 * AUTO.run + 20, `${state}: wider than running`);
    }
  },
  'flying the ship pulls far back, so you see the land around it, as the owner picked': () => {
    const w = world('ship'); w.follow.reach(4200); w.frames(8000);
    assert.ok(Math.abs(w.cam.radius - 500 * AUTO.ship) < 20, `flying: wide (${w.cam.radius})`);
    assert.ok(AUTO.ship > AUTO.drive * 1.5, 'much wider than driving');
  },
  'what the Force holds stays in view: far off, the view pulls back to frame it with him': () => {
    const w = world();
    w.set({ state: 'still', keep: [{ x: 600, z: 0 }] }); w.frames(5000);
    assert.ok(w.cam.radius >= 600 * AUTO.keep - 10, `it frames both (${w.cam.radius})`);
    w.set({ state: 'still', keep: [{ x: 50, z: 0 }] }); w.frames(AUTO.settleMs + 5000);
    assert.ok(Math.abs(w.cam.radius - 500) < 10, 'close by, nothing changes');
  },
  'the pinch sets how close he likes it, and that carries into every state, inside the closest and farthest': () => {
    const w = world();
    w.follow.zoom(2); w.frames(4000);
    assert.ok(Math.abs(w.cam.radius - 250) < 5, `pinched in: closer standing (${w.cam.radius})`);
    w.set({ state: 'run' }); w.frames(4000);
    assert.ok(Math.abs(w.cam.radius - 250 * AUTO.run) < 10, 'running is still wider than standing, from the pinched distance');
    w.follow.zoom(0.1); w.set({ state: 'drive' }); w.frames(6000);
    assert.ok(w.cam.radius <= 1900 + 1, 'never past the farthest: no looking out into space');
    w.follow.zoom(100); w.set({ state: 'still' }); w.frames(AUTO.settleMs + 6000);
    assert.ok(w.cam.radius >= 220 - 1, 'never closer than the closest');
  },
  'without a mood the camera keeps its old plain pinch behaviour': () => {
    const scene = new BABYLON.Scene({}), target = new BABYLON.TransformNode('t', scene);
    const follow = makeFollowCamera(scene, target, { tuning: { distance: 900, closest: 250, farthest: 1500 } });
    for (let i = 0; i < 300; i++) follow.update(16);
    assert.ok(Math.abs(follow.camera.radius - 900) < 1);
  },
});
