// Tests the boards' pictures from straight above on the new station's top screen (src/modes/station/overhead.js, src/modes/station/screens.js,
// src/modes/station/sheet.js, src/modes/station/sets.js): snapshots, live close to the screen where something moves, one board over the whole
// screen, and a board put away keeps its last picture; and the view going up to the screen by itself (src/modes/station/zoom.js).
import { assert } from './helpers/site-world.mjs';
import { ready, SPOT } from './helpers/station-world.mjs';
import { STATION_ID } from '../src/modes/station/store.js';
import { K } from '../src/modes/station/index.js';
import { TUNING } from '../src/modes/station/tuning.js';
import { roomFor } from '../src/modes/station/zoom.js';

// A graphics card that only counts what is filmed, and a page to draw on.
const shots = [], drawn = new Proxy({}, { get: (held, key) => held[key] ?? (() => {}), set: (held, key, value) => { held[key] = value; return true; } });
class Film {
  constructor(name, size) { Object.assign(this, { name, size }); }
  getSize() { return { width: this.size }; }
  render() { shots.push({ name: this.name, size: this.size, x: this.activeCamera.position.x, z: this.activeCamera.position.z }); }
  readPixels() { return Promise.resolve(null); }
  dispose() { this.gone = true; }
}
class Camera extends BABYLON.TransformNode { constructor(name, at, scene) { super(name, scene); } }
class Page { getContext() { return drawn; } update() {} dispose() {} }
Object.assign(BABYLON, { RenderTargetTexture: Film, FreeCamera: Camera, DynamicTexture: Page, Texture: class { constructor(url) { this.url = url; } } });
BABYLON.Color4.FromHexString ??= () => new BABYLON.Color4(0, 0, 0, 1);

const since = (frames, n) => { shots.length = 0; frames(n); return shots.length; };
const shown = s => s.scene.nodes.filter(n => n.parent === s.screens.nodes.boards && n.enabled).length;
const WHOLE = n => [SPOT[n][0] - 0.1, SPOT[n][1] + 0.16];

