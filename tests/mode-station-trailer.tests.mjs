// Tests trailer parking, box taps and launch through src/kit/site/trailer.js, src/kit/site/parking-pads.js and loading.js.
import { run, assert, enter, newSave, home, TUNING, RULES, fire } from './helpers/station-world.mjs';
import { aboardChickenIds } from '../src/core/inventory.js';
import { CRATE_SIZE } from '../src/core/shuttle.js';
import { BAY } from '../src/kit/ship/hangar.js';

const { SIZE } = await import('../src/kit/jeep.js');
const step = (place, count = 420) => { for (let i = 0; i < count; i++) place.update(16); };

// Six boxes stand at the back of the hold, two wide and three high, clear behind the trailer (S204).
function checkCrateBerths(s) {
  const loaded = s.loading.nodes(), size = CRATE_SIZE * TUNING.slots.fit, tail = -s.ship.size.h / 2, jeep = s.jeepKit.jeep;
  assert.equal(loaded.length, 6);
  assert.equal(new Set(loaded.map(box => Math.round(box.position.x))).size, 2, 'two wide');
  assert.equal(new Set(loaded.map(box => Math.round(box.position.y))).size, 3, 'three high');
  const trailerEnd = s.layout.inFrame('ship', jeep.position).z - SIZE.rear - (TUNING.trailer.stowed + 31.5) * jeep.scaling.z;
  for (const box of loaded) {
    assert.equal(box.parent, s.ship);
    assert.ok(box.position.z - size / 2 >= tail, 'inside the door');
    assert.ok(box.position.z + size / 2 <= trailerEnd, 'behind the trailer');
    assert.ok(box.position.y + size <= (BAY.floor + BAY.h) * TUNING.ship.cell / 40, 'under the roof');
  }
}

function driveUpToTrailer(s) {
  const spot = TUNING.trailerParking;
  s.jeepKit.board();
  s.jeepKit.drive.place(spot.x, spot.z + 90, spot.turn);
}

// Where a towed trailer's own point (u, v, w: across, up, along, in its units) is on the floor and how high, from the jeep's pose
// and the trailer's pose on it (it is parented to the jeep while towed).
function towedPoint(s, [u, v, w]) {
  const jeep = s.jeepKit.jeep, n = s.trailer.node, k = jeep.scaling.z;
  const turn = (a, b, x, y, z) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a), b];
  const yaw = ([x, y, z, b]) => [x * Math.cos(b) + z * Math.sin(b), y, -x * Math.sin(b) + z * Math.cos(b)];
  const [lx, ly, lz] = yaw(turn(n.rotation.x, n.rotation.y, u, v, w));
  const [x, y, z] = yaw(turn(jeep.rotation.x, jeep.rotation.y, (n.position.x + lx) * k, (n.position.y + ly) * k, (n.position.z + lz) * k));
  return { x: jeep.position.x + x, y: jeep.position.y + y, z: jeep.position.z + z };
}

// The jeep's back and the trailer as boxes on the floor, in the jeep's own units (kit/jeep.js buildBody, trailer.js makeTrailer):
// the spare wheel, the back bumper and bed, the back wheels and fenders, the rest; the trailer's bed and its wheels.
const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const JEEP_BOXES = [box(-10, 10, -56.3, -51), box(-26, 26, -53, -17), box(-30.5, 30.5, -43, -17), box(-30.5, 30.5, -17, 53.5)];
const TRAILER_BOXES = [box(-29.5, 29.5, -31, 31.5), box(-35, 35, -11, 11)];
const apart = (a, b) => [a, b].some(p => [0, 1].some(i => {
  const ax = p[i + 1][1] - p[i][1], az = p[i][0] - p[i + 1][0], along = q => q.map(([x, z]) => x * ax + z * az);
  return Math.max(...along(a)) < Math.min(...along(b)) || Math.max(...along(b)) < Math.min(...along(a));
}));
// The towed trailer's boxes where it is drawn now, in the jeep's frame (it is parented to the jeep while towed).
function trailerBoxes(s) {
  const { x, z } = s.trailer.node.position, turn = s.trailer.node.rotation.y, c = Math.cos(turn), t = Math.sin(turn);
  return TRAILER_BOXES.map(b => b.map(([u, v]) => [x + u * c + v * t, z - u * t + v * c]));
}

