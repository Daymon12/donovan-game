// Tests the tractor (S218: a riding mower) and the trailer's ramp (S219): src/kit/site/tractor.js, the save's rules in
// src/core/tractor.js, and the trailer carrying either its four boxes or the tractor, never both (S220).
import { run, assert, enter, newSave, home, TUNING } from './helpers/site-world.mjs';
import { trailerOf, packTrailer } from '../src/core/trailer.js';
import { parkInTrailer, tractorIn } from '../src/core/tractor.js';
import { TUNING as JEEP } from '../src/kit/jeep.js';

const step = (place, count = 420) => { for (let i = 0; i < count; i++) place.update(16); };

// A point in the trailer's own frame (x across, z towards its drawbar, in trailer units) as a point on the floor.
function onTrailer(s, lx, lz) {
  const { x, z, turn, k } = s.trailer.frame();
  return { x: x + (lx * Math.cos(turn) + lz * Math.sin(turn)) * k, z: z + (-lx * Math.sin(turn) + lz * Math.cos(turn)) * k };
}

// He gets on the tractor standing at (lx, lz) of the trailer's frame, facing turn (from the trailer's way), and drives to (tx, tz).
function driveTractor({ s, place }, [lx, lz, turn], [tx, tz], frames = 420) {
  const from = onTrailer(s, lx, lz);
  s.tractor.board();
  s.tractor.drive.place(from.x, from.z, s.trailer.frame().turn + turn);
  s.tractor.steer(onTrailer(s, tx, tz));
  step(place, frames);
}

// A finger held on the floor at (x, z), then slid to each next spot (S331: the controls see it like the jeep's).
function holdFloor({ s, scene, place }, spots) {
  const floor = scene.meshes.find(m => m.name === 'floor');
  spots.forEach(([x, z], i) => {
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x, y: 0, z } };
    s.actions.handle({ type: i ? 'holdMove' : 'hold', x: 5, y: 5 });
    step(place, 90);
  });
  s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
}

