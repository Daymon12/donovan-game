// Tests parked and flying on the new station (src/modes/station/cockpit.js, src/modes/station/cabin.js, src/modes/station/small-ship.js,
// src/modes/station/views.js, src/kit/world-flight.js) with its real file:
// the cockpit puts its lights away and forms the engine, and the small ship flies from its helipad and
// back, its shield shut in the air, the screen on its roof doing what the big one does.
import { assert } from './helpers/site-world.mjs';
import { X, Y, ready, SPOT, TOP, near, tapPick } from './helpers/station-world.mjs';
import { K } from '../src/modes/station/index.js';
import { TUNING as ORBIT } from '../src/modes/orbit/tuning.js';
import { STATION_ID } from '../src/modes/station/store.js';
import { TUNING as STATION } from '../src/modes/station/tuning.js';

// (a tap on the dash)
const dash = (s, scene, finger) => {
  scene.pickResult = { hit: true, pickedMesh: s.pieces.find(m => m.name === 'hull'), pickedPoint: { x: -28 / K, y: 80, z: 0 } };
  finger('tap');
  scene.pickResult = null;
};

const cases = {
  async 'in the cockpit he sits down by himself: all the lights and what is on them go away, the engine forms, and out again all is as it was'() {
    const { s, save, put, walk, frames, scene, finger, at } = await ready(), mine = save.sites[STATION_ID], named = re => s.pieces.filter(m => re.test(m.name));
    const shown = re => named(re).some(m => m.isEnabled()), C = STATION.cockpit;
    assert.ok(named(/^engine$/).length === 3 && !shown(/^engine$/), 'parked: no engine');
    assert.deepEqual(['flight', 'lap', 'drift', 'start', 'clouds'].map(k => STATION[k]), ['flight', 'lap', 'drift', 'start', 'clouds'].map(k => ORBIT[k]));
    tapPick(s);
    s.pause.toggle('left');
    const before = structuredClone({ b: mine.buildings, c: mine.land.cuts, l: mine.lines, p: mine.paused });
    const ship = s.garage.moving.shuttle.node, jeep = s.garage.vehicles.find(v => v.kind === 'jeep').node;
    put(-15.4, -4.4, 'upper');
    frames(10);
    assert.ok(!s.cockpit.on && ship.isEnabled() && jeep.isEnabled());
    walk(-15.4, -1.5);
    frames(100);
    walk(-16.3, 0.5, 3000);
    frames(100);
    assert.ok(!s.cockpit.on, 'not by only coming in, right up to it');
    scene.pickResult = { hit: true, pickedMesh: named(/^hull$/)[0], pickedPoint: { x: -25 / K, y: 30, z: 0 } };
    finger('tap');
    frames(50);
    assert.ok(!s.cockpit.on, 'nor by a tap on the floor');
    dash(s, scene, finger);
    frames(200);
    assert.ok(s.cockpit.on && s.player.seated && s.site.seated && s.sets.off);
    const p = s.player.position, chair = s.floors.toUnits([C.chair.x, C.chair.y + C.hips, C.chair.z]), [leg] = s.player.legs;
    assert.ok(Math.hypot(p.x - chair.x, p.y + leg.position.y - chair.y, p.z - chair.z) < 0.01 && leg.rotation.x < -1, 'on the chair');
    assert.ok(shown(/^engine$/) && s.cockpit.engine.out === 1 && !shown(/^projection/) && !shown(/^(line|gap)-/));
    assert.ok(scene.meshes.filter(m => m.name.startsWith('turf-')).every(m => !m.isEnabled()), 'no grass left hanging there');
    assert.ok(!ship.isEnabled() && !jeep.isEnabled() && mine.buildings.length === 0 && s.favorites.nodes.every(n => !n.isEnabled()));
    assert.ok(scene.activeCamera === s.cockpit.camera);
    scene.pickResult = null;
    finger('tap');
    frames(5);
    assert.ok(s.cockpit.on, 'a tap in the sky does nothing');
    scene.pickResult = { hit: true, pickedMesh: named(/^hull$/)[0], pickedPoint: {} };
    finger('tap');
    frames(200);
    near(at(), C.out.x + X, -C.out.z + Y, TOP - 0.1);
    assert.ok(!s.cockpit.on && !s.player.seated && scene.activeCamera === s.follow.camera && !shown(/^engine$/), 'out by the door he came in');
    assert.ok(ship.isEnabled() && jeep.isEnabled() && shown(/^projection$/) && s.favorites.nodes.every(n => n.isEnabled()));
    assert.deepEqual({ b: mine.buildings, c: mine.land.cuts, l: mine.lines, p: mine.paused }, before);
  },
  async 'walking into the cabin the view cuts to the one at the back wall, and back as he walks out; it does not flip in the doorway'() {
    const { s, scene, finger, put, walk, frames } = await ready(), own = s.follow.camera, { cabin } = s;
    put(-15.4, -4.6, 'upper');
    frames(100);
    assert.ok(scene.activeCamera === own);
    const { stick } = s.site, seen = () => s.site.seen([0, -40]).forward;
    let ways = null;
    stick.down(0, 0);
    for (let i = 0; i < 300 && !cabin.on; i++) {
      s.walker.goTo(s.floors.toUnits([-26.4, 0, 0]));
      ways = seen();
      frames(1);
    }
    assert.ok(scene.activeCamera === cabin.camera);
    assert.deepEqual(seen(), ways, 'the stick held keeps its ways');
    stick.up();
    frames(3);
    const now = seen();
    assert.ok(now.x < -0.7, 'pushed again, ahead is toward the controls');
    for (const [x, y] of [[-13.5, -1.7], [-13.5, 2.7], [-15.3, 2.6], [-13.5, 2.7], [-13.5, -1.7]]) { // (in every corner: he is in the picture)
      walk(x, y);
      frames(90);
      const { camera } = cabin, p = s.player.position, c = s.floors.toUnits(STATION.cabin.eye);
      const look = [-Math.cos(camera.alpha) * Math.sin(camera.beta), -Math.cos(camera.beta), -Math.sin(camera.alpha) * Math.sin(camera.beta)];
      const to = [p.x - c.x, p.y + 37 - c.y, p.z - c.z], ahead = look.reduce((sum, v, i) => sum + v * to[i], 0) / Math.hypot(...to);
      assert.ok(Math.acos(ahead) < 0.72 && scene.activeCamera === camera, `${x} ${y}: ${Math.acos(ahead)}`);
    }
    for (const y of [-2.1, -2.4, -2.1, -2.3]) { walk(-15.4, y); frames(5); assert.ok(scene.activeCamera === cabin.camera, `${y}`); }
    walk(-15.4, -3.6);
    frames(3);
    assert.ok(scene.activeCamera === own);
    walk(-15.4, -2.4);
    assert.ok(scene.activeCamera === own, 'nor back in the doorway');
    walk(-15.4, -1.5);
    dash(s, scene, finger);
    frames(200);
    assert.ok(s.cockpit.on && scene.activeCamera === s.cockpit.camera);
    s.cockpit.leave();
    frames(200);
    assert.ok(scene.activeCamera === own);
  },
  async 'sat in the cockpit the thumbstick flies it as the old big ship: the planet goes by under it, its nose first, and turns'() {
    const { s, scene, finger, put, frames } = await ready(), { flight } = s, turn = () => structuredClone(s.land.rotationQuaternion), C = STATION.cockpit;
    const was = flight.flown;
    frames(60);
    assert.ok(flight.flown > was && flight.power === 0, 'parked it drifts, only just');
    put(-15.4, -1.5, 'upper');
    frames(5);
    dash(s, scene, finger);
    frames(150);
    const { camera } = s.cockpit, looks = (x, z) => { camera.getForwardRay = () => ({ direction: { x, y: 0, z } }); };
    assert.ok(Math.abs(Math.cos(camera.alpha) - 1) < 1e-6, 'seen from behind: its nose points to -x');
    const p = s.player.position, go = (x, z) => s.site.stick && s.flight.steer({ x, z }, 1);
    go(-1, 0);
    frames(400);
    assert.ok(flight.power > 0.9 && Math.abs(flight.heading) < 1e-6);
    const q = turn(), gone = flight.flown;
    frames(60);
    assert.ok(flight.flown > gone && Math.hypot(q.x - turn().x, q.z - turn().z) > 1e-6);
    go(0, -1); // (to its left)
    frames(200);
    assert.ok(flight.heading > 0.2);
    flight.stop();
    frames(600);
    assert.ok(flight.power < 0.05 && s.cockpit.on && Math.hypot(p.x - C.chair.x / K) < 0.1);
    looks(-1, 0);
    s.site.stick.down(0, 0);
    s.site.stick.move(0, -40);
    frames(400);
    assert.ok(flight.power > 0.9, 'the thumbstick does it');
    s.site.stick.up();
    frames(600);
    assert.ok(flight.power < 0.1);
  },
  async 'a tap on the small ship: he walks to its ramp and gets in, it lifts off, its shield shut, and flies; the big ship stays over the ground'() {
    const { s, save, frames, scene, finger, put } = await ready(), { small, flight } = s, ship = s.garage.moving.shuttle, T = STATION.small;
    const mine = save.sites[STATION_ID], built = mine.buildings.length, hull = s.pieces.find(m => m.name === 'hull');
    tapPick(s);
    put(10, 0.5, 'upper');
    assert.ok(small.open === 1 && small.state === 'parked');
    const tap = (mesh, x = 0, y = 0) => {
      scene.pickResult = { hit: true, pickedMesh: mesh, pickedPoint: { x: (x - X) / K, y: 60, z: (y - Y) / K } };
      finger('tap');
    };
    tap(s.pieces.find(m => m.name === 'shuttle'), 39, 0.5);
    assert.equal(small.state, 'boarding');
    for (let i = 0; i < 900 && !small.away; i++) frames(1);
    assert.equal(small.state, 'lifting');
    assert.ok(s.site.seated && !s.player.isEnabled());
    frames(Math.ceil(T.liftMs / 16) + 5);
    assert.ok(small.state === 'flying' && small.open === 0 && Math.abs(ship.node.position.y - ship.places.upper[1] - T.up) < 0.01);
    assert.ok(Math.abs(small.holder('hinge-ramp').rotation.z) > 0.5 && Math.abs(small.holder('hinge-canopy').rotation.z) > 0.5, 'shut in the air');
    const jeep = s.garage.vehicles.find(v => v.kind === 'jeep').node;
    assert.ok(jeep.parent === ship.node && Math.abs(jeep.scaling.x - K) < 1e-6, 'what is in it goes along');
    flight.steer({ x: 1, z: 0 }, 1);
    frames(900);
    assert.ok(flight.power > 0.9 && s.fleet.position.x < -30, `the big ship is left behind it (${s.fleet.position.x})`);
    assert.ok(mine.buildings.length === built && !s.sets.off, 'its boards stay out');
    assert.ok(scene.activeCamera !== s.follow.camera);
    scene.pickResult = null;
    finger('tap');
    assert.equal(small.state, 'flying');
    tap(hull);
    assert.equal(small.state, 'docking');
    frames(Math.ceil(T.dockMs / 16) + 100);
    assert.ok(small.state === 'parked' && small.open === 1 && s.player.isEnabled() && !s.site.seated);
    assert.deepEqual([s.fleet.position.x, s.fleet.position.y, s.fleet.position.z].map(v => Math.round(v * 1000) + 0), [0, 0, 0]);
    assert.ok(jeep.parent === s.root && jeep.isEnabled() && scene.activeCamera === s.follow.camera);
    assert.ok(Math.hypot(s.player.position.x * K - ship.places.upper[0] - T.ramp[0], s.player.position.z * K) < 0.1, 'at its ramp');
  },
  async 'flown back near the helipad it parks by itself; from the garage deck it flies too, and up its ramp he gets in'() {
    const { s, put, walk, frames } = await ready(), { small, flight } = s;
    put(9, 0.5, 'lower');
    s.garage.go('lower');
    frames(60);
    walk(17, 0.5, 6000);
    frames(200);
    assert.equal(small.state, 'flying');
    flight.steer({ x: 1, z: 0 }, 1);
    frames(500);
    assert.equal(small.state, 'flying');
    for (let i = 0; i < 6000 && small.state === 'flying'; i++) { // (the stick held toward it)
      const [x, , z] = small.pad(), at = s.garage.moving.shuttle.node.position;
      flight.steer({ x: x - at.x, z: z - at.z }, 1);
      frames(1);
    }
    assert.equal(small.state, 'docking');
    frames(300);
    assert.ok(small.state === 'parked' && s.level === 'lower');
  },
  async 'the screen on its roof: a tap and the view goes up over it, then it does what the top big screen does; a tap beside it and the view is back'() {
    const { s, put, scene, frames, finger } = await ready(), { ship } = s.screens.nodes, { at, wide, high } = s.station.roof;
    put(6, 0.5, 'upper'); // (away from the big screen's console)
    frames(100);
    const tap = (u, v) => {
      scene.pickResult = { hit: true, pickedMesh: ship, pickedPoint: { x: (at[0] + (u - 0.5) * wide) / K, y: (at[1] - s.floors.base) / K,
        z: (at[2] + (0.5 - v) * high) / K } };
      finger('tap');
    };
    tap(...SPOT[0]);
    frames(100);
    assert.ok(s.small.looking && s.screens.picking === null && scene.activeCamera !== s.follow.camera);
    tap(...SPOT[0]);
    assert.equal(s.screens.picking, 0, 'the same spot as on the big one');
    tap(0.2, 0.25);
    assert.equal(s.screens.picking, null);
    scene.pickResult = { hit: true, pickedMesh: s.pieces.find(m => m.name === 'hull'), pickedPoint: {} };
    finger('tap');
    frames(100);
    assert.ok(!s.small.looking && scene.activeCamera === s.follow.camera);
  },
  async 'up in build mode or holding something he does not sit down'() {
    const { s, scene, finger, put, frames } = await ready();
    put(-15.4, -1.5, 'upper');
    frames(5);
    dash(s, scene, finger);
    Object.defineProperty(s.site.force, 'active', { value: true, configurable: true });
    frames(60);
    assert.ok(!s.cockpit.on);
  },
};
let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
