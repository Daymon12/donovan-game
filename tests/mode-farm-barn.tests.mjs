// Tests the buildings on chicken planet (S309-S312, S317): the farm starts with them standing (src/modes/farm/arrival.js, S617: nothing is
// built on the planet itself), each drawn and solid (src/kit/farm-buildings.js, src/kit/site/placed.js), kept in the dock's save; a tap
// on the barn opens a white spot for each kind of seed in front of its door (src/kit/site/building-taps.js); the chickens of the old
// station pen live in the farm's pen; and what a building costs, for the board (src/core/storage.js buildPlaced).
import { run, assert, visit, touch, stock, steps, newSave, rigAboard, RULES } from './helpers/farm-world.mjs';

const { placedOf, storagesOf, logsIn, buildPlaced } = await import('../src/core/storage.js');
const { SHAPES, FARM_KINDS } = await import('../src/kit/farm-buildings.js');
const { pennedIn } = await import('../src/modes/farm/coop.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');
const { PARKING_IDS } = await import('../src/kit/site/layout.js');

const real = (save = rigAboard(newSave())) => visit(save, { raised: false }); // (the farm as a new player finds it)
const meshes = (scene, name) => scene.meshes.filter(m => m.name === name);
const node = (s, kind) => s.placed.nodes().find(n => n.kind === kind);

