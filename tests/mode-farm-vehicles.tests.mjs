// Tests where the vehicles are when he goes to chicken planet and back (S343, src/modes/farm/arrival.js, src/core/home.js jeepHere,
// src/core/trailer.js trailerOf, src/kit/site/jeep-park.js): each vehicle is in one place, the station's floor or parking space, the
// ship's hold, or a planet's dock, and stays there across door trips, flights and reloads. Only what is in the ship travels.
import { run, assert, newSave, lists, home, enter } from './helpers/station-world.mjs';
import { fakeStorage } from './helpers/fake-storage.mjs';

const farm = (await import('../src/modes/farm/index.js')).default;
const { TUNING } = await import('../src/modes/farm/tuning.js');
const { load, write } = await import('../src/core/save.js');
const { trailerOf } = await import('../src/core/trailer.js');

const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
// He goes through the station's farm door (a real tap on it), and the game opens chicken planet: he arrives there flying his ship.
function throughTheDoor(save) {
  const station = enter(save), door = station.s.doors.nodes().find(d => d.level === 'farm');
  station.tap(door);
  assert.deepEqual(station.game.visited, ['farm'], 'the farm door took him there');
  station.place.exit();
  const scene = new BABYLON.Scene({}), place = farm.make();
  place.enter({ scene, canvas: {}, game: { lists, save, keep: () => {} }, cleanup: () => {} });
  steps(place, 300);
  return { place, s: place.parts };
}
// Flies the ship to the dock and lets it land and unload.
function dock({ place, s }) {
  for (let i = 0; i < 3000 && s.flight.state !== 'docked'; i++) {
    if (i % 30 === 0) s.flight.goTo(s.layout.get('ship'));
    place.update(16);
  }
  steps(place, 1500);
}
// Saves to the device and opens it again, as a reload does.
const reload = save => {
  const storage = fakeStorage();
  write(save, storage);
  return load(lists, storage);
};
const absent = kit => kit.park.absent && !kit.jeep.isEnabled();

run({
  'through the farm door without the jeep, it stays in the station: not in the ship there, nor when he flies there again (S343)': () => {
    let save = newSave();
    const there = throughTheDoor(save);
    assert.equal(there.s.save.ship.jeep, undefined, 'the jeep is not in the ship');
    assert.equal(there.s.jeepKit.park.inside, false);
    assert.ok(absent(there.s.jeepKit), 'and not on the planet');
    assert.equal(there.s.trailer.node.isEnabled(), false, 'nor is the trailer');
    dock(there);
    assert.ok(absent(there.s.jeepKit), 'nothing came out of the hold');
    there.place.exit();
    save = reload(save);
    const back = enter(save);
    assert.equal(back.s.jeepKit.park.absent, false, 'home, the jeep is there');
    assert.ok(back.s.jeepKit.park.onSquare, 'on its square');
    assert.equal(back.s.trailer.node.isEnabled(), true, 'and the trailer');
    back.place.exit();
    const again = throughTheDoor(save);
    assert.equal(again.s.save.ship.jeep, undefined, 'flying there again, the jeep is still not in the ship');
    assert.ok(absent(again.s.jeepKit));
  },
  'the jeep he loads goes with the ship; left on the dock it stays there: home without it, and there again next time (S343)': () => {
    let save = newSave();
    const station = enter(save);
    station.s.loading.door();
    steps(station.place, 1500);
    assert.ok(save.ship.jeep, 'the jeep drove into the hold');
    station.place.exit();
    const there = throughTheDoor(save);
    assert.ok(there.s.jeepKit.park.inside, 'it flew there in the hold');
    dock(there);
    assert.equal(there.s.jeepKit.park.inside, false, 'and came out onto the dock');
    there.place.exit();
    assert.equal(save.ship.jeep, undefined, 'he flew home without it');
    assert.equal(save.sites[TUNING.dockId].jeep.at, 'square', 'it is kept on the dock');
    save = reload(save);
    const back = enter(save);
    assert.ok(absent(back.s.jeepKit), 'the station has no jeep now');
    assert.equal(trailerOf(save, home.homeOf(save)).hitched, false, 'the trailer stayed home');
    assert.equal(back.s.trailer.node.isEnabled(), true);
    back.place.exit();
    const again = throughTheDoor(save);
    assert.equal(again.s.save.ship.jeep, undefined, 'not in the ship');
    assert.equal(again.s.jeepKit.park.absent, false, 'on the planet');
    assert.ok(again.s.jeepKit.park.onSquare, 'on the dock’s square where he left it');
  },
  'a trailer left on the dock stays there, and the station does not make a second one (S343)': () => {
    const save = newSave(), station = home.homeOf(save);
    save.ship.trailer = { ...trailerOf(save, station), hitched: true };
    delete station.trailer;
    home.placeJeep(save, { at: 'ship' });
    const there = throughTheDoor(save);
    dock(there);
    assert.equal(there.s.save.ship.trailer, undefined, 'the trailer came out onto the dock');
    there.place.exit();
    assert.equal(save.ship.trailer, undefined, 'he flew home without it');
    assert.ok(save.sites[TUNING.dockId].trailer, 'kept on the dock');
    assert.equal(trailerOf(save, station), null, 'none at home');
    const back = enter(save);
    assert.equal(back.s.trailer.node.isEnabled(), false, 'and none is drawn there');
  },
});
