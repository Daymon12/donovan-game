// Tests the new station (src/modes/station/index.js, src/kit/space-sky.js, src/modes/station/floors.js,
// src/modes/station/garage.js, src/modes/station/screens.js, src/modes/station/sets.js, src/modes/station/boards.js,
// src/modes/station/lines.js, src/modes/station/store.js, src/modes/station/sheet.js, src/modes/station/shelf.js, src/modes/station/stock.js,
// src/modes/station/favorites.js, src/modes/station/placing.js, src/modes/station/bin.js, src/modes/station/pause.js,
// and src/modes/station/tuning.js) with its real file: it is there at its real size, he walks its decks, stairs and boards, he gets
// off the deck onto a board but not into space, the beam pads take him from deck to deck, he builds on all
// four top boards, what he builds is kept apart from the big ship's, and a button opens and shuts the line between two boards;
// the small ship and its orb go with him from deck to deck, and the two big screens work; the catalog, his favourites'
// circles, dragging from them onto a board, and the bin.
import { assert, lists, newSave } from './helpers/site-world.mjs';
import { fromDisk, X, Y, ready, SPOT, TILE, TOP, BOARD, near } from './helpers/station-world.mjs';
import { K, makeStation } from '../src/modes/station/index.js';
import { readPack } from '../src/kit/packed.js';
import { looseOf } from '../src/core/home.js';
import { TUNING as ORBIT } from '../src/modes/orbit/tuning.js';
import { createShelf } from '../src/modes/station/shelf.js';
import { CATALOG, NAMES, THINGS } from '../src/modes/station/stock.js';
import { STATION_ID } from '../src/modes/station/store.js';
import { TUNING as STATION } from '../src/modes/station/tuning.js';

