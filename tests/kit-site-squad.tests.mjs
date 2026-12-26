// Tests selecting things up in build mode, and what the buttons then do with them all (src/kit/site/squad.js, src/kit/site/squad-mark.js,
// src/core/squads.js): a click selects one or lets it go, a lasso selects all it goes round, a click on nothing lets all go; move lifts
// them all and sets them down together or not at all, rotate turns them round their middle, and the count keeps them as a group.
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
  return { ...w, blocked, p, floor, mid, go, at, icon: slot => s.hands.icon(slot), press: slot => { s.hands.press(slot); steps(place, 2); },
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
  'a click selects one more or lets it go, the lasso selects all it goes round, and a click on nothing lets all go; nothing is lifted': () => {
    const w = up(THREE), { s, go, icon } = w, right = () => ['one', 'two'].map(icon);
    assert.deepEqual(right(), ['', ''], 'no buttons with nothing selected');
    go(-40, 20);
    w.lasso(80, 90);
    assert.equal(s.squad.size, 2);
    assert.deepEqual(right(), ['rotate-right', 'move']);
    assert.equal(icon('three'), 'group:2');
    go(150, 60);
    w.click();
    assert.equal(s.squad.size, 3, 'one more');
    assert.equal(s.squad.marked().length, 3, 'each is marked');
    w.click();
    assert.equal(s.squad.size, 2, 'and let go again');
    go(-150, -90);
    w.click();
    assert.equal(s.squad.size, 0, 'on nothing: all let go');
    assert.deepEqual(right(), ['', '']);
    assert.equal(icon('three'), 'fence');
    go(0, 60);
    w.click();
    assert.ok(s.squad.size === 1 && !s.force.active && s.squad.marked().length === 1, 'selected, not lifted');
    assert.equal(icon('two'), 'move');
  },
  'a tap on the screen is a click there': () => {
    const { s, place } = up(THREE), [a, b] = s.cargo.nodes().filter(n => n.kind === 'loose-item'), tap = thing => s.aim.tap({ type: 'tap' }, thing);
    assert.ok(tap(a) && tap(b) && s.squad.size === 2 && !s.force.active);
    assert.ok(tap(a) && s.squad.size === 1);
    assert.ok(!tap({ kind: 'pod' }) && s.squad.size === 1, 'what cannot be moved does what it did');
    assert.ok(tap(null) && s.squad.size === 0);
    assert.ok(!tap(null), 'nothing to let go');
    steps(place, 2);
  },
  'a finger or the mouse drawn over the ground draws the lasso there, and he does not turn; held still it is a click': () => {
    const w = up(THREE), { s, place, mid } = w, way = s.loftWay.way, none = () => null;
    s.screenSpot = (x, y) => (y < 0 ? null : { x: mid.x + x, z: mid.z + y });
    const g = (type, x = 0, y = 0, thing = none) => { const his = s.aim.finger({ type, x, y }, thing); steps(place, 1); return his; };
    const line = points => points.forEach(([x, y]) => g('drag', x, y));
    assert.ok(g('dragStart', -40, 20));
    line([[80, 20], [80, 90], [-40, 90]]);
    assert.ok(far(s.squad.line[0], { x: mid.x - 40, z: mid.z + 20 }) < 1 && far(s.squad.tip, { x: mid.x - 40, z: mid.z + 90 }) < 1, 'under the finger');
    assert.equal(s.squad.marked().length, 2);
    assert.ok(g('dragEnd', -40, 90) && s.squad.size === 2 && !s.squad.line && !s.force.active);
    assert.equal(s.loftWay.way, way);
    g('dragStart', 100, 20);
    line([[200, 20], [200, 90], [100, 90]]);
    g('dragEnd', 100, 90);
    assert.equal(s.squad.size, 3, 'it adds');
    g('dragStart', -200, 0);
    line([[300, 0]]);
    g('release');
    assert.ok(!s.squad.line && !g('dragEnd', 300, 0) && s.squad.size === 3, 'a second finger lets it go');
    const [log] = s.cargo.nodes().filter(n => n.item === 'log');
    assert.ok(g('hold', 0, 60) && g('holdEnd', 0, 60, () => log) && s.squad.size === 2, 'a slow tap is a tap');
    assert.ok(!g('dragStart', 0, -5), 'nothing in the sky');
    w.press('two');
    assert.ok(!g('dragStart', 0, 0), 'not while he holds something: it turns him');
  },
  'while the button is held the lasso shows, from the thing the crosshair was on, and what it has is marked and counted': () => {
    const w = up(THREE), { s, go, place, at } = w;
    go(-20, 40);
    const b = s.hands.mainStick();
    b.down(0, 0);
    steps(place, 20);
    go(80, 65);
    const { line } = s.squad;
    assert.ok(far(line[0], at('log')) < 1 && far(line.at(-1), s.pointer()) < 13 && line.length > 4, 'drawn from the thing the crosshair was on');
    assert.ok(far(s.loftMark.node.position, s.pointer()) < 3, 'the crosshair draws it');
    assert.equal(w.icon('three'), 'group:2');
    assert.equal(s.squad.marked().length, 2);
    b.up();
    assert.ok(s.squad.size === 2 && !s.squad.line);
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
    assert.equal(s.squad.size, 1, 'a slow click is a click');
  },
  'the move button lifts all that is selected, and again sets them down; they stay selected, and one undo puts them all back': () => {
    const w = up(THREE), { s, save, go, at, place, press } = w, was = { log: at('log'), rock: at('rock'), egg: at('egg') };
    go(-40, 20);
    w.lasso(80, 90);
    press('two');
    assert.ok(s.force.active && s.tray.size === 2, 'both up');
    assert.deepEqual(['one', 'two', 'three'].map(w.icon), ['rotate-right', 'move', 'group:2']);
    assert.equal(s.squad.marked().length, 0, 'their squares show where they are');
    go(0, -90);
    steps(place, 60);
    assert.equal(s.aim.landings.length, 2, 'squares under each');
    press('two');
    assert.ok(!s.force.active && !save.hands);
    const by = item => ({ x: at(item).x - was[item].x, z: at(item).z - was[item].z });
    assert.ok(far(by('log'), { x: 0, z: 0 }) > 60 && far(by('log'), by('rock')) < 2, `${JSON.stringify([by('log'), by('rock')])}`);
    assert.ok(far(at('egg'), was.egg) < 1);
    assert.equal(s.squad.size, 2, 'still selected');
    press('undo');
    assert.ok(far(at('log'), was.log) < 2 && far(at('rock'), was.rock) < 2, 'one undo puts both back');
    assert.equal(s.squad.size, 2);
    press('two');
    go(0, -90);
    press('undo');
    assert.ok(!s.force.active && far(at('log'), was.log) < 2 && far(at('rock'), was.rock) < 2 && s.squad.size === 2, 'undo in the air puts them back');
  },
  'one of them cannot go there: only its square is red, and none are set down': () => {
    const w = up(THREE), { s, go, place, press } = w;
    go(-40, 20);
    w.lasso(80, 90);
    press('two');
    go(0, -60);
    steps(place, 30);
    const [first, second] = s.aim.landings.map(l => l.at.x), edge = (first + second) / 2, right = Math.max(first, second);
    s.blockers.blocked = x => x > edge;
    steps(place, 30);
    assert.deepEqual(s.aim.landings.map(l => l.ok), [first !== right, second !== right]);
    press('two');
    assert.ok(s.force.active && s.tray.size === 2, 'all still up');
  },
  'the rotate button turns all that is selected a quarter round its middle, on the ground too; four are all the way round': () => {
    const w = up(THREE), { s, save, go, at, press } = w, was = { log: at('log'), rock: at('rock') };
    go(-40, 20);
    w.lasso(80, 90);
    press('one');
    assert.ok(!s.force.active && !save.hands && s.squad.size === 2);
    const mid = { x: was.log.x + 30, z: was.log.z };
    assert.ok(far(at('log'), { x: mid.x, z: mid.z + 30 }) < 2 && far(at('rock'), { x: mid.x, z: mid.z - 30 }) < 2,
      JSON.stringify([was, at('log'), at('rock')]));
    assert.ok(Math.abs(at('log').turn - Math.PI / 2) < 0.01 && Math.abs(at('rock').turn - Math.PI / 2) < 0.01, 'each turns too');
    press('undo');
    assert.ok(far(at('log'), was.log) < 2 && far(at('rock'), was.rock) < 2 && !at('log').turn && !at('rock').turn, 'one undo');
    for (let i = 0; i < 4; i++) press('one');
    assert.ok(far(at('log'), was.log) < 3 && far(at('rock'), was.rock) < 3, `all the way round ${JSON.stringify([was, at('log'), at('rock')])}`);
    s.blockers.blocked = () => true;
    press('one');
    assert.ok(!s.force.active && far(at('log'), was.log) < 3 && far(at('rock'), was.rock) < 3 && s.squad.size === 2, 'no room: as it was');
  },
  'turned in the air they go round the held one, and undo in the air turns them back': () => {
    const w = up(THREE), { s, go, at, press, place } = w, was = { log: at('log'), rock: at('rock') };
    go(-40, 20);
    w.lasso(80, 90);
    press('two');
    go(0, -90);
    steps(place, 40);
    press('one');
    const [a, b] = s.aim.landings.map(l => l.at);
    steps(place, 5);
    const [c, d] = s.aim.landings.map(l => l.at);
    assert.ok(Math.abs(c.x - d.x) < 2 && Math.abs(Math.abs(c.z - d.z) - 60) < 2, JSON.stringify([a, b, c, d]));
    press('undo');
    assert.ok(far(at('log'), was.log) < 2 && far(at('rock'), was.rock) < 2 && !at('log').turn && !at('rock').turn);
  },
  'the count button keeps them as a group: selecting one selects them all; pressed again it splits them': () => {
    const w = up(THREE), { s, go, at, press, icon } = w;
    go(-40, 20);
    w.lasso(80, 90);
    press('three');
    assert.ok(at('log').group && at('log').group === at('rock').group && !at('egg').group && s.squad.size === 2);
    go(-150, -90);
    w.click();
    go(0, 60);
    assert.equal(s.squad.size, 0);
    w.click();
    assert.equal(s.squad.size, 2, 'one click, both');
    press('three');
    assert.ok(!at('log').group && !at('rock').group && s.squad.size === 2, 'split, still selected');
    press('undo');
    assert.ok(at('log').group && at('log').group === at('rock').group, 'undo takes the split back');
    go(150, 60);
    w.click();
    assert.equal(icon('three'), 'group:3');
    press('three');
    assert.ok(at('egg').group === at('log').group && at('rock').group === at('log').group, 'a bigger one');
  },
  'a capsule goes with the others; one that opens where it is set down is selected alone, and moves': () => {
    const w = up([['capsule', 0, 60], ['log', 60, 60]]), { s, go, press, floor } = w;
    go(60, 60);
    w.click();
    go(0, 60);
    w.click();
    assert.equal(s.squad.size, 2);
    go(-150, -90);
    w.click();
    floor.find(c => c.item === 'capsule').holds = { kind: 'board', vehicles: {}, hens: [], loose: [{ item: 'log', count: 1, x: 0, z: 0 }] };
    go(60, 60);
    w.click();
    go(0, 60);
    w.click();
    assert.ok(s.squad.size === 1 && !s.squad.turns && s.squad.marked()[0].item === 'capsule', 'alone');
    assert.deepEqual(['one', 'two'].map(w.icon), ['', 'move']);
    press('two');
    assert.ok(s.force.active);
    press('two');
    assert.ok(!s.force.active);
  },
  'vehicles, buildings, boxes, chickens, crops and capsules go in a group; what is in or on something does not': () => {
    const { s, save } = up(), station = homeOf(save);
    assert.equal(partOf(save, station, { kind: 'jeep' }), 'jeep');
    const hen = save.chickens[0], was = hen.at;
    hen.at = 'station';
    assert.equal(partOf(save, station, { kind: 'chicken', who: hen.id }), hen);
    hen.at = 'jeep';
    assert.equal(partOf(save, station, { kind: 'chicken', who: hen.id }), null, 'in the jeep');
    hen.at = was;
    assert.equal(partOf(save, station, { kind: 'slot', slot: 0 }), null);
    station.crops = { '1,1': { kind: 'chicken-hay', wet: false, ms: 0 } };
    assert.equal(partOf(save, station, { kind: 'crop', key: '1,1' }), station.crops['1,1']);
    looseOf(station).push({ item: 'capsule', count: 1, single: true, x: 0, z: 0 });
    assert.equal(partOf(save, station, { kind: 'loose-item', loose: looseOf(station).length - 1 }), looseOf(station).at(-1));
    station.storages = [{ x: 0, z: 0, slots: [] }];
    assert.equal(partOf(save, station, { kind: 'storage', storage: 0 }), station.storages[0]);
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
    w.press('two');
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
    w.press('two');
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
  'a vehicle turns with what is selected with it': () => {
    const w = up([['log', 200, -100]], ['loose-item', 'cruiser']), { s, save, go, place, floor, press } = w, station = homeOf(save);
    const at = { x: Math.round(w.mid.x + 350), z: Math.round(w.mid.z - 100), turn: 0 };
    s.cruiser.lift();
    assert.ok(s.cruiser.placeLifted(at));
    s.cruiser.finishLift();
    steps(place, 5);
    go(200, -100);
    w.click();
    go(350, -100);
    w.click();
    assert.equal(s.squad.size, 2);
    const mid = { x: (floor[0].x + at.x) / 2, z: at.z };
    press('one');
    const now = station.cruiser.at;
    assert.ok(far(now, { x: mid.x, z: mid.z - 75 }) < 3 && Math.abs(now.turn - Math.PI / 2) < 0.02, JSON.stringify([mid, now, floor[0]]));
    assert.ok(far(floor[0], { x: mid.x, z: mid.z + 75 }) < 3);
    press('undo');
    assert.ok(far(station.cruiser.at, at) < 3 && Math.abs(station.cruiser.at.turn) < 0.02, JSON.stringify(station.cruiser.at));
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
