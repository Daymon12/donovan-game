// Tests the orbit view (src/modes/orbit/index.js, src/modes/orbit/projector.js, src/modes/orbit/sky.js,
// src/modes/orbit/view.js, src/modes/orbit/land.js, src/modes/orbit/grid.js,
// src/modes/orbit/aboard.js, src/modes/orbit/squares.js, src/modes/orbit/flight.js, src/modes/orbit/hologram.js,
// src/modes/orbit/shuttle.js, src/modes/orbit/door.js, src/kit/controls/place-card.js and
// src/modes/orbit/tuning.js): the planet turns under the ship, the
// projector opens by itself and shuts with a tap, the engines glow, and looking round stays where there is planet to see. The ship is a
// landing site (kit/site/site.js, S592): he walks with the site's walker, stick and camera, in its units; what is in metres is K times them.
import { readFileSync } from 'node:fs';
import { assert, lists, newSave, brandNewSave, upgrade, everyKind } from './helpers/site-world.mjs';
import { makeOrbit } from '../src/modes/orbit/index.js';
import { BIG, TUNING } from '../src/modes/orbit/tuning.js';
import { K } from '../src/modes/orbit/aboard.js';
import { SIZE } from '../src/kit/jeep.js';

// (the ship is drawn BIG times its file's size, S540: places here are written as in the file)
const m = v => v * BIG;
const small = q => ({ x: q.x / BIG, y: q.y / BIG, z: q.z / BIG });
const big = q => ({ x: q.x * BIG, y: q.y * BIG, z: q.z * BIG });
// (a spot in metres as the scene has it, in the site's units, for what a finger lands on)
const spot = (s, { x, y = s.farm.position.y, z }) => { const w = s.toWorld({ x, y, z }); return new BABYLON.Vector3(w.x, w.y, w.z); };
// (the stick's view: looking along the ground this way)
const looking = (camera, x, z) => { camera.getTarget = () => ({ x: 0, z: 0 }); camera.position = { x: -x, z: -z }; };