run({
  'the towed trailer rolls up the ramp behind the jeep and never sinks through the floor, and is long again out on the floor (S339)': () => {
    const { s, place, save } = enter(), k = s.jeepKit.jeep.scaling.z, gaps = [];
    assert.ok(s.trailer.park('ship'));
    step(place, 3);
    assert.equal(s.trailer.towing(), true);
    const hitchToMiddle = () => Math.hypot(s.trailer.node.position.x, s.trailer.node.position.z + SIZE.rear / k);
    assert.ok(Math.abs(hitchToMiddle() - TUNING.trailer.offset) < 0.5, 'on the floor it hangs on its long drawbar');
    s.loading.door();
    for (let i = 0; i < 620; i++) {
      place.update(16);
      for (const p of [[0, 10, -31], [0, 0, 0], [0, 10, 31]]) gaps.push(towedPoint(s, p).y); // (under its bed's ends, and its wheels)
    }
    assert.ok(s.jeepKit.park.inside && save.ship.trailer?.hitched);
    assert.ok(Math.min(...gaps) > -2, 'it went into the floor: ' + Math.min(...gaps).toFixed(1));
    assert.ok(Math.abs(hitchToMiddle() - TUNING.trailer.stowed) < 0.5, 'in the hold its drawbar is slid short');
    s.loading.door();
    step(place, 620);
    assert.ok(s.trailer.towing() || s.trailer.hitch(), 'out again, hitched');
    step(place, 2);
    assert.ok(Math.abs(hitchToMiddle() - TUNING.trailer.offset) < 0.5, 'out again, long');
  },
  'the towed trailer swings as far as it can either way and never goes into the jeep (S334)': () => {
    const { s, place } = enter(), kit = s.jeepKit;
    driveUpToTrailer(s);
    assert.ok(s.trailer.hitch());
    for (const side of [1, -1]) {
      kit.drive.place(0, -150, 0);
      step(place, 2);
      for (let i = 1; i <= 60; i++) { // (a turn far tighter than the jeep can drive, to swing it all the way)
        const turn = side * i * 0.08;
        kit.jeep.position.x += Math.sin(turn) * 2;
        kit.jeep.position.z += Math.cos(turn) * 2;
        kit.jeep.rotation.y = turn;
        s.trailer.update();
      }
      assert.ok(Math.abs(s.trailer.bend) > 0.3, 'it swung: ' + s.trailer.bend);
      const boxes = trailerBoxes(s);
      assert.ok(JEEP_BOXES.every(j => boxes.every(b => apart(j, b))), 'the trailer is inside the jeep at bend ' + s.trailer.bend);
    }
  },
  'backing up with the trailer on, the jeep stops when the trailer jackknifes, and does not back on (S332)': () => {
    const { s, place } = enter(), kit = s.jeepKit;
    driveUpToTrailer(s);
    assert.ok(s.trailer.hitch());
    kit.drive.place(0, -150, 0);
    step(place, 2);
    for (let i = 1; i <= 60; i++) { // (swung all the way round by a turn far tighter than the jeep can drive, as in S334)
      kit.jeep.position.x += Math.sin(i * 0.08) * 2;
      kit.jeep.position.z += Math.cos(i * 0.08) * 2;
      kit.jeep.rotation.y = i * 0.08;
      s.trailer.update();
    }
    kit.drive.place(kit.jeep.position.x, kit.jeep.position.z, kit.jeep.rotation.y);
    assert.ok(s.trailer.jackknifed, 'it jackknifed: ' + s.trailer.bend);
    const yaw = kit.jeep.rotation.y;
    const back = () => kit.steer({ x: kit.jeep.position.x - Math.sin(yaw) * 300, z: kit.jeep.position.z - Math.cos(yaw) * 300 }); // (behind it)
    step(place, 5);
    const at = { x: kit.jeep.position.x, z: kit.jeep.position.z };
    assert.equal(kit.drive.moving, false, 'the jeep stopped');
    back();
    step(place, 60);
    assert.ok(Math.hypot(kit.jeep.position.x - at.x, kit.jeep.position.z - at.z) < 3, 'backing again, it stays stopped');
    kit.steer({ x: kit.jeep.position.x, z: kit.jeep.position.z + 200 });
    step(place, 60);
    assert.ok(kit.jeep.position.z > at.z + 20, 'it drives forwards out of it');
  },
  'backing up with the trailer on, the trailer goes where he points and never jackknifes (S360)': () => {
    for (const side of [1, -1]) {
      const { s, place } = enter(), kit = s.jeepKit;
      driveUpToTrailer(s);
      assert.ok(s.trailer.hitch());
      kit.drive.place(0, -150, 0);
      step(place, 2);
      const goal = { x: side * 150, z: -430 }; // (well behind it and off to one side)
      let most = 0;
      for (let i = 0; i < 90; i++) { // (a finger held there: steered again every few frames)
        kit.steer(goal);
        step(place, 8);
        most = Math.max(most, Math.abs(s.trailer.bend));
        assert.equal(s.trailer.jackknifed, false, `side ${side}: it jackknifed at frame ${i * 8}`);
      }
      const at = s.trailer.middle;
      assert.ok(most <= TUNING.trailer.backBend + 0.05, `side ${side}: it swung too far: ${most.toFixed(2)}`);
      assert.ok(Math.hypot(at.x - goal.x, at.z - goal.z) < 40, `side ${side}: the trailer is at ${at.x.toFixed(0)}, ${at.z.toFixed(0)}`);
    }
  },
  'backing with the trailer toward a held finger that keeps moving back, it rolls smoothly and never stops and starts (S360)': () => {
    const { s, place } = enter(), kit = s.jeepKit;
    driveUpToTrailer(s);
    assert.ok(s.trailer.hitch());
    kit.drive.place(0, -150, 0);
    step(place, 2);
    const goal = { x: 10, z: s.trailer.middle.z - 30 }, speeds = [];
    for (let i = 0; i < 90; i++) { // (the camera follows the jeep, so a still finger points ever further back)
      goal.z -= 1.6;
      kit.steer(goal);
      place.update(16);
      speeds.push(kit.drive.speed);
    }
    const jumps = speeds.slice(1).map((v, i) => v - speeds[i]);
    assert.ok(Math.min(...jumps) > -8, 'it braked hard: ' + Math.min(...jumps).toFixed(0));
    assert.ok(Math.min(...speeds.slice(20)) > 5, 'it stopped: ' + Math.min(...speeds.slice(20)).toFixed(0));
  },
  'a finger held beside the trailer keeps the rig rolling till it gets there, never stopping and starting (S360)': () => {
    for (const [x, z] of [[150, -250], [-150, -250], [150, -200]]) {
      const { s, place } = enter(), kit = s.jeepKit;
      driveUpToTrailer(s);
      assert.ok(s.trailer.hitch());
      kit.drive.place(0, -150, 0);
      step(place, 2);
      const near = () => Math.min(Math.hypot(kit.jeep.position.x - x, kit.jeep.position.z - z),
        Math.hypot(s.trailer.middle.x - x, s.trailer.middle.z - z));
      let stalled = 0;
      for (let i = 0; i < 200; i++) {
        kit.steer({ x, z });
        place.update(16);
        if (kit.drive.speed < 1 && near() > 40) stalled++;
        assert.ok(!(kit.drive.reversing && s.trailer.jackknifed), `${x}, ${z}: it jackknifed backing`);
      }
      assert.ok(stalled <= 2, `${x}, ${z}: it stood still ${stalled} frames, ${near().toFixed(0)} away`);
      assert.ok(near() <= 40, `${x}, ${z}: it never got there: ${near().toFixed(0)} away`);
    }
  },
  'a post that the trailer clips, backing past it, does not stop the jeep: the trailer swings aside past it (S361)': () => {
    const { s, place } = enter(), kit = s.jeepKit;
    driveUpToTrailer(s);
    assert.ok(s.trailer.hitch());
    kit.drive.place(0, -150, 0);
    step(place, 2);
    s.blockers.add({ x: 44, z: s.trailer.middle.z - 80, r: 11, h: 100 }); // (clear of the jeep's side, in the wider trailer's way)
    let stalled = 0;
    for (let i = 0; i < 70; i++) {
      kit.steer({ x: 0, z: -440 });
      place.update(16);
      if (i > 15 && kit.drive.speed < 1) stalled++;
    }
    assert.ok(kit.jeep.position.z < -260, 'it got past: ' + kit.jeep.position.z.toFixed(0));
    assert.ok(stalled < 3, `it stood still ${stalled} frames`);
  },
  'backing from the jeep\'s tail with the trailer on backs the trailer straight (S161, S360)': () => {
    const { s, place } = enter(), kit = s.jeepKit;
    driveUpToTrailer(s);
    assert.ok(s.trailer.hitch());
    kit.drive.place(0, -150, 0);
    step(place, 2);
    const before = s.trailer.middle;
    assert.ok(kit.reverseFromTail({ x: 0, z: -150 - SIZE.rear }));
    step(place, 120);
    const after = s.trailer.middle;
    assert.ok(before.z - after.z > 20, 'it backed up: ' + (before.z - after.z).toFixed(1));
    assert.ok(Math.abs(after.x - before.x) < 5 && Math.abs(s.trailer.bend) < 0.05, 'straight back');
  },
  'a jeep and trailer put on the ship squares snap together, and stay apart if unhitched there (S209)': () => {
    const { s, place } = enter();
    s.trailer.park('ship');
    step(place, 3);
    assert.ok(s.jeepKit.park.onSquare);
    assert.equal(s.trailer.towing(), true);
    s.trailer.hitch();
    step(place, 10);
    assert.equal(s.trailer.towing(), false, 'unhitched by hand: it stays off');
  },
  'backing the jeep onto the trailer hitches it; driving past forwards does not (S209)': () => {
    const { s } = enter(), kit = s.jeepKit, spot = TUNING.trailerParking;
    kit.board();
    const at = s.trailer.node.position;
    const roll = (z, dz) => {
      kit.drive.place(at.x, z, 0);
      s.trailer.update();
      kit.jeep.position.z += dz;
      s.trailer.update();
    };
    roll(at.z + 116, 2);
    assert.equal(s.trailer.towing(), false, 'driving off forwards');
    roll(at.z + 160, -2);
    assert.equal(s.trailer.towing(), false, 'backing, still short of it');
    roll(at.z + 116, -2);
    assert.equal(s.trailer.towing(), true, String(spot.turn));
  },
  'the trailer swings on its hitch as the jeep turns, and straightens in a straight run (S206)': () => {
    const { s, place } = enter(), kit = s.jeepKit, spot = TUNING.trailerParking;
    driveUpToTrailer(s);
    assert.ok(s.trailer.hitch());
    kit.drive.place(0, -250, 0);
    step(place, 2);
    for (let i = 1; i <= 30; i++) {
      const turn = i * 0.05;
      kit.jeep.position.x += Math.sin(turn) * 3;
      kit.jeep.position.z += Math.cos(turn) * 3;
      kit.jeep.rotation.y = turn;
      s.trailer.update();
    }
    assert.ok(s.trailer.node.rotation.y < -0.2, 'it trails behind the turn: ' + s.trailer.node.rotation.y);
    for (let i = 0; i < 200; i++) {
      kit.jeep.position.x += Math.sin(1.5) * 3;
      kit.jeep.position.z += Math.cos(1.5) * 3;
      s.trailer.update();
    }
    assert.ok(Math.abs(s.trailer.bend) < 0.05, 'straight again');
  },
  'a trailer on the ship square goes in hitched with the jeep, though it was not hitched before (S205)': () => {
    const { s, place, save } = enter();
    assert.ok(s.trailer.park('ship') !== false);
    assert.equal(s.trailer.towing(), false);
    s.loading.load();
    step(place, 900);
    assert.equal(s.jeepKit.park.inside, true);
    assert.ok(save.ship.trailer, 'the trailer is aboard');
    assert.equal(s.trailer.node.parent, s.jeepKit.jeep);
  },
  'the ship trailer rectangle follows the jeep rectangle and snaps a trailer dropped onto it': () => {
    const { s, scene, save, place, gesture, moveTo } = enter();
    const jeep = s.layout.jeepSpot(), pad = s.layout.trailerSpot();
    assert.equal(pad.x, jeep.x);
    assert.ok(pad.z + pad.d / 2 < jeep.z - jeep.d / 2);
    step(place, 1);
    assert.equal(scene.meshes.filter(n => n.name === 'shipTrailerSquare' && n.enabled).length, 4);
    gesture('hold', s.trailer.node);
    const at = { x: pad.x + 14, z: pad.z - 10 };
    moveTo(s.trailer.node, at.x, at.z);
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(n => n.name === 'floor'), pickedPoint: at };
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    assert.equal(s.force.active, false);
    assert.equal(s.station.trailer.parking, 'ship');
    assert.deepEqual([s.trailer.node.position.x, s.trailer.node.position.z, s.trailer.node.rotation.y], [pad.x, pad.z, pad.turn]);
    const reopened = enter(structuredClone(save));
    assert.deepEqual(reopened.s.trailer.position(), s.trailer.position());
  },
  'the station parking pads rotate independently and the ship ramp pads stay fixed': () => {
    const { s, save, place, gesture, moveTo, emblem, byKind } = enter();
    const shipPads = [s.layout.jeepSpot(), s.layout.trailerSpot()];
    assert.ok(s.trailer.park('station'));
    s.jeepKit.park.put(s.layout.jeepSpot('station'));
    const destinations = { 'station-tractor-parking': { x: 180, z: -380 }, 'station-jeep-parking': { x: 420, z: -385 },
      'station-trailer-parking': { x: 300, z: -360 } }; // (the tractor's first, out of the jeep's way, S340)
    const pads = Object.keys(destinations).map(id => byKind('parking-pad').find(pad => pad.parkingId === id));
    for (const pad of pads) {
      gesture('hold', pad);
      assert.ok(s.force.active && emblem('rotate') && emblem('confirm'));
      fire(emblem('rotate'), 'click');
      const { x, z } = destinations[pad.parkingId];
      moveTo(pad, x, z);
      fire(emblem('confirm'), 'click');
      step(place, 3);
      assert.equal(s.force.active, false);
      const at = s.layout.parkingSpot(pad.parkingId);
      assert.deepEqual([at.x, at.z, at.turn], [x, z, Math.PI / 2]);
      assert.deepEqual([s.layout.jeepSpot(), s.layout.trailerSpot()], shipPads);
    }
    assert.deepEqual([s.jeepKit.jeep.position.x, s.jeepKit.jeep.position.z, s.jeepKit.jeep.rotation.y], [420, -385, Math.PI / 2]);
    assert.deepEqual([s.trailer.node.position.x, s.trailer.node.position.z, s.trailer.node.rotation.y], [300, -360, Math.PI / 2]);
    const reopened = enter(structuredClone(save)), restored = reopened.s;
    assert.deepEqual(restored.layout.jeepSpot('station'), s.layout.jeepSpot('station'));
    assert.deepEqual(restored.layout.trailerSpot('station'), s.layout.trailerSpot('station'));
    assert.equal(restored.parkingPads.at(restored.layout.jeepSpot()), undefined);
    assert.equal(restored.parkingPads.at(restored.layout.trailerSpot()), undefined);
  },
  'ship parking ignores positions saved by the earlier movable ramp-pad preview': () => {
    const save = newSave();
    home.homeOf(save).layout = {
      'jeep-parking': { x: 300, z: -345, turn: Math.PI / 2 },
      'trailer-parking': { x: 220, z: -410, turn: Math.PI / 2 },
    };
    const { s } = enter(save);
    assert.equal(s.layout.jeepSpot().x, s.layout.get('ship').x);
    assert.equal(s.layout.jeepSpot().turn, s.layout.get('ship').turn);
    assert.equal(s.layout.trailerSpot().x, s.layout.get('ship').x);
  },
  'the ramp loads a trailer staged behind the parked jeep and parks it there again after unloading': () => {
    const { s, place, save } = enter();
    assert.ok(s.trailer.park('ship'));
    s.loading.door();
    step(place, 620);
    assert.ok(s.jeepKit.park.inside && save.ship.trailer?.hitched);
    assert.equal(save.ship.trailer.returnToShipParking, true);
    s.loading.door();
    step(place, 620);
    assert.equal(save.ship.trailer, undefined);
    assert.equal(s.station.trailer.returnToShipParking, true);
    assert.equal(s.trailer.towing(), true, 'back on the two squares, they snap together (S209)');
  },
  'opening a trailer box shows its chickens; a double tap leaves them, the Force lifts the chosen one (S418)': () => {
    const { s, save, scene, gesture, doubleTap, byKind } = enter();
    for (const who of ['c1', 'c2']) {
      const i = save.ship.slots.findIndex(slot => slot?.who === who);
      assert.ok(home.fromShip(save, i));
      assert.ok(s.trailer.exchange());
    }
    const box = scene.nodes.find(n => n.kind === 'trailer-box');
    const at = s.trailer.position();
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.parent?.parent === box), pickedPoint: at };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    assert.equal(byKind('crate-item').filter(n => n.occupied).length, 2);
    const hen = scene.nodes.find(n => n.who === 'c2' && n.parent?.kind === 'crate-item');
    doubleTap(hen.parent);
    assert.equal(save.hands, null, 'a double tap never takes a chicken out (S418)');
    gesture('hold', hen.parent);
    assert.equal(s.force.active, true, 'the Force does');
    assert.equal(save.hands?.who, 'c2');
    assert.equal(s.station.trailer.slots[0]?.who, 'c1');
    assert.equal(s.station.trailer.slots[0]?.count, 1);
  },
  'the Force moves the loaded trailer and snaps it back to its own square': () => {
    const { s, save, gesture, moveTo, scene, place } = enter();
    save.hands = { item: 'rock', count: 3 };
    assert.ok(s.trailer.exchange());
    const node = s.trailer.node;
    gesture('hold', node);
    assert.ok(s.force.active && s.trailer.floating);
    assert.ok(node.position.y > 35, 'trailer stays floating through station updates');
    moveTo(node, 220, -315);
    const floor = scene.meshes.find(m => m.name === 'floor');
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: 220, z: -315, y: 0 } };
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    step(place, 5);
    assert.equal(s.force.active, false);
    assert.deepEqual(s.station.trailer.at, { x: 220, z: -315, turn: 0 });
    gesture('hold', node);
    const square = TUNING.trailerParking;
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: square.x + 6, z: square.z, y: 0 } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    assert.equal(s.station.trailer.at, null);
    assert.equal(s.station.trailer.slots[0].count, 3);
  },
  'a Force-held crate loads into the trailer by tap or by dropping over the bed': () => {
    const { s, save, gesture, moveTo, tap, scene, byKind } = enter();
    const crates = () => byKind('slot').filter(n => save.ship.slots[n.slot]?.item === 'rock');
    gesture('hold', crates()[0]);
    assert.ok(s.force.active);
    tap(s.trailer.node);
    assert.equal(s.force.active, false);
    assert.equal(s.station.trailer.slots[0].item, 'rock');
    const { x, z } = s.trailer.position();
    const box = scene.nodes.find(n => n.kind === 'trailer-box');
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.parent?.parent === box), pickedPoint: { x, z, y: 0 } };
    s.actions.handle({ type: 'hold', x: 5, y: 5 });
    assert.ok(s.force.active);
    const held = s.cargo.nodes().find(n => n.kind === 'held');
    moveTo(held, x, z);
    const floor = scene.meshes.find(m => m.name === 'floor');
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x, z, y: 0 } };
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    assert.equal(s.force.active, false);
    assert.equal(s.station.trailer.slots[0].item, 'rock');
    assert.equal(save.hands, null);
  },
  'tap the trailer square to park and unhitch the loaded trailer': () => {
    const { s, scene, save, place, tap, doubleTap } = enter();
    const spot = TUNING.trailerParking;
    step(place, 1);
    assert.equal(scene.meshes.filter(m => m.name === 'trailerSquare').length, 4);
    assert.equal(s.trailer.node.parent, null);
    save.hands = { item: 'rock', count: 3 };
    tap(s.trailer.node);
    assert.equal(save.hands, null);
    assert.equal(s.station.trailer.slots[0].count, 3);
    driveUpToTrailer(s);
    tap(s.trailer.node);
    assert.equal(s.trailer.node.parent, s.jeepKit.jeep);
    tap({ position: spot }, spot);
    assert.equal(s.trailer.node.parent, null);
    assert.deepEqual([s.trailer.node.position.x, s.trailer.node.position.z], [spot.x, spot.z]);
    assert.equal(s.station.trailer.slots[0].count, 3);
    s.jeepKit.leave();
    const box = scene.nodes.find(n => n.kind === 'trailer-box');
    doubleTap(box, spot);
    assert.deepEqual(save.hands, { item: 'rock', count: 3 });
  },
  'the jeep and four trailer crates fly with all six cargo berths full': () => {
    const save = newSave(), station = home.homeOf(save);
    save.ship.slots.fill(null);
    for (let i = 0; i < save.ship.slots.length; i++) {
      save.hands = { item: 'rock', count: i % 5 + 1 };
      assert.ok(home.backIntoShip(save, i, station));
    }
    const spot = TUNING.trailerParking;
    save.chickens.push({ id: 'ace', xp: 18, soldier: true, at: 'station', roam: { station: station.id, x: spot.x - 70, z: spot.z + 90 } });
    const { s, place, tap } = enter(save);
    const circles = s.cargo.nodes().filter(n => n.kind === 'slot').map(n => s.layout.inFrame('ship', n.position));
    for (const side of [-1, 1]) {
      const row = circles.filter(p => Math.sign(p.x) === side);
      assert.equal(row.length, RULES.shipSlotsDefault / 2);
      assert.ok(row.every(p => p.x === row[0].x), 'three circles in a row each side');
    }
    for (let i = 0; i < 10; i++) {
      save.chickens.push({ id: `p${i}`, xp: i % 2 ? 12 : 0, at: 'hands' });
      save.hands = { item: 'chicken', count: 1, who: `p${i}` };
      assert.ok(s.trailer.exchange());
    }
    for (const count of [5, 3]) {
      save.hands = { item: 'rock', count };
      assert.ok(s.trailer.exchange());
    }
    driveUpToTrailer(s);
    tap(s.trailer.node);
    assert.equal(s.jeepKit.seats.seatOf('hen'), 'passenger', 'the jeep\'s own chicken has the one chicken seat');
    assert.equal(s.jeepKit.seats.seatOf('ace'), null, 'none for the veteran, the trailer being full: it stays (S602)');
    assert.ok(s.trailer.towing());
    const { x, z } = s.layout.rampPoint('foot'), turn = s.layout.get('ship').turn;
    s.jeepKit.drive.place(x, z - 18, turn);
    s.jeepKit.steer(s.layout.rampPoint('inside'));
    step(place, 680);
    assert.equal(s.jeepKit.park.inside, true);
    assert.equal(s.ship.bay.open, false);
    assert.equal(s.trailer.node.parent, s.jeepKit.jeep);
    assert.equal(s.aboard, true);
    assert.equal(s.ship.jets.on, true);
    assert.deepEqual(save.ship.jeep.crew, ['jeep']);
    assert.deepEqual(save.ship.trailer.slots.map(box => box.count), [5, 5, 5, 3]);
    assert.equal(s.trailer.boxes().length, 4);
    checkCrateBerths(s);
    assert.equal(aboardChickenIds(save.ship).length, 11);
    s.flight.goTo({ x: 520, z: -950 });
    step(place, 200);
    assert.ok(s.ship.position.y > TUNING.ship.y + TUNING.ship.lift);
    const reloaded = enter(structuredClone(save));
    assert.equal(reloaded.s.jeepKit.park.inside, true);
    assert.deepEqual(reloaded.save.ship.slots, save.ship.slots);
    assert.deepEqual(reloaded.save.ship.trailer.slots, save.ship.trailer.slots);
    assert.equal(reloaded.s.ship.bay.open, false);
    reloaded.s.loading.door();
    step(reloaded.place, 680);
    assert.equal(reloaded.save.ship.trailer, undefined);
    assert.equal(reloaded.s.station.trailer.slots.filter(Boolean).length, 4);
    assert.equal(reloaded.s.cargo.nodes().filter(n => n.kind === 'slot' && n.item).length, RULES.shipSlotsDefault);
    assert.equal(reloaded.s.followers.has('ace'), true);
  },
});
