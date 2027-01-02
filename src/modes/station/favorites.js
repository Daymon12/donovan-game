// His favourites: circles of light on the top deck's floor between the boards, two rows, each with a small model standing in it, always out.
// How many there are is TUNING.favorites.count. Kept with the station: station.favorites = [a catalog's name, or null, for each circle].
// createFavorites(scene, { K, root, floors, station }, stock) gives { count, y (the deck), nodes (kind 'favorite', with its circle), at(n),
// has(n) (what is in it, or null), near(x, z) (the circle there, or -1), put(n, name or null), add(name) (into the next empty one; false when
// all are full: they flash), flash(), swap(a, b), light(n, or -1) (lit: it would go in there), show(on) (none while the ship flies), update(dtMs) }.
import { glow } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

const F = TUNING.favorites;

export function createFavorites(scene, { K, root, floors, station }, stock) {
  const kept = station.favorites ??= [], rows = Math.ceil(F.count / 2), y = floors.at('upper', F.x / K, F.z / K).y;
  while (kept.length < F.count) kept.push(null);
  const M = BABYLON.MeshBuilder, soft = glow(scene, F.color), strong = glow(scene, F.lit);
  const spots = Array.from({ length: F.count }, (_, n) => ({ x: (F.x + (Math.floor(n / 2) - (rows - 1) / 2) * F.apart) / K, z: (n % 2 ? F.z : -F.z) / K }));
  const circles = spots.map(({ x, z }, n) => {
    const node = Object.assign(new BABYLON.TransformNode('favorite', scene), { kind: 'favorite', circle: n, parent: root });
    node.position.set(x, y, z);
    const ring = M.CreateTorus('favorite-ring', { diameter: F.wide / K, thickness: F.ring / K, tessellation: 40 }, scene);
    const disc = M.CreateCylinder('favorite-disc', { diameter: F.wide / K, height: 0.5, tessellation: 40 }, scene);
    for (const mesh of [ring, disc]) Object.assign(mesh, { parent: node, material: soft });
    ring.isPickable = false;
    ring.scaling.y = 0.4;
    for (const mesh of [ring, disc]) mesh.position.y = 1;
    return { node, ring, disc, model: null, name: null };
  });
  let lit = -1, flash = 0;
  const draw = () => circles.forEach((c, n) => {
    const name = kept[n] ?? null;
    if (name !== c.name) {
      c.model?.dispose();
      c.model = name ? stock.model(name) : null;
      if (c.model) {
        c.model.parent = c.node;
        c.model.scaling.setAll(c.model.scaling.x * F.wide * F.fills / K / stock.size(name));
        c.model.rotation.y = F.turn;
      }
      c.name = name;
    }
    const on = lit === n || (flash > 0 && Math.floor(flash / F.blinkMs) % 2 === 1);
    c.node.away = !name; // (nothing in it to pick up)
    c.ring.material = on ? strong : soft;
    c.disc.visibility = on ? F.seen.lit : name ? F.seen.full : F.seen.empty;
  });
  draw();
  return {
    count: F.count, y, nodes: circles.map(c => c.node),
    at: n => spots[n],
    has: n => kept[n] ?? null,
    near: (x, z) => spots.findIndex(s => Math.hypot(s.x - x, s.z - z) * K < F.wide * F.reach / 2),
    put(n, name) { kept[n] = name; draw(); },
    swap(a, b) { [kept[a], kept[b]] = [kept[b] ?? null, kept[a] ?? null]; draw(); },
    add(name) {
      const n = spots.findIndex((_, i) => !kept[i]);
      if (n < 0) flash = F.blinkMs * F.blinks * 2;
      else kept[n] = name;
      draw();
      return n >= 0;
    },
    flash() { flash = F.blinkMs * F.blinks * 2; draw(); },
    light(n) { if (n !== lit) { lit = n; draw(); } },
    show(on) { circles.forEach(c => c.node.setEnabled(on)); },
    update(dtMs) {
      if (flash <= 0) return;
      flash -= dtMs;
      draw();
    },
  };
}
