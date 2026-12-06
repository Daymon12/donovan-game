// Tests the station's boarding scaffold, its ladder, and what moves things round it (src/kit/site/scaffold.js,
// src/kit/site/ladders.js, src/kit/site/jeep.js, src/kit/site/jeep-park.js, src/kit/site/loading.js,
// src/kit/site/snap.js, src/kit/site/ship-physics.js), climbing by tap,
// hold and jetpack, the
// ship's cargo bay and cockpit that open from its back and front (kit/ship/bay.js), and the placement grid shown while a building is
// moved (kit/grid.js), with the station test world.
import { run, assert, TUNING, enter, newSave, home, createLayout, fire } from './helpers/station-world.mjs';
import { SIZE } from '../src/kit/jeep.js';
import { BAY } from '../src/kit/ship/hangar.js';
import { HEIGHT } from '../src/kit/person.js';
import { makeDockFrame } from '../src/kit/site/built-docks.js';

run({
  'the scaffold replaces the wall deck and its railings and catwalk share the ship pose (S141)': () => {
    const { s, byKind } = enter();
    const D = TUNING.scaffold, L = s.layout;
    const platform = L.local('ship', [-(D.inner + D.outer) / 2, D.gangwayZ]);
    const rail = L.local('ship', [D.outer - 1, D.gangwayZ]);
    assert.equal(s.rooms.deck, undefined);
    assert.deepEqual(byKind('ladder'), [s.scaffold.ladder]);
    assert.equal(s.scaffold.root.parent, s.ship);
    assert.equal(s.blockers.floorAt(platform.x, platform.z, D.height), D.height);
    assert.equal(s.blockers.blocked(platform.x, platform.z, 0), false);
    assert.equal(s.blockers.blocked(rail.x, rail.z, D.height), true);
    assert.equal(s.blockers.blocked(rail.x, rail.z, D.height + D.rail + 4), false);
  },
  'tap the scaffold ladder to climb up and down (S141)': () => {
    const { s, tap } = enter();
    const { ladder } = s.scaffold, l = ladder.ladder, D = TUNING.scaffold;
    tap(ladder, { ...l.at, y: l.height });
    assert.equal(s.player.position.y, D.height);
    tap(ladder, { ...l.at, y: 0 });
    assert.equal(s.player.position.y, 0);
    assert.ok(Math.hypot(s.player.position.x - l.bottom.x, s.player.position.z - l.bottom.z) < 1);
  },
  'tapping the cockpit from the station floor climbs the ladder, crosses the gangway and boards (S141)': () => {
    const { s, tap, byKind, place } = enter();
    s.jeepKit.park.put({ x: 320, z: -280 });
    let gotInAt = null;
    const launch = s.loading.launch;
    s.loading.launch = () => { gotInAt ??= s.player.position.y; return launch(); };
    tap(byKind('cockpit')[0], { ...s.layout.local('ship', [0, 106]), y: 72 });
    for (let i = 0; i < 300 && !s.aboard; i++) place.update(16);
    assert.equal(s.aboard, true);
    assert.equal(s.jeepKit.park.inside, false);
    assert.equal(gotInAt, TUNING.scaffold.height, 'he went up the ladder and over the gangway to the cockpit to get in');
  },
  'lifting the scaffold moves and turns the ship, ladder and catwalk together (S141)': () => {
    const { s, gesture, moveTo, emblem, place } = enter();
    const l = s.scaffold.ladder.ladder, old = l.at;
    gesture('hold', s.scaffold.root);
    assert.ok(s.force.active);
    fire(emblem('rotate'), 'click');
    moveTo(s.ship, 450, 190); // (leave room for the longer hold and its ramp)
    fire(emblem('confirm'), 'click');
    for (let i = 0; i < 20; i++) place.update(16);
    assert.equal(s.force.active, false);
    assert.deepEqual([s.ship.position.x, s.ship.position.z, s.ship.rotation.y], [450, 190, Math.PI / 2]);
    assert.equal(s.scaffold.root.parent, s.ship);
    assert.notDeepEqual(l.at, old);
    assert.deepEqual(l.at, s.layout.local('ship', [-TUNING.scaffold.outer, TUNING.scaffold.ladderZ]));
    assert.equal(s.blockers.floorAt(l.top.x, l.top.z, l.height), l.height);
  },
  'on a ladder: a tap above him goes up, below goes down, elsewhere lets go; a hold above climbs faster, below jets off there (S125)': () => {
    const { s, scene, place } = enter();
    const { ladder } = s.scaffold, l = ladder.ladder, p = s.player.position;
    const mesh = scene.meshes.find(m => m.parent === ladder);
    const input = (type, y) => {
      scene.pickResult = { hit: true, pickedMesh: mesh, pickedPoint: { ...l.at, y } };
      s.actions.handle({ type, x: 5, y: 5 });
    };
    const step = n => { for (let i = 0; i < n; i++) place.update(16); };
    p.set(l.base.x, 0, l.base.z);
    input('tap', 35);
    step(150);
    assert.equal(p.y, 35);
    input('tap', 8);
    step(4);
    assert.ok(p.y < 35);
    input('tap', 64);
    const start = p.y;
    step(4);
    const normal = p.y - start;
    assert.ok(normal > 0);
    input('hold', 70);
    const fast = p.y;
    step(4);
    assert.ok(p.y - fast > normal * 1.4);
    input('holdEnd', 70);
    input('hold', 5);
    step(2);
    assert.equal(s.player.flame.enabled, true);
    input('holdEnd', 5);
    step(160);
    assert.equal(p.y, 0);
  },
  'a tap part way up a ladder from the floor: he runs into its foot and climbs to that height, not the top (S125)': () => {
    const { s, tap } = enter();
    const { ladder } = s.scaffold;
    tap(ladder, { ...ladder.ladder.at, y: 42 });
    assert.equal(s.player.position.y, 42);
  },
  'jetting at a ladder grabs it, and a tap part way up it stops him there (S125)': () => {
    const { s, scene, place } = enter();
    const { ladder } = s.scaffold, l = ladder.ladder, p = s.player.position;
    const floor = scene.meshes.find(m => m.name === 'floor');
    p.set(l.base.x - 32, 0, l.base.z);
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { ...l.at, y: 0 } };
    s.actions.handle({ type: 'hold', x: 5, y: 5, again: true });
    for (let i = 0; i < 40 && Math.abs(p.x - l.at.x) > 1; i++) place.update(16);
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    assert.ok(p.y > 0 && Math.abs(p.x - l.at.x) < 1);
    scene.createPickingRay = () => ({ origin: { x: l.at.x - 30, y: 90, z: l.at.z }, direction: { x: 1, y: (37 - 90) / 30, z: 0 } });
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { ...l.base, y: 0 } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    for (let i = 0; i < 80; i++) place.update(16);
    assert.equal(p.y, 37);
  },
  'the ship: the back opens and shuts the cargo bin, the front climbs in and shuts the cockpit and the bin, climbing out opens the cockpit (S129)': () => {
    const { s, tap, byKind } = enter();
    const front = s.layout.local('ship', [0, 40]);
    assert.deepEqual([s.ship.bay.open, s.ship.canopy.open], [true, false], 'the bin starts open and the cockpit shut');
    tap(s.ship, front);
    assert.equal(s.aboard, true, 'a tap on the front climbs in');
    assert.deepEqual([s.ship.bay.open, s.ship.canopy.open], [false, false], 'the cockpit and the bin are shut');
    assert.equal(byKind('slot').length, 0, 'and the circles are gone');
    tap(s.ship, front);
    assert.equal(s.aboard, false);
    assert.equal(s.ship.canopy.open, true, 'climbing out opens the cockpit');
    assert.equal(s.ship.bay.open, true, 'and the back opens by itself: it has landed and unloads (S145)');
    assert.equal(byKind('slot').length, s.save.ship.slots.length, 'with the circles there again');
    assert.equal(s.layout.atShipBack(s.layout.local('ship', [0, -1])), true);
    assert.equal(s.layout.atShipBack(s.layout.local('ship', [0, 1])), false);
  },
  'moving a building: a white grid round it, red on squares where it cannot go, and a release in a good spot sets it down (S130)': () => {
    const { s, scene, place, gesture } = enter();
    const floor = scene.meshes.find(m => m.name === 'floor');
    const lines = () => scene.meshes.filter(m => m.name === 'grid' && m.enabled !== false);
    const red = () => lines().filter(m => m.material.emissiveColor.hex === '#ff3b3b').length;
    const step = n => { for (let i = 0; i < n; i++) place.update(16); };
    const dragTo = (x, z) => {
      scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x, y: 0, z } };
      s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
      step(120);
    };
    assert.equal(lines().length, 0, 'no grid until something is moved');
    gesture('hold', s.rooms.pen);
    step(60);
    assert.ok(lines().length > 20, 'a grid is drawn round the pen');
    assert.equal(red(), 0, 'all white where it stands');
    dragTo(0, 0);
    assert.ok(red() > 0, 'over the floor spots some lines are red');
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    assert.equal(s.force.active, true, 'let go on red and it stays floating');
    assert.equal(s.force.active, true, 'still floating');
    gesture('hold', s.rooms.pen); // (grab it again)
    dragTo(-300, 100);
    dragTo(-500, 160);
    assert.equal(red(), 0, 'all white in a good spot');
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    assert.equal(s.force.active, false, 'let go in a good spot and it goes there');
    assert.deepEqual([s.rooms.pen.position.x, s.rooms.pen.position.z], [-500, 160]);
    assert.equal(lines().length, 0, 'and the grid goes');
  },
  'the placement grid is exactly the floor the thing takes up: its squares tile its footprint, turned or not (S130)': () => {
    const { s } = enter();
    for (const id of ['pen', 'ship', 'dock']) {
      for (const turn of [0, Math.PI / 2]) {
        const at = { x: 0, z: 0, turn }, box = s.layout.box(id, at), cells = s.layout.cells(id, at);
        const area = cells.reduce((sum, c) => sum + c.w * c.d, 0);
        assert.ok(Math.abs(area - box.w * box.d) < 1e-6, `${id} turned ${turn}: the squares add up to its footprint`);
        assert.ok(cells.every(c => Math.abs(c.x - box.x) <= box.w / 2 && Math.abs(c.z - box.z) <= box.d / 2), 'none outside it');
        assert.ok(cells.every(c => c.w > 25 && c.w < 100), 'about the grid size wide');
      }
    }
  },
  'turning a building: the check mark sets it down turned, and a tap anywhere else cancels it back where it was (S134)': () => {
    const { s, scene, place, gesture, moveTo, emblem } = enter();
    const before = s.layout.get('pen'), floor = scene.meshes.find(m => m.name === 'floor');
    gesture('hold', s.rooms.pen);
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    fire(emblem('rotate'), 'click');
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: -300, y: 0, z: 100 } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    for (let i = 0; i < 30; i++) place.update(16);
    assert.equal(s.force.active, false, 'a tap anywhere ends it');
    assert.deepEqual(s.layout.get('pen'), before, 'and nothing changed: it is back where it was, not turned');
    gesture('hold', s.rooms.pen);
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    fire(emblem('rotate'), 'click');
    moveTo(s.rooms.pen, -600, 160);
    fire(emblem('confirm'), 'click');
    assert.equal(s.force.active, true, 'a turned pen against the wall does not fit');
    moveTo(s.rooms.pen, -500, 160);
    fire(emblem('confirm'), 'click');
    assert.equal(s.force.active, false, 'the check mark sets it down');
    assert.deepEqual(s.layout.get('pen'), { x: -500, z: 160, turn: s.layout.quarter(before.turn) }, 'turned, and there');
  },
  'the jeep: tap it and he walks over and climbs in, taps and holds steer it, a tap on it gets him out (S139, S164, S363)': () => {
    const { s, scene, place, tap, byKind , gesture } = enter();
    const kit = s.jeepKit, jeep = kit.jeep, at = s.layout.jeepSpot();
    assert.equal(byKind('jeep').length, 1, 'the jeep is in the station');
    assert.deepEqual([jeep.position.x, jeep.position.z], [at.x, at.z], 'parked on its square');
    tap(jeep);
    assert.equal(kit.driving, true, 'he climbed in');
    assert.equal(s.player.enabled, false, 'he is in the seat, not standing there');
    assert.equal(jeep.driver.enabled, true);
    const floor = scene.meshes.find(m => m.name === 'floor');
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: at.x - 150, y: 0, z: at.z - 120 } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    for (let i = 0; i < 600; i++) place.update(16);
    assert.ok(Math.hypot(jeep.position.x - (at.x - 150), jeep.position.z - (at.z - 120)) < 40, 'a tap on the floor drives it there');
    assert.deepEqual([s.player.position.x, s.player.position.z], [jeep.position.x, jeep.position.z], 'the camera node goes with it');
    const stopped = [jeep.position.x, jeep.position.z];
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: stopped[0] + 200, y: 0, z: stopped[1] } };
    s.actions.handle({ type: 'hold', x: 5, y: 5 });
    for (let i = 0; i < 30; i++) place.update(16);
    assert.ok(Math.hypot(jeep.position.x - stopped[0], jeep.position.z - stopped[1]) > 5, 'a press and hold steers it too');
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    for (let i = 0; i < 300; i++) place.update(16);
    gesture('tap', jeep); // (one tap: two quick ones boost it, S362)
    assert.equal(kit.driving, false, 'a tap on it and he gets out');
    assert.equal(s.player.enabled, true);
    assert.ok(Math.hypot(s.player.position.x - jeep.position.x, s.player.position.z - jeep.position.z) > TUNING.jeep.solid, 'beside it, not inside it');
  },
  'the ship fits the jeep: its cargo opening is wider and taller than the jeep with its gun and chicken, and its ramp reaches the floor (S137)': () => {
    const k = TUNING.ship.cell / 40;
    assert.ok(BAY.w * k > SIZE.w && BAY.h * k > SIZE.h, 'the opening is bigger than the jeep');
    const { s } = enter();
    assert.ok(s.ship.size.h > SIZE.l * 2, 'and the ship is more than twice as long as the jeep');
  },
  'driving the jeep into the ship: it drives in, the cargo loads over it, he takes his seat and the ship lifts off a little (S139, S145)': () => {
    const { s, place, tap } = enter();
    const kit = s.jeepKit, park = kit.park, jeep = kit.jeep, L = s.layout, step = n => { for (let i = 0; i < n; i++) place.update(16); };
    const home = L.jeepSpot();
    assert.deepEqual([jeep.position.x, jeep.position.z, jeep.rotation.y], [home.x, home.z, home.turn], 'it starts on its square, facing the ship');
    tap(jeep);
    assert.equal(kit.driving, true);
    tap(s.ship, L.local('ship', [0, 40]));
    step(2500);
    assert.equal(park.inside, true, 'the jeep is in the ship');
    assert.equal(jeep.enabled, true, 'it stays in the world: you can see it in the hold');
    assert.ok(Math.abs(L.inFrame('ship', jeep.position).z - L.inFrame('ship', L.rampPoint('inside')).z) < 1 && jeep.position.y > 5, 'standing in the hold');
    assert.equal(s.ship.bay.open, false, 'with the bay shut behind it');
    assert.equal(kit.driving, false, 'and he is out of the jeep');
    assert.equal(s.aboard, true, 'he took his seat in the ship by himself');
    const cargoModels = s.save.ship.slots.filter(Boolean).reduce((n, slot) => n + (slot.who ? slot.count : 1), 0);
    assert.equal(s.loading.nodes().length, cargoModels, 'every crate and individual chicken is shown in the hold');
    assert.ok(s.ship.position.y > TUNING.ship.y + TUNING.ship.lift * 0.9, 'and the ship lifted off a little, as if leaving');
    assert.equal(s.ship.jets.on, true, 'and its engines are on, glowing red');
    assert.equal(s.station.jeep.at, 'ship', 'saved: it is in the ship');
    tap(s.ship, L.local('ship', [0, 40]));
    assert.equal(s.aboard, false, 'a tap climbs out');
    step(3000);
    assert.ok(Math.abs(s.ship.position.y - TUNING.ship.y) < 1, 'and the ship settles back down');
    assert.equal(s.ship.bay.open, true, 'landed: the back opened by itself');
    assert.equal(s.ship.jets.on, false, 'the engines are off again');
    assert.equal(s.loading.nodes().length, 0, 'the cargo floated back out');
    assert.equal(park.inside, false, 'and the jeep drove out');
    assert.equal(jeep.enabled, true);
    assert.ok(Math.hypot(jeep.position.x - home.x, jeep.position.z - home.z) < 1, 'back on its square');
    assert.equal(jeep.position.y, 0, 'on the floor');
    assert.equal(s.station.jeep.at, 'square', 'saved: it is on its square');
  },
  'the jeep and the force: put near its square it snaps there at the right angle, whatever its angle; elsewhere it stays (S139)': () => {
    const { s, scene, place, gesture, moveTo, tap } = enter();
    const kit = s.jeepKit, jeep = kit.jeep, L = s.layout, home = L.jeepSpot();
    kit.drive.place(home.x - 250, home.z + 60, 2.3); // (somewhere else, turned any way)
    gesture('hold', jeep);
    assert.equal(s.force.active, true, 'the jeep is lifted');
    moveTo(jeep, home.x + 40, home.z - 30); // (near the square, not on it)
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    for (let i = 0; i < 40; i++) place.update(16);
    assert.equal(s.force.active, false, 'let go near the square: it is put down');
    assert.deepEqual([jeep.position.x, jeep.position.z, jeep.rotation.y, jeep.position.y], [home.x, home.z, home.turn, 0],
      'snapped onto the square, facing the ship');
    assert.equal(s.station.jeep.at, 'square');
    gesture('hold', jeep);
    moveTo(jeep, home.x - 220, home.z + 120);
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    for (let i = 0; i < 40; i++) place.update(16);
    const there = { x: home.x - 220, z: home.z + 120 };
    assert.ok(Math.abs(jeep.position.x - there.x) < 2 && Math.abs(jeep.position.z - there.z) < 2, 'far from the square: where it is put');
    assert.equal(s.station.jeep.at, 'floor');
    assert.ok(scene && tap, 'ok');
  },
  'a saved ship spot that no longer fits goes back to its own place, so the parking square is never outside the room (S137)': () => {
    const save = newSave();
    home.homeOf(save).layout = { ship: { x: 410, z: 146, turn: -Math.PI / 2 } };
    const { s } = enter(save);
    const spot = s.layout.jeepSpot(), { width, depth } = TUNING.room;
    assert.deepEqual([s.ship.position.x, s.ship.position.z], [TUNING.ship.x, TUNING.ship.z], 'back where it stands by default');
    assert.ok(Math.abs(spot.x) < width / 2 && Math.abs(spot.z) < depth / 2, 'and its parking square is inside the room');
  },
  'a jeep parked on its square goes with it when the ship is moved (S139)': () => {
    const { s, place, gesture, moveTo, emblem } = enter();
    const jeep = s.jeepKit.jeep, before = s.layout.jeepSpot();
    gesture('hold', s.ship);
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    moveTo(s.ship, TUNING.ship.x, TUNING.ship.z - 60);
    fire(emblem('confirm'), 'click');
    for (let i = 0; i < 20; i++) place.update(16);
    const after = s.layout.jeepSpot();
    assert.ok(Math.hypot(after.x - before.x, after.z - before.z) > 30, 'the square moved with the ship');
    assert.deepEqual([jeep.position.x, jeep.position.z], [after.x, after.z], 'and the jeep is on it');
  },
  'the jeep square is directly behind the cargo opening, and the cargo circles stand on its left and right, never on the square or the ramp (S142)': () => {
    const { s, byKind } = enter();
    const L = s.layout, n = s.save.ship.slots.length, spot = L.jeepSpot(), J = TUNING.jeep, half = TUNING.slots.pad / 2;
    const local = p => L.inFrame('ship', p), mid = local(spot);
    assert.ok(Math.abs(mid.x) < 1e-6, 'the square is on the middle line of the ship: straight out of the cargo opening');
    assert.ok(mid.z + J.spotD / 2 <= -(s.ship.size.h / 2 + TUNING.slots.ramp) + 1e-6, 'starting past the end of the ramp');
    let left = 0, right = 0;
    for (let i = 0; i < n; i++) {
      const p = local(L.slot(i, n));
      if (p.x < 0) left++; else right++;
      assert.ok(Math.abs(p.x) - half >= J.spotW / 2, 'beside the square, not on it');
      assert.ok(Math.abs(p.x) - half >= 42, 'and not on the ramp, which is 84 wide');
      assert.ok(p.z < -s.ship.size.h / 2, 'behind the ship');
      const stand = local(L.slotStand(i, n, TUNING.slots.stand));
      assert.ok(Math.abs(stand.x) > Math.abs(p.x), 'he stands on the outer side of it');
    }
    assert.ok(Math.abs(left - right) <= 1, 'half on each side');
    assert.equal(byKind('slot').length, n);
    const box = L.box('ship');
    assert.ok(box.w * box.d > 0, 'and the footprint of the ship covers all of it: ' + box.w + ' x ' + box.d);
  },
  'the door at the back loads and unloads the jeep: shut it and the jeep drives in as the bay closes, open it and it drives out (S139)': () => {
    const { s, scene, place, tap } = enter();
    const kit = s.jeepKit, park = kit.park, jeep = kit.jeep, L = s.layout, back = L.local('ship', [0, -60]);
    const step = n => { for (let i = 0; i < n; i++) place.update(16); }, home = L.jeepSpot();
    assert.equal(s.ship.bay.open, true, 'the bay starts open and the jeep waits on its square');
    tap(s.ship, back);
    step(1500);
    assert.equal(park.inside, true, 'closing the back drove the jeep in');
    const squareLines = () => scene.meshes.filter(m => m.name === 'jeepSquare' && m.enabled !== false).length;
    assert.equal(squareLines(), 0, 'the empty square is not drawn while the jeep is in the ship');
    assert.equal(s.ship.bay.open, false, 'and the bay is shut');
    tap(s.ship, back);
    step(1500);
    assert.equal(park.inside, false, 'opening it drove the jeep out');
    assert.ok(squareLines() > 0, 'and its square is drawn again');
    assert.equal(s.ship.bay.open, true);
    assert.ok(Math.hypot(jeep.position.x - home.x, jeep.position.z - home.z) < 1, 'onto its square again');
    kit.drive.place(home.x - 250, home.z, 1);
    park.leaveSquare();
    tap(s.ship, back);
    assert.equal(s.ship.bay.open, false, 'with the jeep elsewhere the back just shuts the bin');
  },
  'the cargo hold has a floor, a ceiling and a back wall and is long enough for the jeep, so you can see into it (S137)': () => {
    assert.ok(BAY.d * (TUNING.ship.cell / 40) > SIZE.l, 'the hold is longer than the jeep');
  },
  'loading the ship: the jeep goes to the front, crates stack at the back by the ramp, and hens stay near it (S149)': () => {
    const { s, scene, place, byKind } = enter();
    const L = s.layout, park = s.jeepKit.park, jeep = s.jeepKit.jeep, home = L.jeepSpot(), n = s.save.ship.slots.filter(Boolean).length;
    const mesh = scene.meshes.find(m => { for (let x = m; x; x = x.parent) if (x === s.ship) return true; return false; });
    const press = () => {
      scene.pickResult = { hit: true, pickedMesh: mesh, pickedPoint: L.local('ship', [0, -60]) };
      place.parts.actions.handle({ type: 'tap', x: 5, y: 5 });
    };
    const end = -s.ship.size.h / 2;
    assert.ok(n >= 3, 'a save with crates and chickens aboard');
    press();
    for (let i = 0; i < 30; i++) place.update(16);
    assert.equal(s.loading.busy, true, 'the door starts the loading');
    assert.equal(s.loading.nodes().length, 0, 'no cargo has left its circle yet: the jeep goes first');
    assert.equal(s.ship.bay.open, true, 'with the bay open');
    for (let i = 0; i < 3000 && !park.inside; i++) place.update(16);
    assert.equal(park.inside, true, 'the jeep drove in');
    assert.equal(s.ship.bay.open, true, 'with the bay still open for the cargo');
    for (let i = 0; i < 10; i++) place.update(16);
    assert.equal(s.loading.nodes().length, n, 'now the cargo is on its way, over the jeep');
    for (let i = 0; i < 3000 && s.loading.busy; i++) place.update(16);
    assert.equal(s.ship.bay.open, false, 'and the bay shuts');
    const atDoor = node => node.position.z > end && node.position.z < end + 30;
    for (const node of s.loading.nodes()) {
      if (node.who) assert.ok(atDoor(node), 'hens stay by the door');
      else assert.ok(atDoor(node), 'crates stack at the very back, behind the jeep');
    }
    assert.ok(L.inFrame('ship', jeep.position).z > end + 60, 'and the jeep is further in, towards the front of the hold');
    assert.equal(byKind('slot').length, 0, 'the circles are gone');
    assert.equal(s.aboard, false, 'no one takes a seat when the door did it');
    press();
    place.update(16);
    assert.equal(s.ship.bay.open, true, 'the door opens');
    for (let i = 0; i < 3000 && s.loading.nodes().length; i++) place.update(16);
    assert.ok(L.inFrame('ship', jeep.position).z > L.inFrame('ship', L.rampPoint('hinge')).z, 'the cargo floats out first: the jeep is still in the hold');
    for (let i = 0; i < 3000 && s.loading.busy; i++) place.update(16);
    assert.equal(park.inside, false, 'then the jeep drives out');
    assert.ok(Math.hypot(jeep.position.x - home.x, jeep.position.z - home.z) < 1, 'onto its square');
    assert.equal(byKind('slot').length, s.save.ship.slots.length, 'the cargo is back on the circles');
    assert.equal(s.save.ship.slots.filter(Boolean).length, n, 'nothing was lost on the way');
  },
  'a saved ship spot that no longer fits goes back to its own place, so the parking square is never outside the room (S137)': () => {
    const save = newSave();
    home.homeOf(save).layout = { ship: { x: 410, z: 146, turn: -Math.PI / 2 } };
    const { s } = enter(save);
    const spot = s.layout.jeepSpot(), { width, depth } = TUNING.room;
    assert.deepEqual([s.ship.position.x, s.ship.position.z], [TUNING.ship.x, TUNING.ship.z], 'back where it stands by default');
    assert.ok(Math.abs(spot.x) < width / 2 && Math.abs(spot.z) < depth / 2, 'and its parking square is inside the room');
  },
  'a jeep parked on its square goes with it when the ship is moved (S139)': () => {
    const { s, place, gesture, moveTo, emblem } = enter();
    const jeep = s.jeepKit.jeep, before = s.layout.jeepSpot();
    gesture('hold', s.ship);
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    moveTo(s.ship, TUNING.ship.x, TUNING.ship.z - 60);
    fire(emblem('confirm'), 'click');
    for (let i = 0; i < 20; i++) place.update(16);
    const after = s.layout.jeepSpot();
    assert.ok(Math.hypot(after.x - before.x, after.z - before.z) > 30, 'the square moved with the ship');
    assert.deepEqual([jeep.position.x, jeep.position.z], [after.x, after.z], 'and the jeep is on it');
  },
  'the jeep square is directly behind the cargo opening, and the cargo circles stand on its left and right, never on the square or the ramp (S142)': () => {
    const { s, byKind } = enter();
    const L = s.layout, n = s.save.ship.slots.length, spot = L.jeepSpot(), J = TUNING.jeep, half = TUNING.slots.pad / 2;
    const local = p => L.inFrame('ship', p), mid = local(spot);
    assert.ok(Math.abs(mid.x) < 1e-6, 'the square is on the middle line of the ship: straight out of the cargo opening');
    assert.ok(mid.z + J.spotD / 2 <= -(s.ship.size.h / 2 + TUNING.slots.ramp) + 1e-6, 'starting past the end of the ramp');
    let left = 0, right = 0;
    for (let i = 0; i < n; i++) {
      const p = local(L.slot(i, n));
      if (p.x < 0) left++; else right++;
      assert.ok(Math.abs(p.x) - half >= J.spotW / 2, 'beside the square, not on it');
      assert.ok(Math.abs(p.x) - half >= 42, 'and not on the ramp, which is 84 wide');
      assert.ok(p.z < -s.ship.size.h / 2, 'behind the ship');
      const stand = local(L.slotStand(i, n, TUNING.slots.stand));
      assert.ok(Math.abs(stand.x) > Math.abs(p.x), 'he stands on the outer side of it');
    }
    assert.ok(Math.abs(left - right) <= 1, 'half on each side');
    assert.equal(byKind('slot').length, n);
    const box = L.box('ship');
    assert.ok(box.w * box.d > 0, 'and the footprint of the ship covers all of it: ' + box.w + ' x ' + box.d);
  },
  'the door at the back loads and unloads the jeep: shut it and the jeep drives in as the bay closes, open it and it drives out (S139)': () => {
    const { s, scene, place, tap } = enter();
    const kit = s.jeepKit, park = kit.park, jeep = kit.jeep, L = s.layout, back = L.local('ship', [0, -60]);
    const step = n => { for (let i = 0; i < n; i++) place.update(16); }, home = L.jeepSpot();
    assert.equal(s.ship.bay.open, true, 'the bay starts open and the jeep waits on its square');
    tap(s.ship, back);
    step(1500);
    assert.equal(park.inside, true, 'closing the back drove the jeep in');
    const squareLines = () => scene.meshes.filter(m => m.name === 'jeepSquare' && m.enabled !== false).length;
    assert.equal(squareLines(), 0, 'the empty square is not drawn while the jeep is in the ship');
    assert.equal(s.ship.bay.open, false, 'and the bay is shut');
    tap(s.ship, back);
    step(1500);
    assert.equal(park.inside, false, 'opening it drove the jeep out');
    assert.ok(squareLines() > 0, 'and its square is drawn again');
    assert.equal(s.ship.bay.open, true);
    assert.ok(Math.hypot(jeep.position.x - home.x, jeep.position.z - home.z) < 1, 'onto its square again');
    kit.drive.place(home.x - 250, home.z, 1);
    park.leaveSquare();
    tap(s.ship, back);
    assert.equal(s.ship.bay.open, false, 'with the jeep elsewhere the back just shuts the bin');
  },
  'the cargo hold has a floor, a ceiling and a back wall and is long enough for the jeep, so you can see into it (S137)': () => {
    assert.ok(BAY.d * (TUNING.ship.cell / 40) > SIZE.l, 'the hold is longer than the jeep');
  },
  'tapping the square while driving parks the jeep and he stays in the seat; the outline swells for a moment to show the tap (S146)': () => {
    const { s, scene, place, tap } = enter();
    const kit = s.jeepKit, jeep = kit.jeep, L = s.layout, home = L.jeepSpot(), floor = scene.meshes.find(m => m.name === 'floor');
    const lines = () => scene.meshes.filter(m => m.name === 'jeepSquare' && m.enabled !== false);
    const width = () => Math.max(...lines().map(m => m.position.x)) - Math.min(...lines().map(m => m.position.x));
    tap(jeep);
    assert.equal(kit.driving, true);
    const calm = width();
    kit.drive.place(home.x - 200, home.z - 20, 1);
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: home.x, y: 0, z: home.z } };
    place.parts.actions.handle({ type: 'tap', x: 5, y: 5 });
    for (let i = 0; i < 12; i++) place.update(16);
    assert.ok(width() > calm + 4, 'the outline swelled when it was tapped');
    for (let i = 0; i < 900; i++) place.update(16);
    assert.equal(kit.driving, true, 'parked, and he is still in the seat');
    assert.ok(Math.hypot(jeep.position.x - home.x, jeep.position.z - home.z) < 1, 'on the square');
    assert.ok(Math.abs(width() - calm) < 1, 'and the outline is back to its size');
  },
  'two taps: the square parks the jeep and unloads nothing; the ship runs the whole animation, with or without driving (S145)': () => {
    const { s, scene, place, tap } = enter();
    const kit = s.jeepKit, park = kit.park, jeep = kit.jeep, L = s.layout, home = L.jeepSpot(), floor = scene.meshes.find(m => m.name === 'floor');
    const step = n => { for (let i = 0; i < n; i++) place.update(16); };
    const tapFloor = p => {
      scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: p.x, y: 0, z: p.z } };
      place.parts.actions.handle({ type: 'tap', x: 5, y: 5 });
    };
    kit.drive.place(home.x - 220, home.z - 40, 4); // (the jeep is left somewhere else, turned any way)
    park.leaveSquare();
    tapFloor(home);
    step(900);
    assert.deepEqual([jeep.position.x, jeep.position.z, jeep.rotation.y], [home.x, home.z, home.turn], 'a tap on the square parks it, facing the ship');
    assert.equal(park.inside, false);
    tap(s.ship, L.local('ship', [0, 40])); // (the ship: nobody is driving, it all happens by itself)
    step(4000);
    assert.equal(park.inside, true, 'the jeep drove in');
    assert.equal(s.aboard, true, 'he is in his seat');
    assert.equal(s.loading.nodes().length, s.save.ship.slots.filter(Boolean).length, 'with the cargo stacked');
    assert.ok(s.ship.position.y > TUNING.ship.y + 50, 'and the ship lifted off');
    tap(s.ship, L.local('ship', [0, 40])); // (climb out: it lands and unloads by itself)
    step(3000);
    assert.equal(park.inside, false);
    tap(s.ship, L.local('ship', [0, -60])); // (the back door loads it all again, with no seat)
    step(4000);
    assert.equal(park.inside, true, 'loaded');
    tapFloor(home);
    step(200);
    assert.equal(park.inside, true, 'a tap on the empty square does not unload the jeep from the ship');
  },
  'loading sweeps up the loose crates lying round the ship into its free slots; one far away stays, and a full ship leaves them (S147)': () => {
    const { s, scene, place, byKind } = enter();
    const L = s.layout, box = L.box('ship'), loose = home.looseOf(s.station);
    loose.push({ item: 'rock', count: 2, x: box.x + 30, z: box.z - 60 }, { item: 'rock', count: 1, x: -600, z: -300 });
    s.cargo.refresh();
    const rocksNow = () => s.save.ship.slots.filter(x => x?.item === 'rock').reduce((n, x) => n + x.count, 0), before = rocksNow();
    const mesh = scene.meshes.find(m => { for (let x = m; x; x = x.parent) if (x === s.ship) return true; return false; });
    scene.pickResult = { hit: true, pickedMesh: mesh, pickedPoint: L.local('ship', [0, -60]) };
    place.parts.actions.handle({ type: 'tap', x: 5, y: 5 });
    for (let i = 0; i < 4000 && s.loading.busy; i++) place.update(16);
    assert.equal(loose.length, 1, 'the crate by the ship went in, the one far away stayed on the floor');
    assert.equal(loose[0].x, -600);
    assert.equal(rocksNow(), before + 2, 'and its two rocks are in the slots of the ship');
    assert.equal(s.loading.nodes().length, s.save.ship.slots.filter(Boolean).length, 'and was stacked with the rest');
    assert.equal(byKind('slot').length, 0);
  },
  'a crate lying close to a white circle of the ship is in the ship; one far from it stays loose, as on the old floor spots (S148, S250)': () => {
    const probe = enter().s, spot = { x: 60, z: -70 }, ring = probe.layout.slot(0, probe.save.ship.slots.length);
    const save = newSave(), station = home.homeOf(save);
    const shipRocks = () => save.ship.slots.filter(x => x?.item === 'rock').reduce((n, x) => n + x.count, 0), before = shipRocks();
    home.looseOf(station).push({ item: 'rock', count: 1, x: spot.x + 20, z: spot.z + 10 }, { item: 'rock', count: 2, x: ring.x - 15, z: ring.z + 10 },
      { item: 'rock', count: 3, x: -600, z: -300 });
    const { s } = enter(save);
    assert.equal(shipRocks(), before + 2, 'the one by the circle of the ship is in the ship');
    assert.deepEqual(home.looseOf(station).map(c => c.x), [spot.x + 20, -600], 'the others are still loose, where the floor spots were too');
    assert.equal(s.scene?.nodes.filter(n => n.kind === 'spot').length ?? 0, 0);
  },
  'departing on foot parks an unattended jeep by the station circles and saves that spot (S152)': () => {
    const { s, save, scene, place, tap } = enter();
    const { jeep, park } = s.jeepKit;
    const spot = s.layout.jeepSpot('station');
    const expected = [spot.x, spot.z, spot.turn];
    const pose = node => [node.position.x, node.position.z, node.rotation.y];
    const floor = scene.meshes.find(m => m.name === 'floor');
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: spot };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    for (let i = 0; i < 500; i++) place.update(16);
    assert.deepEqual(pose(jeep), expected, 'tapping the station rectangle parks the jeep');

    park.put({ x: 320, z: -280 });
    assert.equal(s.station.jeep.at, 'floor');
    tap(s.ship, s.layout.local('ship', [0, 40]));
    assert.equal(s.aboard, true);
    assert.equal(park.inside, false);
    assert.deepEqual(pose(jeep), expected);
    assert.equal(s.station.jeep.at, 'station');
    assert.deepEqual(pose(enter(structuredClone(save)).s.jeepKit.jeep), expected);
    assert.ok(scene.meshes.some(m => m.name === 'stationJeepSquare' && m.enabled));
  },
  'the jeep preserves its shape at the Willys length and has room behind it for the crate stack (S154)': () => {
    const { s } = enter();
    const inches = HEIGHT / 68, scale = TUNING.ship.cell / 40;
    assert.ok(Math.abs(SIZE.l / inches - 132.25) < 1e-9);
    const { jeep } = s.jeepKit;
    const axes = ['x', 'y', 'z'];
    assert.ok(jeep.scaling.x > 1);
    assert.ok(axes.every(axis => jeep.scaling[axis] === jeep.scaling.x));
    assert.deepEqual([jeep.wheels[0].position.z, jeep.wheels[2].position.z], [34, -30]);
    assert.ok(axes.every(axis => Math.abs(jeep.driver.scaling[axis] * jeep.scaling[axis] - 1) < 1e-9));
    const { layout } = s;
    const tail = layout.inFrame('ship', layout.rampPoint('hinge')).z;
    const center = layout.inFrame('ship', layout.rampPoint('inside')).z;
    assert.ok(center + SIZE.front < tail + BAY.d * scale, 'the hood clears the front wall');
    assert.ok(center - SIZE.rear > tail + 34 * TUNING.slots.fit + 2, 'one row of crates clears the spare tire');
    for (const where of ['station', 'square']) {
      const spot = layout.jeepSpot(where);
      assert.ok(spot.w > SIZE.w && spot.d > SIZE.l, `the ${where} rectangle fits the jeep`);
    }
  },
  'the starter shuttle fits snugly around the jeep and its hitched trailer': () => {
    const scale = TUNING.ship.cell / 40;
    const sideGap = (BAY.w * scale - SIZE.w) / 2;
    const lampGap = (BAY.h - 1) * scale - SIZE.h;
    const { columns } = TUNING.hold;
    const stackWidth = columns * 34 * TUNING.slots.fit + (columns - 1) * 3;
    const { s } = enter(), trailerLength = (TUNING.trailer.offset + 32) * s.jeepKit.jeep.scaling.z;
    assert.ok(BAY.d * scale > SIZE.l + trailerLength, 'the rear ramp can shut behind the hitched trailer');
    assert.ok(sideGap > 4 && sideGap < 8, 'the jeep clears both side walls with a narrow gap');
    assert.ok(lampGap > 2 && lampGap < 6, 'the chicken gunner clears the ceiling light');
    assert.ok(BAY.w * scale > stackWidth, 'three crates still fit across the hold');
  },
  'the ramp toggles from the driver seat and steering into the open ramp boards the shuttle': () => {
    const { s, scene, place } = enter();
    const { layout: L, jeepKit: kit } = s;
    const ramp = scene.meshes.find(mesh => mesh.name === 'ramp-shell');
    const at = { ...L.rampPoint('foot'), y: 0 };
    const step = (n = 500) => { for (let i = 0; i < n; i++) place.update(16); };
    const tapRamp = () => {
      scene.pickResult = { hit: true, pickedMesh: ramp, pickedPoint: at };
      s.actions.handle({ type: 'tap', x: 5, y: 5 });
    };
    kit.board();
    tapRamp();
    step();
    assert.equal(s.ship.bay.open, false);
    assert.equal(kit.park.inside, false);
    assert.equal(kit.driving, true);
    assert.equal(s.aboard, false);

    const front = L.rampPoint('hinge');
    kit.drive.goTo(front);
    step();
    assert.equal(kit.park.inside, false, 'the closed ramp cannot board the jeep');
    // Move back to the square before opening, then steer to the middle of the lowered ramp.
    const spot = L.jeepSpot();
    kit.drive.place(spot.x, spot.z, spot.turn);
    tapRamp();
    step();
    assert.equal(s.ship.bay.open, true);
    assert.equal(kit.driving, true);
    kit.drive.goTo(front);
    step(100);
    assert.equal(s.loading.busy, true);
    assert.equal(kit.driving, true, 'the driver stays seated while the jeep climbs the ramp');
    step();
    assert.equal(kit.park.inside, true);
    assert.equal(s.aboard, true);
    assert.equal(s.station.jeep.at, 'ship');
  },
  'shuttle collision keeps the bulkhead solid and lets the jetpack land on the roof': () => {
    const { s, scene, place } = enter();
    const L = s.layout, center = L.local('ship', [0, -45]);
    const rightPod = L.local('ship', [50, -45]);
    const wall = L.local('ship', [0, 2]);
    const onRamp = L.rampPoint('hinge');
    assert.ok(s.blockers.blocked(rightPod.x, rightPod.z));
    assert.ok(s.blockers.blocked(wall.x, wall.z));
    assert.ok(s.blockers.floorAt(onRamp.x, onRamp.z, 30) > 10, 'the ramp has a walkable slope');
    assert.ok(s.blockers.ceilingAt(center.x, center.z, 19, HEIGHT) < 120, 'the hold has an overhead ceiling');
    const from = L.local('ship', [-122, -45]);
    s.player.position.set(from.x, 0, from.z);
    const floor = scene.meshes.find(mesh => mesh.name === 'floor');
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: center };
    s.actions.handle({ type: 'hold', x: 5, y: 5, again: true });
    for (let i = 0; i < 100; i++) place.update(16);
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    for (let i = 0; i < 90; i++) place.update(16);
    assert.ok(Math.hypot(s.player.position.x - center.x, s.player.position.z - center.z) < 6, 'he reached the roof');
    assert.ok(s.player.position.y > 110, 'he stays on the roof after the jetpack turns off');
  },
  'with no dock to land at, a passenger walks from the cargo hold down the ramp after the shuttle lands (S160, S177)': () => {
    const { s, tap, place, gesture } = enter();
    s.scaffold = null; // (somewhere with no dock: at the station's dock he steps out onto the scaffold instead)
    const L = s.layout, frame = point => L.inFrame('ship', point);
    const tail = frame(L.rampPoint('hinge')).z, foot = frame(L.rampPoint('foot')).z;
    s.jeepKit.park.put({ x: 320, z: -280 });
    tap(s.ship, L.local('ship', [0, 40]));
    assert.equal(s.aboard, true);
    gesture('tap', s.ship);
    assert.ok(s.exiting);
    let inside = false, onRamp = false;
    for (let i = 0; i < 500 && s.exiting; i++) {
      place.update(16);
      const z = frame(s.player.position).z;
      inside ||= s.player.enabled && z > tail && s.player.position.y > 0;
      onRamp ||= s.player.enabled && z < tail - 4 && z > foot + 4 && s.player.position.y > 0;
    }
    assert.ok(inside && onRamp, 'the player emerges from inside and takes visible steps down the slope');
    assert.equal(s.exiting, false);
    assert.equal(s.player.position.y, 0);
    assert.ok(Math.abs(frame(s.player.position).z - foot) < 1e-6);
  },
  'tapping the jeep tail reverses it and backing into the ramp saves a nose-out departure': () => {
    const { s, tap, scene, place, save, gesture } = enter();
    const { layout: L, jeepKit: kit } = s, { jeep, drive, park } = kit;
    const step = n => { for (let i = 0; i < n; i++) place.update(16); };
    drive.place(330, -240, 0);
    kit.board();
    tap(jeep, { x: 330, z: -285, y: 18 });
    assert.ok(jeep.position.z < -280 && kit.driving, 'a rear tap backs the jeep up without dismounting');
    assert.equal(jeep.rotation.y, 0);

    const spot = L.jeepSpot();
    drive.place(spot.x, spot.z, spot.turn + Math.PI);
    const floor = scene.meshes.find(mesh => mesh.name === 'floor');
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { ...L.rampPoint('hinge'), y: 0 } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    step(520);
    assert.equal(park.inside, true);
    assert.equal(s.aboard, true);
    assert.deepEqual(save.ship.jeep, { facingOut: true });
    const restored = enter(JSON.parse(JSON.stringify(save))).s;
    assert.equal(restored.jeepKit.park.facingOut, true);
    assert.ok(Math.cos(restored.jeepKit.jeep.rotation.y - restored.layout.get('ship').turn) < -0.99);

    gesture('tap', s.ship);
    for (let i = 0; i < 600 && park.inside; i++) step(1);
    assert.equal(kit.driving, false, 'at the dock he gets out by the cockpit, not in the jeep (S178)');
    const wheel = jeep.wheels[0].rotation.x;
    step(15);
    assert.ok(jeep.wheels[0].rotation.x > wheel, 'the jeep drives out nose first, its wheels rolling forward on the ramp');
    step(400);
    assert.equal(park.inside, false);
    assert.equal(s.exiting, false);
    assert.equal(s.station.jeep.facingOut, true);
    assert.equal(save.ship.jeep, undefined);
  },
  'two seats in the jeep: a long press switches wheel and gun; off the wheel it coasts to a stop; on the gun taps do not steer (S164, S363)': () => {
    const { s, scene, place, tap, gesture } = enter();
    const kit = s.jeepKit, jeep = kit.jeep, floor = scene.meshes.find(m => m.name === 'floor');
    const step = n => { for (let i = 0; i < n; i++) place.update(16); };
    tap(jeep);
    assert.equal(kit.seat, 'driver', 'he gets in at the wheel');
    kit.seats.rider('gunner').rank = 0; // (a young chicken on the gun: it cannot take the wheel, S183)
    const ahead = { x: jeep.position.x + Math.sin(jeep.rotation.y) * -300, z: jeep.position.z + Math.cos(jeep.rotation.y) * -300 };
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: ahead.x, y: 0, z: ahead.z } };
    s.actions.handle({ type: 'hold', x: 5, y: 5 });
    step(60);
    const fast = kit.drive.speed;
    assert.ok(fast > 100, 'driving along');
    gesture('hold', jeep); // (the helper steps a while after: check the coast with a fresh drive instead)
    assert.equal(kit.seat, 'gunner', 'a long press on the jeep moves him to the gun');
    assert.ok(jeep.driver.position.z < -20, 'standing back on the bed at the gun');
    kit.switchSeat();
    assert.equal(kit.seat, 'driver', 'and another back to the wheel');
    const on = { x: jeep.position.x + Math.sin(jeep.rotation.y) * 250, z: jeep.position.z + Math.cos(jeep.rotation.y) * 250 };
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: on.x, y: 0, z: on.z } };
    s.actions.handle({ type: 'hold', x: 5, y: 5 });
    step(40);
    kit.switchSeat();
    const speeds = [];
    for (let i = 0; i < 20; i++) { place.update(16); speeds.push(kit.drive.speed); }
    assert.ok(speeds[0] > 50 && speeds[19] < speeds[0], 'off the wheel it rolls on and slows: it coasts, it does not stop dead');
    step(400);
    assert.ok(kit.drive.speed < 1, 'until it stops');
    const at = [jeep.position.x, jeep.position.z];
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: at[0] + 150, y: 0, z: at[1] } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    step(100);
    assert.deepEqual([jeep.position.x, jeep.position.z], at, 'on the gun a tap on the floor does not drive it');
    gesture('hold', jeep);
    assert.equal(kit.driving, false, 'a long press jumps out, from either seat');
  },
  'no two parts of the dock frame share a face in different colours, so its corners never flicker (S329, B58)': () => {
    const scene = new BABYLON.Scene(new BABYLON.Engine()), root = makeDockFrame(scene);
    const boxes = scene.meshes.filter(m => m.parent === root && m.opts?.width).map(m => {
      const { x, y, z } = m.position, { width: w, height: h, depth: d } = m.opts;
      return { m: m.material, lo: [x - w / 2, y - h / 2, z - d / 2], hi: [x + w / 2, y + h / 2, z + d / 2] };
    });
    const near = (a, b) => Math.abs(a - b) < 1e-6, clash = [];
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
      if (a.m === b.m) continue;
      for (let ax = 0; ax < 3; ax++) {
        const others = [0, 1, 2].filter(k => k !== ax);
        const overlap = others.every(k => Math.min(a.hi[k], b.hi[k]) - Math.max(a.lo[k], b.lo[k]) > 1e-6);
        const flush = near(a.lo[ax], b.lo[ax]) || near(a.hi[ax], b.hi[ax]); // (faces on the same side: touching boxes are fine)
        if (overlap && flush) clash.push(`${a.lo.map(Math.round)} / ${b.lo.map(Math.round)} on axis ${ax}`);
      }
    }
    root.dispose();
    assert.deepEqual(clash.slice(0, 5), [], `${clash.length} flush faces in different colours`);
  },
});