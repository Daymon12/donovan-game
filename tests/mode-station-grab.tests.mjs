// Tests his favourites picked up from their circles on the new station's deck (src/modes/station/grab.js, src/modes/station/stock.js,
// src/modes/station/favorites.js): with the crosshair up in build mode, and with the capture circle into the mini-capsules.
import { assert } from './helpers/site-world.mjs';
import { ready } from './helpers/station-world.mjs';
import { STATION_ID } from '../src/modes/station/store.js';
import { TUNING } from '../src/modes/station/tuning.js';
import { K } from '../src/modes/station/index.js';

async function up(names) {
  const world = await ready(), { s, scene, put, frames } = world;
  Object.defineProperty(scene, 'transformNodes', { get: () => scene.nodes, configurable: true });
  names.forEach((name, n) => s.favorites.put(n, name));
  put(6, 0.5, 'upper');
  s.site.zoomMode = 0;
  frames(120);
  assert.ok(s.walker.lofty);
  const take = n => { s.site.pointer = () => s.favorites.at(n); s.site.squad.take(s.favorites.nodes[n]); frames(3); return s.grab.holding; };
  // (the crosshair over a spot: he flies there; here it is put there)
  const aim = ({ x, z }) => { s.site.pointer = () => ({ x, z }); frames(200); };
  return { ...world, take, aim, mine: world.save.sites[STATION_ID] };
}

