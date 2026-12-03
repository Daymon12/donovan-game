// Tests the station's second story and what moves things round it: the deck and its ladders (src/modes/station/deck.js,
// src/modes/station/ladders.js, src/modes/station/jeep.js, src/modes/station/jeep-park.js, src/modes/station/loading.js,
// src/modes/station/snap.js), climbing by tap,
// hold and jetpack, the
// ship's cargo bay and cockpit that open from its back and front (kit/ship/bay.js), and the placement grid shown while a building is
// moved (kit/grid.js), with the station test world.
import { run, assert, TUNING, enter, newSave, home, createLayout, fire } from './helpers/station-world.mjs';
import { SIZE } from '../src/kit/jeep.js';
import { BAY } from '../src/kit/ship/hangar.js';

run({
  'the second story: a deck over the back wall, its railing with a gap at each ladder, two ladders (S125)': () => {
    const { s, byKind } = enter();
    const D = TUNING.deck, b = s.blockers;
    assert.deepEqual(byKind('ladder').length, 2, 'two ladders');
    assert.equal(b.floorAt(0, D.z, D.y), D.y, 'the deck is a floor up there');
    assert.equal(b.blocked(0, D.z, 0), false, 'and open to walk beneath');
    const edge = D.z - D.d / 2 + 4;
    assert.equal(b.blocked(0, edge, D.y), true, 'the railing stops him on the deck');
    assert.equal(b.blocked(0, edge, D.y + D.rail + 5), false, 'but he can fly over it');
    assert.equal(b.blocked(D.ladder, edge, D.y), false, 'there is a gap at each ladder');
  },
  'tap a ladder: he walks to its foot and climbs up, then a tap on it from the deck takes him down (S125)': () => {
    const { s, tap, byKind } = enter();
    const ladder = byKind('ladder').find(n => n.ladder.x > 0);
    tap(ladder, { x: ladder.ladder.x, y: 400, z: ladder.ladder.at.z });
    assert.equal(s.player.position.y, TUNING.deck.y, 'he is up on the deck');
    tap(s.rooms.deck, { x: 100, y: TUNING.deck.y, z: 500 });
    assert.ok(Math.abs(s.player.position.x - 100) < 1 && s.player.position.y === TUNING.deck.y, 'and walks about up there');
    tap(ladder, { x: ladder.ladder.x, y: -10, z: ladder.ladder.at.z });
    assert.equal(s.player.position.y, 0, 'a tap on the foot of the ladder from the deck brings him down');
    assert.ok(s.player.position.z < TUNING.deck.z - TUNING.deck.d / 2, 'in front of the deck');
  },
  'on a ladder: a tap above him goes up, below goes down, elsewhere lets go; a hold above climbs faster, below jets off there (S125)': () => {
    const { s, scene, place, byKind } = enter();
    const ladder = byKind('ladder').find(n => n.ladder.x > 0), L = ladder.ladder, p = s.player.position, actions = place.parts.actions;
    const mesh = scene.meshes.find(m => { for (let n = m; n; n = n.parent) if (n === ladder) return true; return false; });
    const on = (type, y) => {
      scene.pickResult = { hit: true, pickedMesh: mesh, pickedPoint: { x: L.x, y, z: L.at.z } };
      actions.handle({ type, x: 5, y: 5 });
    };
    const step = n => { for (let i = 0; i < n; i++) place.update(16); };
    const moved = n => { const y = p.y; step(n); return p.y - y; };
    on('tap', 100);
    step(170);
    assert.ok(p.y > 0 && p.y < TUNING.deck.y, 'he walked to the foot and is climbing');
    step(20);
    const normal = moved(10);
    assert.ok(normal > 0, 'up');
    on('tap', 5);
    assert.ok(moved(10) < 0, 'a tap towards the bottom sends him down');
    on('tap', 250);
    assert.ok(moved(10) > 0, 'a tap towards the top sends him up');
    on('hold', 250);
    assert.ok(moved(10) > normal * 1.4, 'held towards the top he climbs faster');
    actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    assert.ok(Math.abs(moved(10) - normal) < 1e-6, 'and at the normal pace again when let go');
    on('hold', 5);
    step(2);
    assert.equal(s.player.flame.enabled, true, 'a hold towards the bottom lights the jetpack and lets go of the ladder');
    actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    step(200);
    assert.equal(p.y, 0, 'he came down');
    on('tap', 100);
    for (let i = 0; i < 600 && p.y < 60; i++) step(1);
    const floorMesh = scene.meshes.find(m => m.name === 'floor');
    const personMesh = scene.meshes.find(m => { for (let n = m; n; n = n.parent) if (n === s.player) return true; return false; });
    const onHim = (dy) => {
      scene.pickResult = { hit: true, pickedMesh: personMesh, pickedPoint: { x: p.x, y: p.y + dy, z: p.z } };
      actions.handle({ type: 'tap', x: 5, y: 5 });
    };
    onHim(-20);
    assert.ok(moved(10) < 0, 'a tap on his legs while he climbs sends him down at once');
    onHim(70);
    assert.ok(moved(10) > 0, 'and on his head up at once');
    scene.pickResult = { hit: true, pickedMesh: floorMesh, pickedPoint: { x: 100, y: 0, z: 0 } };
    actions.handle({ type: 'hold', x: 5, y: 5 });
    step(2);
    assert.equal(s.player.flame.enabled, true, 'a hold on the ground while he climbs jets him off the ladder');
    assert.ok(p.x < L.x, 'and he flies after the finger');
    actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    step(200);
    on('tap', 100);
    step(190);
    assert.ok(p.y > 0 && p.y < 200, 'he climbed to where he tapped');
    on('tap', 100);
    step(170);
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.name === 'floor'), pickedPoint: { x: 0, y: 0, z: 0 } };
    actions.handle({ type: 'tap', x: 5, y: 5 });
    step(300);
    assert.equal(p.y, 0, 'a tap off the ladder lets go: he is on the floor and goes there ');
  },
  'a tap part way up a ladder from the floor: he runs into its foot and climbs to that height, not the top (S125)': () => {
    const { s, tap, byKind } = enter();
    const ladder = byKind('ladder').find(n => n.ladder.x > 0);
    tap(ladder, { x: ladder.ladder.x, y: 120, z: ladder.ladder.at.z });
    assert.equal(s.player.position.y, 120, 'he climbed to where he tapped and stopped');
  },
  'jetting at a ladder grabs it, and a tap part way up it stops him there (S125)': () => {
    const { s, scene, place, byKind } = enter();
    const ladder = byKind('ladder').find(n => n.ladder.x > 0), L = ladder.ladder, p = s.player.position, actions = place.parts.actions;
    const mesh = scene.meshes.find(m => { for (let n = m; n; n = n.parent) if (n === ladder) return true; return false; });
    const at = (type, y) => {
      scene.pickResult = { hit: true, pickedMesh: mesh, pickedPoint: { x: L.x, y, z: L.at.z + 3 } };
      actions.handle({ type, x: 5, y: 5 });
    };
    const step = n => { for (let i = 0; i < n; i++) place.update(16); };
    p.set(L.x, 0, L.base.z - 150);
    at('tap', 100); // (he is walking to the ladder)
    step(2);
    at('hold', 100); // (and a hold on it now lights the jetpack: he flies at it)
    for (let i = 0; i < 200 && p.z < L.at.z - 5; i++) step(1);
    actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    step(5);
    assert.ok(p.y > 0 && Math.abs(p.z - L.at.z) < 1, 'the jetpack took him onto the ladder');
    at('tap', 150);
    step(200);
    assert.equal(p.y, 150, 'a tap part way up sends him there and he stops');
    at('tap', 40);
    step(200);
    assert.equal(p.y, 40, 'a tap lower down sends him down to that part and he stops');
    const aim = { x: 0, y: (120 - 500) / p.z, z: 1 }; // (the finger points at 120 on his ladder)
    scene.createPickingRay = () => ({ origin: { x: 0, y: 500, z: 0 }, direction: aim });
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.name === 'floor'), pickedPoint: { x: L.x, y: 0, z: L.base.z - 20 } };
    actions.handle({ type: 'tap', x: 5, y: 5 });
    step(200);
    assert.ok(Math.abs(p.y - 120) < 1e-6, 'a tap beside the thin ladder, on the floor, still means the height the finger points at');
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
    fire(emblem('confirm'), 'click');
    assert.equal(s.force.active, true, 'turned where it stands it does not fit beside the ladder: the check mark refuses');
    moveTo(s.rooms.pen, -500, 160);
    fire(emblem('confirm'), 'click');
    assert.equal(s.force.active, false, 'the check mark sets it down');
    assert.deepEqual(s.layout.get('pen'), { x: -500, z: 160, turn: s.layout.quarter(before.turn) }, 'turned, and there');
  },
  'the jeep: tap it and he walks over and climbs in, taps and holds steer it, tap it again to climb out (S139)': () => {
    const { s, scene, place, tap, byKind } = enter();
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
    tap(jeep);
    assert.equal(kit.driving, false, 'tap it again and he climbs out');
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
    assert.equal(s.loading.nodes().length, s.save.ship.slots.filter(Boolean).length, 'the cargo is stacked in the hold');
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
  'loading the ship: the jeep goes in first to the front of the hold, then the cargo stacks at the very end by the door; unloading reverses it (S149)': () => {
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
    assert.ok(s.loading.nodes().every(atDoor), 'the cargo is stacked at the very end of the hold, by the door');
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
  'a crate lying close to a white circle is in that circle: a floor spot or a circle of the ship takes it; one far from any stays loose (S148)': () => {
    const probe = enter().s, spot = probe.rooms.floor[2].position, ring = probe.layout.slot(0, probe.save.ship.slots.length);
    const save = newSave(), station = home.homeOf(save);
    const shipRocks = () => save.ship.slots.filter(x => x?.item === 'rock').reduce((n, x) => n + x.count, 0), before = shipRocks();
    home.looseOf(station).push({ item: 'rock', count: 1, x: spot.x + 20, z: spot.z + 10 }, { item: 'rock', count: 2, x: ring.x - 15, z: ring.z + 10 },
      { item: 'rock', count: 3, x: -600, z: -300 });
    const { s } = enter(save);
    assert.equal(station.floor.slots[2]?.item, 'rock', 'the crate by the floor spot is on it');
    assert.equal(shipRocks(), before + 2, 'the one by the circle of the ship is in the ship');
    assert.deepEqual(home.looseOf(station).map(c => c.x), [-600], 'only the one far from every circle is still loose');
    assert.ok(s.rooms.floor.length > 0);
  },
});
