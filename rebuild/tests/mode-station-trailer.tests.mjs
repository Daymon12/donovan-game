// Tests trailer parking, box taps and launch through src/modes/station/trailer.js, src/modes/station/parking-pads.js and loading.js.
import { run, assert, enter, newSave, home, TUNING, fire } from './helpers/station-world.mjs';
import { aboardChickenIds } from '../src/core/inventory.js';

const step = (place, count = 420) => { for (let i = 0; i < count; i++) place.update(16); };

function driveUpToTrailer(s) {
  const spot = TUNING.trailerParking;
  s.jeepKit.board();
  s.jeepKit.drive.place(spot.x, spot.z + 90, spot.turn);
}

run({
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
  'the two station parking pads rotate independently and the ship ramp pads stay fixed': () => {
    const { s, save, place, gesture, moveTo, emblem, byKind } = enter();
    const shipPads = [s.layout.jeepSpot(), s.layout.trailerSpot()];
    assert.ok(s.trailer.park('station'));
    s.jeepKit.park.put(s.layout.jeepSpot('station'));
    const destinations = [{ x: 420, z: -385 }, { x: 300, z: -360 }];
    for (const [i, pad] of byKind('parking-pad').entries()) {
      gesture('hold', pad);
      assert.ok(s.force.active && emblem('rotate') && emblem('confirm'));
      fire(emblem('rotate'), 'click');
      const { x, z } = destinations[i];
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
    assert.equal(s.station.trailer.parking, 'ship');
    assert.equal(s.trailer.towing(), false);
  },
  'opening a trailer box exposes its contents, and double-click picks the selected chicken': () => {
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
    gesture('hold', hen.parent);
    assert.equal(s.force.active, false);
    doubleTap(hen.parent);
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
  'a fully packed jeep and trailer drive up the ramp and take off without using the ten ship slots': () => {
    const save = newSave(), station = home.homeOf(save);
    save.ship.slots = Array(10).fill(null);
    const spot = TUNING.trailerParking;
    save.chickens.push({ id: 'ace', xp: 18, soldier: true, at: 'station', roam: { station: station.id, x: spot.x - 70, z: spot.z + 90 } });
    const { s, place, tap } = enter(save);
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
    assert.equal(s.jeepKit.seats.seatOf('ace'), 'passenger');
    assert.ok(s.trailer.towing());
    const { x, z } = s.layout.rampPoint('foot'), turn = s.layout.get('ship').turn;
    s.jeepKit.drive.place(x, z - 18, turn);
    s.jeepKit.steer(s.layout.rampPoint('inside'));
    step(place);
    assert.equal(s.jeepKit.park.inside, true);
    assert.equal(s.ship.bay.open, false);
    assert.equal(s.trailer.node.parent, s.jeepKit.jeep);
    assert.equal(s.aboard, true);
    assert.equal(s.ship.jets.on, true);
    assert.deepEqual(save.ship.jeep.crew, ['jeep', 'ace']);
    assert.deepEqual(save.ship.trailer.slots.map(box => box.count), [5, 5, 5, 3]);
    assert.equal(save.ship.slots.filter(slot => slot === null).length, 10);
    assert.equal(aboardChickenIds(save.ship).length, 12);
    s.flight.goTo({ x: 520, z: -950 });
    step(place, 200);
    assert.ok(s.ship.position.y > TUNING.ship.y + TUNING.ship.lift);
    const reloaded = enter(structuredClone(save));
    assert.equal(reloaded.s.jeepKit.park.inside, true);
    assert.deepEqual(reloaded.save.ship.trailer.slots, save.ship.trailer.slots);
    assert.equal(reloaded.s.ship.bay.open, false);
    reloaded.s.loading.door();
    step(reloaded.place);
    assert.equal(reloaded.save.ship.trailer, undefined);
    assert.equal(reloaded.s.station.trailer.slots.filter(Boolean).length, 4);
    assert.equal(reloaded.s.followers.has('ace'), true);
  },
});
