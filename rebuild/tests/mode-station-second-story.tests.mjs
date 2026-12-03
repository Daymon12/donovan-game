// Tests the station's second story and what moves things round it: the deck and its ladders (src/modes/station/deck.js,
// src/modes/station/ladders.js, src/modes/station/jeep.js), climbing by tap, hold and jetpack, the ship's cargo bay and cockpit that open from its back
// and front (kit/ship/bay.js), and the placement grid shown while a building is moved (kit/grid.js), with the station test world.
import { run, assert, TUNING, enter, createLayout, fire } from './helpers/station-world.mjs';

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
    assert.equal(s.ship.bay.open, false, 'the bin stays shut until the back is tapped');
    tap(s.ship, s.layout.local('ship', [0, -40]));
    assert.equal(byKind('slot').length, s.save.ship.slots.length, 'the back opens it and the circles are there');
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
    const kit = s.jeepKit, jeep = kit.jeep, at = TUNING.jeep;
    assert.equal(byKind('jeep').length, 1, 'the jeep is in the station');
    assert.deepEqual([jeep.position.x, jeep.position.z], [at.x, at.z], 'where tuning puts it');
    tap(jeep);
    assert.equal(kit.driving, true, 'he climbed in');
    assert.equal(s.player.enabled, false, 'he is in the seat, not standing there');
    assert.equal(jeep.driver.enabled, true);
    const floor = scene.meshes.find(m => m.name === 'floor');
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: at.x - 250, y: 0, z: at.z + 200 } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    for (let i = 0; i < 600; i++) place.update(16);
    assert.ok(Math.hypot(jeep.position.x - (at.x - 250), jeep.position.z - (at.z + 200)) < 40, 'a tap on the floor drives it there');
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
});
