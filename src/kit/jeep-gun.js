// The jeep's machine gun firing (S183), the same on every planet: the turret swings toward where it aims and fires rounds that
// fly straight and go out after a while. A person on the gun fires while a finger is held, aiming at it (hold(point), release()); a chicken on the gun
// fires by itself at the nearest target in range (auto: true, targets() lists { x, z, r, hit() } in the world). A round that
// flies within r of a target hits it: it goes out and the target's hit() is called. focus(target) makes the chicken shoot that
// one until it leaves targets() (destroyed) or another is focused, then the nearest again (S185).
// createJeepGun(scene, jeep) gives { hold, release, auto, focus, focused, firing, rounds, update, dispose }.
import { glow } from './paint.js';

export const GUN = Object.freeze({ ms: 650, speed: 700, size: 6, color: '#ffd84d', life: 1400, turn: 7, range: 380 });

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// gun: its numbers (GUN unless given: his blaster fires faster, bigger rounds, S474). muzzle(): where its rounds leave from in the
// world, if not the turret's own end (undefined), or null while it cannot fire yet (his arm is not up); onFire(): each round.
export function createJeepGun(scene, jeep, { targets = () => [], gun = GUN, muzzle: own = () => undefined, onFire = () => {} } = {}) {
  const turret = jeep.turret, rounds = [], look = glow(scene, gun.color), GUN = gun;
  let aim = null, held = false, wait = 0, chosen = null;
  const alive = () => (chosen && targets().includes(chosen) ? chosen : (chosen = null));
  // Where to shoot: the held finger, or (auto) the focused target, else the nearest target in range.
  const goal = api => {
    if (held) return aim;
    if (!api.auto) return null;
    const { x, z } = jeep.position;
    if (alive()) return Math.hypot(chosen.x - x, chosen.z - z) < GUN.range ? chosen : null;
    const near = targets().filter(t => Math.hypot(t.x - x, t.z - z) < GUN.range);
    return near.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] ?? null;
  };
  // Where the turret turns on the floor (it aims from there, so rounds go where it points), the muzzle in the world, and which way
  // the gun points (heading about y).
  const pivot = () => {
    const s = jeep.scaling.x;
    return { x: jeep.position.x + Math.sin(jeep.rotation.y) * turret.position.z * s, z: jeep.position.z + Math.cos(jeep.rotation.y) * turret.position.z * s };
  };
  const muzzle = () => {
    const heading = jeep.rotation.y + turret.rotation.y, s = jeep.scaling.x, reach = 50 * s, base = pivot();
    return { x: base.x + Math.sin(heading) * reach, y: jeep.position.y + 66 * s, z: base.z + Math.cos(heading) * reach, heading };
  };
  const fire = out => {
    const at = { ...muzzle(), ...(out && { x: out.x, y: out.y, z: out.z }) };
    const mesh = BABYLON.MeshBuilder.CreateSphere('round', { diameter: GUN.size, segments: 4 }, scene);
    mesh.material = look;
    mesh.isPickable = false;
    mesh.position.set(at.x, at.y, at.z);
    rounds.push({ mesh, vx: Math.sin(at.heading) * GUN.speed, vz: Math.cos(at.heading) * GUN.speed, age: 0 });
    onFire();
  };
  const api = {
    auto: false,
    rounds,
    get focused() {
      return alive();
    },
    focus(target) {
      chosen = target ?? null;
    },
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
        const from = pivot(), want = wrap(Math.atan2(target.x - from.x, target.z - from.z) - jeep.rotation.y);
        const turn = wrap(want - turret.rotation.y), step = GUN.turn * dtMs / 1000;
        turret.rotation.y = wrap(turret.rotation.y + Math.max(-step, Math.min(step, turn)));
        wait -= dtMs;
        const out = wait <= 0 && Math.abs(turn) < 0.3 ? own() : null;
        if (out !== null) {
          fire(out);
          wait = GUN.ms;
        }
      } else wait = Math.max(0, wait - dtMs);
      for (const r of rounds) {
        r.age += dtMs;
        r.mesh.position.x += r.vx * dtMs / 1000;
        r.mesh.position.z += r.vz * dtMs / 1000;
        r.struck = targets().find(t => t.hit && Math.hypot(t.x - r.mesh.position.x, t.z - r.mesh.position.z) < (t.r ?? 0));
      }
      for (let i = rounds.length - 1; i >= 0; i--) {
        const r = rounds[i];
        if (r.struck || r.age > GUN.life) rounds.splice(i, 1)[0].mesh.dispose();
        r.struck?.hit();
      }
    },
    dispose() {
      rounds.splice(0).forEach(r => r.mesh.dispose());
    },
  };
  return api;
}
