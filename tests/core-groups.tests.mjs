// Tests the asset groups (src/core/groups.js, S265, S266, guardrail G29): every asset kind is in one group, a group may sit inside
// a parent group and keeps all its parent's standards, and a standard added to a group reaches every member, child groups' too.
import fixture from './helpers/fixture.cjs';
import { GROUPS, MEMBERS, groupOf, standardsOf, can, membersOf, parentsOf } from '../src/core/groups.js';

const { run, assert } = fixture;
// A made-up table with a child group, so the parent rule is tested before the game has one (trucks inside vehicles).
const groups = { vehicle: { parent: null, can: ['lift', 'drive'] }, truck: { parent: 'vehicle', can: ['tow'] } };
const members = { jeep: 'vehicle', dumper: 'truck' };

run({
  'every member names a group that exists, and every group has a parent that exists or none': () => {
    for (const [kind, group] of Object.entries(MEMBERS)) assert.ok(GROUPS[group], `${kind}: no group ${group}`);
    for (const [name, g] of Object.entries(GROUPS)) assert.ok(g.parent === null || GROUPS[g.parent], `${name}: no parent ${g.parent}`);
  },
  'a kind is in one group only: the table maps each kind to a single group': () => {
    for (const group of Object.values(MEMBERS)) assert.equal(typeof group, 'string');
  },
  'no group is its own ancestor': () => {
    for (const name of Object.keys(GROUPS)) assert.ok(!parentsOf(name).includes(name), name);
  },
  'buildings hold the storage, pen, dock, changing room, barn, school and military, and they can be lifted and turned (S265, S309-S311)': () => {
    assert.deepEqual(membersOf('building').sort(), ['barn', 'changing-room', 'dock', 'military', 'pen', 'scaffold', 'school', 'storage'],
      'a workshop is a building');
    for (const kind of membersOf('building')) {
      assert.ok([groupOf(kind), ...parentsOf(groupOf(kind))].includes('building'), kind);
      assert.ok(can(kind, 'lift') && can(kind, 'rotate') && can(kind, 'dirt'), `${kind}: lifted, turned, only on dirt (S298)`);
    }
  },
  'the dock (the scaffold) is a workshop: a building with a workbench, lifted and turned like any building (S271)': () => {
    assert.equal(groupOf('scaffold'), 'workshop');
    assert.deepEqual(standardsOf('scaffold').sort(), ['damage', 'dirt', 'lift', 'rotate', 'workbench']);
  },
  'enemies hold the zombies, whose four types are the normal, the fast, the medium boss and the big boss (S272, S273, S285)': () => {
    assert.equal(GROUPS.enemy.parent, null);
    assert.equal(GROUPS.zombie.parent, 'enemy');
    assert.deepEqual(membersOf('enemy').sort(), ['zombie-boss', 'zombie-fast', 'zombie-medium', 'zombie-normal']);
    for (const kind of membersOf('zombie')) {
      assert.deepEqual(standardsOf(kind).sort(), ['burst', 'chase', 'emerge', 'flash', 'hp', 'keep', 'weapons'], kind);
      assert.ok(!can(kind, 'lift') && !can(kind, 'store'), `${kind}: not a building or an item`);
    }
  },
  'vehicles hold the ship, jeep, tractor, trailer and cruiser, each lifted and turned by the Force; the turret is a ship weapon that shoots (S295)': () => {
    assert.deepEqual(membersOf('vehicle').sort(), ['cruiser', 'jeep', 'ship', 'tractor', 'trailer']);
    for (const kind of membersOf('vehicle')) assert.deepEqual(standardsOf(kind), ['lift', 'rotate', 'parks', 'slides', 'boosts'], kind); // (S340, S361, S362)
    assert.deepEqual(membersOf('ship-weapon'), ['turret']);
    assert.deepEqual(standardsOf('turret'), ['shoots']);
    assert.ok(!can('ship', 'dirt'), 'a vehicle is not a building');
  },
  'a child group keeps everything its parent can do, and its own (trucks are vehicles)': () => {
    assert.deepEqual(standardsOf('dumper', members, groups).sort(), ['drive', 'lift', 'tow']);
    assert.deepEqual(standardsOf('jeep', members, groups).sort(), ['drive', 'lift']);
    assert.deepEqual(membersOf('vehicle', members, groups).sort(), ['dumper', 'jeep'], 'a truck is a vehicle too');
  },
  'a standard added to a group is one line, and every member, child groups included, gets it (S266)': () => {
    const more = { ...groups, vehicle: { ...groups.vehicle, can: [...groups.vehicle.can, 'paint'] } };
    for (const kind of ['jeep', 'dumper']) assert.ok(can(kind, 'paint', members, more), kind);
  },
  'a kind in no group can do nothing by group': () => {
    assert.equal(groupOf('pebble'), null);
    assert.deepEqual(standardsOf('pebble'), []);
  },
});
