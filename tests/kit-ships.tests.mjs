// Tests the kit's ships and what climbs and drives: the hangar ship with its engines (kit/ship/hangar.js), the cargo bay and canopy every
// ship has (kit/ship/bay.js), the jeep and how it drives (kit/jeep.js), the placement grid (kit/grid.js), and ladders and floors above the
// ground in the walker (kit/walker.js), with a fake Babylon.
import fixture from './helpers/fixture.cjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';
import { install as installDom } from './helpers/fake-dom.mjs';

const { run, assert } = fixture;
const live = installBabylon();
installDom();
const { makePerson } = await import('../src/kit/person.js');
const { PARTS, starterShip } = await import('../src/kit/ship/parts.js');
const { buildShip } = await import('../src/kit/ship/model.js');
const { buildHangarShip } = await import('../src/kit/ship/hangar.js');
const { createBlockers } = await import('../src/kit/collide.js');
const { createGrid } = await import('../src/kit/grid.js');
const { makeJeep, createDrive, TUNING: JEEP } = await import('../src/kit/jeep.js');
const { createWalker } = await import('../src/kit/walker.js');

const scene = new BABYLON.Scene({});
// Builds a model, disposes it, and checks no mesh or plain material stayed behind.
const roundTrip = build => {
  const meshes = live.meshes, mats = live.materials - scene.materials.filter(m => m.isGlow).length;
  const model = build();
  assert.ok(live.meshes > meshes, 'it made meshes');
  model.dispose();
  assert.equal(live.meshes, meshes, 'its meshes are gone');
  assert.equal(live.materials - scene.materials.filter(m => m.isGlow).length, mats, 'its own materials are gone');
  return model;
};
// Every part on one ship, each in its own column of a tall grid, so every kind's model is built.
const everyPart = () => [{ id: 'core', col: 0, row: 0 }, ...Object.keys(PARTS).filter(id => id !== 'core').map((id, i) => ({ id, col: 2 + i * 2, row: 2 }))];

