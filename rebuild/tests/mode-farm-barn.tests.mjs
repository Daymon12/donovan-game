// Tests chicken planet's barn and what it builds (S309-S312, S319, S320, S325): the dock's workbench (src/kit/site/workbench.js) shows
// a red barn model, grey until the planet's storages hold 50 logs, and dragged out with the Force onto dirt a big red barn stands there
// (src/kit/farm-buildings.js, kept in the dock's save by src/core/storage.js buildPlaced, drawn and made solid by
// src/kit/site/placed.js); a tap on the barn opens its own white spots in front of its door: the pen (20 logs), the school and the
// military, each built beside it the same way.
import { run, assert, visit, touch, forceDrag, stock, bench, RULES, squareOf } from './helpers/farm-world.mjs';

const { placedOf, logsIn } = await import('../src/core/storage.js');
const { SHAPES } = await import('../src/kit/farm-buildings.js');

const BARN_AT = { x: -60, z: 60 }; // (flat tan on the map's yard, clear of the trees placed in it, G31)
const barnSpot = (world, kind) => {
  const { s } = world, barn = s.placed.nodes().find(n => n.entry.kind === 'barn');
  if (s.workbench.at !== barn) touch(world, 'tap', barn);
  return s.workbench.models().find(n => n.building === kind);
};
// A world with a barn built where BARN_AT is, and logs left over in the storages.
function withBarn(logs = 0) {
  const world = visit(), { s } = world;
  stock(s, RULES.barnLogs + logs);
  forceDrag(world, bench(world, 'barn'), BARN_AT);
  assert.equal(placedOf(s.station).length, 1, 'the barn is built');
  return world;
}
const meshes = (scene, name) => scene.meshes.filter(m => m.name === name);

run({
  'the dock’s workbench shows a red barn, grey without 50 logs and nothing is built from it (S325)': () => {
    const world = visit(), { s } = world;
    stock(s, RULES.barnLogs - 1);
    const model = bench(world, 'barn');
    assert.ok(model, 'a barn spot at the dock’s bench');
    assert.equal(model.affordable, false, 'grey');
    forceDrag(world, model, BARN_AT);
    assert.equal(placedOf(s.station).length, 0);
    assert.equal(logsIn(s.station), RULES.barnLogs - 1, 'nothing paid');
  },
  'with 50 logs the barn is dragged out onto dirt and a big red barn stands there, the size of the old farm’s (S309, S325)': () => {
    const world = withBarn(), { s, scene } = world;
    const [barn] = placedOf(s.station);
    assert.deepEqual([barn.kind, barn.x, barn.z], ['barn', BARN_AT.x, BARN_AT.z]);
    assert.equal(logsIn(s.station), 0, 'paid 50 logs');
    const node = s.placed.nodes()[0];
    assert.equal(node.kind, 'barn');
    const body = meshes(scene, 'barn-body').find(m => m.parent === node);
    assert.deepEqual([body.opts.width, body.opts.height, body.opts.depth], [170, 90, 90]);
    assert.ok(s.blockers.blocked(BARN_AT.x, BARN_AT.z), 'he walks round it');
    assert.ok(!s.blockers.blocked(BARN_AT.x, BARN_AT.z - SHAPES.barn.d), 'but not past its walls');
  },
  'the barn is built only on dirt: over the grass nothing is built and nothing is paid (S298)': () => {
    const world = visit(), { s } = world;
    stock(s, RULES.barnLogs);
    forceDrag(world, bench(world, 'barn'), squareOf(s, 'green')); // (over the map's grass, S397)
    assert.equal(placedOf(s.station).length, 0);
    assert.equal(logsIn(s.station), RULES.barnLogs);
  },
  'a tap on the barn opens its white spots in front of its door: the pen, school, military and a seed bag; tapped again they shut (S312, S319)': () => {
    const world = withBarn(), { s } = world, barn = s.placed.nodes()[0];
    touch(world, 'tap', barn);
    assert.equal(s.workbench.at, barn);
    const spots = s.workbench.models();
    assert.deepEqual(spots.map(n => n.building), ['pen', 'school', 'military', 'seed-bag']);
    assert.ok(spots.every(n => n.position.z < BARN_AT.z - SHAPES.barn.d / 2), 'in front of the door');
    assert.ok(spots.slice(0, 3).every(n => !n.affordable), 'no logs left: grey');
    assert.ok(spots[3].affordable, 'seed bags are free');
    assert.equal(s.workbench.tools().length, 0, 'the tools stay at the dock’s bench');
    touch(world, 'tap', barn);
    assert.equal(s.workbench.open, false);
  },
  'the pen costs 20 logs from the barn: dragged out on dirt it stands there with its fence, coop, pail and trough (S320, S317)': () => {
    const world = withBarn(RULES.penLogs), { s, scene } = world;
    const spot = barnSpot(world, 'pen');
    assert.equal(spot.affordable, true);
    forceDrag(world, spot, { x: 120, z: -180 });
    const pen = placedOf(s.station).find(b => b.kind === 'pen');
    assert.deepEqual([pen.x, pen.z], [120, -180]);
    assert.equal(logsIn(s.station), 0);
    for (const part of ['coop-body', 'pail', 'trough', 'pen-gate-rail']) assert.ok(meshes(scene, part).length > 0, part);
    assert.ok(s.blockers.blocked(120 - SHAPES.pen.w / 2, -180), 'its fence is solid');
    assert.ok(!s.blockers.blocked(120, -180 - SHAPES.pen.d / 2), 'but not at its gate');
    assert.ok(!s.blockers.blocked(-170, -10), 'nor inside');
  },
  'the school (blue) and the military (green, with round targets) are built from the barn beside it (S310, S311, S319)': () => {
    const world = withBarn(RULES.schoolLogs + RULES.militaryLogs), { s, scene } = world;
    forceDrag(world, barnSpot(world, 'school'), { x: 180, z: 0 }); // (both on flat tan, G31)
    forceDrag(world, barnSpot(world, 'military'), { x: -120, z: -180 });
    assert.deepEqual(placedOf(s.station).map(b => b.kind), ['barn', 'school', 'military']);
    const rgb = m => [1, 3, 5].map(i => parseInt(m.material.diffuseColor.hex.slice(i, i + 2), 16));
    assert.ok(meshes(scene, 'school-roof').some(m => rgb(m)[2] > rgb(m)[0]), 'a blue roof');
    assert.ok(meshes(scene, 'military-body').some(m => rgb(m)[1] > rgb(m)[0]), 'green');
    assert.ok(meshes(scene, 'target-ring').length >= 8, 'round targets beside it');
  },
  'what the barn built stays on the planet when he goes home and comes back (S217)': () => {
    const world = withBarn(RULES.penLogs), { s, save, place } = world;
    forceDrag(world, barnSpot(world, 'pen'), { x: 120, z: -180 });
    place.exit();
    const again = visit(save);
    assert.deepEqual(again.s.placed.nodes().map(n => n.kind), ['barn', 'pen']);
    assert.equal(save.stations[0].buildings, undefined, 'the station has none: buildings stay on their planet');
  },
});
