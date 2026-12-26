// Tests picking several things and keeping them as a group, up in build mode (src/kit/site/squad.js, src/kit/site/squad-mark.js,
// src/core/squads.js): the main button held draws a lasso with the crosshair, a click then adds or takes out one more, the count
// button keeps them as a group, and a click on one of a group lifts them all, which are set down together or not at all.
import { run, assert, enter } from './helpers/site-world.mjs';
import { inLasso } from '../src/kit/site/squad.js';
import { keepTogether, squadOf, partOf } from '../src/core/squads.js';

const { looseOf, homeOf } = await import('../src/core/home.js');
const { closeBoard, openBoard } = await import('../src/core/board.js');
const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Up in the air over open floor with only these things to pick, laid round the pointer: [item, x, z] each.
function up(things = [], kinds = ['loose-item']) {
  const w = enter(), { s, save, place, scene } = w, p = s.player.position, floor = looseOf(homeOf(save));
  Object.defineProperty(scene, 'transformNodes', { get: () => scene.nodes, configurable: true });
  steps(place, 2);
  [p.x, p.z, s.player.rotation.y] = [-300, -700, 0];
  const { blocked } = s.blockers;
  s.blockers.blocked = () => false;
  const own = s.scannerStick.things;
  s.scannerStick.things = () => own().filter(n => kinds.includes(n.kind));
  floor.splice(0);
  s.cargo.refresh();
  s.hands.zoom.select(0);
  steps(place, 250);
  const mid = s.pointer();
  things.forEach(([item, x, z]) => floor.push({ item, count: 1, single: true, x: Math.round(mid.x + x), z: Math.round(mid.z + z) }));
  s.cargo.refresh();
  steps(place, 30);
  const button = () => s.hands.mainStick(), at = item => ({ ...floor.find(c => c.item === item) });
  // (moves him so the pointer is over that spot, and gives the crosshair time to go there)
  const go = (x, z) => {
    const now = s.pointer(), dx = (mid.x + x - now.x) / 20, dz = (mid.z + z - now.z) / 20;
    for (let i = 0; i < 20; i++) { p.x += dx; p.z += dz; steps(place, 1); }
    steps(place, 30);
  };
  return { ...w, blocked, p, floor, mid, go, at, icon: () => s.hands.icon('two'),
    click() { button().down(0, 0); steps(place, 2); button().up(); steps(place, 2); },
    // (round from where the pointer is to the corner x, z, and let go)
    lasso(x, z) {
      const now = s.pointer(), a = now.x - mid.x, b = now.z - mid.z;
      button().down(0, 0);
      steps(place, 20);
      for (const [u, v] of [[x, b], [x, z], [a, z]]) go(u, v);
      button().up();
      steps(place, 2);
    } };
}
const THREE = [['log', 0, 60], ['rock', 60, 60], ['egg', 150, 60]];

