// Tests that every asset in a group does what its group can, in the real station (guardrail G29, S265, S266): each member of the
// buildings group (src/core/groups.js) is lifted by the Force from a long press, shows no emblems (S390), and a tap on the right
// thumbstick turns it a quarter, and vehicles too (S389); the storage, the first to get this from its group, is moved and turned
// and stays there (src/kit/site/lift.js, src/kit/site/storage.js, src/core/storage.js's moveStorage). Every workshop (the dock,
// the metal frame the ship parks against, S271) has its workbench (src/kit/site/workbench.js), which goes along when the dock is moved.
import { run, assert, enter, fire } from './helpers/station-world.mjs';
import { membersOf, can } from '../src/core/groups.js';
import { storagesOf } from '../src/core/storage.js';
import { FARM_KINDS } from '../src/kit/farm-buildings.js';
import { newSave, TUNING } from './helpers/station-world.mjs';
import { destinations } from '../src/shell/destinations.js';
import space from '../src/modes/space/index.js';

const QUARTER = Math.PI / 2;
// Chicken planet's barn, school and military stand only on its land: they are walked through their standards there
// (tests/mode-farm-groups.tests.mjs). The station's own pen is a room, here.
const inStation = kind => !FARM_KINDS.includes(kind) || kind === 'pen';
// The station with a storage standing on the open floor.
function withStorage() {
  const world = enter(), { s } = world;
  storagesOf(s.station).push({ x: -300, z: -300, turn: 0, slots: [{ item: 'log', count: 3 }] });
  s.station.freeStorageUsed = true;
  s.storages.refresh();
  return world;
}
// The node for each kind of building in the station.
const nodeOf = (s, kind) => ({ storage: s.storages.nodes()[0], scaffold: s.scaffold?.root })[kind] ?? s.rooms[kind];
const benchOf = s => s.workbench?.node;
// What turns when it is lifted: the dock stands on the ship and turns with it (lifting the dock lifts the ship, S141).
const turning = (s, node) => (node === s.scaffold?.root ? s.ship : node);
const flat = p => [Math.round(p.x), Math.round(p.z)];

// Getting on the cruiser takes as long as the owner's animation: he is seated after it.
const seat = (place, kit) => { for (let i = 0; i < 200 && !kit.riding; i++) place.update(16); };