const fromDisk = async url => {
  const b = readFileSync(new URL(`../${url}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
// The vehicles in their places and an empty capsule on the pod, so the board opens with nothing on it (the garage: mode-orbit-pod.tests.mjs).
const podded = () => {
  const save = newSave(), [station] = save.stations;
  delete station.tractor;
  station.pod = { item: 'capsule', count: 1, single: true, holds: { kind: 'board', vehicles: {}, loose: [], hens: [] } };
  return save;
};
async function enter(load = fromDisk, { args = {}, travel, visit } = {}) {
  const scene = new BABYLON.Scene({}), place = makeOrbit(load);
  place.enter({ scene, ui: document.createElement('div'), W: 1200, H: 834, game: { save: podded(), lists, travel, visit, keep() {} }, args, cleanup() {} });
  const s = place.parts, frames = n => { for (let i = 0; i < n; i++) place.update(16); };
  const loaded = await s.loading;
  return { scene, place, s, frames, loaded };
}
const ready = async (how = {}) => {
  const w = await enter(fromDisk, how);
  assert.equal(w.loaded, true, w.s.error);
  w.frames(40);
  assert.ok(w.s.ready);
  return w;
};

const cases = {
  async 'the door on the right lower room\'s wall: a tap and he walks over, it opens and he goes to chicken planet (S617)'() {
    const went = [], { s, scene, frames } = await ready({ travel: { down: id => went.push(id) } });
    const { node, spot: before } = s.doors.find(d => d.node.level === 'farm');
    const at = s.toMetres(node.position), deck = s.site.heightAt(before.x, before.z);
    assert.ok(node.isEnabled() && at.x > 13.5 && at.x < 14.71, `on the end wall (${at.x.toFixed(2)})`);
    assert.ok(Math.abs(node.position.y - deck) < 3, 'its foot on the floor');
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.parent === node), pickedPoint: node.position };
    s.site.actions.handle({ type: 'tap', x: 5, y: 5 });
    frames(10);
    assert.deepEqual(went, [], 'he walks there first');
    for (let i = 0; i < 4000 && !went.length; i++) frames(1);
    assert.deepEqual(went, ['farm']);
    assert.ok(Math.hypot(s.site.player.position.x - before.x, s.site.player.position.z - before.z) < 40, 'he stands before it');
  },
  async 'the update door at the back of the left room: a tap, he walks over, it opens, and only that one is visited (S326)'() {
    const went = [], { s, scene, frames } = await ready({ visit: level => went.push(level), travel: { down: id => went.push(id) } });
    assert.deepEqual(s.doors.map(d => d.node.level).sort(), ['farm', 'update'], 'only farm and update doors (controls moved to pause menu)');
    for (const level of ['update']) {
      const { node, spot: before } = s.doors.find(d => d.node.level === level), at = s.toMetres(node.position);
      assert.ok(node.isEnabled() && at.z > 4.5 && at.x > -12 && at.x < 5, `${level}: at the back (${at.x.toFixed(2)}, ${at.z.toFixed(2)})`);
      assert.equal(node.rotation.y, 0, 'facing the camera, which looks from the front');
      assert.ok(Math.abs(node.position.y - s.site.heightAt(before.x, before.z)) < 3, 'its foot on the floor');
      scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.parent === node), pickedPoint: node.position };
      went.length = 0;
      s.site.actions.handle({ type: 'tap', x: 5, y: 5 });
      frames(3);
      assert.deepEqual(went, [], 'he walks there first');
      for (let i = 0; i < 4000 && !went.length; i++) frames(1);
      assert.deepEqual(went, [level]);
      assert.ok(Math.hypot(s.site.player.position.x - before.x, s.site.player.position.z - before.z) < 40, 'he stands before it');
      frames(60);
      assert.deepEqual(went, [level], 'once, and it is shut again');
      assert.equal(node.leaf.rotation.y, 0);
    }
  },
  async 'a tap on the bed on the bridge: he goes up to it and has his next look on (S55, S617)'() {
    const { s, frames } = await ready(), { save } = s.site, was = save.skin, { bed } = TUNING;
    const middle = ([a, b]) => (a + b) / 2;
    s.tapAt({ x: middle(bed.x), y: middle(bed.y), z: middle(bed.z) });
    frames(5);
    assert.equal(save.skin, was, 'not from where he stands');
    for (let i = 0; i < 6000 && save.skin === was; i++) frames(1);
    assert.notEqual(save.skin, was);
    const p = s.aboard.place();
    assert.ok(p.y > 3.5 && Math.hypot(p.x - bed.stand.x, p.z - bed.stand.z) < 1.2, `up on the bridge, by the bed (${[p.x, p.y, p.z].map(v => v.toFixed(1))})`);
    assert.equal(s.site.player.jacket.diffuseColor.hex?.toLowerCase(), lists.get('skins', save.skin).jacket);
  },
  async 'the ship and planet show once every part is in, and the planet goes round under the ship, its clouds faster'() {
    const { s, frames, scene, loaded } = await enter();
    assert.equal(loaded, true, s.error);
    frames(1);
    assert.equal(s.ship.isEnabled(), false, 'not half built');
    assert.equal(s.board.isEnabled(), false, 'nothing on the board shows while loading');
    frames(40);
    assert.ok(s.ready);
    assert.ok(s.ship.isEnabled() && s.board.isEnabled() && s.planet.land.isEnabled() && s.planet.clouds.isEnabled());
    frames(100);
    const { flight } = s, lap = Math.PI * 2 * 1600 / TUNING.lap;
    const gone = n => { const from = flight.flown; frames(n); return flight.flown - from; };
    const slow = gone(100);
    assert.ok(slow > 0 && slow < lap / 20, 'adrift it only just moves (S534)');
    flight.steer({ x: 1, z: 0 }, 1);
    frames(2000);
    assert.ok(Math.abs(gone(100) - lap) < lap * 0.01, 'at full power, a lap as fast as it ever goes');
    assert.ok(s.planet.land.rotationQuaternion && s.planet.clouds.rotationQuaternion, 'the planet and its clouds turn');
    assert.deepEqual(Object.keys(s.sites), ['Farmstead', 'Pine Ridge', 'Coastal Relay']);
    scene.dispose();
  },
  async 'the ship is a landing site: the site\'s player, walker and camera on its decks, with no small ship or dock of the site\'s own (S592)'() {
    const { s, frames, scene } = await ready();
    frames(20);
    const site = s.site, p = site.player.position;
    assert.ok(site && site.walker && site.stick && site.force, 'the site\'s walker, thumbstick and the Force');
    assert.equal(site.walker.node, s.aboard.player);
    assert.equal(scene.activeCamera, s.follow.camera, 'on foot, the site\'s camera');
    assert.equal(site.ship.isEnabled(), false, 'no ship of the site\'s own');
    assert.ok(site.ladders.length === 1 && site.ladders[0].height > 200, 'the ship\'s ladder up to the top deck');
    const first = small(s.aboard.place());
    assert.ok(Math.abs(first.y - -1) < 0.02 && Math.abs(site.blockers.floorAt(p.x, p.z, p.y) - p.y) < 1e-6, `on the deck's floor (${first.y})`);
    assert.ok(site.blockers.floorAt(p.x, p.z - 2000, p.y) < -400, 'and nothing past the ship but space');
    scene.dispose();
  },
  async 'the Force on board: a crate lifted off its slot floats over the deck, and is set down standing on the deck, not sunk in it (S591)'() {
    const { s, frames, scene } = await ready(), site = s.site, save = site.save;
    site.dropOnRelease = true; // (let go to set down, as the station's tests do)
    const within = (mesh, node) => { for (let n = mesh; n; n = n.parent) if (n === node) return true; return false; };
    const node = scene.nodes.find(n => n.kind === 'slot' && save.ship.slots[n.slot] && !save.ship.slots[n.slot].who);
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => within(m, node)), pickedPoint: node.position };
    s.gesture({ type: 'hold', x: 5, y: 5 });
    frames(30);
    assert.ok(site.force.active && save.hands, 'the Force holds it');
    const to = s.toWorld({ x: 8, y: -2.5, z: 1 }), ship = scene.meshes.find(m => m.name === 'ship'), floor = site.blockers.floorAt(to.x, to.z, 100);
    for (const [x, z] of [[to.x + 40, to.z + 30], [to.x, to.z]]) { // (dragged over the right room's floor)
      scene.pickResult = { hit: true, pickedMesh: ship, pickedPoint: new BABYLON.Vector3(x, floor, z) };
      s.gesture({ type: 'holdMove', x: 5, y: 5 });
      frames(120);
    }
    assert.ok(floor > 5, 'the room\'s floor is above the site\'s 0');
    assert.ok(site.player.forceTarget.position.y > floor + 20, 'it floats over the deck');
    s.gesture({ type: 'holdEnd', x: 5, y: 5 });
    frames(60);
    assert.equal(save.hands, null, 'put down');
    const crate = scene.nodes.find(n => n.kind === 'crate' && Math.hypot(n.position.x - to.x, n.position.z - to.z) < 40);
    assert.ok(crate && Math.abs(crate.position.y - floor) < 1, `standing on the deck (${crate?.position.y}, ${floor})`);
    frames(60);
    assert.ok(Math.abs(crate.position.y - floor) < 1, 'and stays there');
    scene.dispose();
  },
  async 'on board the main button is his tool: the scanner, or his blaster that fires; sat in the chair there is no jetpack button (S468, S710)'() {
    const { s, frames, scene } = await ready(), site = s.site;
    frames(5);
    assert.ok(site.scannerStick.ready(), 'probe at first: the scanner');
    site.hands.pick('main', 'blaster');
    assert.equal(site.scannerStick.ready(), false);
    assert.ok(site.hands.gunStick.ready(), 'the blaster');
    const p = site.player.position;
    for (let i = 0; i < 30; i++) { site.hands.gun.hold({ x: p.x + 200, z: p.z }); frames(1); }
    assert.ok(scene.meshes.some(m => m.name.includes('round') || m.name.includes('bullet') || m.name.includes('shot')), 'it fires');
    site.hands.gun.release();
    site.hands.pick('main', 'scanner');
    assert.equal(site.hands.jet.shown(), true, 'on foot, the jet pad');
    const c = s.decks.chair;
    s.tapAt({ x: (c.x0 + c.x1) / 2, y: c.y1 - 0.05, z: (c.z0 + c.z1) / 2 });
    frames(1500);
    assert.ok(s.aboard.seated);
    assert.equal(site.hands.jet.shown(), false, 'in the chair, none');
    site.hands.jet.down();
    frames(30);
    assert.equal(site.walker.jetting, false, 'and nothing lights');
    scene.dispose();
  },
  async 'the projector: the nubs come out, then the blue grid spreads sideways and away from the ship; shut, it all goes away (S524)'() {
    const { s, frames, scene } = await ready(), { nubs, floor } = s.projector.parts, P = TUNING.projector, edge = s.projector.edge();
    assert.ok(nubs.every(n => n.position.z > 1.5), 'in, under the rooms');
    assert.equal(floor.isEnabled(), false, 'and no grid');
    const all = Math.ceil((P.first + P.ms) / 16) + 2;
    let early = false, line = false;
    for (let i = 0; i < all; i++) {
      frames(1);
      early ||= floor.isEnabled() && Math.abs(nubs[0].position.z) > 0.01;
      line ||= floor.scaling.x > 0.5 && floor.scaling.z < 0.2;
      // (its back edge stays at the nubs' tips while it grows)
      assert.ok(Math.abs(floor.position.z + edge[2] * floor.scaling.z - edge[2]) < 1e-6);
    }
    assert.ok(!early && line, 'the nubs first, then a line, then the grid');
    assert.ok(nubs.every(n => Math.abs(n.position.z) < 1e-6) && floor.scaling.x === 1 && floor.scaling.z === 1);
    s.projector.shut();
    frames(Math.ceil((P.ms + P.rise) / 16) + 2);
    assert.ok(nubs.every(n => n.position.z > 1.5) && !floor.isEnabled(), 'all away again');
    scene.dispose();
  },
  async 'the farm yard stands on the open floor: it grows up out of it, goes down before the floor does, and fits on it (S523)'() {
    const { s, frames, scene } = await ready(), { floor } = s.projector.parts, P = TUNING.projector, { farm } = s;
    s.showLand(true);
    assert.equal(farm.isEnabled(), false, 'not before the floor');
    let early = false;
    const all = Math.ceil((P.first + P.ms + P.rise) / 16) + 2;
    for (let i = 0; i < all; i++) { frames(1); early ||= farm.isEnabled() && floor.scaling.z < 1; }
    assert.ok(!early && farm.isEnabled() && farm.scaling.y === 1);
    s.projector.shut();
    early = false;
    for (let i = 0; i < all; i++) { frames(1); early ||= farm.isEnabled() && floor.scaling.z < 1; }
    assert.ok(!early && !farm.isEnabled() && !floor.isEnabled());
    s.projector.show(null);
    s.projector.open();
    frames(all);
    assert.ok(!farm.isEnabled() && floor.isEnabled(), 'nothing shown: the blue floor alone');
    scene.dispose();
  },
  async 'the engines glow and never go dark (S520)'() {
    const { s, frames, scene } = await ready(), seen = [];
    for (let i = 0; i < 300; i++) { frames(1); seen.push(s.painter.paint('add').emissiveColor.r); }
    assert.ok(Math.min(...seen) > 0.6 && Math.max(...seen) <= 1.0001);
    assert.ok(Math.max(...seen) - Math.min(...seen) > 0.1, 'it breathes');
    scene.dispose();
  },
  async 'a drag never turns the view, as in the station; a pinch moves it, never past where the planet is'() {
    const { s, frames, scene } = await ready(), { camera } = s.follow, V = TUNING.view;
    frames(50);
    const alpha = camera.alpha, beta = camera.beta;
    s.gesture({ type: 'dragStart', x: 0, y: 0 });
    s.gesture({ type: 'drag', x: 200, y: 300 });
    s.gesture({ type: 'dragEnd', x: 200, y: 300 });
    frames(200);
    assert.ok(Math.abs(camera.alpha - alpha) < 1e-6 && Math.abs(camera.beta - beta) < 1e-6);
    s.gesture({ type: 'pinch', scale: 0.01 });
    frames(300);
    assert.ok(camera.radius <= V.far / K + 1e-6 && camera.radius > V.far / K - 1, 'the site\'s camera, as far as it goes');
    assert.equal(scene.activeCamera, camera);
    const high = 518 - 450 + V.far, seen = Math.acos(450 / (450 + high)) * 180 / Math.PI;
    assert.ok(seen < 42, `the belt in the file reaches past the edge (${seen.toFixed(1)} degrees)`);
    scene.dispose();
  },
  async 'the left thumbstick walks him across the floor (S543)'() {
    const { s, frames, scene } = await ready(), { aboard } = s, at = () => small(aboard.place()), start = at();
    frames(5);
    s.site.stick.down(0, 0);
    s.site.stick.move(-40, 0);
    frames(60);
    s.site.stick.up();
    assert.ok(Math.hypot(at().x - start.x, at().z - start.z) > 0.2, JSON.stringify(at()));
    scene.dispose();
  },
  async 'on foot the site\'s camera follows him, from where the orbit always looked, and pulled back it sees the whole ship (S534, S592)'() {
    const { s, frames, scene } = await ready(), { camera } = s.follow, V = TUNING.view, p = s.aboard.player.position;
    frames(600);
    assert.ok(Math.hypot(camera.target.x - p.x, camera.target.z - p.z) < 1, 'on him');
    assert.ok(Math.abs(camera.alpha - V.alpha) < 1e-6 && Math.abs(camera.radius - V.distance / K) < 1, 'from where it always looked');
    s.gesture({ type: 'pinch', scale: 0.01 });
    frames(600);
    assert.ok(camera.radius * K >= V.far - 1, 'all the way out to max build view');
    scene.dispose();
  },
  async 'the land is always one to one with him: a pinch on it moves the view instead, and a drag slides it, never past its own edges (S590)'() {
    const { s, frames, scene } = await ready(), { land } = s, view = s.follow, P = TUNING.projector;
    s.showLand(true);
    frames(Math.ceil((P.first + P.ms + P.rise) / 16) + 2);
    const touch = scene.meshes.find(m => m.name === 'land-touch'), far = view.camera.radius, [w, d] = land.half, { cell } = s.grid;
    const halfWide = s.grid.size.across * cell / 2, deep = s.grid.size.deep * cell;
    const at = (x, z) => { scene.pickResult = { hit: true, pickedMesh: touch,
      pickedPoint: spot(s, { x: s.farm.position.x + x, z: s.farm.position.z + z }) }; };
    assert.ok(Math.abs(land.node.scaling.x - land.life) < 1e-6 && land.life > 2 && land.life < 2.5, 'at life size from the start');
    at(3, -5);
    s.gesture({ type: 'pinch', scale: 0.5, x: 5, y: 5 });
    frames(200);
    assert.ok(Math.abs(land.node.scaling.x - land.life) < 1e-6, 'a pinch does not scale it');
    assert.ok(view.camera.radius > far + 1, 'the view goes farther instead');
    at(0, -4);
    s.gesture({ type: 'dragStart', x: 0, y: 0 });
    at(500, -500);
    s.gesture({ type: 'drag', x: 9, y: 9 });
    s.gesture({ type: 'dragEnd', x: 9, y: 9 });
    frames(400);
    assert.ok(Math.abs(land.node.position.x - (w * land.life - halfWide)) < 1e-2 && Math.abs(land.node.position.z) < 1e-2, 'only to its own edge');
    at(0, -4);
    s.gesture({ type: 'dragStart', x: 0, y: 0 });
    at(0, 500);
    s.gesture({ type: 'drag', x: 9, y: 9 });
    s.gesture({ type: 'dragEnd', x: 9, y: 9 });
    frames(400);
    assert.ok(Math.abs(land.node.position.z - (d * 2 * land.life - deep)) < 1e-2, 'and to its front edge');
    scene.dispose();
  },
  async 'the cut sides of the land are closed with earth wherever it is slid, up to the ground there (S527)'() {
    const { s, frames, scene } = await ready(), { land } = s, P = TUNING.projector, w = s.grid.size.across * s.grid.cell / 2,
      d = s.grid.size.deep * s.grid.cell;
    s.showLand(true);
    frames(Math.ceil((P.first + P.ms + P.rise) / 16) + 2);
    for (const [x, z] of [[0, 0], [-3, 4]]) {
      land.slide(x, z);
      frames(5);
      const { positions } = land.sides.vertexData;
      assert.ok(positions.length > 300);
      for (let i = 0; i < positions.length; i += 3) {
        const [x, y, z] = positions.slice(i, i + 3);
        assert.ok(Math.abs(Math.abs(x) - w) < 1e-6 || Math.abs(z) < 1e-6 || Math.abs(z + d) < 1e-6, 'on the edge of the square');
        assert.ok(y >= 0 && y < 1.2, `${y}`);
      }
    }
    scene.dispose();
  },
  async 'the hand on the corner drags the square bigger and smaller, a whole square at a time, and the land fills it (S528)'() {
    const { s, frames, scene } = await ready(), { grid, land } = s, P = TUNING.projector, { cell } = grid;
    frames(Math.ceil((P.first + P.ms + P.rise) / 16) + 2);
    assert.deepEqual({ ...grid.size }, { across: 14, deep: 8 });
    const corner = () => ({ x: grid.hand.position.x, z: grid.hand.position.z }), first = corner(), alpha = s.follow.camera.alpha;
    const on = (name, { x, z }) => { scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.name === name),
      pickedPoint: spot(s, { x, z }) }; };
    const drag = (dx, dz) => {
      const from = corner();
      on('grid-hand-touch', from);
      s.gesture({ type: 'dragStart', x: 0, y: 0 });
      on('orbit-table', { x: from.x + dx, z: from.z + dz });
      s.gesture({ type: 'drag', x: 9, y: 9 });
      s.gesture({ type: 'dragEnd', x: 9, y: 9 });
      frames(60);
    };
    drag(-2 * cell, -cell);
    assert.deepEqual({ ...grid.size }, { across: 18, deep: 9 }, 'two more on each side, one deeper');
    assert.ok(Math.abs(corner().x - (first.x - 2 * cell)) < 1e-6 && Math.abs(corner().z - (first.z - cell)) < 1e-6, 'the hand under the finger');
    const touch = scene.meshes.find(m => m.name === 'land-touch');
    assert.ok(Math.abs(touch.scaling.x - 18 * cell) < 1e-6 && Math.abs(touch.scaling.z - 9 * cell) < 1e-6, 'the land shows in all of it');
    drag(-99, -99);
    assert.deepEqual({ ...grid.size }, { across: 20, deep: 12 }, 'as far as there is land');
    assert.ok(land.half[0] * 2 > 19.9 * cell && land.half[1] * 2 > 11.9 * cell);
    frames(300);
    assert.ok(s.follow.camera.radius * K >= TUNING.view.far - 1, 'the view steps back, to keep the hand in sight');
    drag(99, 99);
    assert.deepEqual({ ...grid.size }, { across: TUNING.grid.least[0], deep: TUNING.grid.least[1] }, 'never too small to hold');
    assert.ok(Math.abs(s.follow.camera.alpha - TUNING.view.alpha) < 0.05, 'the build view looks the same way as the explore view');
    scene.dispose();
  },
  async 'he stands in the left room, walks about it, and the walls, the screen and the far side of them stop him (S534)'() {
    const { s, frames, scene } = await ready(), { aboard } = s, at = () => small(aboard.place());
    frames(5);
    const first = at();
    assert.ok(Math.abs(first.y - -1) < 0.02, `on the floor (${first.y})`);
    assert.ok(Math.abs(K * 60.8 - TUNING.aboard.tall) < 1e-6 && Math.abs(s.metres.scaling.y * K - 1) < 1e-9, 'his own size, the ship at his');
    assert.equal(aboard.player, s.site.player, 'the site\'s player');
    aboard.walkTo(big({ x: -2.9, y: -1, z: -1.9 }));
    frames(200);
    assert.ok(Math.hypot(at().x + 2.9, at().z + 1.9) < 0.1, 'he went there');
    aboard.walkTo(big({ x: -2.9, y: -1, z: 1 }));
    for (let i = 0; i < 300; i++) {
      frames(1);
      assert.ok(!(at().x > -4.4 && at().x < -2.6 && Math.abs(at().z + 1.2) < 0.15), 'round the screen, not through it');
    }
    assert.ok(Math.hypot(at().x + 2.9, at().z - 1) < 0.15, 'and behind it');
    aboard.walkTo(big({ x: 5, y: -1.1, z: 1 }));
    frames(600);
    assert.ok(Math.hypot(at().x - 5, at().z - 1) < 0.2, `through the gap in the wall to the other room ${JSON.stringify(at())}`);
    aboard.walkTo(big({ x: -9, y: -1, z: 0.5 }));
    frames(900);
    assert.ok(at().x > -7.1 && at().x < -5 && at().y > -1.2, 'and no farther than the back wall');
    scene.dispose();
  },
  async 'a tap on the bridge takes him up the ladder and there, and one below brings him down again (S534)'() {
    const { s, frames, scene } = await ready(), { aboard } = s, at = () => small(aboard.place());
    aboard.walker.node.position.x = 4 / K;
    frames(5);
    aboard.walkTo(big({ x: 4.2, y: 1.9, z: -1 }));
    frames(900);
    assert.ok(Math.abs(at().y - 1.9) < 0.02 && Math.hypot(at().x - 4.2, at().z + 1) < 0.2, JSON.stringify(at()));
    aboard.walkTo(big({ x: 2.5, y: -1.1, z: 1 }));
    frames(900);
    assert.ok(at().y < -0.9 && Math.hypot(at().x - 2.5, at().z - 1) < 0.2, JSON.stringify(at()));
    scene.dispose();
  },
  async 'he goes through the door between the bridge and the bunk room (S538)'() {
    const { s, frames, scene } = await ready(), { aboard } = s, at = () => small(aboard.place()), k = K, p = aboard.player.position;
    p.x = m(4) / k; p.z = m(0.3) / k; p.y += m(1.95 - at().y) / k;
    frames(20);
    aboard.walkTo(big({ x: 1.5, y: 1.9, z: 0.3 }));
    frames(500);
    assert.ok(Math.hypot(at().x - 1.5, at().z - 0.3) < 0.2, JSON.stringify(at()));
    scene.dispose();
  },
  async 'the thumbstick walks him, and into the ladder it takes him up (S534)'() {
    const { s, frames, scene } = await ready(), { aboard } = s, at = () => small(aboard.place()), k = K;
    aboard.player.position.x = m(2.942) / k;
    aboard.player.position.z = m(-2.45) / k;
    looking(s.follow.camera, 0, 1); // (seen from the front: up on the screen is into the ship)
    s.site.stick.down(0, 0);
    s.site.stick.move(0, -30);
    frames(150);
    s.site.stick.up();
    frames(60);
    assert.ok(at().y > 1.7, JSON.stringify(at()));
    aboard.player.position.x = m(2.942) / k;
    aboard.player.position.z = m(-1.5) / k;
    s.site.stick.down(0, 0);
    s.site.stick.move(0, 30);
    for (let i = 0; i < 200 && (i < 20 || aboard.walker.climbing); i++) frames(1);
    s.site.stick.up();
    assert.ok(at().y < -1 && at().y > -1.3, `and pulled back, down ${JSON.stringify(at())}`);
    scene.dispose();
  },
  async 'he jets from the lower front up onto the top deck, and the steps take him up to the helipad (S534)'() {
    const { s, frames, scene } = await ready(), { aboard } = s, at = () => small(aboard.place()), k = K, p = aboard.player.position;
    frames(5);
    aboard.walker.jetpack(true);
    frames(60);
    assert.ok(at().y + TUNING.aboard.tall / BIG < 1.62, 'the deck over him stops him');
    aboard.walker.jetpack(false);
    frames(120);
    p.x = m(-0.4) / k; p.z = m(0) / k; p.y += m(1.95 - at().y) / k;
    frames(20);
    const bridge = at().y;
    assert.ok(bridge > 1.75 && bridge < 1.95, `${bridge}`);
    aboard.walkTo(big({ x: -3, y: 2.4, z: 0 }));
    frames(300);
    assert.ok(Math.abs(at().y - 2.39) < 0.03 && at().x < -2.5, JSON.stringify(at()));
    scene.dispose();
  },
  async 'the grid reaches back to the ship between the nubs: he walks straight out onto it, and never falls through (S537)'() {
    const { s, frames, scene } = await ready(), { aboard } = s, at = () => small(aboard.place()), P = TUNING.projector, k = K;
    frames(Math.ceil((P.first + P.ms) / 16) + 5);
    aboard.player.position.x = m(2) / k;
    aboard.player.position.z = m(-2.4) / k;
    frames(5);
    aboard.walker.goTo({ x: m(2) / k, z: m(-5) / k });
    let least = 0;
    for (let i = 0; i < 200; i++) { frames(1); least = Math.min(least, at().y); }
    assert.ok(least > -1.2 && Math.abs(at().z + 5) < 0.1, `straight out, never down (${least}, ${JSON.stringify(at())})`);
    assert.ok(scene.meshes.find(m => m.name === 'floor').vertexData.positions.some((q, i) => i % 3 === 2 && q > m(-2.7)), 'drawn to the ship');
    scene.dispose();
  },
  async 'with the projector open he crosses a nub onto the blue grid; its edges hold him; shut, he falls and is back where he began (S514, S534)'() {
    const { s, frames, scene } = await ready(), { aboard } = s, at = () => small(aboard.place()), P = TUNING.projector;
    frames(Math.ceil((P.first + P.ms) / 16) + 5);
    const first = at();
    aboard.walkTo(big({ x: -2, y: -1.17, z: -8 }));
    frames(700);
    const there = aboard.place(), ground = m(-1.17); // (on the grid)
    assert.ok(Math.abs(there.y - ground) < 0.05 && Math.hypot(at().x + 2, at().z + 8) < 0.2, JSON.stringify(at()));
    s.projector.shut();
    frames(Math.ceil((P.ms + P.rise) / 16) + 200);
    assert.ok(Math.hypot(at().x - first.x, at().z - first.z) < 0.3 && Math.abs(at().y - first.y) < 0.05, 'the floor went from under him');
    s.projector.open();
    frames(Math.ceil((P.first + P.ms + P.rise) / 16) + 200);
    aboard.walkTo(big({ x: -2, y: -1.17, z: -8 }));
    frames(700);
    aboard.walker.goTo({ x: aboard.player.position.x - 4000, z: aboard.player.position.z });
    let least = 0;
    for (let i = 0; i < 900; i++) { frames(1); least = Math.min(least, at().y); }
    assert.ok(least > -2, `never off the board (${least})`);
    scene.dispose();
  },
  async 'there is no going out into space: every edge holds him, on foot and up on his jetpack, even from inside a solid thing'() {
    const { s, frames, scene } = await ready(), { aboard } = s, p = aboard.player.position, { blockers } = s.site, P = TUNING.projector;
    const nowhere = () => blockers.floorAt(p.x, p.z, 1e5) < -100;
    const tryAll = where => {
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        p.set(where.x, where.y, where.z);
        aboard.walker.goTo({ x: p.x + x * 6000, z: p.z + z * 6000 });
        for (let i = 0; i < 450; i++) { frames(1); assert.ok(!nowhere(), `out in space (${x}, ${z}) at ${p.x | 0}, ${p.z | 0}`); }
        aboard.walker.stop();
      }
    };
    const deck = { x: p.x, y: p.y, z: p.z };
    frames(Math.ceil((P.first + P.ms) / 16) + 5);
    const land = s.toWorld({ x: m(-2), y: m(-1.17), z: m(-8) });
    tryAll({ ...land, y: land.y + 1 });
    p.set(land.x, land.y + 1, land.z);
    s.site.hands.zoom.select(0);
    frames(100);
    assert.ok(s.site.walker.lofty && p.y > land.y + 200, 'up on his jetpack');
    const air = { x: land.x, y: p.y, z: land.z };
    tryAll(air);
    const inside = s.site.blockers.add({ x: land.x, z: land.z, r: 60, h: 1e5 }); // (he can get out of a solid thing, but not into space)
    tryAll(air);
    inside.r = 0;
    s.site.hands.zoom.select(2);
    frames(100);
    tryAll({ x: deck.x, y: blockers.floorAt(deck.x, deck.z, 1e5) + 1, z: deck.z }); // (the highest floor over the deck)
    tryAll(deck);
    s.projector.shut();
    frames(500);
    tryAll(deck); // (and with the board put away)
    scene.dispose();
  },
  async 'up on his jetpack he can leave the board: he flies back over to the ship'() {
    const { s, frames, scene } = await ready(), { aboard } = s, p = aboard.player.position, P = TUNING.projector, deck = { x: p.x, z: p.z };
    frames(Math.ceil((P.first + P.ms) / 16) + 5);
    const land = s.toWorld({ x: m(-2), y: m(-1.17), z: m(-8) });
    p.set(land.x, land.y + 1, land.z);
    s.site.hands.zoom.select(0);
    frames(100);
    aboard.walker.goTo({ x: deck.x, z: deck.z });
    frames(400);
    assert.ok(!s.floors.outside(p.x, p.z), `over the ship (${p.x | 0}, ${p.y | 0}, ${p.z | 0}), lofty ${s.site.walker.lofty}`);
    assert.ok(p.y >= s.site.blockers.floorAt(p.x, p.z, p.y) - 1, 'on or over a floor of it');
    scene.dispose();
  },
  async 'should he ever be out in space he drops, and always lands on the board'() {
    const { s, frames, scene } = await ready(), { aboard } = s, p = aboard.player.position, P = TUNING.projector;
    frames(Math.ceil((P.first + P.ms) / 16) + 5);
    for (const up of [0, 260]) {
      for (const [x, z] of [[5000, -400], [-5000, -400], [0, 4000], [0, -6000]]) {
        s.site.hands.zoom.select(up ? 0 : 2);
        frames(60);
        p.set(x, 300, z);
        frames(400);
        assert.ok(s.floors.floorOut(p.x, p.z), `on the board (${p.x | 0}, ${p.z | 0})`);
        assert.ok(Math.abs(p.y - s.site.blockers.floorAt(p.x, p.z, p.y)) < 1, 'standing on it');
        const was = p.x;
        aboard.walker.goTo({ x: p.x + (x > 0 ? -200 : 200), z: p.z });
        frames(60);
        assert.ok(Math.abs(p.x - was) > 20, 'and he can walk on');
      }
    }
    scene.dispose();
  },
  async 'a tap on the captain\'s chair sits him in it; the thumbstick then flies the ship: the planet goes by and turns under it (S535)'() {
    const { s, frames, scene } = await ready(), { aboard, flight, view } = s, c = s.decks.chair, at = () => small(aboard.place());
    const mid = small({ x: (c.x0 + c.x1) / 2, y: c.y1 - 0.05, z: (c.z0 + c.z1) / 2 });
    s.tapAt(big(mid));
    frames(1500);
    assert.ok(aboard.seated, `in the chair, from the room downstairs he started in (${JSON.stringify(at())})`);
    assert.ok(Math.hypot(at().x - mid.x, at().z - mid.z) < 0.05 && aboard.player.seated, 'sitting, on it');
    frames(300);
    assert.ok(view.look.radius >= TUNING.view.whole - 0.5 && scene.activeCamera === view.camera, 'the view pulls back to the whole ship');
    assert.ok(Math.abs(view.camera.alpha - Math.PI) < 0.01, 'from behind it, as on the bike and in the jeep (S543)');
    const ahead = () => flight.heading, gone = flight.flown;
    looking(view.camera, 1, 0); // (looking from behind it)
    s.site.stick.down(0, 0);
    s.site.stick.move(0, -40); // (straight ahead, as seen from behind)
    frames(400);
    assert.ok(flight.power > 0.9, `full power (${flight.power})`);
    assert.ok(flight.flown - gone > 0.01 && Math.abs(ahead()) < 1e-3, `it flies on, not turning (${ahead()})`);
    looking(view.camera, 0, 1); // (seen from its right side, up on the stick is to its left)
    frames(200);
    assert.ok(ahead() > 0.2, `it turns to the left (${ahead()})`);
    s.site.stick.up();
    frames(600);
    assert.ok(flight.power < 0.05, 'let go, it slows to a drift');
    s.tapAt(big({ x: 4, y: 1.9, z: -0.9 }));
    frames(200);
    assert.ok(!aboard.seated && !aboard.player.seated, 'a tap elsewhere gets him up from the chair');
    frames(300);
    assert.equal(scene.activeCamera, s.follow.camera, 'and the view is back on him');
    scene.dispose();
  },
  async 'a tap on the hand locks the land\'s panning: the hand goes red and a drag no longer slides it; tapped again it unlocks (S593)'() {
    const { s, frames, scene } = await ready(), { grid, land } = s, P = TUNING.projector;
    s.showLand(true);
    frames(Math.ceil((P.first + P.ms + P.rise) / 16) + 2);
    const colour = () => scene.meshes.find(m => m.name === 'grid-hand-shape').vertexData.colors.slice(-4), white = colour();
    const hand = () => ({ x: grid.hand.position.x, z: grid.hand.position.z });
    const on = (name, x, z) => { scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.name === name),
      pickedPoint: spot(s, { x, z }) }; };
    const slide = () => {
      const from = { ...land.node.position };
      on('land-touch', s.farm.position.x, s.farm.position.z - 4);
      s.gesture({ type: 'dragStart', x: 0, y: 0 });
      on('land-touch', s.farm.position.x + 6, s.farm.position.z - 4);
      s.gesture({ type: 'drag', x: 9, y: 9 });
      s.gesture({ type: 'dragEnd', x: 9, y: 9 });
      frames(300);
      return Math.hypot(land.node.position.x - from.x, land.node.position.z - from.z);
    };
    on('grid-hand-touch', hand().x, hand().z);
    s.gesture({ type: 'tap', x: 1, y: 1 });
    assert.equal(grid.mode, 'locked');
    assert.ok(colour()[0] > 0.8 && colour()[1] < 0.5, `red (${colour()})`);
    assert.ok(slide() < 1e-6, 'a drag on the land does not slide it');
    assert.ok(Math.abs(land.node.scaling.x - land.life) < 1e-6, 'still one to one');
    on('grid-hand-touch', hand().x, hand().z);
    s.gesture({ type: 'tap', x: 1, y: 1 });
    assert.equal(grid.mode, 'free');
    assert.deepEqual(colour(), white, 'white again');
    assert.ok(slide() > 0.5, 'and it slides again');
    scene.dispose();
  },
  async 'a long press on the hand: a hologram, in the middle of the land at life size, which slides under him as he runs (S545, S568, S570)'() {
    const { s, frames, scene } = await ready(), { grid, land, aboard } = s, P = TUNING.projector;
    s.showLand(true);
    frames(Math.ceil((P.first + P.ms + P.rise) / 16) + 2);
    const hand = { x: grid.hand.position.x, z: grid.hand.position.z };
    const touch = scene.meshes.find(m => m.name === 'grid-hand-touch');
    scene.pickResult = { hit: true, pickedMesh: touch, pickedPoint: new BABYLON.Vector3(hand.x, 0, hand.z) };
    const colour = () => scene.meshes.find(m => m.name === 'grid-hand-shape').vertexData.colors.slice(-4);
    s.gesture({ type: 'hold', x: 1, y: 1 });
    assert.equal(grid.mode, 'hologram', 'a long press: the hand goes purple (S568)');
    const [r, g, b] = colour();
    assert.ok(r > 0.5 && b > 0.7 && g < 0.5, `purple (${colour()})`);
    frames(1500);
    const mid = land.middle(), at = aboard.place();
    assert.equal(s.hologram.pinned, true, 'he got to the middle');
    assert.ok(Math.hypot(at.x - mid.x, at.z - mid.z) < 0.05, `in the middle (${at.x - mid.x}, ${at.z - mid.z})`);
    assert.ok(Math.abs(land.node.scaling.x - land.life) < 1e-3, 'the land at life size');
    const before = { ...land.node.position }, room = TUNING.hologram.room, off = q => Math.hypot(q.x - mid.x, q.z - mid.z);
    const slid = () => Math.hypot(land.node.position.x - before.x, land.node.position.z - before.z);
    s.site.stick.down(0, 0);
    s.site.stick.move(30, 0);
    frames(15);
    assert.ok(off(aboard.place()) > 0.5 && slid() < 1e-6, `a few steps from the middle, the land stays put (S570: ${off(aboard.place())})`);
    frames(120);
    s.site.stick.up();
    frames(5);
    const now = aboard.place();
    assert.ok(slid() > 0.3, `farther, the land slid under him (${slid()})`);
    assert.ok(Math.abs(off(now) - room) < 0.1, `and he is at the edge of his room round the middle (${off(now)})`);
    s.tapAt(big({ x: 0, y: 0, z: 0 }));
    frames(5);
    assert.ok(off(aboard.place()) < room + 0.1, 'a tap on the ship does not take him off');
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.name === 'land-touch'), pickedPoint: new BABYLON.Vector3(mid.x, 0, mid.z) };
    s.gesture({ type: 'pinch', scale: 0.3, x: 5, y: 5 });
    frames(300);
    assert.ok(Math.abs(land.node.scaling.x - land.life) < 1e-3, 'it stays one to one: a pinch does not scale it (S568)');
    scene.pickResult = { hit: true, pickedMesh: touch, pickedPoint: new BABYLON.Vector3(hand.x, 0, hand.z) };
    s.gesture({ type: 'tap', x: 1, y: 1 });
    frames(400);
    assert.equal(s.hologram.pinned, false, 'a tap on the hand brings him back');
    assert.equal(grid.mode, 'free', 'and the hand is white again (S590)');
    assert.ok(Math.abs(land.node.scaling.x - land.life) < 1e-3, 'the land stays one to one');
    const feet = aboard.place(), ground = land.groundAt(feet.x, feet.z);
    assert.ok(ground !== null && Math.abs(feet.y - ground) < 0.05, `out of the purple too, he stands on its ground (S571: ${feet.y}, ${ground})`);
    scene.dispose();
  },
  async 'the UTV and the hover bike are parked in the right lower room, clear of its walls and each other, and the UTV can drive out (S610)'() {
    const { s, frames, scene } = await ready(), site = s.site, { jeep, drive } = site.jeepKit, bike = site.cruiser.node;
    const spots = { jeep: TUNING.parking['station-jeep-parking'], bike: TUNING.parking['station-cruiser-parking'] };
    assert.ok(Math.hypot(jeep.position.x - spots.jeep.x, jeep.position.z - spots.jeep.z) < 1, 'the UTV on its spot');
    assert.ok(Math.hypot(bike.position.x - spots.bike.x, bike.position.z - spots.bike.z) < 1, 'the bike on its spot');
    const inRoom = (x, z) => { const p = s.toMetres({ x, y: 0, z }); return p.x > 6.4 && p.x < 13 && p.z < 0 && p.z > -6.2; };
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = jeep.position.x + u * SIZE.w / 2, z = jeep.position.z + v * SIZE.l / 2;
      assert.ok(inRoom(x, z), `its corner is in the room (${x.toFixed(0)}, ${z.toFixed(0)})`);
    }
    assert.ok(Math.abs(bike.position.x - jeep.position.x) > SIZE.w / 2 + 18, 'room between them');
    const from = jeep.position.z;
    frames(Math.ceil((TUNING.projector.first + TUNING.projector.ms) / 16) + 2); // (onto the board: there is no driving out into space, S705)
    site.jeepKit.board();
    drive.goTo({ x: jeep.position.x, z: from - 300 });
    frames(150);
    assert.ok(jeep.position.z < from - 200, `it drives out of the room (${(from - jeep.position.z).toFixed(0)})`);
    scene.dispose();
  },
  async 'the owner\'s spare bike and buggy are gone from the right lower room: the floor where they stood is free (S610)'() {
    const { s, scene } = await ready(), d = s.decks, at = (i, j) => d.lower[j * d.cols + i];
    let solid = 0, floor = 0;
    for (let j = 8; j <= 34; j += 2) for (let i = 163; i <= 193; i += 2) { floor += at(i, j) !== d.none; solid += at(i, j) >= d.solid / 2; }
    assert.ok(floor > 150, `the room's floor is there (${floor})`);
    assert.ok(solid < floor * 0.15, `and almost all of it free to walk (${solid} of ${floor} blocked)`);
    scene.dispose();
  },
  async 'the small ship is drawn about the size it was designed, which fits the full-size UTV, and fits the helipad with its back door open (S606)'() {
    const { s, scene } = await ready(), { shuttle } = s, T = TUNING.shuttle;
    assert.ok(Math.abs(shuttle.width - T.designed.wide) < 0.01, `as wide as designed (${shuttle.width.toFixed(2)} m)`);
    assert.ok(Math.abs(shuttle.node.scaling.x - shuttle.width / shuttle.drawn) < 1e-6 && shuttle.node.scaling.x < 1,
      'its own file, in metres at its designed size, drawn a touch smaller');
    const k = shuttle.node.scaling.x, back = shuttle.at + shuttle.long / 2 + T.designed.ramp; // (its ramp drawn at its designed size too)
    assert.ok(Math.abs(shuttle.long - shuttle.drawnLong * k) < 1e-6, 'its length grown alike');
    assert.ok(shuttle.at - shuttle.long / 2 >= T.padTop.front - 0.05 && back <= T.padTop.back + 0.05,
      `its nose and its open ramp on the helipad (${(shuttle.at - shuttle.long / 2).toFixed(2)} to ${back.toFixed(2)})`);
    scene.dispose();
  },
  async 'the small ship sits on the helipad; tapped, he gets in, it lifts off, and the stick flies it, the big ship left behind (S580 to S582)'() {
    const { s, frames, scene } = await ready(), { shuttle, aboard } = s, pad = shuttle.pad;
    assert.ok(Math.abs(shuttle.bottom() - pad.y) < 0.05, `it sits on the helipad (${shuttle.bottom()}, ${pad.y})`);
    assert.ok(Math.abs(shuttle.node.rotation.y - TUNING.shuttle.parked) < 1e-6, 'its back door toward the big ship\'s front (S588)');
    assert.equal(shuttle.claims({ x: pad.x, y: pad.y, z: pad.z }), true, 'a tap on the helipad is the small ship\'s');
    assert.equal(shuttle.claims({ x: pad.x + 30, y: pad.y, z: pad.z }), false);
    aboard.put({ x: -2.63, y: 4.12, z: -0.78 }); // (on the bridge's roof, under the helipad's edge: seen in the browser)
    s.tapAt({ x: pad.x, y: pad.y, z: pad.z });
    for (let i = 0; i < 3000 && shuttle.state !== 'flying'; i++) frames(1);
    assert.equal(shuttle.state, 'flying', 'he got in and it lifted off');
    assert.equal(aboard.player.isEnabled(), false, 'he is inside');
    assert.ok(shuttle.bottom() > pad.y + 1, 'up off the pad');
    const ship = () => s.fleet.rotationQuaternion ?? BABYLON.Quaternion.Identity();
    const away = () => { const p = shuttle.padNow(), h = shuttle.place(); return Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z); };
    looking(s.view.camera, 1, 0); // (from behind it)
    s.site.stick.down(0, 0);
    s.site.stick.move(0, -60);
    frames(300);
    s.site.stick.up();
    assert.ok(Math.abs(ship().w) < 0.99999, 'the big ship is left behind: it goes by with the planet');
    assert.ok(away() > 30, `the helipad is far off now, round the planet (${away()} m)`);
    assert.ok(Math.abs(s.view.look.target.x - shuttle.place().x) < 0.5 && scene.activeCamera === s.view.camera, 'the view follows the small ship');

    for (let i = 0; i < 4000 && shuttle.state === 'flying'; i++) { // (flown at the helipad)
      const p = shuttle.padNow(), h = shuttle.place();
      s.flight.steer({ x: p.x - h.x, z: p.z - h.z }, 1);
      frames(1);
    }
    assert.equal(shuttle.state, 'docking', 'flown back near the helipad, it parks itself (S587)');
    frames(400);
    assert.equal(shuttle.state, 'parked');
    assert.ok(Math.abs(shuttle.node.rotation.y - TUNING.shuttle.parked) < 1e-6, 'parked the same way round again');
    assert.ok(Math.abs(shuttle.bottom() - pad.y) < 0.05 && Math.abs(Math.abs(ship().w) - 1) < 1e-6, 'on its pad, the big ship back as it was');
    assert.equal(aboard.player.isEnabled(), true, 'and he gets out beside it');
    shuttle.board();
    for (let i = 0; i < 3000 && shuttle.state !== 'flying'; i++) frames(1);
    s.site.stick.down(0, 0);
    s.site.stick.move(0, -60);
    frames(300);
    s.site.stick.up();
    s.tapAt(shuttle.padNow());
    assert.equal(shuttle.state, 'docking', 'or a tap on the helipad, from as far off as it can be seen (S587)');
    scene.dispose();
  },
  async 'back from the farm he stands by the small ship; flying over the white light the planet\'s card shows, a tap takes him down (S584)'() {
    const asked = [], travel = { down: id => asked.push(id) };
    const { s, frames, scene } = await ready({ args: { from: 'farm' }, travel }), { shuttle, aboard } = s;
    const at = aboard.place();
    assert.ok(Math.hypot(at.x - shuttle.pad.x, at.z - shuttle.pad.z) < 7 && Math.abs(at.y - shuttle.pad.y) < 0.1, `by the small ship (${JSON.stringify(at)})`);
    assert.equal(scene.meshes.filter(m => m.name.startsWith('beam-')).length, 1, 'one white light (S578)');
    assert.equal(s.descent.shown, false, 'no card on foot');
    shuttle.board();
    for (let i = 0; i < 3000 && shuttle.state !== 'flying'; i++) frames(1);
    frames(5);
    assert.equal(s.descent.shown, true, 'over the light, the card');
    assert.equal(s.descent.name, 'Chicken Planet');
    s.descent.tap();
    assert.deepEqual(asked, ['farm']);
    scene.dispose();
  },
  async 'flying the small ship leaves doors, cargo, pod, vehicles, parking outlines, and turf attached to the big ship'() {
    const save = upgrade(brandNewSave()), [station] = save.stations;
    save.known = everyKind();
    station.land = { cuts: {}, sparse: true };
    const scene = new BABYLON.Scene({}), place = makeOrbit(fromDisk);
    place.enter({ scene, ui: document.createElement('div'), W: 1200, H: 834, game: { save, lists, keep() {} }, args: {}, cleanup() {} });
    const s = place.parts, frames = n => { for (let i = 0; i < n; i++) place.update(16); };
    assert.equal(await s.loading, true, s.error);
    frames(40 + Math.ceil((TUNING.projector.first + TUNING.projector.ms + TUNING.garage.riseMs + 1500) / 16));
    const within = (node, root) => { for (let n = node; n; n = n.parent) if (n === root) return true; return false; };
    const { site, shuttle } = s;
    const meshOf = node => scene.meshes.find(m => within(m, node));
    scene.pickResult = { hit: true, pickedMesh: meshOf(site.cruiser.node), pickedPoint: site.cruiser.node.position };
    s.gesture({ type: 'hold', x: 5, y: 5 });
    frames(5);
    assert.ok(site.force.active, 'lifted cruiser with the Force');
    s.site.force.setDown();
    frames(5);
    shuttle.board();
    for (let i = 0; i < 3000 && shuttle.state !== 'flying'; i++) frames(1);
    assert.equal(shuttle.state, 'flying');
    looking(s.view.camera, 1, 0);
    s.site.stick.down(0, 0);
    s.site.stick.move(0, -60);
    frames(300);
    s.site.stick.up();
    assert.ok(Math.abs(s.fleet.rotationQuaternion.w) < 0.99999, 'the big ship moved away with the planet');
    const outlines = scene.meshes.filter(m => ['jeepSquare', 'stationJeepSquare', 'cruiserSquare'].includes(m.name) && m.isEnabled());
    assert.ok(outlines.length > 0, 'parking pad outlines are drawn');
    assert.ok(s.turf.node.isEnabled(), 'turf is drawn');
    const attached = [
      ...s.doors.map(d => ['door', d.node]),
      ['pod', s.pod.node],
      ['pod-capsule', s.pod.capsule],
      ['turf', s.turf.node],
      ...site.cargo.nodes().map(n => [`cargo:${n.kind ?? n.name}`, n]),
      ...outlines.map(m => [`outline:${m.name}`, m]),
      ['jeep', site.jeepKit.jeep],
      ['tractor', site.tractor.node],
      ['trailer', site.trailer.node],
      ['cruiser', site.cruiser.node],
    ];
    for (const [label, node] of attached) {
      assert.ok(node && within(node, s.fleet), `${label} stays attached to the big ship (fleet)`);
    }
    scene.dispose();
  },
  async 'leaving while it loads, or files that cannot load, break nothing'() {
    const { s, place, scene, loaded } = await enter(async () => { throw Error('offline'); });
    assert.equal(loaded, false);
    assert.match(s.error, /offline/);
    place.update(16);
    place.exit();
    place.update(16);
    scene.dispose();
    const other = makeOrbit(fromDisk), next = new BABYLON.Scene({});
    other.enter({ scene: next, game: { save: newSave(), lists }, cleanup() {} });
    const parts = other.parts;
    other.exit();
    next.dispose();
    assert.equal(await parts.loading, true);
    assert.equal(parts.sites, undefined, 'nothing made after he left');
  },
};
let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
