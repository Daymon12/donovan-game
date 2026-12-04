// Chicken planet's zombies (S272-S292): the horde (kit/horde.js) on this land, its home the zombie area (land.js clearings), with
// now and then one wandering off through the trees as far as the yard (S292); drawn by kit/horde-view.js. The camera's view is
// what they see: while the ship flies, those in view follow it and crowd under it, and lose it out of view (S286); they hurt
// nothing yet (S289 waits). A hole never opens near him or the ship. They are kept in the dock's save where they stand (keep()).
// createZombies(scene, s, camera) gives { horde, view, update(dtMs), keep(), dispose() }: camera() is the follow camera, once made.
import { createHorde } from '../../kit/horde.js';
import { createHordeView } from '../../kit/horde-view.js';
import { TUNING } from './tuning.js';

const Z = TUNING.zombies;

// What the camera sees: round the middle of its view, as far out as it is pulled back (more while flying, zoomed out).
export function cameraSees(camera) {
  return (x, z) => !!camera && Math.hypot(x - camera.target.x, z - camera.target.z) < camera.radius * Z.view;
}

export function createZombies(scene, s, camera = () => null) {
  const { plan } = s;
  const areas = [...plan.clearings.map(c => ({ ...c, draw: 1 })), { ...plan.yard, draw: Z.yardDraw }];
  const horde = createHorde({ tuning: Z, areas, bounds: plan.limits, kept: s.station.zombies ?? null });
  const view = createHordeView(scene, horde, Z);
  return {
    horde,
    view,
    update(dtMs) {
      const ship = s.flight?.state === 'flying' ? { x: s.ship.position.x, z: s.ship.position.z } : null;
      const away = [s.player.position, s.ship.position].map(p => ({ x: p.x, z: p.z }));
      horde.update(dtMs, { ship, sees: cameraSees(camera()), away });
      view.update(dtMs);
    },
    keep() {
      s.station.zombies = horde.keep();
    },
    dispose: () => view.dispose(),
  };
}