const cases = {
  async 'up in build mode a favourite is a thing to lift, an empty circle is not; on foot neither is'() {
    const { s, put, frames } = await up(['barn', null, 'chick']), things = () => s.site.scannerStick.things().filter(n => n.kind === 'favorite').length;
    assert.equal(things(), 2);
    s.site.zoomMode = 1;
    put(6, 0.5, 'upper');
    frames(300);
    assert.equal(things(), 0);
  },
  async 'lifted, it is one more at its full size; set down on a board it stands there, its circle still full, and undo takes it away'() {
    const { s, to, take, aim, mine } = await up(['school', 'chick']), had = mine.buildings.length, spot = to(13, -16);
    assert.equal(take(0), 'school');
    assert.equal(s.favorites.has(0), 'school');
    aim(spot);
    assert.ok(s.site.aim.landing.ok && s.site.aim.landing.cells.length > 1, 'its squares show');
    s.site.aim.turn();
    assert.ok(s.site.aim.setDown());
    assert.equal(mine.buildings.length, had + 1);
    const one = mine.buildings.at(-1);
    assert.ok(one.kind === 'school' && Math.hypot(one.x - spot.x, one.z - spot.z) < 60 && Math.abs(one.turn - Math.PI / 2) < 0.01, JSON.stringify(one));
    assert.ok(s.grab.holding === null && !s.site.force.active && s.favorites.has(0) === 'school');
    assert.equal(take(0), 'school');
    aim(spot);
    assert.ok(!s.site.aim.landing.ok && !s.site.aim.setDown(), 'not on top of the other');
    s.site.force.cancel();
    assert.equal(mine.buildings.length, had + 1);
    s.site.history.undo();
    assert.equal(mine.buildings.length, had);
  },
  async 'it does not go down on the bare deck; over an empty circle it moves there'() {
    const { s, take, aim } = await up(['barn', null]);
    take(0);
    aim({ x: s.favorites.at(0).x + 200 / K / 100, z: 0 });
    assert.ok(!s.site.aim.setDown());
    aim(s.favorites.at(1));
    assert.ok(s.site.aim.setDown());
    assert.deepEqual([s.favorites.has(0), s.favorites.has(1), s.grab.holding], [null, 'barn', null]);
  },
  async 'each click on a favourite adds one, any mix, up to five; the animals go down together, a little apart, and one undo takes them all back'() {
    const { s, to, take, aim, frames, save } = await up(['chick', 'chicken']), hens = save.chickens.length, click = () => s.site.aim.setDown();
    take(0);
    assert.ok(click() && click());
    aim(s.favorites.at(1));
    assert.ok(click() && click());
    assert.deepEqual(s.grab.names, ['chick', 'chick', 'chick', 'chicken', 'chicken']);
    assert.equal(s.site.squad.count, TUNING.favorites.most);
    click();
    assert.equal(s.grab.names.length, 5, 'full');
    aim(to(13, -16));
    const { cells, ok } = s.site.aim.landing;
    assert.ok(ok && cells.length === 5 && cells.every(c => c.round), 'a ring for each');
    assert.ok(click());
    frames(3);
    const five = save.chickens.slice(hens);
    assert.deepEqual(five.map(c => c.age < 1), [true, true, true, false, false]);
    five.forEach((a, i) => five.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.roam.x - b.roam.x, a.roam.z - b.roam.z) > 25)));
    assert.ok(s.grab.holding === null && !s.site.force.active);
    s.site.history.undo();
    assert.equal(save.chickens.length, hens);
  },
  async 'buildings go down one a click in the order he took them, the next one then in the air; undo puts back the last he took'() {
    const { s, to, take, aim, frames, mine, save } = await up(['school', 'chick', 'barn']), had = mine.buildings.length, hens = save.chickens.length;
    const click = () => { const did = s.site.aim.setDown(); frames(3); return did; };
    take(0);
    for (const n of [1, 2, 1, 0]) { aim(s.favorites.at(n)); click(); }
    assert.deepEqual(s.grab.names, ['school', 'chick', 'barn', 'chick', 'school']);
    assert.ok(s.site.letGoLast());
    assert.deepEqual(s.grab.names, ['school', 'chick', 'barn', 'chick']);
    aim(to(13, -16));
    assert.ok(s.site.aim.landing.cells.every(c => !c.round) && click());
    assert.ok(mine.buildings.at(-1).kind === 'school' && s.grab.holding === 'chick' && s.site.squad.count === 3);
    aim(to(9, -24));
    assert.ok(click() && save.chickens.length === hens + 2);
    assert.deepEqual(s.grab.names, ['barn']);
    aim(to(13, -16));
    assert.ok(!click() && s.grab.holding === 'barn', 'no room there: it stays up');
    s.site.force.cancel();
    frames(3);
    assert.ok(mine.buildings.length === had + 1 && !s.site.force.active);
    take(0);
    click();
    s.site.force.cancel();
    frames(3);
    assert.ok(!s.site.force.active && s.grab.names.length === 0, 'let go of, all are gone');
  },
  async 'the capture circle takes one of a chicken or a chick while the button is held, a barn not at all; thrown on a board it lives there'() {
    const { s, save, frames, to, put } = await ready(), [chick, barn] = [0, 1], army = s.site.armyThrow, pocket = army.pocket;
    s.favorites.put(chick, 'chick');
    s.favorites.put(barn, 'barn');
    const stand = n => { const { x, z } = s.favorites.at(n); s.player.position.set(x, s.favorites.y, z - 62); s.player.rotation.y = 0; s.level = 'upper'; };
    const had = pocket().length, hens = save.chickens.length;
    stand(chick);
    army.startCapture();
    frames(30);
    army.stopCapture();
    assert.equal(pocket().length, had + 1, 'one, however long he holds it');
    assert.ok(pocket().at(-1).age === 0 && s.favorites.has(chick) === 'chick');
    stand(barn);
    army.startCapture();
    frames(10);
    army.stopCapture();
    assert.equal(pocket().length, had + 1);
    const spot = to(13, -16);
    put(13, -12, 'upper');
    assert.ok(s.site.lives(spot.x, spot.z, pocket().at(-1)));
    const one = save.chickens.at(-1);
    assert.ok(save.chickens.length === hens + 1 && one.age === 0 && one.roam.station === STATION_ID && s.boards.at(one.roam.x, one.roam.z));
    s.site.lives(spot.x, spot.z, { color: 2, soldier: true, age: 1 });
    assert.ok(save.chickens.at(-1).color === 2 && save.chickens.at(-1).soldier);
    assert.equal(s.site.lives(0, 0, { age: 1 }), false, 'not on the deck');
  },
};

let passed = 0;
for (const [name, fn] of Object.entries(cases)) {
  try { await fn(); passed++; } catch (error) { console.log('not ok:', name); console.log(error.stack); process.exitCode = 1; }
}
console.log(`${passed} of ${Object.keys(cases).length} passed`);
