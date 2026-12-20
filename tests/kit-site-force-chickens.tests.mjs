// Tests that chickens are moved only with the Force (S418): a tap on a chicken never picks it up, wherever it is (the
// floor, a ship slot, the jeep's gun, a trailer box: src/kit/site/taps.js, src/kit/site/trailer.js, src/kit/site/inspection.js);
// a long press lifts any chicken, young ones too, and it lands where the finger lets go (src/kit/site/lift.js, src/kit/site/flock.js);
// getting into the jeep takes no chicken along (src/kit/site/jeep-flock.js); and a save with a chicken in his hands puts it back
// (src/core/save.js, src/core/home.js).
import { run, assert, enter, newSave, home, lists, upgrade } from './helpers/site-world.mjs';
import { load, SAVE_KEY } from '../src/core/save.js';

const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
const hen = (save, who) => save.chickens.find(c => c.id === who);
// A new save with a young hen walking about.
function withHen(xp = 3) {
  const save = newSave();
  save.chickens.push({ id: 'young', color: 1, xp, at: 'station', roam: { station: home.homeOf(save).id, x: -200, z: -380 } });
  return save;
}
const storage = text => ({ getItem: k => (k === SAVE_KEY ? text : null), setItem() {}, removeItem() {}, length: 0, key: () => null });

run({
  'a tap or double tap on a chicken never picks it up: on the floor, in a ship slot or on the jeep’s gun (S418)': () => {
    const { s, save, tap, doubleTap, byKind } = enter(withHen());
    tap(s.followers.node('young'));
    assert.equal(save.hands, null, 'a walking chicken stays put');
    assert.equal(hen(save, 'young').at, 'station');
    const i = save.ship.slots.findIndex(x => x?.who), who = save.ship.slots[i].who;
    tap(byKind('slot').find(n => n.slot === i));
    doubleTap(byKind('slot').find(n => n.slot === i));
    assert.equal(save.hands, null, 'a ship slot’s chicken stays in its box');
    assert.equal(save.ship.slots[i].who, who);
    const jeep = s.jeepKit.jeep;
    s.player.position.set(jeep.position.x - 80, 0, jeep.position.z);
    tap(jeep.hen, jeep.position);
    assert.equal(save.hands, null, 'the jeep’s chicken stays on the gun');
    assert.equal(hen(save, 'jeep').at, 'jeep');
  },
  'a long press lifts a young chicken with the Force, and it lands where the finger lets go (S418)': () => {
    const { s, save, gesture, moveTo, setDown, place } = enter(withHen());
    gesture('hold', s.followers.node('young'));
    assert.equal(s.force.active, true, 'a young hen is lifted, not scared off');
    assert.equal(save.hands?.who, 'young');
    assert.equal(s.player.carrying, false, 'it floats, not in his arms');
    const floating = s.cargo.nodes().find(n => n.kind === 'held'), goal = { x: -100, z: -300 };
    moveTo(floating, goal.x, goal.z);
    setDown();
    steps(place, 30);
    assert.equal(s.force.active, false);
    assert.equal(save.hands, null);
    assert.equal(hen(save, 'young').at, 'station', 'set down on the floor');
    assert.ok(Math.hypot(hen(save, 'young').roam.x - goal.x, hen(save, 'young').roam.z - goal.z) < 60, 'where it was let go');
  },
  'a tap on a trailer box never takes a chicken out; the Force can, and a tap elsewhere puts it back (S418)': () => {
    const save = newSave(), station = home.homeOf(save);
    save.chickens.push({ id: 'young', color: 1, xp: 0, at: 'trailer' });
    const trailer = station.trailer ?? (station.trailer = { hitched: false, slots: [null, null, null, null] });
    trailer.slots[0] = { item: 'chicken', count: 1, who: 'young' };
    const { s, tap, doubleTap, gesture, scene, place } = enter(save);
    const box = s.trailer.node.getChildren?.().find(n => n.kind === 'trailer-box') ?? scene.nodes.find(n => n.kind === 'trailer-box');
    tap(box);
    const circle = s.inspection.nodes().find(n => n.kind === 'crate-item');
    assert.ok(circle, 'its circles open');
    doubleTap(circle);
    assert.equal(save.hands, null, 'a double tap on the chicken’s circle leaves it in the box');
    gesture('hold', circle);
    assert.equal(save.hands?.who, 'young', 'the Force lifts it out');
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.name === 'floor'), pickedPoint: { x: 0, y: 0, z: -420 } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    steps(place, 30);
    assert.equal(save.hands, null);
    assert.ok(home.homeOf(save).trailer.slots.some(b => b?.who === 'young' || b?.companions?.includes('young')), 'back in the trailer');
  },
  'getting into the jeep while the Force holds a chicken takes no chicken along (S418)': () => {
    const { s, save, place } = enter(withHen());
    assert.equal(s.flock.take('young'), true);
    s.jeepKit.board();
    steps(place, 30);
    assert.equal(s.jeepKit.seats.seatOf('young'), null, 'not in a seat');
  },
  'a save with a chicken in his hands puts it back onto the floor (S418)': () => {
    const save = upgrade(withHen());
    Object.assign(hen(save, 'young'), { at: 'hands' });
    save.hands = { item: 'chicken', count: 1, who: 'young' };
    const back = load(lists, storage(JSON.stringify(save)));
    assert.equal(back.hands, null);
    assert.equal(hen(back, 'young').at, 'station', 'it walks about');
    assert.equal(hen(back, 'young').roam.station, home.homeOf(back).id);
    const jeep = structuredClone(save);
    jeep.hands = { item: 'chicken', count: 1, who: 'jeep' };
    hen(jeep, 'jeep').at = 'hands';
    assert.equal(hen(load(lists, storage(JSON.stringify(jeep))), 'jeep').at, 'jeep', 'the jeep’s own goes back to the jeep');
  },
});