const cases = {
  async 'it is as big as in the Blender file, next to a player of 1.65 m, and parked: no engine, the boards and the small ship there'() {
    const { s, at } = await ready(), pack = readPack(await fromDisk('assets/station/station.bin'));
    near(at(), -2.75, 0.5, TOP);
    const boards = pack.parts.filter(p => p.name === 'projection');
    assert.ok(boards.every(p => p.scale * 32767 * 2 < 62.4));
    const tops = pack.parts.filter(p => p.name.startsWith('projection-board-'));
    assert.ok(tops.length >= 4 && tops.every(p => p.scale * 32767 * 2 < 21), 'each board by itself, 20.5 m a side');
    assert.ok(Math.abs(s.metres.scaling.x * 1.65 - 60.8) < 0.01);
    const names = new Set(s.ship.getChildMeshes?.().map(m => m.name) ?? []);
    if (names.size) assert.deepEqual([...names].sort(), ['gap-left', 'gap-right', 'hull', 'line-left', 'line-right', 'projection', 'projection-board-0',
      'projection-board-1', 'projection-board-2', 'projection-board-3', 'shield-left', 'shield-right', 'hinge-ramp', 'hinge-canopy', 'shuttle']);
  },
  async 'he walks down the stairs onto a board, through the open line to the next board, and back up to the deck'() {
    const { s, walk } = await ready();
    near(walk(-8, -4), -8, -4, TOP);
    near(walk(-8, -12), -8, -12, BOARD);
    s.lines.toggle('right');
    near(walk(0, -16.5), 0, -16.5, BOARD);
    near(walk(12, -16.5), 12, -16.5, BOARD);
    near(walk(15.5, -8), 15.5, -8, BOARD);
    near(walk(15.5, -3), 15.5, -3, TOP);
    near(walk(24, -5), 24, -5, TOP);
  },
  async 'he walks, rolls or flies off the deck\'s edge onto the boards, all along it, and comes up again; no animal does'() {
    const { s, put, walk, at, frames } = await ready();
    const offAt = (x, side) => {
      put(x, 0.5 + side * 4, 'upper');
      const got = walk(x, 0.5 + side * 8);
      assert.ok(Math.abs(got.y - 0.5 - side * 8) < 0.3 && got.high < TOP - 0.4, `${x} ${side}: ${JSON.stringify(got)}`);
    };
    for (const open of [false, true]) { // (the walls between the boards shut, then open: by the gate's posts and buttons too)
      if (open) for (const side of ['left', 'right']) s.lines.toggle(side);
      frames(200);
      for (let x = -9; x <= 22.5; x += 0.5) for (const side of [1, -1]) if (open || Math.abs(x - 3) > 1) offAt(x, side);
    }
    put(5, 5.5, 'upper');
    frames(60);
    assert.ok(s.walker.roll(0));
    frames(90);
    assert.ok(at().y > 8 && at().high < TOP - 0.4, JSON.stringify(at()));
    walk(5, 5.5, 3000);
    assert.ok(at().y > 7 && at().high < TOP - 0.4, 'not up the side on foot');
    s.walker.jetpack(true);
    frames(40);
    s.walker.goTo({ x: (5 - X) / K, z: 4 / K });
    frames(90);
    s.walker.jetpack(false);
    frames(200);
    near(at(), 5, 4.5, TOP);
    const edge = [(5 - X) / K, 6.65 / K], up = s.player.position.y;
    put(0, 0.5, 'upper');
    assert.ok(s.floors.blockers.blocked(...edge, up), 'nobody but him');
  },
  async 'no edge lets him off into space: not the deck\'s while the boards are away, not a board\'s, not flying either'() {
    const { s, put, walk, at, place, frames } = await ready();
    s.sets.stow();
    assert.ok(s.sets.off);
    frames(200);
    put(8, -4, 'upper');
    const held = walk(8, -14);
    assert.ok(held.y > -6.4 && held.high > TOP - 0.3, JSON.stringify(held));
    s.sets.stow();
    put(0, -25, 'upper');
    assert.ok(walk(0, -40).y > -27.3);
    s.walker.jetpack(true);
    s.walker.goTo({ x: 0, z: -50 / K });
    for (let i = 0; i < 200; i++) place.update(16);
    assert.ok(at().y > -27.3 && at().high > BOARD - 0.1, JSON.stringify(at()));
  },
  async 'the capsule stand is in front of both big screens: it stops him'() {
    const { put, walk } = await ready();
    for (const [level, x, high] of [['upper', -2.6, TOP], ['lower', 5.8, 11.76 - 10.87]]) {
      put(x + 1.8, 0.5, level);
      near(walk(x, 0.5), x, 0.5, high);
      assert.ok(walk(x - 2, 0.5, 2000).x > x - 1.1, 'the stand stops him');
    }
  },
  async 'he goes into the cabin by its side door'() {
    const { put, walk } = await ready();
    put(-15.4, -4.6, 'upper');
    const got = walk(-15.4, -0.8, 1200);
    assert.ok(got.y > -2.6 && Math.abs(got.high - 27.79) < 0.15, JSON.stringify(got));
  },
  async 'a beam pad takes him to the other deck, and back only after he stepped off it'() {
    const { s, put, walk, at, place } = await ready();
    put(-9.44, -3.6, 'upper');
    walk(-9.44, 0.5);
    for (let i = 0; i < 100; i++) place.update(16);
    near(at(), -0.15, -3.3, 11.76 - 10.87);
    for (let i = 0; i < 200; i++) place.update(16);
    near(at(), -0.15, -3.3, 11.76 - 10.87);
    walk(-0.15, -4);
    near(walk(8, -4.5), 8, -4.5, 11.76 - 10.87);
    put(9, 0.5, 'lower');
    near(walk(13, 0.5), 13, 0.5, 1.31); // (up the ramp into the small ship, which came down with him)
    walk(10.6, 0.5);
    walk(10.6, 14);
    near(walk(17, 14), 17, 14, 0);
    assert.equal(s.floors.levelOf(s.player.position.y), 'lower');
  },
  async 'he is moved and seen as on the big ship: the same camera, and a pinch, the wheel, a drag or a tap on a floor do nothing'() {
    const { s, scene, place, at, put, frames } = await ready(), { camera } = s.follow, { view: V } = ORBIT;
    put(6, 0.5, 'upper'); // (away from the big screen, which the view goes up to: mode-station-overhead.tests.mjs)
    frames(100);
    const before = at();
    const looks = () => [camera.alpha, camera.beta, camera.radius].map(v => Math.round(v * 1000));
    const { alpha, beta, distance, closest, farthest } = s.site.camera;
    const same = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
    [[alpha, V.alpha], [beta, V.beta], [distance * K, V.distance], [closest * K, V.near], [farthest * K, V.far]].forEach(([a, b]) => same(a, b));
    assert.equal(camera.fov, V.fov);
    for (let i = 0; i < 300; i++) place.update(16);
    const seen = looks();
    for (const scale of [0.5, 2]) s.gesture({ type: 'pinch', scale, x: 0, y: 0 });
    for (const g of [{ type: 'dragStart', x: 0, y: 0 }, { type: 'drag', x: 100, y: 0 }, { type: 'dragEnd', x: 100, y: 0 }]) s.gesture(g);
    scene.pickResult = { hit: true, pickedMesh: s.pieces[0], pickedPoint: new BABYLON.Vector3((10 - X) / K, 0, (1 - Y) / K) };
    s.gesture({ type: 'tap', x: 5, y: 5 });
    for (let i = 0; i < 200; i++) place.update(16);
    assert.deepEqual(looks(), seen);
    assert.ok(scene.activeCamera === camera);
    near(at(), before.x, before.y, before.high);
  },
  async 'the zoom set in the controller settings works there too, and is the one the big ship has'() {
    const { s, game, save, frames } = await ready();
    assert.equal(typeof game.previewZoom, 'function');
    for (const [stop, level] of [[2, 1], [1, 0.55]]) {
      game.previewZoom(level, stop);
      frames(400);
      assert.equal(save.controls.viewStop, stop);
      assert.ok(Math.abs(s.follow.inness - level) < 0.02, `${stop}: ${s.follow.inness}`);
    }
  },
  async 'on each of the four top boards he lays grass, digs it, and it holds him up; the gap between two boards, the deck and the bottom have none'() {
    const { s, to, put, save, at, frames } = await ready(), { turf } = s, land = save.sites[STATION_ID].land.cuts;
    for (const [x, y] of [[-8, 17], [13, 17], [-8, -16], [13, -16], [-17, 27.3], [23, -26.3]]) {
      put(x, y, 'upper');
      frames(1);
      const n = Object.keys(land).length, has = turf.top(to(x, y).x, to(x, y).z) !== null;
      assert.equal(s.site.turf.paint(to(x, y), has ? 'brown' : 'green'), true, `${x}, ${y}`);
      assert.equal(Object.keys(land).length, has ? n : n + 1);
      frames(3);
      assert.ok(at().high > BOARD + 0.05, 'he stands on it');
    }
    for (const [x, y] of [[3, 17], [0, 0.5], [-17.4, 17], [35, 0]]) assert.equal(turf.paint(to(x, y), 'green'), false, `${x}, ${y}`);
    put(5, 10, 'lower');
    frames(1);
    assert.ok(s.site.turf === null);
  },
  async 'a fence goes between two layers of a board\'s land, never along its border'() {
    const { s, to } = await ready(), ground = s.turf.ground;
    assert.equal(ground.edgeNear(to(-7.2, 27.4)), null, 'the border');
    ground.paint(to(-7.2, 17.5), 'brown');
    const edge = ground.edgeNear(to(-7.2, 18.1));
    assert.ok(edge, 'round the dug square');
    const logs = () => looseOf(s.site.station).reduce((n, c) => n + c.count, 0), had = logs();
    assert.ok(s.site.fences.lay({ ...edge, w: ground.size }, s.player));
    assert.equal(logs(), had - 1, 'paid with a log lying there');
  },
  async 'at first the board on the left by the cabin has a pen, a barn, a storage and logs, all clear of each other; he moves the barn to another board'() {
    const { s, to, save } = await ready(), mine = save.sites[STATION_ID], { site } = s;
    assert.deepEqual(mine.buildings.map(b => b.kind).sort(), ['barn', 'pen']);
    for (const node of site.placed.nodes()) {
      const spot = { x: node.position.x, z: node.position.z };
      assert.ok(s.boards.at(spot.x, spot.z));
      site.placed.lift(node);
      assert.ok(site.placed.fits(node, spot, node.rotation.y), `${node.entry.kind} stands clear`);
      site.placed.settle(node);
    }
    assert.deepEqual(site.cargo.nodes().filter(n => n.kind === 'slot').length, 0, 'no circles of the site\'s own small ship, which is not here');
    const barn = site.placed.nodes().find(n => n.entry.kind === 'barn');
    site.placed.lift(barn);
    for (const [x, y, why] of [[3, 17, 'on the line'], [0, 0.5, 'on the deck'], [22.5, 27, 'over the edge']]) {
      assert.equal(site.placed.place(barn, to(x, y), 0), false, why);
    }
    assert.equal(site.placed.place(barn, to(13, -16), 0), true);
    assert.equal(s.boards.at(mine.buildings.find(b => b.kind === 'barn').x, mine.buildings.find(b => b.kind === 'barn').z).side, 'right');
  },
  async 'what is built there is there again next time, and the big ship\'s own things are left as they were'() {
    const save = newSave(), home = structuredClone(save.stations), first = await ready(save);
    first.s.turf.paint(first.to(13, -16), 'tan');
    first.place.exit();
    assert.deepEqual(save.stations, home);
    const { s, to } = await ready(JSON.parse(JSON.stringify(save)));
    assert.equal(s.turf.ground.colourAt(to(13, -16)), 'tan');
    assert.ok(looseOf(s.site.station).length === 4 && s.site.station.id === STATION_ID);
  },
  async 'the line between two boards stops him, jetting too; its button opens all of it, and shuts it again; it is kept'() {
    const { s, scene, put, walk, frames, kept, save } = await ready(), tap = side => {
      const node = s.lines.nodes.find(n => n.side === side);
      scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.parent === node), pickedPoint: node.position };
      s.gesture({ type: 'tap', x: 5, y: 5 });
      frames(40);
    };
    const over = (y, jets) => {
      put(0.5, y, 'upper');
      s.walker.jetpack(jets);
      const { x } = walk(6, y, 4000);
      s.walker.jetpack(false);
      return x;
    };
    for (const jets of [false, true]) assert.ok(over(-16.5, jets) < 3, 'shut');
    tap('right');
    assert.ok(s.lines.isOpen('right') && !s.lines.isOpen('left') && kept.length > 0);
    near({ x: over(-16.5), y: 0, high: 0 }, 6, 0, 0);
    for (const y of [-7.2, -10, -26]) assert.ok(over(y) > 5.5, `open from end to end: ${y}`);
    assert.ok(over(17.5) < 3, 'the other pair is still shut');
    const wall = s.scene.meshes.filter(m => m.name === 'line-wall' && !m.isEnabled()); // (the whole wall, all the way down)
    assert.equal(wall.length, 1);
    assert.equal(s.scene.meshes.filter(m => m.name === 'line-wall').length, 2, 'one wall a side');
    assert.ok(!s.scene.meshes.some(m => m.name === 'line-post'), 'no posts');
    const shows = name => s.pieces.filter(m => m.name === name).every(m => m.isEnabled());
    assert.ok(shows('gap-right') && !shows('line-right') && shows('line-left') && !shows('gap-left'));
    assert.deepEqual(save.sites[STATION_ID].lines, { right: true });
    tap('right');
    assert.ok(over(-16.5) < 3);
  },
  async 'up in build mode he flies over the deck and the lines to every board; come down on a thing or past an edge he is brought to a clear spot'() {
    const { s, put, at, to, frames } = await ready(), fly = (x, y) => { s.walker.goTo(to(x, y)); frames(600); };
    put(-8, 17, 'upper');
    s.site.zoomMode = 0;
    frames(200);
    assert.ok(s.walker.lofty && at().high > BOARD + 3);
    fly(13, 17);
    fly(13, -16);
    assert.ok(Math.hypot(at().x - 13, at().y + 16) < 1.5, JSON.stringify(at()));
    fly(-15, 0.5);
    s.site.zoomMode = 1;
    frames(300);
    const p = s.player.position, q = s.floors.at('upper', p.x, p.z);
    assert.ok(!s.walker.lofty && q && !q.solid && !s.floors.roofed('upper', p.x, p.z) && Math.abs(p.y - q.y) < 15, JSON.stringify(at()));
  },
  async 'on the bottom deck there is no build mode'() {
    const { s, put, frames } = await ready();
    put(8, -4, 'lower');
    s.site.zoomMode = 0;
    frames(60);
    assert.ok(!s.walker.lofty);
  },
  async 'going down the beam takes the orb and the small ship with him at once, lights the garage, and back up puts it out; he need not wait'() {
    const { s, place, put, frames, at } = await ready(), g = s.garage, file = await fromDisk('assets/station/station.bin').then(readPack);
    const y = (what, n = what.node) => n.position.y, lit = () => s.pieces.filter(m => m.name === 'projection-lower').map(m => m.isEnabled());
    assert.ok(lit().length > 0 && lit().every(on => !on), 'dark while he is up');
    assert.deepEqual([g.moving.orb.node.position.x, y(g.moving.orb)], file.orb.upper.slice(0, 2));
    assert.ok(g.vehicles.every(v => !v.node.isEnabled()));
    const shipUp = s.floors.at('upper', (33 - X) / K, 0).y;
    const beam = (a, b, from) => { put(a, b, from); s.level = from; frames(2); };
    put(-5, 0.5, 'upper');
    frames(2);
    beam(-9.44, 0.5, 'upper');
    frames(12);
    assert.equal(s.level, 'lower');
    assert.ok(at().high < 20 && g.level === 'lower');
    assert.equal(y(g.moving.orb), file.orb.lower[1]);
    assert.ok(lit().every(on => on) && g.vehicles.every(v => v.node.isEnabled()));
    assert.ok(!g.moving.shuttle.forming.done(), 'it still forms');
    const { x } = at();
    s.walker.goTo({ x: (3 - X) / K, z: 0 });
    for (let i = 0; i < 10; i++) place.update(16);
    assert.notEqual(at().x, x, 'and he walks already');
    frames(60);
    assert.ok(g.moving.shuttle.forming.done());
    assert.ok(Math.abs((s.floors.at('lower', (33 - 18 - X) / K, 0).y - shipUp) * K + 26.83) < 0.03, 'its floor went with it');
    assert.ok(s.floors.at('upper', (33 - X) / K, 0).y < shipUp - 0.5 / K, 'the top helipad is clear');
  },
  async 'the garage has a clear spot for each vehicle on its floor; the bottom screen puts one in the small ship, and it goes up in it'() {
    const { s, put, frames, save } = await ready(), g = s.garage, rec = () => save.sites[STATION_ID].garage.aboard;
    put(3, 0.5, 'lower');
    g.go('lower');
    frames(60);
    for (const v of g.vehicles) {
      for (const [dx, dz] of [[0, 0], [1.6, 1.6], [-1.6, 1.6], [1.6, -1.6], [-1.6, -1.6]]) {
        const q = s.floors.at('lower', v.spot.x + dx / K, v.spot.z + dz / K);
        assert.ok(q && !q.solid, `${v.kind} at ${dx}, ${dz}`);
      }
      assert.ok(s.floors.blockers.blocked(v.spot.x, v.spot.z, v.floor()), 'it stands in his way');
    }
    const tap = (u, v) => {
      const sheet = s.screens.nodes.garage, { at, up, wide, high } = s.sheets.garage, a = (0.5 - v) * high;
      const point = { x: (at[0] + up[0] * a) / K, y: (at[1] + up[1] * a - s.floors.base) / K, z: (at[2] + (u - 0.5) * wide) / K };
      s.site.actions.handle({ type: 'tap', x: 1, y: 1, ...(s.scene.pickResult = { hit: true, pickedMesh: sheet, pickedPoint: point }, {}) });
    };
    tap(0.25, 0.25);
    assert.equal(rec(), 'jeep');
    tap(0.75, 0.25);
    assert.equal(rec(), 'cruiser', 'one at a time');
    const [jeep, bike] = g.vehicles;
    assert.equal(jeep.node.position.x, jeep.spot.x);
    g.go('upper');
    frames(60);
    assert.ok(bike.node.isEnabled() && !jeep.node.isEnabled());
    assert.ok(Math.abs(bike.node.position.y * K + s.floors.base - 13.78) < 0.01 && Math.abs(bike.node.position.x * K - 22.1) < 0.01, 'in the hold');
    g.go('lower');
    tap(0.75, 0.25);
    assert.equal(rec(), null, 'out again');
  },
  async 'the top screen: a tap on a spot shows six boards, and the one he picks goes there; where it was goes blank, what was there is put away'() {
    const { s, to, save, kept, tapTop, pick } = await ready(), mine = save.sites[STATION_ID], first = structuredClone(mine), { sets } = s;
    const at = (x, y) => s.boards.at(to(x, y).x, to(x, y).z), farm = [-7, 17], other = [12, -16];
    const where = () => mine.buildings.map(b => s.boards.spotAt(b.x, b.z));
    assert.deepEqual(sets.spots, [0, 1, 2, 3]);
    assert.ok(where().every(n => n === 0));
    tapTop(SPOT[3]);
    assert.equal(s.screens.picking, 3);
    pick(0);
    assert.equal(s.screens.picking, null);
    assert.ok(kept.length > 0);
    assert.deepEqual(sets.spots, [null, 1, 2, 0], 'moved, and its old spot blank');
    assert.ok(where().every(n => n === 3) && mine.buildings.length === first.buildings.length);
    assert.equal(s.turf.ground.colourAt(to(...other)), 'green');
    assert.ok(!at(...farm) && !s.turf.ground.colourAt(to(...farm)));
    assert.equal(s.turf.paint(to(...farm), 'green'), false, 'nothing is built on a blank spot');
    assert.equal(s.site.hasFloor(to(...farm)), false);
    assert.ok(s.floors.at('upper', to(...farm).x, to(...farm).z), 'he can walk there');
    tapTop(SPOT[3]);
    pick(5);
    assert.deepEqual(sets.spots, [null, 1, 2, 5]);
    assert.equal(mine.buildings.length + mine.storages.length + mine.floor.loose.length, 0, 'the farm is put away');
    assert.equal(Object.keys(mine.land.cuts).length, 0);
    tapTop(SPOT[0]);
    pick(0);
    const near = (a, b) => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.01);
    for (const key of ['buildings', 'storages']) mine[key].forEach((b, n) => near(b, first[key][n]));
    mine.floor.loose.forEach((b, n) => near(b, first.floor.loose[n]));
    assert.deepEqual(mine.land.cuts, first.land.cuts);
    tapTop(SPOT[0]);
    pick(0);
    assert.deepEqual([sets.spots, s.screens.picking], [[0, 1, 2, 5], null], 'the same one again changes nothing');
  },
  async 'each spot has its power button: it closes the spot, its board put away whole, and opens it again with the same; out elsewhere, he picks'() {
    const { s, save, tapTop, pick } = await ready(), mine = save.sites[STATION_ID], first = structuredClone(mine), { sets } = s;
    const power = n => tapTop([SPOT[n][0] + 0.103, SPOT[n][1] - 0.16]);
    power(0);
    assert.deepEqual([sets.spots, s.screens.picking], [[null, 1, 2, 3], null]);
    assert.ok(mine.buildings.length === 0 && !sets.here(0) && sets.here(1));
    assert.equal(sets.things(0).buildings.length, first.buildings.length, 'nothing on it is lost');
    power(0);
    assert.deepEqual(sets.spots, [0, 1, 2, 3]);
    assert.deepEqual(mine.buildings.map(b => b.id), first.buildings.map(b => b.id));
    assert.deepEqual(mine.land.cuts, first.land.cuts);
    tapTop(SPOT[3]);
    pick(0);
    power(0);
    assert.equal(s.screens.picking, 0, 'its board is in another spot: the six choices');
    pick(4);
    assert.deepEqual(sets.spots, [4, 1, 2, 0]);
  },
  async 'his setups: a tap on an empty slot keeps which board is where, a tap on a kept one brings that back, a hold keeps over it, nothing built is undone'() {
    const { s, save, tapTop, pick } = await ready(), mine = save.sites[STATION_ID], { sets } = s, icon = [0.5, 0.37];
    const slot = n => [0.3 + 0.28 * (n % 3), n < 3 ? 0.28 : 0.72], built = mine.buildings.length;
    tapTop(icon);
    assert.ok(s.screens.setups);
    tapTop(slot(0));
    assert.deepEqual([sets.setup(0), s.screens.setups], [[0, 1, 2, 3], true]);
    tapTop([0.07, 0.1]);
    assert.ok(!s.screens.setups, 'the arrow goes back');
    tapTop(SPOT[1]);
    pick(0); // (the farm to spot 1, spot 0 blank)
    mine.buildings.push({ ...mine.buildings[0], id: 'built-later' });
    tapTop(icon);
    tapTop(slot(4));
    assert.deepEqual(sets.setup(4), [null, 0, 2, 3]);
    tapTop(slot(0));
    assert.deepEqual([sets.spots, s.screens.setups], [[0, 1, 2, 3], false]);
    assert.equal(mine.buildings.length, built + 1, 'what he built since stays');
    assert.ok(mine.buildings.every(b => s.boards.spotAt(b.x, b.z) === 0));
    tapTop(icon);
    tapTop(slot(4), 'hold');
    assert.deepEqual([sets.setup(4), s.screens.setups], [[0, 1, 2, 3], true], 'a hold keeps over it');
    assert.deepEqual(JSON.parse(JSON.stringify(mine.sets)).setups[0], [0, 1, 2, 3]);
  },
  async 'all the boards can be put away at once with all on them and brought back, by themselves when he comes back later; nothing is there twice'() {
    const save = newSave(), one = await ready(save), { s, to, put, frames } = one, mine = save.sites[STATION_ID];
    const hen = { ...structuredClone(save.chickens[0] ?? {}), id: 'board-hen', color: 1, age: 1, at: 'station', roam: { station: STATION_ID, ...to(-12, 12) } };
    save.chickens.push(hen);
    s.site.followers.add(hen.id, hen.roam);
    const before = structuredClone(mine), spot = to(-7, 17), lights = n => s.pieces.filter(m => m.name === `projection-board-${n}`);
    put(-7, 20, 'upper');
    s.sets.stow();
    frames(200);
    assert.ok(s.sets.off && mine.buildings.length === 0 && !s.site.followers.has(hen.id) && hen.at === 'capsule');
    assert.ok([0, 1, 2, 3].every(n => lights(n).length && lights(n).every(m => !m.isEnabled())));
    assert.ok(!s.floors.at('upper', spot.x, spot.z), 'no floor there');
    assert.ok(s.floors.at('upper', s.player.position.x, s.player.position.z), 'he was on it, and is brought to the deck');
    assert.ok(s.pieces.filter(m => /^(line|gap)-/.test(m.name)).every(m => !m.isEnabled()) && s.lines.toggle('left') === false);
    one.place.exit();
    const again = await ready(JSON.parse(JSON.stringify(save))), rec = again.save.sites[STATION_ID];
    assert.ok(!again.s.sets.off);
    again.frames(60);
    assert.deepEqual(rec.buildings.map(b => [b.id, Math.round(b.x), Math.round(b.z)]), before.buildings.map(b => [b.id, Math.round(b.x), Math.round(b.z)]));
    assert.deepEqual([rec.land.cuts, rec.sets.away], [before.land.cuts, {}]);
    const back = again.save.chickens.find(c => c.id === hen.id);
    assert.ok(back.at === 'station' && again.s.site.followers.has(hen.id) && again.s.boards.spotAt(back.roam.x, back.roam.z) === 0);
    assert.ok(again.s.floors.at('upper', spot.x, spot.z));
  },
  async 'the catalog: categories, then the things in one, pages when there are more than six, the arrow back a step and the house to the boards'() {
    const { s, tapTop, finger } = await ready(), { shelf } = s, icon = [0.5, 0.64], back = [0.07, 0.1], home = [0.07, 0.3];
    tapTop(icon);
    assert.deepEqual([shelf.open, shelf.category, shelf.pages], [true, null, 1]);
    tapTop(TILE(1));
    assert.equal(shelf.category, 1);
    assert.deepEqual(CATALOG.flatMap(c => c.things).sort(), Object.keys(THINGS).sort());
    tapTop(back);
    assert.deepEqual([shelf.open, shelf.category], [true, null]);
    tapTop(TILE(0));
    tapTop(home);
    assert.equal(shelf.open, false);
    const many = createShelf([{ id: 'a', things: Object.keys(THINGS).slice(0, 14) }], []), does = { pick() {} };
    many.show();
    many.tap(300, 200, does);
    assert.deepEqual([many.pages, many.swipe(-1), many.swipe(1), many.page, many.itemAt(300, 200)], [3, false, true, 1, Object.keys(THINGS)[6]]);
    assert.ok(many.swipe(1) && !many.swipe(1) && many.page === 2);
    tapTop(icon);
    tapTop(TILE(0));
    tapTop(TILE(0), 'press');
    assert.ok(finger('dragStart') && finger('dragEnd') && !s.placing.holding, 'a swipe takes nothing');
  },
  async 'the catalog says where he is and names every square; the arrow goes from a category to the categories, and from them to the boards'() {
    const shelf = createShelf(CATALOG, Object.keys(THINGS), NAMES), does = { pick() {} }, back = () => shelf.tap(90, 90, does);
    const ctx = new Proxy({ said: [] }, { get: (t, k) => (k === 'fillText' ? text => t.said.push(text) : k in t ? t[k] : () => {}) });
    const reads = () => { ctx.said.length = 0; shelf.draw(ctx); return ctx.said.join(', '); };
    assert.ok(Object.keys(THINGS).every(name => NAMES[name]));
    shelf.show();
    assert.equal(reads(), 'Catalog, Buildings, Animals, Fences, Plants, Supplies');
    shelf.tap(650, 200, does);
    assert.equal(reads(), 'Catalog: Animals, Chicken, Chick');
    back();
    assert.ok(shelf.open && shelf.category === null);
    back();
    assert.equal(shelf.open, false);
  },
  async 'a tap in the catalog puts a model in the next empty circle; all full, they flash; dragged, it takes another\'s place, and off it goes on the deck'() {
    const { s, save, tapTop, drag, to, place, scene, finger } = await ready(), fav = s.favorites, F = STATION.favorites;
    assert.deepEqual([fav.count, fav.nodes.length], [F.count, 8]);
    assert.ok(fav.nodes.every(({ position: p }) => { const q = s.floors.at('upper', p.x, p.z); return q && !q.solid; }), 'all on the deck');
    tapTop([0.5, 0.64]);
    tapTop(TILE(0));
    for (let n = 0; n < 9; n++) tapTop(TILE(n % 2));
    assert.deepEqual(save.sites[STATION_ID].favorites, ['barn', 'pen', 'barn', 'pen', 'barn', 'pen', 'barn', 'pen']);
    assert.ok(drag(TILE(4), fav.at(3)));
    assert.equal(fav.has(3), 'storage', 'another in its place');
    drag(3, fav.at(0));
    assert.deepEqual([fav.has(0), fav.has(3)], ['storage', 'barn']);
    drag(0, to(20, 4));
    assert.equal(fav.has(0), null, 'let go on the deck, the circle is empty');
    scene.pickResult = { hit: true, pickedMesh: fav.nodes[0], pickedPoint: {} };
    assert.ok(finger('hold') !== true && !s.placing.holding, 'nothing to take from an empty one');
    place.exit();
    assert.equal((await ready(JSON.parse(JSON.stringify(save)))).s.favorites.has(3), 'barn');
  },
  async 'a model dragged onto a board stands there, from the catalog and from a circle that stays full; not where it cannot go, nor on a blank spot'() {
    const { s, save, tapTop, drag, to } = await ready(), mine = save.sites[STATION_ID], fav = s.favorites, was = mine.buildings.length;
    tapTop([0.5, 0.64]);
    tapTop(TILE(0));
    const camera = s.follow.camera.alpha, he = { ...s.player.position };
    assert.ok(drag(TILE(0), to(-7, -15)).land.ok);
    const barn = mine.buildings.at(-1);
    assert.deepEqual([mine.buildings.length, barn.kind, s.boards.spotAt(barn.x, barn.z)], [was + 1, 'barn', s.boards.spotAt(to(-7, -15).x, to(-7, -15).z)]);
    assert.deepEqual([s.follow.camera.alpha, s.player.position.x, s.player.position.z], [camera, he.x, he.z]);
    assert.equal(drag(TILE(0), to(-7, -15)).land.ok, false, 'not on another');
    assert.equal(mine.buildings.length, was + 1);
    fav.put(0, 'school');
    for (const x of [12, 18]) assert.ok(drag(0, to(x, -15)).land.ok);
    assert.deepEqual([mine.buildings.length, fav.has(0)], [was + 3, 'school']);
    s.site.history.undo();
    assert.equal(mine.buildings.length, was + 2);
    const edge = drag(0, to(12, 26.9)).land, b = s.boards.at(edge.at.x, edge.at.z);
    assert.ok(edge.ok && edge.cells.every(c => c.z + c.d / 2 <= b.z1 && c.x - c.w / 2 >= b.x0), 'all of it on the board');
    s.sets.toggle(s.boards.spotAt(to(12, -16).x, to(12, -16).z));
    const now = mine.buildings.length;
    assert.equal(drag(0, to(12, -16)).land, null);
    assert.equal(mine.buildings.length, now);
  },
  async 'every thing in the catalog can be put on a board, goes away with its board and comes back with it, and one undo takes it off'() {
    for (const name of Object.keys(THINGS)) {
      const { s, save, to } = await ready(), mine = save.sites[STATION_ID], spot = to(15, -16), all = () => JSON.stringify([mine.buildings, mine.storages,
        mine.fences ?? [], mine.crops ?? {}, mine.floor.loose, mine.land.cuts, save.chickens.filter(c => c.roam).map(c => c.id)]);
      s.site.history.clear();
      if (THINGS[name].how === 'fence') for (let x = 12; x < 18; x += 0.6) s.turf.paint(to(x, -16), 'green');
      const ground = all(), land = s.stock.lands(name, spot);
      assert.ok(land?.ok, name);
      const one = s.stock.put(name, land);
      assert.ok(one && all() !== ground, name);
      const n = s.boards.spotAt(spot.x, spot.z), sorted = () => [...all().replace(/\d+\.\d+/g, v => (+v).toFixed(3))].sort().join(''), there = sorted();
      s.sets.toggle(n);
      assert.notEqual(sorted(), there, `${name} went with its board`);
      s.sets.toggle(n);
      assert.equal(sorted(), there, `${name} is back`);
    }
    for (const name of Object.keys(THINGS).filter(n => THINGS[n].how !== 'fence')) {
      const { s, save, to } = await ready(), mine = save.sites[STATION_ID];
      const all = () => JSON.stringify([mine.buildings, mine.storages, mine.crops ?? {}, mine.floor.loose, mine.land.cuts, save.chickens]), before = all();
      s.stock.put(name, s.stock.lands(name, to(15, -16)));
      s.site.history.undo();
      assert.equal(all().replace('"crops":{},', ''), before, `${name}: undone`);
    }
  },
  async 'chickens from the catalog: one let go in a pen lives there, one on a board stays on it, and a pen in the bin lets its chickens out'() {
    const { s, save, to, frames } = await ready(), mine = save.sites[STATION_ID], pen = mine.buildings.find(b => b.kind === 'pen');
    const inPen = s.stock.put('chicken', s.stock.lands('chicken', { x: pen.x, z: pen.z })), loose = s.stock.put('chick', s.stock.lands('chick', to(15, -16)));
    assert.deepEqual([inPen.roam.pen, loose.roam.pen], [pen.id, undefined]);
    frames(1500);
    const at = s.site.followers.node(loose.id).position, home = s.boards.spotAt(to(15, -16).x, to(15, -16).z);
    assert.equal(s.boards.spotAt(at.x, at.z), home);
    s.stock.take([pen]);
    assert.ok(!mine.buildings.includes(pen) && save.chickens.includes(inPen) && inPen.roam.pen === undefined);
    s.site.history.undo();
    assert.ok(mine.buildings.includes(pen) && inPen.roam.pen === pen.id);
  },
  async 'the bin: in build mode a tap on it takes what he holds off the board, one thing or several, and undo brings it back'() {
    const { s, scene, save, put, frames, finger } = await ready(), mine = save.sites[STATION_ID];
    const barn = mine.buildings.find(b => b.kind === 'barn'), nodeOf = b => s.site.placed.nodes().find(n => n.entry === b);
    Object.defineProperty(scene, 'transformNodes', { get: () => scene.nodes, configurable: true });
    put(-3, 15, 'upper');
    s.site.zoomMode = 0;
    frames(120);
    assert.ok(s.walker.lofty, 'up in build mode');
    assert.ok(!s.bin.node.isEnabled() && !s.bin.empty());
    assert.ok(s.site.squad.take(nodeOf(barn)));
    frames(5);
    assert.ok(s.bin.node.isEnabled());
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.bin), pickedPoint: {} };
    assert.ok(finger('tap'));
    frames(5);
    assert.ok(!mine.buildings.includes(barn) && !s.site.force.active && !s.bin.node.isEnabled());
    s.site.history.undo();
    assert.ok(mine.buildings.includes(barn));
    const logs = mine.floor.loose.length;
    const [a, b] = s.site.cargo.nodes().filter(n => n.kind === 'crate');
    s.site.tray.toggle(a);
    s.site.tray.toggle(b);
    frames(2);
    assert.ok(s.bin.empty());
    assert.equal(mine.floor.loose.length, logs - 2);
    s.site.history.undo();
    assert.equal(mine.floor.loose.length, logs);
  },
  async 'the wall between two boards works beside a blank spot: shut it stops him, open he walks over, and nothing can be put there'() {
    const { s, put, walk, to } = await ready(), n = s.boards.spotAt(to(12, -16).x, to(12, -16).z);
    s.sets.toggle(n);
    assert.ok(!s.sets.here(n));
    put(-3, -16.5, 'upper');
    assert.ok(walk(8, -16.5).x < 3.2, 'shut');
    s.lines.toggle('right');
    near(walk(8, -16.5), 8, -16.5, BOARD);
    assert.equal(s.stock.lands('log', to(10, -16)), null);
  },
  async 'the pause button beside a side\'s line stops all that lives on its two boards, and lets it go on just where it was; the other side goes on'() {
    const { s, save, to, frames, scene, finger, place } = await ready(), mine = save.sites[STATION_ID], hen = (x, y, name = 'chicken') =>
      s.stock.put(name, s.stock.lands(name, to(x, y))), pen = mine.buildings.find(b => b.kind === 'pen');
    const penned = s.stock.put('chicken', s.stock.lands('chicken', pen)), chick = s.stock.put('chick', s.stock.lands('chick', { x: pen.x + 60, z: pen.z }));
    const loose = hen(12, 16), other = hen(12, -16), crops = [[15, 16], [15, -16]].map(([x, y]) => hen(x, y, 'chicken-hay'));
    for (const crop of crops) crop.wet = true;
    pen.eggs = [20000];
    frames(300);
    const press = side => {
      scene.pickResult = { hit: true, pickedMesh: s.pause.nodes.find(n => n.side === side), pickedPoint: {} };
      finger('tap');
    };
    const spot = c => { const { x, z } = s.site.followers.node(c.id).position; return [x, z]; };
    const now = () => JSON.stringify([[penned, chick, loose].map(c => [spot(c), c.hunger, c.thirst, c.age, c.eggy]), crops[0].ms, pen.eggs]);
    press('left');
    assert.ok(s.pause.sideFrozen('left') && !s.pause.sideFrozen('right'));
    const was = now(), there = spot(other), ms = crops[1].ms;
    frames(2500);
    assert.equal(now(), was, 'just as it was');
    assert.ok(crops[1].ms > ms && String(spot(other)) !== String(there), 'the other side goes on');
    const again = JSON.parse(JSON.stringify(save));
    press('left');
    frames(1500);
    assert.ok(crops[0].ms > JSON.parse(was)[1] && penned.hunger > 0 && pen.eggs[0] !== 20000 && now() !== was);
    place.exit();
    const next = (await ready(again)).s;
    assert.ok(next.pause.sideFrozen('left'), 'still stopped next time');
  },
  async 'he builds on a stopped board as on any, and what he puts there waits; then the shut line keeps the two boards apart'() {
    const { s, save, to, frames, drag } = await ready(), mine = save.sites[STATION_ID];
    s.pause.toggle('right');
    s.favorites.put(0, 'chicken');
    s.favorites.put(1, 'barn');
    const left = [0, 1, 2].map(n => { assert.ok(drag(0, to(-4 - n * 2, -8)).land.ok); return save.chickens.at(-1); });
    const right = [0, 1, 2].map(n => { assert.ok(drag(0, to(10 + n * 2, -8)).land.ok); return save.chickens.at(-1); });
    assert.ok(drag(1, to(14, -20)).land.ok);
    assert.ok(s.turf.paint(to(18, -14), 'green'));
    const spot = c => s.site.followers.node(c.id).position, was = [...left, ...right].map(c => [spot(c).x, spot(c).z]);
    frames(1500);
    assert.deepEqual([...left, ...right].map(c => [spot(c).x, spot(c).z]), was);
    s.site.history.undo();
    assert.equal(mine.buildings.filter(b => b.kind === 'barn').length, 1, 'undo works there');
    s.pause.toggle('right');
    frames(6000);
    const on = c => s.boards.spotAt(spot(c).x, spot(c).z), [a, b] = [on(left[0]), on(right[0])];
    assert.ok([...left, ...right].some((c, n) => spot(c).x !== was[n][0]), 'they go on');
    assert.ok(a !== b && left.every(c => on(c) === a) && right.every(c => on(c) === b), 'each on its own side of the line');
  },
  async 'with the line shut what is on one board knows nothing of the one beside it, and with it open the two are one; shut again, nobody goes on across'() {
    const { s, save, to, frames, put, scene, finger } = await ready(), a = to(14, -12), b = to(-6, -12);
    const lead = s.stock.put('chicken', s.stock.lands('chicken', a)), near = s.stock.put('chicken', s.stock.lands('chicken', { x: a.x + 30, z: a.z }));
    const young = s.stock.put('chicken', s.stock.lands('chicken', to(0.5, -12)));
    lead.xp = 1000;
    const node = c => s.site.followers.node(c.id).position, spot = c => s.boards.spotAt(node(c).x, node(c).z), home = spot(lead);
    assert.ok(!s.site.sees(a, b) && !s.site.stays(a, b) && s.site.sees(a, node(near)));
    put(-6, -12, 'upper');
    const from = { ...b }, stroll = n => { for (let i = 0; i < n; i++) { s.player.position.x = from.x + 60 * Math.sin(i / 20); frames(1); } };
    stroll(900);
    assert.ok(spot(lead) === home && !young.roam.leader, 'it does not come after him, nor find the one next door');
    const gate = () => { scene.pickResult = { hit: true, pickedMesh: s.lines.nodes.find(n => n.side === 'right'), pickedPoint: {} }; finger('tap'); };
    gate();
    assert.ok(s.site.sees(a, b) && s.site.stays(a, b));
    stroll(40);
    const was = Math.hypot(node(lead).x - b.x, node(lead).z - b.z);
    stroll(80);
    assert.ok(Math.hypot(node(lead).x - b.x, node(lead).z - b.z) < was - 20, 'open, it comes');
    Object.assign(node(near), { x: a.x, z: a.z }); // (it may have strolled over already)
    s.site.followers.sendTo(near.id, b);
    gate();
    assert.ok(!s.site.followers.sent(near.id), 'shut again, it stops');
    const back = spot(lead);
    stroll(900);
    assert.equal(spot(lead), back);
    assert.ok(save.chickens.includes(lead));
  },
  async 'a farmer works only with what is on its side of the line: no hay, barn or school next door'() {
    const { s, save, to, frames } = await ready(), mine = save.sites[STATION_ID], put = (n, x, y) => s.stock.put(n, s.stock.lands(n, to(x, y)));
    const pen = put('pen', -8, -16), farmer = put('chicken', -8, -14), chick = put('chick', -7, -14), hay = put('chicken-hay', 14, -12);
    put('school', 16, -20);
    Object.assign(farmer, { farmer: true, schooled: true });
    Object.assign(hay, { wet: true, ms: 1e9 });
    Object.assign(pen, { food: 0, water: 0 });
    frames(4000);
    assert.ok(farmer.roam.pen === pen.id && Object.values(mine.crops).includes(hay) && !chick.roam.inside && !chick.schooled);
  },
  async 'a board that is opened goes on by itself, and no time passes for one that is put away'() {
    const { s, to, frames } = await ready(), crop = s.stock.put('chicken-hay', s.stock.lands('chicken-hay', to(15, 16)));
    const n = s.boards.spotAt(to(15, 16).x, to(15, 16).z), ms = () => Object.values(s.sets.things(s.sets.on(n) ?? s.site.station.sets.last[n]).crops)[0].ms;
    crop.wet = true;
    frames(100);
    s.pause.toggle('left');
    s.sets.keepSetup(0);
    const was = ms();
    s.sets.toggle(n);
    frames(500);
    assert.equal(ms(), was);
    s.sets.toggle(n);
    assert.ok(!s.pause.frozen(n) && !s.pause.sideFrozen('left'), 'opened: on it goes, the one beside it still stopped');
    frames(100);
    assert.ok(ms() > was);
    s.pause.toggle('left');
    s.sets.toggle(n);
    s.sets.bringSetup(0);
    assert.ok(!s.pause.frozen(n), 'by a setup too');
    s.boards.list.forEach((b, spot) => { if (b.side === 'left' && s.sets.here(spot)) s.sets.toggle(spot); });
    assert.equal(s.pause.toggle('left'), false, 'no board out there: nothing to stop');
  },
  async 'leaving while it loads, or a file that cannot load, breaks nothing'() {
    for (const load of [fromDisk, async () => { throw Error('gone'); }]) {
      const place = makeStation(load), scene = new BABYLON.Scene({});
      place.enter({ scene, ui: document.createElement('div'), game: { save: newSave(), lists, keep() {} }, args: {}, cleanup() {} });
      const { loading } = place.parts;
      place.update(16);
      if (load === fromDisk) place.exit();
      await loading;
      place.update(16);
    }
  },
};
let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
