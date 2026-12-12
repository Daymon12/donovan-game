// Chicken planet's zombies (S272-S292): the horde (kit/horde.js) on this land, its home the zombie area (land.js clearings); they
// have not found the yard yet, so they keep to their area and the trees round it, never the yard (S308); drawn by kit/horde-view.js. The camera's view is
// what they see: while the ship flies, those in view follow it and crowd under it, and lose it out of view (S286). A built dock or a
// storage near them draws them first: they hit it until its life is gone and it explodes (S289, S307, core/damage.js).
// A hole never opens near him or the ship. They are kept in the dock's save where they stand (keep()).
// The ship's turret shoots those out in the open (targets(), S295), each knocked out by its hits (horde.hit).
// createZombies(scene, s, camera) gives { horde, view, targets(), update(dtMs), keep(), dispose() }: camera() is the follow camera.
import { createHorde } from '../../kit/horde.js';
import { createHordeView } from '../../kit/horde-view.js';
import { makeBurst } from '../../kit/zombie.js';
import { buildingsOf, hurt } from '../../core/damage.js';
import { TUNING } from './tuning.js';
import { zombieFacts } from '../../kit/site/inspect.js';

const Z = TUNING.zombies;

// What the camera sees: round the middle of its view, as far out as it is pulled back (more while flying, zoomed out).
export function cameraSees(camera) {
  return (x, z) => !!camera && Math.hypot(x - camera.target.x, z - camera.target.z) < camera.radius * Z.view;
}

export function createZombies(scene, s, camera = () => null) {
  const { plan } = s;
  const areas = plan.clearings.map(c => ({ ...c, draw: 1 })), [home] = areas, L = plan.valley.forest; // (the forest, not the meadow or cliffs, S372)
  // Only round their own area (S308): the yard is not theirs yet.
  const bounds = { minX: Math.max(L.minX, home.left - Z.range), maxX: Math.min(L.maxX, home.right + Z.range),
    minZ: Math.max(L.minZ, home.front - Z.range), maxZ: Math.min(L.maxZ, home.back + Z.range) };
  const horde = createHorde({ tuning: Z, areas, bounds, kept: s.station.zombies ?? null });
  const view = createHordeView(scene, horde, Z);
  const booms = [];
  // A hit on a building: it shakes; wrecked, it explodes and its model goes (the dock's or storage's own refresh).
  const hit = ({ kind, entry }) => () => {
    const node = [...(s.builtDocks?.nodes() ?? []), ...(s.storages?.nodes?.() ?? []), ...(s.placed?.nodes() ?? [])]
      .find(n => n.position.x === entry.x && n.position.z === entry.z);
    if (!hurt(s.station, kind, entry)) return node && s.feel?.shake(node);
    booms.push(makeBurst(scene, entry.x, entry.z, null, { ...Z.smash.boom, colours: ['#ff9a2e', '#ffd23f', '#5a5f6b'] }));
    s.builtDocks?.refresh();
    s.storages?.refresh();
    s.placed?.refresh();
    return true;
  };
  const buildings = () => buildingsOf(s.station).map(b => ({ x: b.entry.x, z: b.entry.z, r: Z.smash.r[b.kind] ?? 40, hit: hit(b) }));
  return {
    horde,
    view,
    // The zombies the turret can shoot: up and walking in the open, each with its model (a tap on it picks it).
    targets: () => horde.zombies.filter(z => z.state === 'walking' && horde.shown(z))
      .map(z => ({ x: z.x, z: z.z, r: z.r, kind: z.kind, node: view.models.get(z) ?? null, hit: () => horde.hit(z) })),
    // What the hologram panel says about the zombie drawn by this node (S430), or null when it is not one of these.
    facts(node) {
      const z = horde.zombies.find(one => view.models.get(one) === node);
      return z ? zombieFacts({ kind: z.kind, hp: z.hp, maxHp: Z.types[z.kind]?.hp ?? z.hp }) : null;
    },
    update(dtMs) {
      const ship = s.flight?.state === 'flying' ? { x: s.ship.position.x, z: s.ship.position.z } : null;
      const away = [s.player.position, s.ship.position].map(p => ({ x: p.x, z: p.z }));
      horde.update(dtMs, { ship, sees: cameraSees(camera()), away, buildings: buildings() });
      view.update(dtMs);
      for (const b of [...booms]) if (!b.update(dtMs)) booms.splice(booms.indexOf(b), 1);
    },
    keep() {
      s.station.zombies = horde.keep();
    },
    dispose() {
      view.dispose();
      booms.splice(0).forEach(b => b.root.dispose());
    },
  };
}