run({
  'a new player finds the barn, the pen, the school, the military and a storage standing on the yard (S617)': () => {
    const { s } = real();
    assert.deepEqual(placedOf(s.station).map(b => b.kind).sort(), [...FARM_KINDS].sort());
    assert.deepEqual(s.placed.nodes().map(n => n.kind).sort(), [...FARM_KINDS].sort(), 'each is drawn');
    assert.equal(storagesOf(s.station).length, 1);
    assert.equal(s.storages.nodes().length, 1);
  },
  'each stands on flat dirt, clear of the others, the ship and its circles, the parking places and the trees (G31)': () => {
    const { s } = real(), boxes = [];
    const box = (at, w, d) => { const odd = Math.abs(Math.sin(at.turn ?? 0)) > 0.5; return { x: at.x, z: at.z, w: odd ? d : w, d: odd ? w : d }; };
    for (const b of placedOf(s.station)) boxes.push([b.kind, box(b, SHAPES[b.kind].w, SHAPES[b.kind].d)]);
    boxes.push(['storage', box(storagesOf(s.station)[0], 78, 42)]);
    const barn = boxes.find(([kind]) => kind === 'barn')[1], hay = { x: barn.x + 125, z: barn.z, w: 60, d: 60 }; // (its ball of hay, beside it)
    for (const [kind, b] of boxes) {
      assert.ok(s.ground.dirt(b), `${kind}: on flat tan`);
      for (let dx = -b.w / 2; dx <= b.w / 2; dx += 10) {
        for (let dz = -b.d / 2; dz <= b.d / 2; dz += 10) assert.ok(!s.plan.treeAt(b.x + dx, b.z + dz), `${kind}: no tree at ${dx}, ${dz}`);
      }
    }
    const others = [['ship', s.layout.box('ship')], ['jeep square', s.layout.jeepSpot()], ['trailer square', s.layout.trailerSpot()],
      ...PARKING_IDS.map(id => [id, s.layout.parkingSpot(id)])];
    const clear = (a, b) => Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2;
    for (const [kind, b] of boxes) if (kind !== 'barn') assert.ok(clear(hay, b), `the barn’s hay is clear of the ${kind}`);
    boxes.forEach(([kind, b], i) => [...boxes.slice(i + 1), ...others].forEach(([other, o]) => assert.ok(clear(b, o), `${kind} is clear of the ${other}`)));
  },
  'they are put up once: moved they stay moved, and one wrecked is not there again next time': () => {
    const { s, save, place } = real();
    placedOf(s.station).splice(placedOf(s.station).findIndex(b => b.kind === 'school'), 1);
    Object.assign(placedOf(s.station).find(b => b.kind === 'military'), { x: 5 });
    place.exit();
    const again = real(save);
    assert.deepEqual(placedOf(again.s.station).map(b => b.kind), ['barn', 'pen', 'military']);
    assert.equal(placedOf(again.s.station).find(b => b.kind === 'military').x, 5);
    assert.equal(save.stations[0].buildings, undefined, 'the big ship has none: buildings stay on their planet');
  },
  'a farm from before keeps its own barn, and gets only the kinds it has none of': () => {
    const save = rigAboard(newSave()), first = visit(save);
    placedOf(first.s.station).push({ id: 'barn-1', kind: 'barn', x: -60, z: 60, turn: 0 });
    first.place.exit();
    delete save.sites[TUNING.dockId].raised;
    const { s } = real(save);
    assert.equal(placedOf(s.station).filter(b => b.kind === 'barn').length, 1);
    assert.equal(placedOf(s.station).find(b => b.kind === 'barn').x, -60);
    assert.equal(placedOf(s.station).length, FARM_KINDS.length);
  },
  'the chickens that lived in the old station pen live in the farm’s pen now, all of them (S617, G9)': () => {
    const save = rigAboard(newSave());
    for (const id of ['a', 'b', 'c']) save.chickens.push({ id, color: 1, xp: 0, age: 1, at: 'pen' });
    const { s, place } = real(save), pen = placedOf(s.station).find(b => b.kind === 'pen'), penned = pennedIn(s.save, pen).map(c => c.id);
    assert.deepEqual(['a', 'b', 'c'].filter(id => !penned.includes(id)), [], 'all three (and the chicks they had since)');
    steps(place, 60);
    for (const id of ['a', 'b', 'c']) assert.ok(s.followers.has(id), `${id} walks about in it`);
    place.exit();
    for (const id of ['a', 'b', 'c']) assert.ok(save.chickens.some(c => c.id === id), `${id} is not lost`);
    assert.ok(save.chickens.every(c => c.at !== 'pen'), 'and they are at home there in the save');
  },
  'a leader hen that walks into the pen with him stays there, and its young go in with it (S186, S617)': () => {
    const save = rigAboard(newSave()), roam = { station: TUNING.dockId, x: 0, z: 0 };
    save.chickens.push({ id: 'lead', color: 1, xp: 18, age: 1, at: 'station', roam: { ...roam } },
      { id: 'young', color: 2, xp: 1, age: 1, at: 'station', roam: { ...roam, x: 20 } });
    const { s, place } = real(save), pen = placedOf(s.station).find(b => b.kind === 'pen'), hen = id => s.save.chickens.find(c => c.id === id);
    s.player.position.set(-230, 0, 20); // (on the yard outside the pen)
    s.followers.node('lead').position.set(-250, 0, 20);
    s.followers.node('young').position.set(-270, 0, 20);
    for (let i = 0; i < 60 && !hen('young').roam.leader; i++) { s.player.position.x += 1; place.update(16); }
    assert.equal(hen('young').roam.leader, 'lead', 'a young hen near it comes along');
    s.player.position.set(pen.x, 0, pen.z);
    s.followers.node('lead').position.set(pen.x + 10, 0, pen.z);
    steps(place, 4);
    assert.deepEqual([hen('lead').roam.pen, hen('young').roam.pen], [pen.id, pen.id]);
  },
  'the barn is solid, and the pen only on its fence, with a way in at its gate (S317)': () => {
    const { s, scene } = real(), barn = node(s, 'barn').entry, pen = node(s, 'pen').entry;
    const body = meshes(scene, 'barn-body')[0];
    assert.deepEqual([body.opts.width, body.opts.height, body.opts.depth], [170, 90, 90]);
    assert.ok(s.blockers.blocked(barn.x, barn.z), 'he walks round the barn');
    assert.ok(!s.blockers.blocked(barn.x, barn.z - SHAPES.barn.d), 'but not past its walls');
    for (const part of ['coop-body', 'pail', 'trough', 'pen-gate-rail']) assert.ok(meshes(scene, part).length > 0, part);
    assert.ok(s.blockers.blocked(pen.x - SHAPES.pen.w / 2, pen.z), 'the pen’s fence is solid');
    assert.ok(!s.blockers.blocked(pen.x, pen.z - SHAPES.pen.d / 2), 'but not at its gate');
    assert.ok(!s.blockers.blocked(pen.x, pen.z), 'nor inside');
  },
  'the school is blue and the military green, with round targets (S310, S311)': () => {
    const { scene } = real(), rgb = m => [1, 3, 5].map(i => parseInt(m.material.diffuseColor.hex.slice(i, i + 2), 16));
    assert.ok(meshes(scene, 'school-roof').some(m => rgb(m)[2] > rgb(m)[0]), 'a blue roof');
    assert.ok(meshes(scene, 'military-body').some(m => rgb(m)[1] > rgb(m)[0]), 'green');
    assert.ok(meshes(scene, 'target-ring').length >= 8, 'round targets beside it');
  },
  'a tap on the barn opens a white spot for each kind of seed before its door, nothing to build; tapped again it shuts (S312, S617)': () => {
    const world = real(), { s, scene } = world, barn = node(s, 'barn');
    touch(world, 'tap', barn);
    assert.deepEqual(s.seedSpots.spots().map(n => n.seed), ['seed-bag']);
    assert.ok(s.seedSpots.spots().every(n => n.position.z < barn.entry.z - SHAPES.barn.d / 2), 'in front of the door');
    assert.equal(scene.nodes.filter(n => n.kind === 'blueprint' || n.kind === 'workbench').length, 0, 'no workbench, nothing to build');
    touch(world, 'tap', barn);
    assert.equal(s.seedSpots.open, false);
  },
  'a building is paid in logs from the place’s storages, for the board to ask (S319, S320, S325)': () => {
    const { s } = visit(), cost = { barn: RULES.barnLogs, pen: RULES.penLogs, school: RULES.schoolLogs, military: RULES.militaryLogs };
    for (const [kind, logs] of Object.entries(cost)) {
      storagesOf(s.station).length = 0;
      stock(s, Math.max(0, logs - 1));
      if (logs) assert.equal(buildPlaced(s.save, s.station, kind, { x: 0, z: 0 }), false, `${kind}: too few logs`);
      storagesOf(s.station)[0].slots[0].count = logs;
      assert.equal(buildPlaced(s.save, s.station, kind, { x: 0, z: 0 }), true, kind);
      assert.equal(logsIn(s.station), 0, `${kind}: paid`);
    }
  },
});
