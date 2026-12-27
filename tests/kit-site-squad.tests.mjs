// Tests picking things up in build mode (src/kit/site/squad.js, src/kit/site/squad-mark.js, src/kit/site/bounds.js, src/core/squads.js): a
// click lifts one at once, the button held selects all he flies into and lifts it as it is let go, and the next click sets them down
// together or not at all; the rotate button turns them in the air.
import { run, assert, enter } from './helpers/site-world.mjs';
import { boundsOf, touches } from '../src/kit/site/bounds.js';
import { frame } from '../src/kit/site/squad-mark.js';
import { partOf } from '../src/core/squads.js';

const { looseOf, homeOf } = await import('../src/core/home.js');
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
    // (the button held while the pointer goes over these spots, and let go)
    sweep(...spots) {
      button().down(0, 0);
      steps(place, 20);
      for (const [u, v] of spots) go(u, v);
      button().up();
      steps(place, 2);
    } };
}
const THREE = [['log', 0, 60], ['rock', 60, 60], ['egg', 150, 60]];

run({
  'the bounds of a thing are its own size, turned the way it stands; a pen is only run into at its edge': () => {
    const box = { x: 100, z: 50, turn: 0, w: 80, d: 20 }, at = (x, z) => ({ x, z });
    assert.ok(touches(box, at(139, 59)) && !touches(box, at(145, 50)) && touches(box, at(145, 50), 10) && !touches(box, at(100, 75), 10));
    const turned = { ...box, turn: Math.PI / 2 };
    assert.ok(touches(turned, at(100, 85)) && !touches(turned, at(135, 50)), 'turned a quarter');
    const pen = { x: 0, z: 0, turn: 0, w: 400, d: 400 };
    assert.ok(!touches(pen, at(0, 0), 12, true) && touches(pen, at(195, 0), 12, true) && touches(pen, at(205, 0), 12, true)
      && !touches(pen, at(230, 0), 12, true));
    const corner = (x, z) => ({ x, y: 0, z });
    const mesh = (vectorsWorld, more = {}) => ({ getTotalVertices: () => 8,
      getBoundingInfo: () => ({ boundingBox: { vectorsWorld } }), ...more });
    const node = { position: { x: 10, z: 0 }, rotation: { y: Math.PI / 2 }, getChildMeshes: () => [mesh([corner(0, -50), corner(40, 50)]),
      mesh([corner(900, 900)], { isVisible: false })] };
    const b = boundsOf(node);
    assert.ok(Math.abs(b.x - 20) < 0.01 && Math.abs(b.z) < 0.01 && Math.abs(b.w - 100) < 0.01 && Math.abs(b.d - 40) < 0.01, JSON.stringify(b));
    const { edge, rim } = frame(100, 40);
    assert.ok(edge.positions.length === 48 && rim.indices.length === 24 && Math.max(...edge.positions) > 50);
  },
  'a click lifts a thing at once and the next sets it down, with nothing selected after; on nothing he shakes his head': () => {
    const w = up(THREE), { s, go, at, icon, click } = w, right = () => ['one', 'two'].map(icon), was = at('log');
    let shakes = 0;
    s.player.explorer = { ...s.player.explorer, shakeHead: () => shakes++ };
    assert.deepEqual(right(), ['', ''], 'no buttons with nothing in the air');
    go(-150, -90);
    click();
    assert.ok(!s.force.active && shakes === 1);
    go(0, 60);
    click();
    assert.ok(s.force.active && !s.squad.holding, 'one click and it is up');
    assert.deepEqual([...right(), icon('three')], ['rotate-right', '', 'fence']);
    go(0, -90);
    click();
    assert.ok(!s.force.active && far(at('log'), was) > 60, 'the next sets it down');
    assert.deepEqual(right(), ['', '']);
    assert.equal(s.squad.marked().length, 0);
  },
  'a tap on the screen is a click there: it lifts a thing, and on it sets it down': () => {
    const { s, place } = up(THREE), [a, b] = s.cargo.nodes().filter(n => n.kind === 'loose-item'), tap = thing => s.aim.tap({ type: 'tap' }, thing);
    assert.ok(!tap({ kind: 'pod' }) && !tap(null) && !s.force.active, 'what cannot be moved does what it did');
    assert.ok(tap(a) && s.force.active);
    steps(place, 2);
    assert.ok(tap(b) && s.force.active && !s.squad.holding, 'elsewhere nothing happens');
    tap(s.player.forceTarget);
    assert.ok(!s.force.active);
  },
  'a finger or the mouse drawn over the ground selects what it runs over, and he does not turn; held still it is a click': () => {
    const w = up(THREE), { s, place, mid } = w, way = s.loftWay.way, none = () => null;
    s.screenSpot = (x, y) => (y < 0 ? null : { x: mid.x + x, z: mid.z + y });
    const g = (type, x = 0, y = 0, thing = none) => { const his = s.aim.finger({ type, x, y }, thing); steps(place, 1); return his; };
    assert.ok(!g('dragStart', 0, -5), 'nothing in the sky');
    g('dragStart', -200, 60);
    g('drag', 300, 60);
    assert.equal(s.squad.count, 3, 'however fast it goes');
    g('release');
    assert.ok(!s.squad.sweeping && !g('dragEnd', 300, 60) && !s.force.active && s.squad.count === 0, 'a second finger lets all go');
    assert.ok(g('dragStart', -60, 60));
    g('drag', 80, 60);
    assert.equal(s.squad.marked().length, 2);
    assert.ok(g('dragEnd', 80, 60) && s.force.active && s.tray.size === 2, 'let go, both are up');
    assert.equal(s.loftWay.way, way);
    assert.ok(!g('dragStart', 0, 0), 'none while he holds something');
    w.press('undo');
    steps(place, 5);
    const [log] = s.cargo.nodes().filter(n => n.item === 'log');
    assert.ok(g('hold', 0, 60) && g('holdEnd', 0, 60, () => log) && s.force.active && !s.squad.holding, 'a slow tap is a tap');
  },
  'with the button held what he runs into is selected, with blue bounds and counted on the button; let go, it is all lifted': () => {
    const w = up(THREE), { s, go, place, icon } = w, main = () => icon('main');
    go(-150, -90);
    assert.ok(s.squadMark.shown === 0 && main() === 'scanner');
    go(0, 60);
    assert.ok(s.squadMark.shown === 1 && main() === 'scanner', 'the one the crosshair is on has bounds, and is not counted yet');
    const b = s.hands.mainStick();
    b.down(0, 0);
    steps(place, 20);
    assert.equal(main(), 'scanner:1');
    go(60, 60);
    assert.ok(main() === 'scanner:2' && s.squadMark.shown === 2);
    go(60, -90);
    assert.ok(main() === 'scanner:2' && s.squadMark.shown === 2, 'they stay selected as he flies on');
    assert.ok(!s.scene?.meshes?.some(m => m.name === 'loft-beam' && m.isEnabled()), 'no line');
    b.up();
    steps(place, 2);
    assert.ok(s.force.active && s.tray.size === 2 && main() === 'scanner:2' && s.squadMark.shown === 0);
    w.press('undo');
    assert.equal(main(), 'scanner');
  },
  'what he flies past without running into it is not selected, and with nothing run into nothing is lifted': () => {
    const { s, go, sweep } = up(THREE);
    go(-150, -90);
    sweep([200, -90], [200, 10]);
    assert.ok(!s.force.active && s.squad.count === 0);
    go(-150, 10);
    sweep([30, 10], [30, 110]);
    assert.ok(!s.force.active, 'between two');
  },
  'the button is lit and shows the scanner all the time up there; held still it is a click': () => {
    const { s, go, place } = up(THREE), b = s.hands.mainStick();
    go(0, 60);
    assert.ok(s.aim.selected && !b.idle);
    assert.equal(s.hands.icon('main'), 'scanner');
    go(-150, -60);
    assert.ok(!s.aim.selected && !b.idle, 'lit though there is nothing to lift');
    assert.equal(s.hands.icon('main'), 'scanner');
    go(0, 60);
    b.down(0, 0);
    steps(place, 60);
    assert.ok(!s.squad.sweeping, 'held still it is no more than a click');
    b.up();
    assert.ok(s.force.active, 'a slow click is a click');
    assert.equal(s.hands.icon('main'), 'scanner:1');
  },
  'what he ran into is up as the button is let go; a click sets it all down, and one undo puts it all back': () => {
    const w = up(THREE), { s, save, go, at, place, press, click } = w, was = { log: at('log'), rock: at('rock'), egg: at('egg') };
    go(-40, 20);
    w.sweep([0, 60], [60, 60]);
    assert.ok(s.force.active && s.tray.size === 2, 'both up');
    assert.deepEqual(['one', 'two', 'three'].map(w.icon), ['rotate-right', '', 'fence']);
    assert.equal(s.squad.marked().length, 0, 'their squares show where they are');
    go(0, -90);
    steps(place, 60);
    assert.equal(s.aim.landings.length, 2, 'squares under each');
    click();
    assert.ok(!s.force.active && !save.hands && !s.squad.holding);
    const by = item => ({ x: at(item).x - was[item].x, z: at(item).z - was[item].z });
    assert.ok(far(by('log'), { x: 0, z: 0 }) > 60 && far(by('log'), by('rock')) < 2, `${JSON.stringify([by('log'), by('rock')])}`);
    assert.ok(far(at('egg'), was.egg) < 1);
    press('undo');
    assert.ok(far(at('log'), was.log) < 2 && far(at('rock'), was.rock) < 2, 'one undo puts both back');
    go(0, 60);
    click();
    assert.ok(s.force.active && !s.squad.holding, 'a click after it takes only the one');
    press('undo');
    go(-40, 20);
    w.sweep([0, 60], [60, 60]);
    go(0, -90);
    press('undo');
    assert.ok(!s.force.active && far(at('log'), was.log) < 2 && far(at('rock'), was.rock) < 2, 'undo in the air puts them back');
  },
  'one of them cannot go there: only its square is red, and none are set down': () => {
    const w = up(THREE), { s, go, place, click } = w;
    go(-40, 20);
    w.sweep([0, 60], [60, 60]);
    go(0, -60);
    steps(place, 30);
    const [first, second] = s.aim.landings.map(l => l.at.x), edge = (first + second) / 2, right = Math.max(first, second);
    s.blockers.blocked = x => x > edge;
    steps(place, 30);
    assert.deepEqual(s.aim.landings.map(l => l.ok), [first !== right, second !== right]);
    click();
    assert.ok(s.force.active && s.tray.size === 2, 'all still up');
  },
  'the rotate button turns all he holds a quarter: they go round the held one, and undo in the air turns them back': () => {
    const w = up(THREE), { s, go, at, press, place } = w, was = { log: at('log'), rock: at('rock') };
    go(-40, 20);
    w.sweep([0, 60], [60, 60]);
    go(0, -90);
    steps(place, 40);
    press('one');
    const [a, b] = s.aim.landings.map(l => l.at);
    steps(place, 5);
    const [c, d] = s.aim.landings.map(l => l.at);
    assert.ok(Math.abs(c.x - d.x) < 2 && Math.abs(Math.abs(c.z - d.z) - 60) < 2, JSON.stringify([a, b, c, d]));
    press('undo');
    assert.ok(far(at('log'), was.log) < 2 && far(at('rock'), was.rock) < 2 && !at('log').turn && !at('rock').turn);
    go(-40, 20);
    w.sweep([0, 60], [60, 60]);
    go(0, -90);
    steps(place, 40);
    press('one');
    steps(place, 5);
    w.click();
    assert.ok(!s.force.active && Math.abs(at('log').turn - Math.PI / 2) < 0.01 && Math.abs(at('rock').turn - Math.PI / 2) < 0.01, 'each turned too');
    assert.ok(Math.abs(Math.abs(at('log').z - at('rock').z) - 60) < 2, 'and set down that way round');
  },
  'a capsule goes with the others; one that opens where it is set down goes alone': () => {
    const w = up([['capsule', 0, 60], ['log', 60, 60]]), { s, go, press, click, floor } = w;
    go(-40, 20);
    w.sweep([0, 60], [60, 60]);
    assert.equal(s.tray.size, 2);
    press('undo');
    floor.find(c => c.item === 'capsule').holds = { kind: 'board', vehicles: {}, hens: [], loose: [{ item: 'log', count: 1, x: 0, z: 0 }] };
    go(-40, 20);
    w.sweep([0, 60], [60, 60]);
    assert.ok(s.force.active && !s.squad.holding, 'only the log');
    press('undo');
    go(0, 60);
    click();
    assert.ok(s.force.active);
    click();
    assert.ok(!s.force.active);
  },
  'vehicles, buildings, boxes, chickens, crops and capsules go together; what is in or on something does not': () => {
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
  },
  'a vehicle and a log go together': () => {
    const w = up([['log', 0, 60]], ['loose-item', 'cruiser']), { s, save, go, place, floor } = w, station = homeOf(save);
    const at = { x: Math.round(w.mid.x + 150), z: Math.round(w.mid.z + 60), turn: 0 };
    s.cruiser.lift();
    assert.ok(s.cruiser.placeLifted(at));
    s.cruiser.finishLift();
    steps(place, 5);
    const was = { ...floor[0] };
    go(-40, 0);
    w.sweep([0, 60], [150, 60]);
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
    const was = floor.map(c => ({ ...c })), moved = () => [['log', 0], ['egg', 1]].map(([item, i]) => {
      const now = floor.find(c => c.item === item);
      return [now.x - was[i].x, now.z - was[i].z].map(Math.round);
    });
    go(40, 20);
    w.sweep([0, 60], [0, 115], [-50, 130]);
    assert.equal(s.tray.size, 3);
    go(-200, -120);
    steps(place, 40);
    const float = s.player.forceTarget.position; // (the tractor, the nearest to where he let go)
    assert.ok(far(node.position, float) < 3, `the held one: ${node.position.x}, ${node.position.z}`);
    assert.ok(s.aim.landings.every(l => l.ok), JSON.stringify(s.aim.landings));
    w.click();
    const [log, egg] = moved(), gone = { x: at.x + log[0], z: at.z + log[1] };
    assert.ok(Math.hypot(...log) > 100 && far({ x: log[0], z: log[1] }, { x: egg[0], z: egg[1] }) < 2, JSON.stringify([log, egg]));
    assert.ok(far(station.tractor.at, gone) < 3 && far(node.position, gone) < 3, JSON.stringify([station.tractor.at, gone]));
    s.hands.press('undo');
    assert.deepEqual(moved(), [[0, 0], [0, 0]]);
    assert.ok(far(station.tractor.at ?? s.layout.parkingOf('tractor'), at) < 3, JSON.stringify(station.tractor.at));
  },
  'a vehicle turns with what is up with it': () => {
    const w = up([['log', 0, 60]], ['loose-item', 'cruiser']), { s, save, go, place, floor, press } = w, station = homeOf(save);
    const at = { x: Math.round(w.mid.x + 150), z: Math.round(w.mid.z + 60), turn: 0 };
    s.cruiser.lift();
    assert.ok(s.cruiser.placeLifted(at));
    s.cruiser.finishLift();
    steps(place, 5);
    go(-40, 0);
    w.sweep([0, 60], [150, 60]);
    press('one');
    go(-200, -160);
    steps(place, 40);
    assert.ok(s.aim.landings.every(l => l.ok), JSON.stringify(s.aim.landings));
    w.click();
    const now = station.cruiser.at;
    assert.ok(!s.force.active && Math.abs(Math.sin(now.turn)) > 0.99 && Math.abs(now.x - floor[0].x) < 3 && Math.abs(Math.abs(now.z - floor[0].z) - 150) < 3,
      JSON.stringify([now, floor[0]]));
    press('undo');
    assert.ok(far(station.cruiser.at, at) < 3 && Math.abs(station.cruiser.at.turn) < 0.02, JSON.stringify(station.cruiser.at));
  },
});