const cases = {
  async 'at the screen each board out is filmed once from above its own spot, and one with a chicken on it again and again; paused or out of view it is not'() {
    const { s, scene, save, to, frames } = (shots.length = 0, await ready());
    frames(300);
    for (const { name, x, z } of shots) assert.equal(s.boards.spotAt(x, z), s.sets.spots.indexOf(+name.at(-1)));
    assert.equal(shown(s), 4);
    assert.deepEqual([...new Set(shots.map(f => f.name))].sort(), [0, 1, 2, 3].map(n => `overhead-${n}`));
    since(frames, 200);
    assert.equal(since(frames, 200), 0, 'nothing moves');
    const hen = { id: 'seen-hen', color: 1, age: 1, at: 'station', roam: { station: STATION_ID, ...to(-12, 12) } };
    save.chickens.push(hen);
    s.site.followers.add(hen.id, hen.roam);
    const n = s.boards.spotAt(hen.roam.x, hen.roam.z);
    assert.ok(since(frames, 200) >= 8 && shots.length <= 12 && shots.every(f => f.name === `overhead-${n}`), `${shots.length}`);
    s.pause.toggle(s.boards.list[n].side);
    since(frames, 120);
    assert.equal(since(frames, 200), 0);
    s.pause.toggle(s.boards.list[n].side);
    scene.activeCamera.isInFrustum = () => false;
    assert.equal(since(frames, 120), 0);
  },
  async 'further off they are snapshots: none is filmed again until something changes, then each once'() {
    const { s, put, frames } = await ready();
    frames(300);
    put(11, 0.5, 'upper');
    since(frames, 300);
    assert.equal(since(frames, 300), 0);
    assert.equal(shown(s), 4, 'the last pictures stay');
    s.kept();
    s.overhead.stale();
    assert.equal(since(frames, 300), 8, 'each at once, and again when all has loaded');
    assert.equal(since(frames, 300), 0);
  },
  async 'the button at a square\'s lower left shows that board over the whole screen, sharp, live if something lives there; the arrow goes back'() {
    const { s, save, tapTop, frames } = await ready();
    frames(300);
    shots.length = 0;
    tapTop(WHOLE(3));
    assert.deepEqual([s.screens.large, s.screens.picking], [3, null]);
    frames(30);
    assert.equal(shown(s), 1);
    assert.ok(shots.length === 1 && shots[0].name === 'overhead-3' && shots[0].size === 1280, JSON.stringify(shots));
    assert.equal(since(frames, 60), 0, 'nothing lives there: one picture');
    const { x0, x1, z0, z1 } = s.boards.list[3], hen = { id: 'large-hen', color: 1, age: 1, at: 'station',
      roam: { station: STATION_ID, x: (x0 + x1) / 2, z: (z0 + z1) / 2 } };
    save.chickens.push(hen);
    s.site.followers.add(hen.id, hen.roam);
    assert.ok(since(frames, 60) >= 8 && shots.every(f => f.name === 'overhead-3' && f.size === 1280));
    tapTop([0.5, 0.5]);
    assert.equal(s.screens.large, 3, 'a tap on the picture does nothing');
    tapTop([0.07, 0.1]);
    assert.equal(s.screens.large, null);
    since(frames, 60);
    assert.ok(shots.length && shots.every(f => f.size === 320), 'small again');
    tapTop(WHOLE(3));
    tapTop([0.92, 0.12]);
    assert.deepEqual([s.screens.large, s.sets.here(3)], [null, false]);
    tapTop(WHOLE(3));
    assert.equal(s.screens.large, null, 'a closed spot has none');
  },
  async 'a board put away is filmed just before, and its picture stays for the six choices and the setups; a kept one from the save shows too'() {
    const { s, save, tapTop, frames } = await ready(), mine = save.sites[STATION_ID];
    frames(120);
    shots.length = 0;
    s.sets.toggle(0);
    assert.deepEqual(shots.map(f => f.name), ['overhead-0']);
    assert.ok(s.overhead.paint(0));
    assert.equal(s.overhead.paint(5), null, 'never seen: drawn');
    mine.sets.pictures = { 5: 'data:kept' };
    assert.equal(s.overhead.paint(5).emissiveTexture.url, 'data:kept');
    tapTop(SPOT[1]);
    frames(30);
    assert.equal(shown(s), 5);
    s.sets.choose(0, 5);
    assert.deepEqual(mine.sets.pictures, {}, 'out again: no still of it is kept');
  },
  async 'the view goes up to the screen only right before its console, facing it, and back to his own camera as he steps away; not beside it or past it'() {
    const { s, scene, put, walk, frames } = await ready(), own = s.follow.camera, { zoom } = s;
    frames(100);
    assert.ok(zoom.t === 1 && scene.activeCamera === zoom.camera);
    walk(6, 0.5);
    assert.ok(zoom.t === 0 && scene.activeCamera === own);
    const before = [own.beta, own.radius, own.fov];
    s.walker.goTo({ x: (-2.75 - 11) / K, z: 0 });
    let most = 0, steps = 0;
    for (let i = 0; i < 900 && zoom.t < 1; i++) { const was = zoom.t; frames(1); most = Math.max(most, zoom.t - was); steps += zoom.t > 0 && zoom.t < 1; }
    assert.ok(zoom.t === 1 && most < 0.03 && steps > 30, 'smoothly');
    walk(6, 0.5);
    [own.beta, own.radius, own.fov].forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 1e-3));
    const ways = [[[1.2, 5], [1.2, -4], 'past it'], [[3, 3], [-2.3, 1.7], 'beside it, where the owner stood'], [[3, 0.5], [-1.6, 0.5], 'two steps off']];
    for (const [from, to, why] of ways) {
      put(...from, 'upper');
      frames(5);
      walk(...to);
      frames(30);
      assert.equal(zoom.t, 0, why);
    }
    put(-2.75, 0.5, 'upper');
    s.player.rotation.y = Math.PI / 2;
    frames(30);
    assert.equal(zoom.t, 0, 'his back to it');
    s.player.rotation.y = -Math.PI / 2;
    frames(100);
    assert.equal(zoom.t, 1);
    walk(-1.8, 0.5);
    frames(60);
    assert.equal(zoom.t, 0, 'a step back is enough');
    put(-2.75, 0.5, 'upper');
    frames(100);
    Object.defineProperty(s.placing, 'holding', { value: 'barn', configurable: true });
    frames(100);
    assert.equal(zoom.t, 0, 'he drags something onto a board: he has to see it');
  },
  async 'at the garage screen too; a push on the stick keeps its way while the view turns, and a new one goes by the view then'() {
    const { s, scene, put, frames } = await ready(), { zoom } = s, a = {}, b = {};
    put(6, 0.5, 'upper');
    frames(100);
    assert.equal(zoom.axes([0, 1], a), a);
    put(-2.75, 0.5, 'upper');
    for (let i = 0; i < 100; i++) { frames(1); zoom.axes([0, 1], b); }
    assert.ok(zoom.t === 1 && zoom.axes([0, 1], b) === a);
    frames(2);
    assert.equal(zoom.axes([0, 1], b), b);
    put(11 - 7.127 + 1.827, 0.5, 'lower');
    frames(200);
    assert.ok(zoom.t === 1 && scene.activeCamera === zoom.camera && Math.abs(zoom.camera.target.x * K + 7.127) < 1.5);
  },
  async 'the whole screen has room over the thumb controls or between them, on a phone held either way'() {
    const size = [4.8 + TUNING.zoom.rim, 3.2 + TUNING.zoom.rim];
    for (const [wide, high] of [[390, 844], [844, 390], [1024, 768]]) {
      const wheels = [{ left: -60, right: 230, top: high - 240 }, { left: wide - 230, right: wide + 60, top: high - 240 }];
      const { x, y, k } = roomFor({ wide, high, wheels }, size), [w, h] = size.map(v => v * k / 2);
      assert.ok(x - w > -0.01 && x + w < wide + 0.01 && y - h > -0.01 && y + h < high + 0.01);
      assert.ok(y + h <= high - 240 + 0.01 || (x - w >= 230 - 0.01 && x + w <= wide - 230 + 0.01), `${wide}`);
    }
  },
  async 'all filmed stands over the spot: not the screen, what is off, or what is far off'() {
    const { s } = await ready(), { over } = await import('../src/modes/station/overhead.js'), [spot] = s.boards.list;
    const x = (spot.x0 + spot.x1) / 2, z = (spot.z0 + spot.z1) / 2, at = (dx, size, more = {}) => ({ isEnabled: () => true, ...more,
      getBoundingInfo: () => ({ boundingBox: { minimumWorld: { x: x + dx - size, y: 0, z: z - size },
        maximumWorld: { x: x + dx + size, y: 9, z: z + size } } }) });
    const on = at(0, 10);
    assert.deepEqual(over([on, at(0, 10, { kind: 'big-screen' }), at(0, 10, { isEnabled: () => false }), at(30 / K, 10), at(0, 90 / K)], spot, K), [on]);
  },
};

let passed = 0;
for (const [name, fn] of Object.entries(cases)) {
  try { await fn(); passed++; } catch (error) { console.log('not ok:', name); console.log(error.stack); process.exitCode = 1; }
}
console.log(`${passed} of ${Object.keys(cases).length} passed`);
