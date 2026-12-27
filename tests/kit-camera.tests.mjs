// The follow camera (src/kit/camera.js): it starts at the place's distance and stays there while he moves; only the settings zoom it, in
// or out, never past the closest or the farthest, easing there; flying lets it pull further back (reach). The zoom by itself is gone
// (owner 2026-12-13).
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { makeFollowCamera } = await import('../src/kit/camera.js');

function world() {
  const scene = new BABYLON.Scene({}), target = new BABYLON.TransformNode('kid', scene);
  const follow = makeFollowCamera(scene, target, { tuning: { distance: 900, closest: 250, farthest: 1500 } });
  const frames = n => { for (let i = 0; i < n; i++) follow.update(16); };
  return { follow, target, cam: follow.camera, frames };
}

run({
  'the view starts at the place’s distance and stays there while he walks: it never zooms by itself': () => {
    const w = world();
    w.frames(300);
    assert.ok(Math.abs(w.cam.radius - 900) < 1);
    for (let i = 0; i < 300; i++) { w.target.position.x += 3; w.follow.update(16); }
    assert.ok(Math.abs(w.cam.radius - 900) < 1, 'walking does not move it out');
  },
  'a pinch zooms in or out, easing there, never past the closest or the farthest': () => {
    const w = world();
    w.follow.zoom(2);
    w.frames(400);
    assert.ok(Math.abs(w.cam.radius - 450) < 5, `in (${w.cam.radius})`);
    w.follow.zoom(10);
    w.frames(400);
    assert.ok(Math.abs(w.cam.radius - 250) < 5, 'no closer than the closest');
    w.follow.zoom(0.01);
    w.frames(400);
    assert.ok(Math.abs(w.cam.radius - 1500) < 5, 'no farther than the farthest');
  },
  'back shows something farther off for a while, and after a few steps the view is as near as before': () => {
    const w = world(), near = w.follow.distance;
    w.follow.back(near + 300);
    for (let i = 0; i < 600; i++) w.follow.update(16);
    assert.ok(w.follow.camera.radius > near + 290 && w.follow.distance === near, 'farther, the zoom kept as it was');
    w.target.position.x += 100;
    for (let i = 0; i < 600; i++) w.follow.update(16);
    assert.ok(Math.abs(w.follow.camera.radius - near) < 2, 'and back');
  },
  'reach lets a pinch go farther (flying the ship), and back nearer it eases in': () => {
    const w = world();
    w.follow.reach(3000);
    w.follow.zoom(0.1);
    w.frames(400);
    assert.ok(w.cam.radius > 2900);
    w.follow.reach(1500);
    w.frames(400);
    assert.ok(Math.abs(w.cam.radius - 1500) < 5);
  },
  'setZoom snaps camera radius and inness 1:1 immediately without easing lag': () => {
    const w = world();
    w.follow.setZoom(1);
    assert.equal(w.cam.radius, 250);
    assert.equal(w.follow.inness, 1);
    w.follow.setZoom(0);
    assert.equal(w.cam.radius, 1500);
    assert.equal(w.follow.inness, 0);
    w.follow.setZoom(0.5);
    assert.equal(w.cam.radius, 875);
    assert.equal(w.follow.inness, 0.5);
    w.frames(5);
    assert.equal(w.cam.radius, 875);
  },
});
