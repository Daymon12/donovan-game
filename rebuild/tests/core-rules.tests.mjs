// Tests the universe rules (src/core/rules.js, guardrail G10): every rule has a test here named after it, each test
// shows the game doing what the rule says (and, for the loss rules, doing something else when the rule says so), and no
// game file outside rules.js sets a rule itself. Uses core/legacy.js, core/save.js, core/home.js and core/trip.js.
import fs from 'node:fs';
import path from 'node:path';
import fixture from './helpers/fixture.cjs';
import { fakeStorage } from './helpers/fake-storage.mjs';
import { RULES, LOSSES } from '../src/core/rules.js';
import { stockLists } from '../src/core/lists.js';
import { fromLegacy } from '../src/core/legacy.js';
import { upgrade, write } from '../src/core/save.js';
import { intoPen } from '../src/core/home.js';
import { put } from '../src/core/inventory.js';
import { startTrip, earnAway, explode, dieOnPlanet, quitAway } from '../src/core/trip.js';

const { run, assert, REBUILD } = fixture;
const lists = stockLists();
const newSave = () => upgrade(fromLegacy({}, lists));
// A save away on a trip, with a chicken and some rocks aboard and stars earned.
function away() {
  const save = newSave();
  save.chickens.push({ id: 'c1', color: 0, at: 'ship' });
  save.ship.slots = save.ship.slots.map(() => null);
  put(save.ship, lists, 'chicken', 1, { who: 'c1' });
  put(save.ship, lists, 'rock', 3);
  startTrip(save);
  earnAway(save, 7);
  return save;
}
const rules = changes => ({ ...RULES, ...changes });

const tests = {
  'shipSlotsDefault: a new ship has this many slots': () => assert.equal(newSave().ship.slots.length, RULES.shipSlotsDefault),
  'startingCargo: a new ship comes with this cargo, and a save with crates already gets none': () => {
    const cargo = newSave().ship.slots.filter(Boolean);
    assert.deepEqual(cargo, RULES.startingCargo.map(c => ({ ...c })));
    const busy = fromLegacy({}, lists);
    busy.stations[0].floor.slots[0] = { item: 'rock', count: 1 };
    assert.deepEqual(upgrade(busy).ship.slots.filter(Boolean), []);
  },
  'stationSpotsAtFirst: a new station has this many floor spots': () => {
    assert.equal(newSave().stations[0].floor.slots.length, RULES.stationSpotsAtFirst);
  },
  'penAtFirst: the pen takes this many chickens and no more': () => {
    const save = newSave(), home = save.stations[0];
    for (let i = 0; i <= RULES.penAtFirst; i++) save.chickens.push({ id: `p${i}`, color: 0, at: 'hands' });
    for (let i = 0; i <= RULES.penAtFirst; i++) {
      save.hands = { item: 'chicken', count: 1, who: `p${i}` };
      assert.equal(intoPen(save), i < RULES.penAtFirst);
    }
    assert.equal(home.pen.length, RULES.penAtFirst);
  },
  'startingStars: a new save starts with this many stars': () => assert.equal(newSave().wallet.stars, RULES.startingStars),
  'saveOnlyAtHome: nothing is written while away': () => {
    assert.equal(RULES.saveOnlyAtHome, true);
    assert.equal(write(away(), fakeStorage()), false);
  },
  'explodeLoses: the ship exploding loses its slots, chickens marked lost; another rule loses something else': () => {
    const save = away();
    assert.equal(explode(save).length, 2);
    assert.ok(save.trip.ship.slots.every(s => !s));
    assert.equal(save.chickens[0].at, 'lost');
    const kept = away();
    assert.deepEqual(explode(kept, rules({ explodeLoses: 'nothing' })), []);
    assert.equal(kept.trip.ship.slots.filter(Boolean).length, 2);
  },
  'dyingOnAPlanetLoses: dying on a planet costs nothing; another rule could cost the slots': () => {
    const save = away();
    dieOnPlanet(save);
    assert.equal(save.trip.ship.slots.filter(Boolean).length, 2);
    const harsh = away();
    dieOnPlanet(harsh, rules({ dyingOnAPlanetLoses: 'ship slots' }));
    assert.equal(harsh.trip.ship.slots.filter(Boolean).length, 0);
  },
  'quittingAwayLoses: quitting away throws the trip away; a rule that loses nothing brings it home': () => {
    const save = away(), stars = save.wallet.stars;
    quitAway(save);
    assert.equal(save.trip, null);
    assert.equal(save.wallet.stars, stars, 'the trip stars are gone');
    const kind = away();
    quitAway(kind, rules({ quittingAwayLoses: 'nothing' }));
    assert.equal(kind.wallet.stars, stars + 7);
  },
  'a loss rule that is not one of LOSSES is refused': () => {
    assert.throws(() => explode(away(), rules({ explodeLoses: 'half' })), /not a loss rule/);
    assert.ok(LOSSES.includes(RULES.explodeLoses) && LOSSES.includes(RULES.dyingOnAPlanetLoses) && LOSSES.includes(RULES.quittingAwayLoses));
  },
};

run({
  ...tests,
  'every rule has a test named after it': () => {
    const untested = Object.keys(RULES).filter(key => !Object.keys(tests).some(name => name.startsWith(`${key}:`)));
    assert.deepEqual(untested, [], 'write a test in tests/core-rules.tests.mjs for each new rule');
  },
  'no game file outside core/rules.js sets a rule itself': () => {
    const src = path.join(REBUILD, 'src'), found = [];
    const visit = dir => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) visit(full);
        else if (e.name.endsWith('.js') && !full.endsWith(path.join('core', 'rules.js'))) {
          const text = fs.readFileSync(full, 'utf8');
          for (const key of Object.keys(RULES)) if (new RegExp(`\\b${key}\\s*[:=]`).test(text)) found.push(`${e.name}: ${key}`);
        }
      }
    };
    visit(src);
    assert.deepEqual(found, []);
  },
});
