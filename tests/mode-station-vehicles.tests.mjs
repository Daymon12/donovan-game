// Tests driving the garage's vehicles on the new station (src/modes/station/vehicles.js, src/modes/station/garage.js,
// src/modes/station/store.js) with its real file: the UTV, the hover bike and the tractor are driven on both decks and stay where they are left,
// one goes out of the small ship down its ramp and in again, none goes over an edge, the trailer hitches, and the old big ship's own are left alone.
import { assert, newSave } from './helpers/site-world.mjs';
import { ready, SPOT } from './helpers/station-world.mjs';
import { K } from '../src/modes/station/index.js';
import { STATION_ID } from '../src/modes/station/store.js';
import { TUNING as STATION } from '../src/modes/station/tuning.js';

const DRIVEN = ['jeep', 'cruiser', 'tractor'];
// The station, and what is done with a vehicle there (x and z in metres, as the station's own).
async function world(save) {
  const w = await ready(save), { s, scene, frames } = w, { rides, garage } = s;
  const v = kind => rides.list.find(one => one.kind === kind), at = kind => v(kind).node.position;
  const metres = ({ x, y, z }) => ({ x: x * K, y: y * K, z: z * K });
  const stand = (x, z, level) => {
    garage.go(level);
    s.level = level;
    s.player.position.set(x / K, s.floors.at(level, x / K, z / K).y, z / K);
    frames(60);
  };
  const tap = (node, type = 'tap') => {
    const { x, y, z } = node.getAbsolutePosition?.() ?? node.position;
    scene.pickResult = { hit: true, pickedMesh: node, pickedPoint: { x, y, z } };
    s.gesture({ type, x: 1, y: 1 });
  };
  const till = (done, most = 2500) => { for (let i = 0; i < most && !done(); i++) frames(1); return done(); };
  // Driven towards a spot with the stick, till it is there or the time is up.
  const drive = (kind, x, z, most = 1200) => {
    for (let i = 0; i < most && rides.driving && !rides.busy && Math.hypot(at(kind).x * K - x, at(kind).z * K - z) > 0.8; i++) {
      s.site.jeepKit.pilot.goTo({ x: x / K, z: z / K });
      frames(1);
    }
    return metres(at(kind));
  };
  const off = kind => { tap(v(kind).node, kind === 'tractor' ? 'hold' : 'tap'); return till(() => !rides.driving, 400); };
  return { ...w, rides, garage, v, at, metres, stand, tap, till, drive, off, kept: w.save.sites[STATION_ID].garage };
}
const close = (a, b, by = 0.15) => Math.abs(a - b) < by;

