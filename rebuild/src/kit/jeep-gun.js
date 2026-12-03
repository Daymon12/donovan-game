// The jeep's machine gun firing (S183), the same on every planet: the turret swings toward where it aims and fires rounds that
// fly straight and go out after a while, with the old Zombie Jeep's starting gun numbers (src/zombie.js WEAPONS.gun, TURRET_TURN,
// TURRET_RANGE). A person on the gun fires while a finger is held, aiming at it (hold(point), release()); a chicken on the gun
// fires by itself at the nearest target in range (auto: true, targets() lists { x, z } in the world; the station has none).
// createJeepGun(scene, jeep) gives { hold, release, auto, firing, rounds, update, dispose }.
import { glow } from './paint.js';

export const GUN = Object.freeze({ ms: 650, speed: 700, size: 6, color: '#ffd84d', life: 1400, turn: 7, range: 380 });

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function createJeepGun(scene, jeep, { targets = () => [] } = {}) {
  const turret = jeep.turret, rounds = [], look = glow(scene, GUN.color);
  let aim = null, held = false, wait = 0;
  // Where to shoot: the held finger, or (auto) the nearest target in range.
  const goal = api => {
    if (held) return aim;
    if (!api.auto) return null;
    const { x, z } = jeep.position;
    const near = targets().filter(t => Math.hypot(t.x - x, t.z - z) < GUN.range);
    return near.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] ?? null;
  };
  // The muzzle in the world, and which way the gun points (heading about y).
  const muzzle = () => {
    const heading = jeep.rotation.y + turret.rotation.y, s = jeep.scaling.x, reach = 50 * s;
    const base = { x: jeep.position.x + Math.sin(jeep.rotation.y) * turret.position.z * s,
      z: jeep.position.z + Math.cos(jeep.rotation.y) * turret.position.z * s };
    return { x: base.x + Math.sin(heading) * reach, y: jeep.position.y + 66 * s, z: base.z + Math.cos(heading) * reach, heading };
  };
  const fire = () => {
    const at = muzzle(), mesh = BABYLON.MeshBuilder.CreateSphere('round', { diameter: GUN.size, segments: 4 }, scene);
    mesh.material = look;
    mesh.isPickable = false;
    mesh.position.set(at.x, at.y, at.z);
    rounds.push({ mesh, vx: Math.sin(at.heading) * GUN.speed, vz: Math.cos(at.heading) * GUN.speed, age: 0 });
  };
  const api = {
    auto: false,
    rounds,
    get firing() {
      return !!goal(api);
    },
    hold(point) {
      held = true;
      aim = point ? { x: point.x, z: point.z } : aim;
    },
    release() {
      held = false;
    },
    update(dtMs) {
      const target = goal(api);
      if (target) {
        const want = wrap(Math.atan2(target.x - jeep.position.x, target.z - jeep.position.z) - jeep.rotation.y);
        const turn = wrap(want - turret.rotation.y), step = GUN.turn * dtMs / 1000;
        turret.rotation.y = wrap(turret.rotation.y + Math.max(-step, Math.min(step, turn)));
        wait -= dtMs;
        if (wait <= 0 && Math.abs(turn) < 0.3) {
          fire();
          wait = GUN.ms;
        }
      } else wait = Math.max(0, wait - dtMs);
      for (const r of rounds) {
        r.age += dtMs;
        r.mesh.position.x += r.vx * dtMs / 1000;
        r.mesh.position.z += r.vz * dtMs / 1000;
      }
      for (let i = rounds.length - 1; i >= 0; i--) {
        if (rounds[i].age > GUN.life) rounds.splice(i, 1)[0].mesh.dispose();
      }
    },
    dispose() {
      rounds.splice(0).forEach(r => r.mesh.dispose());
    },
  };
  return api;
}
