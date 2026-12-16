// The ship's turret (S295, S296): the ship's first weapon, a member of the ship weapons group (core/groups.js, standard 'shoots'),
// mounted under its nose. While the ship flies and the turret is its weapon in use, it works like the other weapons (the jeep gun's
// numbers, jeep-gun.js GUN): by itself it swings to the nearest enemy in range below and shoots down at it, or at the one he tapped
// (focus) until that one is gone or out of range. Its targets are asked through the groups: only kinds in the enemy group, never a
// list of kinds. targets() gives { x, z, r, kind, node, hit() } on the ground; armed() says whether it may shoot now.
// createShipTurret(scene, ship, { targets, armed }) gives { node, focus(node), focused, firing, rounds, update(dtMs), dispose() }.
import { modelRoot, place, glow } from './paint.js';
import { GUN } from './jeep-gun.js';
import { membersOf } from '../core/groups.js';

const AIM_Y = 30; // (it aims at an enemy's chest)
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// The turret's model: a ball under the ship with a barrel, turning about y. Small (scale) for the ship's weapons circle.
export function makeTurret(scene, { scale = 1 } = {}) {
  const node = modelRoot('ship-turret', scene), M = BABYLON.MeshBuilder;
  const dark = node.material('#3a3f47'), metal = node.material('#8796a4');
  place(M.CreateCylinder('turret-mount', { diameter: 22, height: 8 }, scene), metal, node, 0, 0, 0);
  place(M.CreateSphere('turret-ball', { diameter: 20, segments: 8 }, scene), dark, node, 0, -8, 0);
  place(M.CreateBox('turret-barrel', { width: 5, height: 5, depth: 30 }, scene), dark, node, 0, -10, 16);
  node.scaling.setAll(scale);
  node.kind = 'turret';
  return node;
}

export function createShipTurret(scene, ship, { targets = () => [], armed = () => true, nose = 0, below = 0 } = {}) {
  const node = makeTurret(scene), rounds = [], look = glow(scene, GUN.color), enemies = new Set(membersOf('enemy'));
  Object.assign(node, { parent: ship, kind: null }); // (a touch on it is a touch on the ship)
  node.position.set(0, -below, nose);
  let chosen = null, wait = 0;
  const muzzle = () => ({ x: ship.position.x + Math.sin(ship.rotation.y) * nose, y: ship.position.y - below - 10,
    z: ship.position.z + Math.cos(ship.rotation.y) * nose });
  const list = () => targets().filter(t => enemies.has(t.kind));
  const reach = t => Math.hypot(t.x - ship.position.x, t.z - ship.position.z) < GUN.range;
  const alive = () => (chosen && list().find(t => t.node === chosen.node)) || (chosen = null);
  const goal = () => {
    if (!armed()) return null;
    const focused = alive();
    if (focused) return reach(focused) ? focused : null;
    const d = t => Math.hypot(t.x - ship.position.x, t.z - ship.position.z);
    return list().filter(reach).sort((a, b) => d(a) - d(b))[0] ?? null;
  };
  const fire = target => {
    const from = muzzle(), mesh = BABYLON.MeshBuilder.CreateSphere('round', { diameter: GUN.size, segments: 4 }, scene);
    const dx = target.x - from.x, dy = AIM_Y - from.y, dz = target.z - from.z, len = Math.hypot(dx, dy, dz) || 1;
    Object.assign(mesh, { material: look, isPickable: false });
    mesh.position.set(from.x, from.y, from.z);
    rounds.push({ mesh, v: { x: dx / len * GUN.speed, y: dy / len * GUN.speed, z: dz / len * GUN.speed }, age: 0 });
  };
  const fly = dtMs => {
    for (const r of rounds) {
      r.age += dtMs;
      for (const k of ['x', 'y', 'z']) r.mesh.position[k] += r.v[k] * dtMs / 1000;
      const p = r.mesh.position;
      r.struck = p.y < AIM_Y * 3 ? list().find(t => Math.hypot(t.x - p.x, t.z - p.z) < (t.r ?? 0)) : null;
    }
    for (let i = rounds.length - 1; i >= 0; i--) {
      const r = rounds[i];
      if (r.struck || r.age > GUN.life || r.mesh.position.y < 0) rounds.splice(i, 1)[0].mesh.dispose();
      r.struck?.hit();
    }
  };
  return {
    node,
    rounds,
    get focused() { return alive(); },
    get firing() { return !!goal(); },
    // A tap on an enemy's model: the turret shoots that one (true), or false when it is no enemy target or it may not shoot.
    focus(target) {
      const found = armed() && list().find(t => t.node === target);
      chosen = found || chosen;
      return !!found;
    },
    update(dtMs) {
      const target = goal();
      if (target) {
        const want = wrap(Math.atan2(target.x - ship.position.x, target.z - ship.position.z) - ship.rotation.y);
        const turn = wrap(want - node.rotation.y), step = GUN.turn * dtMs / 1000;
        node.rotation.y = wrap(node.rotation.y + Math.max(-step, Math.min(step, turn)));
        wait -= dtMs;
        if (wait <= 0 && Math.abs(turn) < 0.3) {
          fire(target);
          wait = GUN.ms;
        }
      } else wait = Math.max(0, wait - dtMs);
      fly(dtMs);
    },
    dispose() {
      rounds.splice(0).forEach(r => r.mesh.dispose());
    },
  };
}