const cases = {
  async 'below, a tap on a vehicle and he gets in and drives it on the bottom deck, and it stays where he gets off'() {
    for (const kind of DRIVEN) {
      const { s, v, at, metres, stand, tap, till, drive, off, rides, kept, frames } = await world();
      const low = s.floors.at('lower', 5 / K, 9 / K).y * K;
      stand(5, kind === 'tractor' ? -9 : 9, 'lower');
      assert.ok(v(kind).node.isEnabled() && close(at(kind).y * K, low), `${kind} stands on the floor`);
      tap(v(kind).node);
      assert.ok(till(() => rides.driving === kind), `${kind}: in`);
      frames(150);
      const to = drive(kind, kind === 'tractor' ? -5 : 11, kind === 'tractor' ? -14 : 14);
      assert.ok(Math.hypot(to.x - (kind === 'tractor' ? -5 : 11), Math.abs(to.z) - 14) < 2.5, `${kind} ${JSON.stringify(to)}`);
      assert.ok(close(at(kind).y * K, low) && close(s.player.position.y * K, low, 0.4), `${kind}: on that deck, he too`);
      assert.ok(off(kind), `${kind}: off`);
      frames(30);
      const p = metres(s.player.position), now = metres(at(kind));
      assert.ok(s.player.isEnabled() && close(p.y, low) && Math.hypot(p.x - now.x, p.z - now.z) < 4, `${kind} ${JSON.stringify([p, now])}`);
      const saved = kept.parked[kind].at === 'floor' ? kept.parked[kind] : kept.parked[kind].at;
      assert.ok(close(saved.x * K, now.x) && close(saved.z * K, now.z) && kept.decks[kind] === 'lower');
      stand(5, 0, 'upper');
      assert.ok(!v(kind).node.isEnabled(), 'up there none of it is seen');
      assert.ok(!s.floors.blockers.blocked(at(kind).x, at(kind).z, 0), 'nor in his way');
    }
  },
  async 'no vehicle goes over an edge of the bottom deck, nor into the small ship there'() {
    const { s, stand, tap, v, till, drive, rides, metres, at, frames } = await world();
    stand(5, 9, 'lower');
    tap(v('jeep').node);
    till(() => rides.driving === 'jeep');
    const over = drive('jeep', 2, 40, 500);
    assert.ok(over.z < 19.4, JSON.stringify(over));
    drive('jeep', 6.6, 0, 700);
    frames(5);
    const { x, z } = metres(at('jeep'));
    assert.ok(!s.floors.inShip('lower', x / K, z / K) && !rides.busy, JSON.stringify({ x, z }));
  },
  async 'up on the top deck a tap on the one in the small ship: it backs out down the ramp; down the stairs onto a board, and back in'() {
    for (const kind of DRIVEN) {
      const { s, garage, stand, tap, v, till, drive, rides, metres, at, frames, kept, scene } = await world();
      assert.ok(garage.pick(kind));
      stand(12, 1, 'upper');
      if (kind === 'jeep') tap(v(kind).node);
      else { // (on the ramp: as good as on the vehicle)
        const hull = s.pieces.find(m => m.name === 'shuttle');
        scene.pickResult = { hit: true, pickedMesh: hull, pickedPoint: { x: (24.62 - 7) / K, y: 0.4 / K, z: 0.5 / K } };
        s.gesture({ type: 'tap', x: 1, y: 1 });
      }
      assert.ok(till(() => rides.driving === kind), `${kind}: in`);
      assert.ok(till(() => !rides.busy), `${kind}: out`);
      const out = metres(at(kind));
      assert.ok(garage.aboard === null && close(out.x, 24.62 + STATION.garage.ramp.out, 0.3) && s.small.state === 'parked', JSON.stringify(out));
      frames(150);
      drive(kind, 4.4, 1.5);
      const board = drive(kind, 4.4, 11);
      assert.ok(board.z > 8.5 && close(board.y, 0, 0.4), `${kind} down the stairs ${JSON.stringify(board)}`);
      drive(kind, 0, 16);
      drive(kind, 4.4, 11);
      drive(kind, 4.4, 2);
      drive(kind, 6, 0);
      drive(kind, 15, 0);
      assert.ok(rides.busy, `${kind}: to the ramp ${JSON.stringify(metres(at(kind)))}`);
      assert.ok(till(() => !rides.busy), `${kind}: in the ship`);
      frames(60);
      const p = metres(s.player.position);
      assert.ok(garage.aboard === kind && !rides.driving && s.small.state === 'parked' && s.player.isEnabled(), kind);
      assert.ok(close(p.x, 24.62 + STATION.small.ramp[0], 0.3) && kept.aboard === kind, `${kind} ${JSON.stringify(p)}`);
      assert.ok(close(at(kind).x * K, STATION.garage.hold.x));
    }
  },
  async 'left on a board it is there after a reload; the board put away, it is beamed down to the garage'() {
    const first = await world(), { garage, stand, tap, v, till, drive, rides, off, frames, save } = first;
    garage.pick('jeep');
    stand(12, 1, 'upper');
    tap(v('jeep').node);
    till(() => rides.driving && !rides.busy);
    drive('jeep', 4.4, 1.5);
    drive('jeep', 4.4, 12);
    assert.ok(off('jeep'));
    frames(20);
    const was = first.metres(first.at('jeep')), again = await world(JSON.parse(JSON.stringify(save)));
    again.frames(5);
    const now = again.metres(again.at('jeep'));
    assert.ok(close(now.x, was.x) && close(now.z, was.z) && again.v('jeep').node.isEnabled() && again.rides.deck('jeep') === 'upper');
    const n = again.s.boards.spotAt(again.at('jeep').x, again.at('jeep').z);
    again.s.sets.stow();
    again.frames(3);
    assert.ok(!again.v('jeep').node.isEnabled(), 'out of sight while the big ship flies');
    again.s.sets.stow();
    again.frames(3);
    assert.ok(again.v('jeep').node.isEnabled());
    assert.ok(SPOT[n] && again.s.sets.toggle(n));
    again.frames(3);
    assert.ok(again.rides.deck('jeep') === 'lower' && !again.v('jeep').node.isEnabled());
  },
  async 'the trailer hitches to the UTV below, and into the small ship goes one of them alone'() {
    const { s, garage, stand, tap, v, till, drive, rides, frames, kept } = await world(), { trailer } = s.site;
    stand(5, -9, 'lower');
    assert.ok(rides.move('trailer', { deck: 'lower', x: 12 / K, z: 12 / K, turn: 0 }));
    rides.move('jeep', { deck: 'lower', x: -6 / K, z: -16 / K, turn: -Math.PI / 2 });
    assert.ok(rides.move('trailer', { deck: 'lower', ...trailer.towPoint(), turn: -Math.PI / 2 }));
    frames(3);
    assert.ok(s.site.trailer.hitch(), 'hitched');
    frames(3);
    tap(v('jeep').node);
    assert.ok(till(() => rides.driving === 'jeep'));
    const from = trailer.position().x;
    drive('jeep', -11, -13, 400);
    assert.ok(trailer.towing() && Math.abs(trailer.position().x - from) * K > 1, 'it comes along');
    s.site.jeepKit.leave();
    frames(5);
    assert.ok(garage.pick('jeep') && !trailer.towing() && garage.aboard === 'jeep' && kept.parked.trailer.at);
    frames(60);
    assert.ok(v('trailer').node.isEnabled() && v('trailer').node.parent === s.root);
  },
  async 'the old big ship\'s own vehicles and small ship are left as they are'() {
    const save = newSave(), before = JSON.stringify([save.ship, save.stations]), { garage, stand, frames } = await world(save);
    for (const kind of [...DRIVEN, 'trailer']) assert.ok(garage.pick(kind));
    stand(5, 9, 'lower');
    frames(20);
    assert.equal(JSON.stringify([save.ship, save.stations]), before);
    assert.ok(!['jeep', 'cruiser', 'tractor', 'trailer'].some(kind => kind in save.sites[STATION_ID]));
  },
};
let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