run({
  'the placement grid: white lines round the squares, red on the edges of a bad square, one line per edge, gone when hidden (S130)': () => {
    const grid = createGrid(scene), lines = () => scene.meshes.filter(m => m.name === 'grid' && m.enabled !== false);
    const color = m => m.material.emissiveColor.hex;
    grid.show([{ x: 25, z: 25, w: 50, d: 50, bad: false }, { x: 75, z: 25, w: 50, d: 50, bad: true }]);
    assert.equal(lines().length, 7, 'two squares share one edge: 4 + 4 - 1');
    assert.equal(lines().filter(m => color(m) === '#ff3b3b').length, 4, 'the bad square has red edges (the shared one too)');
    assert.equal(lines().filter(m => color(m) === '#ffffff').length, 3, 'and the good square keeps white on its other three');
    assert.ok(lines().every(m => m.isPickable === false), 'a tap goes through the lines');
    assert.ok(lines().every(m => m.material.zOffset <= -4), 'drawn over a planet’s ground, whose own depth bias is -2, so they never flicker (B46)');
    grid.show([{ x: 25, z: 25, w: 50, d: 50, bad: false }]);
    assert.equal(lines().length, 4, 'a new set redraws');
    grid.hide();
    assert.equal(lines().length, 0, 'and it can be taken away');
  },
  'the hangar ship (the starter look): built and disposed cleanly, a ship like any other, with a ramp and a canopy that open and shut (S136)': () => {
    const ship = roundTrip(() => buildHangarShip(scene, { cell: 40, drop: 24 }));
    assert.equal(ship.kind, 'ship');
    assert.ok(ship.size.w > 100 && ship.size.h > 100, 'a ship-sized model');
    assert.deepEqual([ship.bay.open, ship.canopy.open], [false, false]);
    ship.bay.set(true, true);
    ship.canopy.set(true, true);
    assert.deepEqual([ship.bay.amount, ship.canopy.amount], [1, 1]);
    const again = buildHangarShip(scene, { cell: 20 });
    assert.ok(Math.abs(again.size.h - ship.size.h / 2) < 1e-9, 'it scales with the grid square');
    again.dispose();
  },
  'the engines of the hangar ship: dark until switched on, then red flames spool up and ripple, and go out again when switched off (S148)': () => {
    const ship = buildHangarShip(scene, { cell: 40 }), flames = () => scene.meshes.filter(m => m.name === 'flame');
    assert.equal(flames().length, 4, 'two engines, each with a red flame and a hot core');
    assert.ok(flames().every(f => f.enabled === false), 'quiet until they are switched on');
    ship.jets.set(true);
    for (let i = 0; i < 10; i++) ship.jets.update(100);
    assert.equal(ship.jets.level, 1, 'spooled up');
    assert.ok(flames().every(f => f.enabled !== false), 'the flames are lit');
    const lengths = new Set();
    for (let i = 0; i < 30; i++) {
      ship.jets.update(16);
      lengths.add(flames()[0].scaling.y.toFixed(3));
    }
    assert.ok(lengths.size > 10, 'and they ripple: the length keeps changing');
    ship.jets.set(false);
    for (let i = 0; i < 10; i++) ship.jets.update(100);
    assert.ok(flames().every(f => f.enabled === false), 'out again when switched off');
    ship.dispose();
  },
  'every ship has a cargo bay with a ramp and a hinged canopy over a seat and buttons, shut at first, that swing open and shut (S129)': () => {
    for (const parts of [starterShip(), everyPart()]) {
      const ship = buildShip(scene, parts, { cell: 40 }), { bay, canopy } = ship;
      assert.ok(bay && canopy, 'both are on every ship');
      assert.deepEqual([bay.open, bay.amount, canopy.open, canopy.amount], [false, 0, false, 0], 'shut at first');
      const ramp = ship.getChildren?.().find(n => n.name === 'ramp') || null;
      bay.set(true);
      canopy.set(true);
      assert.equal(bay.open, true);
      for (let i = 0; i < 10; i++) { bay.update(100); canopy.update(100); }
      assert.deepEqual([bay.amount, canopy.amount], [1, 1], 'they swing all the way open in under a second');
      if (ramp) assert.ok(ramp.rotation.x < 0, 'the ramp is folded down');
      bay.set(false);
      canopy.set(false, true);
      assert.equal(canopy.amount, 0, 'instant');
      for (let i = 0; i < 10; i++) bay.update(100);
      assert.equal(bay.amount, 0, 'and shut again');
    }
  },
  'the jeep: built and disposed cleanly, a driver sits in it only while someone drives (S139)': () => {
    const jeep = roundTrip(() => makeJeep(scene));
    assert.equal(jeep.kind, 'jeep');
    assert.equal(jeep.wheels.length, 4);
    assert.ok(jeep.turret && jeep.turret.parent === jeep, 'the machine gun on its post');
    assert.ok(jeep.hen && jeep.hen.parent === jeep.turret && typeof jeep.henWorld === 'function', 'a chicken sits on the gun, as in the games');
    const bare = makeJeep(scene, { gunner: false });
    assert.ok(bare.turret && !bare.hen, 'the gun without its chicken is still there');
    bare.dispose();
    assert.ok(jeep.driver.position.y < 5, 'the driver sits on the seat, his feet low, not floating above it');
    assert.equal(jeep.driver.enabled, false, 'nobody in it');
    jeep.setDriver('#ff0000');
    assert.equal(jeep.driver.enabled, true);
    jeep.setDriver(null);
    assert.equal(jeep.driver.enabled, false);
    jeep.dispose();
  },
  'the jeep drives: it turns toward the point, speeds up, slows as it gets there and stops, its wheels turn (S139)': () => {
    const jeep = makeJeep(scene), drive = createDrive(jeep);
    drive.goTo({ x: 400, z: 0 }); // (off to its right: heading 0 faces +z)
    jeep.wheels.forEach(w => assert.equal(w.rotation.x, 0));
    let fastest = 0, turned = false;
    for (let i = 0; i < 600 && drive.moving; i++) {
      drive.update(16);
      fastest = Math.max(fastest, drive.speed);
      turned = turned || Math.abs(drive.heading) > 0.5;
    }
    assert.ok(turned, 'it swung round toward the point');
    assert.ok(fastest > 100 && fastest <= JEEP.speed + 1e-9, 'it sped up, never past the top speed');
    assert.ok(Math.hypot(jeep.position.x - 400, jeep.position.z) < 40, 'and stopped near it');
    assert.ok(jeep.wheels[0].rotation.x > 0, 'the wheels spun');
    assert.ok(Math.abs(jeep.rotation.y - drive.heading) < 1e-9, 'it faces where it is going');
    const walls = createBlockers();
    walls.add({ x: 200, z: 0, w: 20, d: 4000, h: 100 }); // (long: a short one it would slide round the end of, S361)
    const other = makeJeep(scene), stuck = createDrive(other, { blockers: walls });
    stuck.goTo({ x: 400, z: 0 });
    for (let i = 0; i < 400; i++) stuck.update(16);
    assert.ok(other.position.x < 200, 'a wall stops it: it never gets through');
    jeep.dispose();
  },
  'a vehicle that glances off a wall slides along it and keeps most of its speed; head on, it stops (S361)': () => {
    const walls = createBlockers();
    walls.add({ x: 160, z: 0, w: 20, d: 6000, h: 100 }); // (a long wall along its way, just to its right)
    const jeep = makeJeep(scene), drive = createDrive(jeep, { blockers: walls });
    drive.goTo({ x: 400, z: 2400 }); // (a little to the right of straight ahead: into the wall at a shallow angle)
    let touched = false, slowest = Infinity;
    for (let i = 0; i < 300; i++) {
      drive.update(16);
      if (jeep.position.x > 120) touched = true;
      if (touched && i > 40) slowest = Math.min(slowest, drive.speed);
    }
    assert.ok(touched, 'it reached the wall');
    assert.ok(jeep.position.x < 160, 'never through it');
    assert.ok(slowest > JEEP.speed * 0.7, 'scraping along, it kept going: ' + slowest.toFixed(0));
    assert.ok(jeep.position.z > 900, 'it slid on along the wall: ' + jeep.position.z.toFixed(0));
    const barrel = createBlockers();
    barrel.add({ x: 25, z: 400, r: 40, h: 100 }); // (a barrel that clips its right side as it drives straight on)
    const other = makeJeep(scene), past = createDrive(other, { blockers: barrel });
    past.goTo({ x: 0, z: 100000 });
    let slow = Infinity;
    for (let i = 0; i < 200; i++) {
      past.update(16);
      if (i > 40) slow = Math.min(slow, past.speed);
    }
    assert.ok(other.position.z > 700, 'it got round the barrel: ' + other.position.z.toFixed(0));
    assert.ok(slow > JEEP.speed * 0.4, 'it brushed past, never nearly stopping: ' + slow.toFixed(0));
    jeep.dispose();
    other.dispose();
  },
  'a double tap boosts a vehicle: it speeds up past its top speed for a while, then eases back (S362)': () => {
    const jeep = makeJeep(scene), drive = createDrive(jeep);
    drive.goTo({ x: 0, z: 100000 });
    for (let i = 0; i < 120; i++) drive.update(16);
    assert.ok(Math.abs(drive.speed - JEEP.speed) < 1, 'at top speed');
    drive.boost();
    let fastest = 0, frames = 0;
    for (; frames < 600; frames++) {
      drive.update(16);
      fastest = Math.max(fastest, drive.speed);
      if (frames > 30 && drive.speed <= JEEP.speed + 0.5) break;
    }
    assert.ok(fastest >= JEEP.speed * (JEEP.boost - 0.05) && fastest <= JEEP.speed * JEEP.boost + 1, 'boosted: ' + fastest.toFixed(0));
    const ms = frames * 16;
    assert.ok(ms >= JEEP.boostHold && ms <= JEEP.boostUp + JEEP.boostHold + JEEP.boostEase + 400, 'for a while, then back: ' + ms);
    const still = makeJeep(scene), parked = createDrive(still);
    parked.boost();
    for (let i = 0; i < 60; i++) parked.update(16);
    assert.ok(still.position.z > 50, 'standing still, a boost sets it off forwards');
    jeep.dispose();
    still.dispose();
  },
  'the ground slid under a walker takes him and where he is going with it (S545)': () => {
    const person = makePerson(scene), w = createWalker(person);
    let there = false;
    w.goTo({ x: 500, z: 0 }, () => { there = true; }, [{ x: 200, z: 0 }]);
    w.shift(-100, 40);
    assert.deepEqual([person.position.x, person.position.z], [-100, 40]);
    for (let i = 0; i < 600 && !there; i++) w.update(16);
    assert.equal(there, true);
    const { x, z } = person.position;
    assert.ok(Math.abs(x - 400) < 31 && Math.abs(z - 40) < 31, `got to where it moved to (${x}, ${z})`);
    person.explorer.state.at = { x: 0, z: 0 };
    w.shift(5, 5);
    assert.deepEqual(person.explorer.state.at, { x: 5, z: 5 }, 'his legs count it as standing, not as running (S569)');
    person.dispose();
  },
  'held in place by the ground sliding under him, he still gets up to his full speed (S567)': async () => {
    const { GAIT } = await import('../src/kit/gait.js');
    const run = slid => {
      const person = makePerson(scene), w = createWalker(person, { tuning: GAIT });
      let gone = 0;
      for (let i = 0; i < 120; i++) {
        w.goTo({ x: person.position.x + 500, z: 0 });
        const x = person.position.x;
        w.update(16);
        gone += person.position.x - x;
        if (slid) w.shift(x - person.position.x, 0);
      }
      person.dispose();
      return gone;
    };
    const free = run(false), held = run(true);
    assert.ok(held > free * 0.95, `as far as walking free (${held} of ${free})`);
  },
  'a ladder: running into its foot climbs it, the top edge climbs down, and the jetpack to its side grabs it (S125)': () => {
    const at = z => ({ x: 0, z }), ladder = { at: at(10), base: at(-10), edge: at(40), top: at(70), bottom: at(-40), height: 260, r: 24, face: 0 };
    const deck = createBlockers();
    deck.surface({ x: 0, z: 100, w: 200, d: 150, top: 260, under: true });
    const person = makePerson(scene), w = createWalker(person, { ladders: [ladder], blockers: deck });
    person.position.set(0, 0, -100);
    w.goTo({ x: 0, z: -10 });
    for (let i = 0; i < 100 && !w.climbing; i++) w.update(16);
    assert.equal(w.climbing, true, 'he started to climb by running into the foot');
    for (let i = 0; i < 20; i++) w.update(16);
    assert.ok(person.position.y > 0 && person.position.y < 260, 'on his way up');
    for (let i = 0; i < 400 && w.climbing; i++) w.update(16);
    assert.deepEqual([person.position.y, person.position.z], [260, 70], 'he got off at the top, on the deck');
    for (let i = 0; i < 20; i++) w.update(16);
    assert.equal(w.climbing, false, 'standing at the top does not send him back down');
    w.goTo({ x: 0, z: 40 });
    for (let i = 0; i < 100 && !w.climbing; i++) w.update(16);
    assert.equal(w.climbing, true, 'running into the top edge climbs down');
    for (let i = 0; i < 400 && w.climbing; i++) w.update(16);
    assert.deepEqual([person.position.y, person.position.z], [0, -40], 'and he is on the floor at the bottom');
    person.position.set(0, 0, -10);
    w.jetpack(true);
    for (let i = 0; i < 60 && !w.climbing; i++) w.update(16);
    assert.equal(w.climbing, true, 'the jetpack grabs the ladder going up');
    assert.equal(w.jetting, false, 'and the flame goes out');
    person.dispose();
  },
  'a ladder on an upper floor starts and ends at that floor (low), not at the ground (S534)': () => {
    const at = z => ({ x: 0, z }), ladder = { at: at(10), base: at(-10), edge: at(40), top: at(70), bottom: at(-40), low: 300, height: 400, r: 24, face: 0 };
    const decks = createBlockers();
    decks.surface({ x: 0, z: -100, w: 200, d: 220, top: 300, under: true });
    decks.surface({ x: 0, z: 100, w: 200, d: 150, top: 400, under: true });
    const person = makePerson(scene), w = createWalker(person, { ladders: [ladder], blockers: decks });
    person.position.set(0, 0, -10);
    w.goTo({ x: 0, z: -12 });
    for (let i = 0; i < 5; i++) w.update(16);
    assert.equal(w.climbing, false, 'on the ground far under it, it is out of reach');
    person.position.set(0, 300, -100);
    w.goTo({ x: 0, z: -10 });
    for (let i = 0; i < 400 && person.position.y < 400; i++) w.update(16);
    assert.deepEqual([person.position.y, person.position.z], [400, 70], 'up');
    w.goTo({ x: 0, z: 40 });
    for (let i = 0; i < 400 && person.position.y > 300; i++) w.update(16);
    assert.deepEqual([person.position.y, person.position.z], [300, -40], 'and down to the floor it stands on');
    person.dispose();
  },
  'on a ladder he can change his mind: reverse, climb faster, or let go and fall without being grabbed again (S125)': () => {
    const at = z => ({ x: 0, z }), ladder = { at: at(10), base: at(-10), edge: at(40), top: at(70), bottom: at(-40), height: 260, r: 24, face: 0 };
    const person = makePerson(scene), w = createWalker(person, { ladders: [ladder], blockers: createBlockers() });
    w.climb(ladder);
    for (let i = 0; i < 30; i++) w.update(16);
    const high = person.position.y;
    w.climbWay(-1);
    for (let i = 0; i < 10; i++) w.update(16);
    assert.ok(person.position.y < high, 'a tap below turns him round, mid climb');
    const slow = high - person.position.y;
    w.climbWay(1);
    w.climbFast(true);
    const before = person.position.y;
    for (let i = 0; i < 10; i++) w.update(16);
    assert.ok(person.position.y - before > slow * 1.4, 'held at the top he climbs faster');
    w.climbFast(false);
    w.leave();
    assert.equal(w.climbing, false);
    for (let i = 0; i < 60; i++) w.update(16);
    assert.equal(w.climbing, false, 'the ladder does not grab him again as he falls past it');
    assert.equal(person.position.y, 0, 'he fell to the floor');
    w.climb(ladder);
    w.goTo({ x: 300, z: 0 });
    assert.equal(w.climbing, false, 'a new place to go lets go of the ladder');
    assert.equal(w.jetting, true, 'and the jetpack lights: he jets off, he does not just drop');
    const off = person.position.y;
    for (let i = 0; i < 10; i++) w.update(16);
    assert.ok(person.position.y > off, 'rising for a moment');
    for (let i = 0; i < 60; i++) w.update(16);
    assert.equal(w.jetting, false, 'the jump is over after a moment with no finger holding it');
    person.dispose();
  },
  'a tap on a ladder sends him to that height and he stays there; the ends of the ladder get him off (S125)': () => {
    const at = z => ({ x: 0, z }), ladder = { at: at(10), base: at(-10), edge: at(40), top: at(70), bottom: at(-40), height: 260, r: 24, face: 0 };
    const person = makePerson(scene), w = createWalker(person, { ladders: [ladder], blockers: createBlockers() });
    w.climb(ladder, 120);
    for (let i = 0; i < 200; i++) w.update(16);
    assert.equal(person.position.y, 120, 'he went up to where he was sent');
    assert.equal(w.climbing, true, 'and is still on the ladder, standing there');
    w.climbTo(50);
    for (let i = 0; i < 200; i++) w.update(16);
    assert.equal(person.position.y, 50, 'sent lower, he goes down and stops');
    w.climbTo(260);
    for (let i = 0; i < 300 && w.climbing; i++) w.update(16);
    assert.equal(person.position.y, 260, 'sent to the top end he gets off at the top');
    assert.deepEqual([person.position.z], [70]);
    assert.equal(w.climbing, false);
    person.dispose();
  },
  'the hangar ship has a glass canopy you can see through and a pilot in the seat, hidden until someone is aboard (S174)': () => {
    const ship = buildHangarShip(scene, { cell: 40 });
    assert.ok(ship.pilot && ship.pilot.enabled === false, 'a pilot, hidden at first');
    assert.ok(scene.materials.some(m => m.alpha > 0 && m.alpha < 0.5), 'see-through glass');
    ship.dispose();
  },
  'the hangar canopy lifts its front on a rear hinge, and opened, its back stays well clear of the hold wall behind it (S181)': () => {
    const ship = buildHangarShip(scene, { cell: 40 });
    const glass = scene.meshes.filter(m => m.parent?.kind === 'cockpit' && m.parent.parent?.parent === ship), pivot = glass[0].parent;
    assert.ok(glass.length > 5, 'the glass and its frame hang off the hinge');
    assert.ok(glass.every(m => m.position.z >= -0.01), 'all of it lies ahead of the hinge: the hinge is at the back edge');
    ship.canopy.set(true, true);
    const turn = (a, [x, y, z]) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]; // (about x)
    const corners = glass.flatMap(m => {
      const { width: w, height: h, depth: d } = m.opts, out = [];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        const [x, y, z] = turn(m.rotation.x, [sx * w / 2, sy * h / 2, sz * d / 2]);
        out.push(turn(pivot.rotation.x, [x + m.position.x, y + m.position.y, z + m.position.z]));
      }
      return out;
    });
    const front = Math.max(...corners.map(([, y]) => y)), back = Math.min(...corners.map(([, , z]) => z));
    assert.ok(front > 30, 'open, the front swings up high');
    const wall = scene.meshes.find(m => m.name === 'cargo-bulkhead'), face = wall.position.z + wall.opts.depth / 2;
    assert.ok(pivot.position.z + back > face + 8, `its back swings to ${(pivot.position.z + back).toFixed(1)}, clear of the wall at ${face}`);
    ship.dispose();
  },

});
