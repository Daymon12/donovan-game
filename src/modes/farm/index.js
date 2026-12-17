// Chicken planet (S211), reached by flying there or through its door on the station's back wall (S210, S328).
// Its land (land.js): the dirt yard, the stream, the forest and its rocks. On the yard stands a dock (S212), a landing site like the
// station's (kit/site/site.js, S213): he arrives flying his own ship over the land (arrival.js: the trip there and home, and the
// dock kept in the save with what he leaves on it, S217), flies it with the same
// taps as at the station and, flown to the dock, it docks, lands and unloads as it does there. Back takes him home.
// Zombies live here (zombies.js, S272-S292): kept
// in the dock's save where they stand when he leaves. A strip cleared of trees runs from the yard to the zombie area, with a log to jump (logjump.js, S333).
import { createSite, updateSite } from '../../kit/site/site.js';
import { landPlan, buildLand } from './land.js';
import { vehicleRoom, woodsSolids } from './woods.js';
import { mapBytes } from '../../core/maps.js';
import { readMap, applyCuts } from '../../kit/site/terrain.js';
import { readGround } from '../../kit/site/ground-mesh.js';
import { arrive } from './arrival.js';
import { createZombies } from './zombies.js';
import { createFarmyard } from './farmyard.js';
import { createJump } from './logjump.js';
import { TUNING } from './tuning.js';
export { newDock, DOCK_ID } from './arrival.js';

// The standing tree (or rock) nearest point, within a square of it, or null.
const nearest = (list, point) => list.filter(t => !t.down && Math.hypot(t.x - point.x, t.z - point.z) <= TUNING.tile)
  .sort((a, b) => Math.hypot(a.x - point.x, a.z - point.z) - Math.hypot(b.x - point.x, b.z - point.z))[0] ?? null;

export default {
  make() {
    let s = null, follow = null, land = null, trip = null, zombies = null;
    return {
      enter(world) {
        const plan = landPlan(), points = readMap(mapBytes('chicken-planet')); // (the land made in Blender, S397, S410)
        const map = { points, model: readGround(mapBytes('chicken-planet-ground')) };
        trip = arrive(world.game);
        const { game } = trip, { chopped = [], broken = [] } = game.save.stations[0];
        applyCuts(points, game.save.stations[0].cuts); // (what he cut stays cut: the trees stand on it)
        plan.trees.forEach(tree => { tree.down = chopped.includes(tree.key); }); // (what he chopped stays down, S222)
        plan.rocks.forEach(rock => { rock.down = broken.includes(rock.key); }); // (and what he broke, S242)
        const ground = layout => {
          land = buildLand(world.scene, plan, points);
          return { rooms: {} }; // (no floor spots: things are kept in storages, S250)
        };
        ({ s, follow } = createSite({ ...world, game }, { ground, origin: 'farm',
          site: { ids: ['ship'], bounds: plan.limits }, solids: woodsSolids(plan), vehicleRoom: vehicleRoom(plan), map, // (the woods, S337, S338)
          targets: [], addOns: () => [land], hensHop: true,
          trees: { at: point => nearest(plan.trees, point), fell: tree => land.fell(tree) },
          rocks: { at: point => nearest(plan.rocks, point), fell: rock => land.smash(rock) }, grid: plan.grid,
          placed: TUNING.placed, bench: TUNING.bench }));
        Object.assign(s, { plan, land });
        zombies = createZombies(world.scene, s, () => follow?.camera);
        s.zombies = zombies;
        s.standing?.sources.push(() => [...zombies.view.models.values()]); // (they stand on the ground's layers too, S373)
        s.enemies = () => zombies.targets(); // (for the ship's turret, S295)
        s.inspectors.push(node => zombies.facts(node)); // (the hologram panel, S430)
        s.addOns.push(zombies);
        s.farmyard = createFarmyard(world.scene, s, game); // (the barn's buildings and the chickens' life, S309-S325)
        s.addOns.push(s.farmyard);
        s.logJump = createJump(s); // (the log on the strip: the jeep jumps it, S333)
        s.addOns.push(s.logJump);
        const down = !!world.args?.down; // (from the big ship in orbit it lands by itself, S580)
        if (world.args?.dock && s.flight.arriveAtDock(world.args.dock, null, { manual: !down, lightSpeed: false })) follow.update(200);
        else s.flight.arrive(TUNING.dock.arrive);
      },
      update(dtMs) {
        if (s) updateSite(s, follow, dtMs);
      },
      exit(next) {
        zombies?.keep(); // (where they stand, in the dock's save)
        trip?.leave({ home: next !== 'space' });
        s = follow = land = trip = zombies = null;
      },
      get camera() {
        return follow;
      },
      // For tests: the farm's parts (the landing site's, with its land plan).
      get parts() {
        return s;
      },
    };
  },
};
