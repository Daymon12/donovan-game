// Tests the items group on chicken planet (S265, S268, guardrail G29, src/core/groups.js): every kind in it goes into a storage, the
// same way, carried in his hands and tapped on it or let go on it with the Force (src/core/storage.js, src/kit/site/lift.js).
import { run, assert, visit, touch, forceDrag, stock, fire, steps } from './helpers/farm-world.mjs';
import { FARM_KINDS } from '../src/kit/farm-buildings.js';
import { membersOf, can } from '../src/core/groups.js';

const { looseOf } = await import('../src/core/home.js');
const { storagesOf, placedOf } = await import('../src/core/storage.js');

// A world with each of the farm's buildings standing on the yard, placed straight into the dock's save.
const SPOTS = { barn: { x: -250, z: 300 }, pen: { x: -200, z: 20 }, school: { x: -30, z: 330 }, military: { x: 330, z: -200 } };
function withFarm() {
  const world = visit();
  FARM_KINDS.forEach(kind => placedOf(world.s.station).push({ id: kind, kind, ...SPOTS[kind], turn: 0 }));
  world.s.placed.refresh();
  return world;
}
const QUARTER = Math.PI / 2;

// One piece of item lying on the yard, and the node that shows it.
function lay(s, item) {
  const at = { x: -200, z: 200 }; // (open tan on the map's yard, clear of the trees placed in it)
  looseOf(s.station).push({ item, count: 1, single: true, x: at.x, z: at.z });
  s.cargo.refresh();
  return s.cargo.nodes().find(n => n.kind === 'loose-item' && n.item === item);
}
// A world with an empty storage built.
function withStorage() {
  const world = visit();
  stock(world.s, 0);
  storagesOf(world.s.station)[0].slots = [{ item: null, count: 0 }];
  return world;
}
const stored = (s, item) => storagesOf(s.station)[0].slots[0].item === item ? storagesOf(s.station)[0].slots[0].count : 0;

run({
  'every vehicle has its own parking space on chicken planet too, clear of the trees (S340)': () => {
    const { s } = visit();
    for (const kind of membersOf('vehicle')) {
      assert.ok(can(kind, 'parks'), `${kind}: vehicles park`);
      const spot = s.layout.parkingOf(kind);
      assert.ok(spot && spot.w > 0 && spot.d > 0, `${kind}: has a parking space`);
      const room = s.vehicleRoom(spot.x, spot.z, 0, { half: spot.w / 2, front: spot.d / 2, rear: spot.d / 2 }); // (w, d: as it lies)
      assert.ok(room, `${kind}: its space is clear of the woods`);
    }
  },
  'on the planet every workshop stands with its workbench: the dock its bench, the barn its own spots in front of its door (S271, S312)': () => {
    for (const kind of membersOf('workshop')) {
      const world = withFarm(), { s } = world, node = { scaffold: s.scaffold?.root }[kind] ?? s.placed.nodes().find(n => n.kind === kind);
      assert.ok(node, `${kind}: on the planet`);
      if (kind === 'scaffold') assert.equal(s.workbench?.node?.kind, 'workbench', `${kind}: has its workbench`);
      else {
        touch(world, 'tap', node);
        assert.ok(s.workbench.open && s.workbench.at === node && s.workbench.models().length > 0, `${kind}: opens onto its spots`);
      }
    }
  },
  'every building placed on the planet is lifted by the Force, turned a quarter by a tap on the right stick and set down where it stays (G29, S265)': () => {
    for (const kind of FARM_KINDS) {
      assert.ok(membersOf('building').includes(kind) && can(kind, 'lift') && can(kind, 'rotate'), kind);
      const world = withFarm(), { s, scene, place, turn, setDown } = world, node = s.placed.nodes().find(n => n.kind === kind);
      touch(world, 'hold', node, node.position, 30);
      assert.equal(s.force.active, true, `${kind}: the Force lifts it`);
      turn();
      const to = { x: 60, z: -120 }; // (flat tan on the map's yard, G31)
      for (const [dx, dz] of [[40, 30], [0, 0]]) {
        scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.isGround), pickedPoint: { x: to.x + dx, y: 0, z: to.z + dz } };
        s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
        steps(place, 120);
      }
      setDown();
      steps(place, 20);
      const saved = placedOf(s.station).find(b => b.kind === kind);
      assert.deepEqual([saved.x, saved.z, Math.abs(saved.turn)], [to.x, to.z, QUARTER], `${kind}: moved and turned in the save`);
    }
  },
  'every item is picked up by a tap and tapped into a storage (S268)': () => {
    for (const item of membersOf('item').filter(k => can(k, 'store'))) {
      const world = withStorage(), { s } = world;
      touch(world, 'tap', lay(s, item));
      assert.equal(s.save.hands?.item, item, `${item}: in his hands`);
      touch(world, 'tap', s.storages.nodes()[0]);
      assert.equal(stored(s, item), 1, `${item}: in the storage`);
    }
  },
  'every item let go on a storage with the Force goes in (S268)': () => {
    for (const item of membersOf('item').filter(k => can(k, 'store'))) {
      const world = withStorage(), { s } = world, storage = s.storages.nodes()[0];
      forceDrag(world, lay(s, item), storage.position);
      assert.equal(stored(s, item), 1, `${item}: in the storage`);
    }
  },
});