run({
  'he steers the tractor like the jeep: a press and hold on the floor drives it to the finger and it follows the finger (S331)': () => {
    const world = enter(), { s } = world, { x, z } = s.tractor.node.position;
    s.tractor.board();
    holdFloor(world, [[x, z + 160], [x + 160, z + 160]]);
    assert.equal(s.tractor.driving, true, 'a hold on the floor does not get him off');
    assert.ok(s.tractor.node.position.z > z + 60, 'it drove towards the finger');
    assert.ok(s.tractor.node.position.x > x + 20, 'and turned after it as it slid');
  },
  'a tap on the back of the tractor backs it up, as on the jeep (S331, S161)': () => {
    const { s, tap } = enter(), { x, z } = s.tractor.node.position;
    s.tractor.board();
    tap(s.tractor.node, { x, y: 10, z: z - 20 });
    assert.equal(s.tractor.driving, true);
    assert.ok(s.tractor.node.position.z < z - 15, 'it backed up');
    assert.ok(Math.abs(s.tractor.node.rotation.y) < 0.01, 'still facing the same way');
  },
  'the tractor turns as quickly as the jeep (S331)': () => {
    const { s, place } = enter(), { x, z } = s.tractor.node.position;
    s.tractor.board();
    s.tractor.steer({ x: x + 200, z });
    step(place, 10);
    assert.ok(Math.abs(s.tractor.node.rotation.y - JEEP.turn * 0.16) < 1e-6, `turned ${s.tractor.node.rotation.y}`);
  },
  'a new player finds the tractor parked in the station, and the trailer has a ramp down at its back (S218, S219)': () => {
    const { s, save, scene } = enter();
    assert.equal(s.tractor.node.kind, 'tractor');
    const pad = s.layout.parkingOf('tractor');
    assert.deepEqual([s.tractor.node.position.x, s.tractor.node.position.z], [pad.x, pad.z], 'on its own parking space (S340)');
    assert.deepEqual(home.homeOf(save).tractor, { at: null });
    assert.ok(scene.meshes.some(m => m.name === 'mower-seat'), 'it is a riding mower');
    assert.ok(scene.meshes.some(m => m.name === 'trailer-ramp'));
    assert.equal(s.trailer.rampDown, true);
  },
  'driving the tractor up the ramp from behind parks it in the trailer, and he climbs out (S219)': () => {
    const world = enter(), { s, save } = world;
    driveTractor(world, [0, -110, 0], [0, 10]);
    assert.ok(tractorIn(trailerOf(save, s.station)), 'parked in the trailer');
    assert.equal(s.tractor.node.parent, s.trailer.node);
    assert.equal(s.tractor.driving, false);
    assert.notEqual(s.player.enabled, false, 'he is on foot again');
    assert.equal(s.station.tractor, undefined);
  },
  'driving across in front of the trailer does not snap the tractor into it: only the ramp takes it in (S335)': () => {
    const world = enter(), { s, save } = world;
    driveTractor(world, [-120, 70, Math.PI / 2], [120, 70]);
    assert.equal(tractorIn(trailerOf(save, s.station)), null, 'it is not in the trailer');
    assert.equal(s.tractor.driving, true, 'he is still driving');
    const p = s.tractor.node.position, end = onTrailer(s, 120, 70);
    assert.ok(Math.hypot(p.x - end.x, p.z - end.z) < 20, 'it drove on past');
  },
  "a tap on the tractor's parking space drives it back there and parks it, and the save keeps it there (S340)": () => {
    const { s, save, place, tap } = enter(), pad = s.layout.parkingOf('tractor');
    s.tractor.board();
    s.tractor.steer({ x: pad.x - 200, z: pad.z + 150 });
    step(place, 300);
    s.tractor.leave();
    assert.ok(Math.hypot(s.tractor.node.position.x - pad.x, s.tractor.node.position.z - pad.z) > 100, 'driven off it');
    tap(s.parkingPads.nodeOf('tractor'), { x: pad.x, y: 0, z: pad.z });
    step(place, 600);
    assert.ok(Math.hypot(s.tractor.node.position.x - pad.x, s.tractor.node.position.z - pad.z) < 2, 'back on its space');
    assert.deepEqual(home.homeOf(save).tractor, { at: null }, 'saved as on its own space');
  },
  'let go with the Force near its parking space, the tractor snaps square onto it, like the jeep (S342)': () => {
    const { s, save, scene, place, gesture, moveTo } = enter(), pad = s.layout.parkingOf('tractor');
    s.station.tractor.at = { x: pad.x - 200, z: pad.z + 150, turn: 1 }; // (standing away from it)
    step(place, 1);
    gesture('hold', s.tractor.node);
    assert.ok(s.tractor.floating);
    const near = { x: pad.x + 40, z: pad.z - 30 };
    moveTo(s.tractor.node, near.x, near.z);
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.name === 'floor'), pickedPoint: { ...near, y: 0 } };
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    const p = s.tractor.node.position;
    assert.deepEqual([p.x, p.z, s.tractor.node.rotation.y], [pad.x, pad.z, pad.turn], 'square on its space');
    assert.deepEqual(home.homeOf(save).tractor, { at: null });
  },
  'driven onto its parking space, the tractor snaps square onto it when he gets off (S342)': () => {
    const { s, save, place } = enter(), pad = s.layout.parkingOf('tractor');
    s.tractor.board();
    s.tractor.drive.place(pad.x + 12, pad.z - 10, 0.4);
    step(place, 2);
    s.tractor.leave();
    const p = s.tractor.node.position;
    assert.deepEqual([p.x, p.z, s.tractor.node.rotation.y], [pad.x, pad.z, pad.turn], 'square on its space');
    assert.deepEqual(home.homeOf(save).tractor, { at: null });
  },
  'backing it up the ramp parks it too, facing out (S219)': () => {
    const world = enter(), { s, save } = world;
    driveTractor(world, [0, -110, Math.PI], [0, 10]);
    assert.equal(tractorIn(trailerOf(save, s.station))?.turn, Math.PI);
  },
  'the trailer\'s side stops the tractor: it goes in only by the ramp': () => {
    const world = enter(), { s, save } = world;
    driveTractor(world, [110, 0, -Math.PI / 2], [0, 0]);
    assert.equal(tractorIn(trailerOf(save, s.station)), null);
    const { x, z } = s.tractor.node.position, mid = s.trailer.frame();
    assert.ok(Math.hypot(x - mid.x, z - mid.z) > 50, 'it stopped at the side');
  },
  'with the Force he sets the tractor on the trailer and it parks inside (S219)': () => {
    const { s, save, scene, gesture, moveTo } = enter();
    gesture('hold', s.tractor.node);
    assert.ok(s.force.active && s.tractor.floating);
    const { x, z } = s.trailer.frame();
    moveTo(s.tractor.node, x, z);
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.name === 'floor'), pickedPoint: { x, z, y: 0 } };
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    assert.equal(s.force.active, false);
    assert.ok(tractorIn(trailerOf(save, s.station)));
    assert.equal(s.tractor.node.parent, s.trailer.node);
  },
  'the Force sets the tractor down on the floor where he lets go, and it stays there': () => {
    const { s, save, scene, gesture, moveTo } = enter();
    gesture('hold', s.tractor.node);
    moveTo(s.tractor.node, -100, -330);
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.name === 'floor'), pickedPoint: { x: -100, z: -330, y: 0 } };
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    assert.deepEqual([s.station.tractor.at.x, s.station.tractor.at.z], [-100, -330]);
    const again = enter(structuredClone(save));
    assert.deepEqual([again.s.tractor.node.position.x, again.s.tractor.node.position.z], [-100, -330]);
  },
  'the trailer takes its four boxes or the tractor, never both (S220)': () => {
    const save = newSave(), station = home.homeOf(save);
    save.hands = { item: 'rock', count: 2 };
    assert.ok(packTrailer(save, station));
    assert.equal(parkInTrailer(save, station), false, 'a box in it: no tractor');
    save.hands = trailerOf(save, station).slots[0];
    trailerOf(save, station).slots[0] = null;
    assert.ok(parkInTrailer(save, station));
    assert.equal(packTrailer(save, station), false, 'the tractor in it: no box');
    assert.deepEqual(save.hands, { item: 'rock', count: 2 }, 'still in his arms');
  },
  'a trailer with a box in it stops a tractor driven at its ramp (S220)': () => {
    const world = enter(), { s, save } = world;
    save.hands = { item: 'rock', count: 2 };
    assert.ok(packTrailer(save, s.station));
    s.trailer.refresh();
    driveTractor(world, [0, -110, 0], [0, 10]);
    assert.equal(tractorIn(trailerOf(save, s.station)), null);
    assert.equal(s.tractor.node.parent, null);
  },
  'he drives the tractor back down the ramp and out, and it stays where he gets off (S219)': () => {
    const world = enter(), { s, save, place } = world;
    driveTractor(world, [0, -110, 0], [0, 10]);
    s.tractor.board();
    assert.equal(s.tractor.driving, true);
    s.tractor.steer(onTrailer(s, 0, -150));
    step(place, 420);
    assert.equal(tractorIn(trailerOf(save, s.station)), null);
    assert.equal(s.tractor.node.parent, null);
    s.tractor.leave();
    const { x, z } = s.tractor.node.position;
    assert.deepEqual([s.station.tractor.at.x, s.station.tractor.at.z], [x, z]);
  },
  'the trailer with the tractor in it goes into the ship with the jeep and comes back out with it (S220)': () => {
    const world = enter(), { s, save, place } = world;
    driveTractor(world, [0, -110, 0], [0, 10]);
    assert.ok(s.trailer.park('ship'));
    s.loading.door();
    step(place, 620);
    assert.ok(tractorIn(save.ship.trailer), 'aboard in the trailer');
    assert.equal(s.trailer.rampDown, false, 'the ramp is up while it travels');
    const reloaded = enter(structuredClone(save));
    assert.equal(reloaded.s.tractor.node.parent, reloaded.s.trailer.node);
    reloaded.s.loading.door();
    step(reloaded.place, 620);
    assert.ok(tractorIn(reloaded.s.station.trailer));
  },
});