run({
  'what the lasso goes round is in it, and what its line runs over; nothing beside it': () => {
    const loop = [[0, 0], [100, 0], [100, 100], [0, 100]].map(([x, z]) => ({ x, z }));
    assert.ok(inLasso(loop, { x: 50, z: 50 }) && !inLasso(loop, { x: 150, z: 50 }) && !inLasso(loop, { x: -10, z: 50 }));
    assert.ok(inLasso(loop, { x: 108, z: 50 }, 10), 'the line runs over its edge');
    assert.ok(inLasso([...loop, ...loop], { x: 50, z: 50 }), 'round it twice');
    assert.ok(!inLasso(loop, { x: -8, z: 50 }, 10), 'the side not drawn yet only closes it');
    assert.ok(!inLasso([], { x: 0, z: 0 }, 10));
  },
  'held, the button draws a lasso and all in it stay picked; a click adds one more or takes one out; nothing is lifted': () => {
    const w = up(THREE), { s, go, icon } = w;
    assert.equal(icon(), '', 'no button with nothing picked');
    go(-40, 20);
    w.lasso(80, 90);
    assert.ok(!s.force.active, 'letting go lifts nothing');
    assert.equal(s.squad.size, 2);
    assert.equal(icon(), 'group:2');
    go(150, 60);
    w.click();
    assert.equal(icon(), 'group:3', 'one more');
    assert.ok(!s.force.active);
    w.click();
    assert.equal(icon(), 'group:2', 'and out again');
    assert.equal(s.squad.marked().length, 2, 'each picked thing is marked');
    s.hands.press('undo');
    assert.equal(s.squad.size, 0, 'undo lets them all go');
    assert.equal(icon(), '');
  },
  'a quick click is still a click, and while the button is held the count shows what the lasso has': () => {
    const w = up(THREE), { s, go, place, at } = w;
    go(-20, 40);
    const b = s.hands.mainStick();
    b.down(0, 0);
    steps(place, 20);
    go(80, 65);
    const { line } = s.squad;
    assert.ok(far(line[0], at('log')) < 1 && far(line.at(-1), s.pointer()) < 13 && line.length > 4, 'drawn from the thing the crosshair was on');
    assert.ok(far(s.loftMark.node.position, s.pointer()) < 3, 'the crosshair draws it');
    assert.equal(w.icon(), 'group:2');
    b.up();
    s.hands.press('undo');
    go(0, 60);
    w.click();
    assert.ok(s.force.active, 'lifted');
  },
  'the button is lit all the time up there: a lasso with nothing under the crosshair, the scanner on a thing': () => {
    const { s, go, place } = up(THREE), b = s.hands.mainStick();
    go(0, 60);
    assert.ok(s.aim.selected && !b.idle);
    assert.equal(s.hands.icon('main'), 'scanner');
    go(-150, -60);
    assert.ok(!s.aim.selected && !b.idle, 'lit though there is nothing to lift');
    assert.equal(s.hands.icon('main'), 'lasso');
    go(0, 60);
    b.down(0, 0);
    steps(place, 60);
    assert.equal(s.squad.line, null, 'held still it draws nothing');
    b.up();
    assert.ok(s.force.active, 'a slow click is a click');
    assert.equal(s.hands.icon('main'), 'scanner');
  },
  'the count button keeps them as a group; the crosshair on one shows them all, and a click lifts them all, down again together': () => {
    const w = up(THREE), { s, save, go, at, place } = w, was = { log: at('log'), rock: at('rock'), egg: at('egg') };
    go(-40, 20);
    w.lasso(80, 90);
    s.hands.press('two');
    assert.ok(s.squad.size === 0 && at('log').group && at('log').group === at('rock').group && !at('egg').group);
    go(0, 60);
    assert.equal(w.icon(), 'group:2', 'the crosshair on one of them: how many');
    assert.equal(s.squad.marked().length, 2);
    w.click();
    assert.ok(s.force.active && s.tray.size === 2, 'both up');
    assert.equal(w.icon(), 'group:2');
    assert.equal(s.hands.icon('one'), '', 'a group does not turn');
    go(0, -90);
    steps(place, 60);
    assert.equal(s.aim.landings.length, 2, 'squares under each');
    w.click();
    assert.ok(!s.force.active && !save.hands);
    const by = item => ({ x: at(item).x - was[item].x, z: at(item).z - was[item].z });
    assert.ok(far(by('log'), { x: 0, z: 0 }) > 60 && far(by('log'), by('rock')) < 2, `${JSON.stringify([by('log'), by('rock')])}`);
    assert.ok(far(at('egg'), was.egg) < 1 && at('log').group === at('rock').group, 'still a group');
    s.hands.press('undo');
    assert.ok(far(at('log'), was.log) < 2 && far(at('rock'), was.rock) < 2, 'one undo puts both back');
  },
  'one of the group cannot go there: only its square is red, and a click sets none of them down': () => {
    const w = up(THREE), { s, go, place } = w;
    go(-40, 20);
    w.lasso(80, 90);
    s.hands.press('two');
    go(0, 60);
    w.click();
    go(0, -60);
    steps(place, 30);
    const [first, second] = s.aim.landings.map(l => l.at.x), edge = (first + second) / 2, right = Math.max(first, second);
    s.blockers.blocked = x => x > edge;
    steps(place, 30);
    assert.deepEqual(s.aim.landings.map(l => l.ok), [first !== right, second !== right]);
    w.click();
    assert.ok(s.force.active && s.tray.size === 2, 'all still up');
  },
  'on a group the count button splits it, its things still picked; pressed again they are a group; a tap lifts just one': () => {
    const w = up(THREE), { s, go, at } = w;
    go(-40, 20);
    w.lasso(80, 90);
    s.hands.press('two');
    go(0, 60);
    s.hands.press('two');
    assert.ok(!at('log').group && !at('rock').group && s.squad.size === 2);
    s.hands.press('two');
    assert.ok(at('log').group && s.squad.size === 0);
    s.hands.press('undo');
    assert.ok(!at('log').group, 'undo takes the group back');
    s.hands.press('undo');
    assert.ok(at('log').group && at('log').group === at('rock').group, 'and the split');
    s.scannerStick.take(s.aim.selected);
    assert.ok(s.force.active && s.tray.size < 2, 'just the one');
  },
  'picking one of a group picks them all': () => {
    const w = up(THREE), { s, go } = w;
    go(-40, 20);
    w.lasso(80, 90);
    s.hands.press('two');
    go(150, 60);
    w.lasso(180, 90);
    assert.equal(s.squad.size, 1);
    go(0, 60);
    w.click();
    assert.equal(s.squad.size, 3);
  },
  'vehicles, buildings and boxes go in a group; chickens, crops and capsules do not': () => {
    const { s, save } = up(), station = homeOf(save);
    assert.equal(partOf(station, { kind: 'jeep' }), 'jeep');
    assert.equal(partOf(station, { kind: 'chicken', who: 'c1' }), null);
    assert.equal(partOf(station, { kind: 'crop', key: '1,1' }), null);
    looseOf(station).push({ item: 'capsule', count: 1, single: true, x: 0, z: 0 });
    assert.equal(partOf(station, { kind: 'loose-item', loose: looseOf(station).length - 1 }), null);
    station.storages = [{ x: 0, z: 0, slots: [] }];
    assert.equal(partOf(station, { kind: 'storage', storage: 0 }), station.storages[0]);
    keepTogether(save, station, ['jeep', station.storages[0]]);
    assert.equal(squadOf(station, 'jeep'), squadOf(station, station.storages[0]));
    s.jeepKit.park.put?.({ x: 100, z: 100 });
    assert.equal(squadOf(station, 'jeep'), station.storages[0].group, 'driven or parked it is still in it');
  },
  'a vehicle and a log in one group go together': () => {
    const w = up([['log', 0, 60]], ['loose-item', 'cruiser']), { s, save, go, place, floor } = w, station = homeOf(save);
    const at = { x: Math.round(w.mid.x + 150), z: Math.round(w.mid.z + 60), turn: 0 };
    s.cruiser.lift();
    assert.ok(s.cruiser.placeLifted(at));
    s.cruiser.finishLift();
    steps(place, 5);
    keepTogether(save, station, ['cruiser', floor[0]]);
    const was = { ...floor[0] };
    go(0, 60);
    w.click();
    assert.equal(s.tray.size, 2);
    go(-200, -160); // (well away from its own parking space)
    steps(place, 40);
    assert.ok(s.aim.landings.every(l => l.ok), JSON.stringify([s.aim.spot, s.aim.landings]));
    w.click();
    assert.ok(!s.force.active);
    const dx = floor[0].x - was.x, dz = floor[0].z - was.z;
    assert.ok(Math.hypot(dx, dz) > 60 && far(station.cruiser.at, { x: at.x + dx, z: at.z + dz }) < 3, JSON.stringify(station.cruiser.at));
  },
  'a tractor floats along with its two boxes, and they all go down and come back together, with nothing let through': () => {
    const w = up([['log', 0, 60], ['egg', 0, 115]], ['loose-item', 'crate', 'tractor']), { s, save, go, place, floor } = w, station = homeOf(save);
    const at = { x: Math.round(w.mid.x - 50), z: Math.round(w.mid.z + 130), turn: 0 }, node = s.tractor.node;
    s.blockers.blocked = w.blocked;
    s.tractor.lift();
    assert.ok(s.tractor.placeLifted(at));
    s.tractor.finishLift();
    steps(place, 5);
    keepTogether(save, station, ['tractor', floor[0], floor[1]]);
    const was = floor.map(c => ({ ...c })), moved = () => [['log', 0], ['egg', 1]].map(([item, i]) => {
      const now = floor.find(c => c.item === item);
      return [now.x - was[i].x, now.z - was[i].z].map(Math.round);
    });
    go(0, 60);
    w.click();
    assert.equal(s.tray.size, 3);
    go(-200, -160);
    steps(place, 40);
    const float = s.player.forceTarget.position;
    assert.ok(far(node.position, { x: float.x - 50, z: float.z + 70 }) < 3, `it floats beside the held one: ${node.position.x}, ${node.position.z}`);
    assert.ok(s.aim.landings.every(l => l.ok), JSON.stringify(s.aim.landings));
    w.click();
    const [log, egg] = moved(), gone = { x: at.x + log[0], z: at.z + log[1] };
    assert.ok(Math.hypot(...log) > 100 && far({ x: log[0], z: log[1] }, { x: egg[0], z: egg[1] }) < 2, JSON.stringify([log, egg]));
    assert.ok(far(station.tractor.at, gone) < 3 && far(node.position, gone) < 3, JSON.stringify([station.tractor.at, gone]));
    s.hands.press('undo');
    assert.deepEqual(moved(), [[0, 0], [0, 0]]);
    assert.ok(far(station.tractor.at ?? s.layout.parkingOf('tractor'), at) < 3, JSON.stringify(station.tractor.at));
  },
  'a group goes into the capsule with the board and comes out of it still a group': () => {
    const { save } = up(), station = homeOf(save), origin = { x: 0, z: 0 };
    looseOf(station).push({ item: 'log', count: 1, single: true, x: 10, z: 10 });
    station.jeep = { at: 'floor', x: 50, z: 50, turn: 0 };
    keepTogether(save, station, ['jeep', looseOf(station).at(-1)]);
    const id = station.jeep.group;
    station.pod = { item: 'capsule', count: 1, single: true };
    assert.ok(closeBoard(save, station, origin, { vehicles: { jeep: { x: 50, z: 50, turn: 0 } }, inside: () => true }));
    [station.pod, save.hands] = [save.hands, null];
    openBoard(save, station, origin);
    assert.ok(id && station.jeep.group === id && looseOf(station).some(c => c.item === 'log' && c.group === id));
  },
});