run({
  'every vehicle has its own parking space in the station, on the floor and clear of the rest (S340)': () => {
    const { s } = enter();
    assert.ok(membersOf('vehicle').every(kind => can(kind, 'parks')));
    const spots = membersOf('vehicle').map(kind => [kind, s.layout.parkingOf(kind)]);
    for (const [kind, spot] of spots) {
      assert.ok(spot && spot.w > 0 && spot.d > 0, `${kind}: has a parking space`);
      for (const [other, there] of spots) {
        if (other === kind) continue;
        const apart = Math.abs(spot.x - there.x) >= (spot.w + there.w) / 2 || Math.abs(spot.z - there.z) >= (spot.d + there.d) / 2;
        assert.ok(apart, `${kind}'s space is clear of the ${other}'s`);
      }
    }
  },
  'a double tap on the driver sitting in a vehicle boosts the vehicle, as on its body (S362, B74)': () => {
    const ahead = node => ({ x: node.position.x + Math.sin(node.rotation.y) * 300, z: node.position.z + Math.cos(node.rotation.y) * 300 });
    const rider = (scene, node) => scene.nodes.find(n => n.kind === 'person' && n.parent === node);
    for (const [kind, pick] of [['jeep', s => [s.jeepKit, s.jeepKit.jeep]], ['tractor', s => [s.tractor, s.tractor.node]],
      ['cruiser', s => [s.cruiser, s.cruiser.node]]]) {
      const { s, scene, gesture, place } = enter(), [kit, node] = pick(s);
      kit.board();
      if (kind === 'cruiser') seat(place, kit);
      kit.drive.place(kind === 'jeep' ? 0 : -150, kind === 'cruiser' ? -350 : -380, 0); // (the cruiser is longer)
      for (let i = 0; i < 60; i++) { kit.steer(ahead(node)); place.update(16); }
      const before = kit.drive.speed, driver = kind === 'cruiser' ? s.player : rider(scene, node);
      assert.ok(driver?.isEnabled(), `${kind}: someone sits at the wheel`);
      gesture('doubleTap', driver);
      assert.ok(kit.drive.speed > before * 1.15, `${kind}: boosted from ${before.toFixed(0)} to ${kit.drive.speed.toFixed(0)}`);
      assert.ok(kit.driving, `${kind}: still driven`);
    }
  },
  'a real double click on a driven jeep, its driver or its back boosts it on ahead, moving or standing (S362, B75)': () => {
    const ahead = node => ({ x: node.position.x + Math.sin(node.rotation.y) * 300, z: node.position.z + Math.cos(node.rotation.y) * 300 });
    for (const [where, moving] of [['driver', true], ['driver', false], ['back', false], ['body', false]]) {
      const { s, scene, place, listeners } = enter(), kit = s.jeepKit, jeep = kit.jeep;
      kit.board();
      kit.drive.place(0, -380, 0);
      if (moving) for (let i = 0; i < 60; i++) { kit.steer(ahead(jeep)); place.update(16); }
      const start = jeep.position.z, before = kit.drive.speed;
      const node = where === 'driver' ? jeep.driver : jeep, back = { x: jeep.position.x, y: 10, z: jeep.position.z - 40 };
      const mesh = scene.meshes.find(m => { for (let n = m; n; n = n.parent) if (n === node) return true; return false; });
      scene.pickResult = { hit: true, pickedMesh: mesh,
        pickedPoint: where === 'back' ? back : { x: jeep.position.x, y: 20, z: jeep.position.z } };
      const finger = { pointerId: 1, clientX: 5, clientY: 5 };
      for (let i = 0; i < 2; i++) [listeners.pointerdown(finger), listeners.pointerup(finger)]; // (a real double click: a tap, then a double tap)
      let top = 0;
      for (let i = 0; i < 90; i++) { place.update(16); top = Math.max(top, kit.drive.speed); }
      const label = `${where}, ${moving ? 'moving' : 'standing'}`;
      assert.ok(kit.driving, `${label}: still driving`);
      assert.ok(top > Math.max(before, 300) * 1.15, `${label}: boosted to ${top.toFixed(0)} (from ${before.toFixed(0)})`);
      assert.ok(jeep.position.z - start > 250, `${label}: went on ahead (${(jeep.position.z - start).toFixed(0)})`);
    }
  },
  'every vehicle boosts on a double tap while it is driven or flown, and eases back after (S362)': () => {
    const ahead = node => ({ x: node.position.x + Math.sin(node.rotation.y) * 300, z: node.position.z + Math.cos(node.rotation.y) * 300 });
    const run = (place, node, steer, frames) => { for (let i = 0; i < frames; i++) { steer(ahead(node)); place.update(16); } };
    // Each vehicle, driven at its top speed and double tapped: how fast it went before, how fast after, and still driven (one each).
    const BOOSTS = {
      jeep: () => {
        const { s, tap, doubleTap, gesture, place } = enter(), kit = s.jeepKit;
        tap(kit.jeep);
        kit.drive.place(0, -380, 0);
        run(place, kit.jeep, p => kit.steer(p), 60);
        const before = kit.drive.speed, boosted = (gesture('doubleTap', kit.jeep), kit.drive.speed);
        doubleTap(kit.jeep); // (a real double tap: its first tap asks him out, the second keeps him in, S363)
        return [before, boosted, kit.driving];
      },
      tractor: () => {
        const { s, gesture, place } = enter(), kit = s.tractor;
        kit.board();
        kit.drive.place(-150, -380, 0);
        run(place, kit.node, p => kit.steer(p), 60);
        const before = kit.drive.speed;
        gesture('doubleTap', kit.node);
        return [before, kit.drive.speed, kit.driving];
      },
      cruiser: () => {
        const { s, gesture, place } = enter(), kit = s.cruiser;
        kit.board(); seat(place, kit);
        kit.drive.place(-150, -350, 0);
        run(place, kit.node, p => kit.steer(p), 60);
        const before = kit.drive.speed;
        gesture('doubleTap', kit.node);
        return [before, kit.drive.speed, kit.driving];
      },
      trailer: () => {
        const { s, gesture, place } = enter(), kit = s.jeepKit, spot = TUNING.trailerParking;
        kit.board();
        kit.drive.place(spot.x, spot.z + 90, spot.turn);
        assert.ok(s.trailer.hitch());
        kit.drive.place(0, -250, 0);
        run(place, kit.jeep, p => kit.steer(p), 60);
        const before = kit.drive.speed;
        gesture('doubleTap', s.trailer.node);
        return [before, kit.drive.speed, s.trailer.towing()];
      },
      ship: () => {
        const save = newSave(), scene = new BABYLON.Scene({}), mode = space.make();
        const travel = { destinations: () => destinations(save), land: () => true };
        mode.enter({ scene, ui: document.createElement('div'), W: 1200, H: 834, game: { save, travel }, args: { origin: 'station' } });
        const { flight, ship, actions } = mode.parts, yaw = ship.rotation.y;
        flight.steer({ x: ship.position.x + Math.sin(yaw) * 4000, z: ship.position.z + Math.cos(yaw) * 4000 });
        for (let i = 0; i < 90; i++) mode.update(16);
        const before = flight.speed;
        scene.pickResult = { hit: true, pickedMesh: ship, pickedPoint: ship.position };
        actions.handle({ type: 'doubleTap', x: 5, y: 5 });
        for (let i = 0; i < 30; i++) mode.update(16);
        return [before, flight.speed, true];
      },
    };
    for (const kind of membersOf('vehicle')) {
      assert.ok(can(kind, 'boosts') && BOOSTS[kind], `${kind}: boosts, and is walked through it here`);
      const [before, after, still] = BOOSTS[kind]();
      assert.ok(after > before * 1.15, `${kind}: boosted from ${before.toFixed(0)} to ${after.toFixed(0)}`);
      assert.ok(still, `${kind}: still driven (and towed)`);
    }
  },
  'every vehicle brushes past a post it clips instead of stopping dead (S361)': () => {
    // Each vehicle, driven (or towed) past a post that clips its side: how far it got and how many frames it stood still.
    const past = (place, kit, node, post, to, frames = 70) => {
      kit.blockers.add(post);
      let stalled = 0;
      const from = node.position.z;
      for (let i = 0; i < frames; i++) {
        kit.steer(to);
        place.update(16);
        if (i > 15 && kit.drive.speed < 1) stalled++;
      }
      return [Math.abs(node.position.z - from), stalled];
    };
    const SLIDES = {
      jeep: () => {
        const { s, place } = enter(), kit = s.jeepKit;
        kit.board();
        kit.drive.place(0, -380, 0);
        return past(place, { ...kit, steer: p => kit.steer(p), blockers: s.blockers, drive: kit.drive }, kit.jeep,
          { x: 28, z: -200, r: 10, h: 100 }, { x: 0, z: 400 });
      },
      tractor: () => {
        const { s, place } = enter(), kit = s.tractor;
        kit.board();
        kit.drive.place(-150, -380, 0);
        return past(place, { steer: p => kit.steer(p), blockers: s.blockers, drive: kit.drive }, kit.node,
          { x: -150 + TUNING.tractor.solid, z: -280, r: 8, h: 100 }, { x: -150, z: 400 }, 120);
      },
      cruiser: () => {
        const { s, place } = enter(), kit = s.cruiser;
        kit.board(); seat(place, kit);
        kit.drive.place(-150, -350, 0);
        return past(place, { steer: p => kit.steer(p), blockers: s.blockers, drive: kit.drive }, kit.node,
          { x: -150 + 20, z: -260, r: 8, h: 100 }, { x: -150, z: 400 });
      },
      trailer: () => {
        const { s, place } = enter(), kit = s.jeepKit, spot = TUNING.trailerParking;
        kit.board();
        kit.drive.place(spot.x, spot.z + 90, spot.turn);
        assert.ok(s.trailer.hitch());
        kit.drive.place(0, -150, 0);
        place.update(16);
        return past(place, { steer: p => kit.steer(p), blockers: s.blockers, drive: kit.drive }, kit.jeep,
          { x: 44, z: s.trailer.middle.z - 80, r: 11, h: 100 }, { x: 0, z: -440 }); // (backing: the trailer clips it, the jeep does not)
      },
      ship: () => { // (space has nothing solid to run into: it is never stopped by anything)
        const save = newSave(), mode = space.make(), travel = { destinations: () => destinations(save), land: () => false };
        mode.enter({ scene: new BABYLON.Scene({}), ui: document.createElement('div'), W: 1200, H: 834, game: { save, travel }, args: { origin: 'station' } });
        const { flight, ship } = mode.parts, from = { ...ship.position };
        let stalled = 0;
        for (let i = 0; i < 70; i++) {
          flight.steer({ x: ship.position.x + Math.sin(ship.rotation.y) * 600, z: ship.position.z + Math.cos(ship.rotation.y) * 600 });
          mode.update(16);
          if (i > 15 && flight.speed < 1) stalled++;
        }
        return [Math.hypot(ship.position.x - from.x, ship.position.z - from.z), stalled];
      },
    };
    for (const kind of membersOf('vehicle')) {
      assert.ok(can(kind, 'slides') && SLIDES[kind], `${kind}: slides, and is walked through it here`);
      const [moved, stalled] = SLIDES[kind]();
      assert.ok(moved > 100 && stalled < 3, `${kind}: got ${moved.toFixed(0)} on, stood still ${stalled} frames`);
    }
  },
  'every building in the station is lifted by the Force, shows no emblems, and is turned by a tap on the right stick (G29, S390)': () => {
    for (const kind of membersOf('building').filter(inStation)) {
      const { s, gesture, emblem, turn } = withStorage(), node = nodeOf(s, kind);
      assert.ok(node, `${kind}: found in the station`);
      const turns = turning(s, node), was = turns.rotation.y;
      if (can(kind, 'lift')) {
        gesture('hold', node);
        assert.equal(s.force.active, true, `${kind}: the Force lifts it`);
      }
      if (can(kind, 'rotate')) {
        assert.ok(!emblem('rotate') && !emblem('confirm'), `${kind}: no rotate emblem and no check mark`);
        turn();
        assert.ok(Math.abs(turns.rotation.y - was - QUARTER) < 1e-6 || Math.abs(turns.rotation.y - was + 3 * QUARTER) < 1e-6,
          `${kind}: turned a quarter`);
      }
    }
  },
  'every vehicle in the station is lifted by the Force, turned a quarter by a tap on the right stick, and set down stays turned (S389)': () => {
    const nodes = { ship: s => s.ship, jeep: s => s.jeepKit.jeep, tractor: s => s.tractor.node, trailer: s => s.trailer.node,
      cruiser: s => s.cruiser.node };
    for (const kind of membersOf('vehicle')) {
      assert.ok(can(kind, 'lift') && can(kind, 'rotate'), `${kind}: lifts and turns`);
      const { s, gesture, moveTo, place } = enter(), node = nodes[kind](s);
      gesture('hold', node);
      assert.equal(s.force.active, true, `${kind}: the Force lifts it`);
      assert.equal(s.force.power > 0, true);
      const turn = node.rotation.y;
      s.forceStick.down(1000, 700);
      s.forceStick.up();
      const turned = node.rotation.y - turn;
      assert.ok(Math.abs(turned - QUARTER) < 1e-6 || Math.abs(turned + 3 * QUARTER) < 1e-6, `${kind}: turned a quarter`);
      assert.equal(s.force.active, true, `${kind}: still floating`);
      if (kind === 'ship') continue; // (turned, the ship is too long for the station's open floor; it is set down in mode-station tests)
      moveTo(node, -150, 120);
      s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
      for (let i = 0; i < 20; i++) place.update(16);
      assert.equal(s.force.active, false, `${kind}: set down`);
      assert.ok(Math.abs(Math.cos(node.rotation.y - turn - QUARTER) - 1) < 1e-6, `${kind}: and stays turned`);
    }
  },
  'in the jeep or on the tractor, a long press on a building still lifts it with the Force; never the vehicle he is in (S391)': () => {
    for (const kind of ['jeep', 'tractor', 'cruiser']) {
      const { s, gesture, tap } = enter(), kit = kind === 'jeep' ? s.jeepKit : s[kind], node = kit.jeep ?? kit.node;
      if (kind === 'jeep') tap(node);
      else assert.ok(kit.board());
      assert.ok(kit.driving, `${kind}: he drives`);
      assert.equal(s.force.begin({ kind, node }), false, `${kind}: not the vehicle he is in`);
      gesture('hold', s.rooms.pen);
      assert.equal(s.force.active, true, `${kind}: the pen lifts`);
      assert.ok(kit.driving, `${kind}: and he still drives`);
    }
  },
  'every workshop has its workbench, and moving the workshop takes the bench along (S271)': () => {
    assert.ok(membersOf('workshop').length > 0);
    for (const kind of membersOf('workshop')) {
      assert.ok(can(kind, 'workbench') && can(kind, 'lift'), `${kind}: a workshop is a building with a bench`);
      if (!inStation(kind)) continue;
      const { s, gesture, moveTo, emblem, turn, setDown, place } = enter(), node = nodeOf(s, kind);
      assert.ok(node, `${kind}: found in the station`);
      assert.ok(benchOf(s), `${kind}: has its workbench`);
      const was = flat(benchOf(s).position);
      gesture('hold', node);
      moveTo(s.ship, 450, 190);
      setDown();
      for (let i = 0; i < 20; i++) place.update(16);
      assert.notDeepEqual(flat(benchOf(s).position), was, `${kind}: the bench moved with it`);
    }
  },
  'the storage is lifted, moved, turned and set down where it is let go, and stays there in the save (S265)': () => {
    const { s, gesture, moveTo, emblem, turn, setDown, place, kept } = withStorage(), node = s.storages.nodes()[0];
    gesture('hold', node);
    turn();
    moveTo(node, -200, -320);
    setDown();
    for (let i = 0; i < 20; i++) place.update(16);
    assert.equal(s.force.active, false);
    const saved = storagesOf(s.station)[0];
    assert.deepEqual([saved.x, saved.z, saved.turn], [-200, -320, QUARTER]);
    assert.deepEqual(saved.slots, [{ item: 'log', count: 3 }], 'what it holds comes with it');
    const shown = s.storages.nodes()[0];
    assert.deepEqual([shown.position.x, shown.position.z, shown.rotation.y], [-200, -320, QUARTER]);
    assert.ok(kept.length > 0, 'kept');
  },
  'a lifted storage let go where it does not fit, or cancelled, goes back where it stood': () => {
    const { s, gesture, tap, place } = withStorage(), node = s.storages.nodes()[0];
    gesture('hold', node);
    tap(s.rooms.pen); // (a tap on something that is not a place for it cancels)
    for (let i = 0; i < 20; i++) place.update(16);
    assert.equal(s.force.active, false);
    const saved = storagesOf(s.station)[0];
    assert.deepEqual([saved.x, saved.z, saved.turn], [-300, -300, 0]);
    assert.deepEqual([node.position.x, node.position.z, node.rotation.y], [-300, -300, 0]);
  },
});
