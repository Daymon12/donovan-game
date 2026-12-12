// The smart zoom of src/kit/camera.js (S425, S428): between the closest distance (standing still) and the farthest (full speed) the
// place gives, eased gently, holding a moment before it comes back in, pulling back to keep what the Force holds in view, and a
// pinch nudging the whole range nearer or farther.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { makeFollowCamera, AUTO } = await import('../src/kit/camera.js');

function world(amount = 0, near = 500, far = 1000) {
  const scene = new BABYLON.Scene({}), target = new BABYLON.TransformNode('kid', scene);
  let mood = { near, far, amount, keep: [] };
  const follow = makeFollowCamera(scene, target, { tuning: { distance: 500, closest: 220, farthest: 1900 }, mood: () => mood });
  const frames = (ms, step = 16) => { for (let t = 0; t < ms; t += step) follow.update(step); };
  return { follow, cam: follow.camera, frames, set: m => { mood = { ...mood, keep: [], ...m }; } };
}
const near = (a, b, d = 10) => Math.abs(a - b) < d;

run({
  'standing still the view sits at the closest; at full speed it eases out to the farthest, not in a jump; between, between': () => {
    const w = world();
    w.frames(3000);
    assert.ok(near(w.cam.radius, 500, 5), `standing: the closest (${w.cam.radius})`);
    w.set({ amount: 1 }); w.frames(100);
    assert.ok(w.cam.radius > 500 && w.cam.radius < 600, `it starts to ease out, slowly (${w.cam.radius})`);
    w.frames(4000);
    assert.ok(near(w.cam.radius, 1000), `full speed: the farthest (${w.cam.radius})`);
    w.set({ amount: 0.5 }); w.frames(AUTO.settleMs + 4000);
    assert.ok(near(w.cam.radius, 750), 'half speed: half way');
  },
  'slowing waits a moment before easing back in, so a short pause does not bob the view': () => {
    const w = world(1);
    w.frames(4000);
    w.set({ amount: 0 }); w.frames(AUTO.settleMs - 100);
    assert.ok(near(w.cam.radius, 1000, 1), 'a short pause: it holds');
    w.set({ amount: 1 }); w.frames(500); w.set({ amount: 0 }); w.frames(AUTO.settleMs + 4000);
    assert.ok(near(w.cam.radius, 500), 'a real stop: it comes back to the closest');
  },
  'a new range (getting into a vehicle, the ship) moves the view to it': () => {
    const w = world();
    w.frames(3000);
    w.follow.reach(4200); w.set({ near: 2000, far: 2800, amount: 0 }); w.frames(8000);
    assert.ok(near(w.cam.radius, 2000, 20), `the ship's closest (${w.cam.radius})`);
  },
  'what the Force holds stays in view: far off, the view pulls back to frame it with him': () => {
    const w = world();
    w.set({ keep: [{ x: 600, z: 0 }] }); w.frames(5000);
    assert.ok(w.cam.radius >= 600 * AUTO.keep - 10, `it frames both (${w.cam.radius})`);
    w.set({ keep: [{ x: 50, z: 0 }] }); w.frames(AUTO.settleMs + 5000);
    assert.ok(near(w.cam.radius, 500), 'close by, nothing changes');
  },
  'a pinch nudges the whole range nearer or farther, and never past the closest or farthest': () => {
    const w = world();
    w.follow.zoom(2); w.frames(4000);
    assert.ok(near(w.cam.radius, 250, 5), `pinched in: closer standing (${w.cam.radius})`);
    w.set({ amount: 1 }); w.frames(4000);
    assert.ok(near(w.cam.radius, 500), 'full speed is nudged the same way');
    w.follow.zoom(0.05); w.frames(6000);
    assert.ok(w.cam.radius <= 1900 + 1, 'never past the farthest');
    w.follow.zoom(100); w.set({ amount: 0 }); w.frames(AUTO.settleMs + 6000);
    assert.ok(w.cam.radius >= 220 - 1, 'never closer than the closest');
  },
  'the zoom speed sets how quickly it moves between closest and farthest (S429)': () => {
    const slow = world(), fast = world();
    slow.set({ amount: 1, ease: 0.0004 }); fast.set({ amount: 1, ease: 0.006 });
    slow.frames(500); fast.frames(500);
    assert.ok(fast.cam.radius > slow.cam.radius + 150, `faster gets out sooner (${Math.round(fast.cam.radius)} vs ${Math.round(slow.cam.radius)})`);
  },
  'without a mood the camera keeps its old plain pinch behaviour': () => {
    const scene = new BABYLON.Scene({}), target = new BABYLON.TransformNode('t', scene);
    const follow = makeFollowCamera(scene, target, { tuning: { distance: 900, closest: 250, farthest: 1500 } });
    for (let i = 0; i < 300; i++) follow.update(16);
    assert.ok(Math.abs(follow.camera.radius - 900) < 1);
  },
});
