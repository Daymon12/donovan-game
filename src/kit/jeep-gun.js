// The jeep's machine gun firing (S183), the same on every planet: the turret swings toward where it aims and fires rounds that
// fly straight and go out after a while. Whoever holds it fires while a finger is held, aiming at it (hold(point), release()); it never
// fires by itself but for a chicken on it (auto: true, S618), at the nearest target in range. targets() lists { x, z, r, hit() } in
// the world: a round that flies within r of one hits it, goes out, and its hit() is called. createJeepGun(scene, jeep) gives { hold,
// release, auto, firing, rounds, update, dispose }.
import { glow, hex } from './paint.js';

// range: how far the ship's turret reaches (ship-turret.js shares these numbers).
export const GUN = Object.freeze({ ms: 650, speed: 700, size: 6, color: '#ffd84d', life: 1400, turn: 7, range: 380 });

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

function makeMats(scene, color) {
  const mat = (name, alpha) => {
    const m = new BABYLON.StandardMaterial(name, scene);
    m.emissiveColor = hex(color);
    m.diffuseColor = new BABYLON.Color3(0, 0, 0);
    m.disableLighting = true;
    m.alpha = alpha;
    m.isGlow = true;
    return m;
  };
  return { core: glow(scene, '#ffffff'), solid: glow(scene, color), shell: mat(`bolt-${color}`, 0.68), trail: mat(`trail-${color}`, 0.36) };
}

function makeBolt(scene, at, g, mats) {
  const orb = g.style === 'orb', root = new BABYLON.TransformNode('round', scene);
  root.position.set(at.x, at.y, at.z);
  root.rotation.y = at.heading;
  const len = orb ? 1.8 : 3.2, trailLen = orb ? 3.2 : 4.6;
  const core = BABYLON.MeshBuilder.CreateSphere('bolt-core', { diameter: g.size * 0.55, segments: 6 }, scene);
  core.material = mats.core; core.isPickable = false; core.parent = root;
  core.scaling.set(0.75, 0.75, len * 0.85);
  const shell = BABYLON.MeshBuilder.CreateSphere('bolt-shell', { diameter: g.size, segments: 6 }, scene);
  shell.material = mats.shell; shell.isPickable = false; shell.parent = root;
  shell.scaling.set(1, 1, len);
  const trail = BABYLON.MeshBuilder.CreateCylinder('bolt-trail',
    { diameterTop: g.size * 0.55, diameterBottom: 0.4, height: g.size * trailLen, tessellation: 6 }, scene);
  trail.material = mats.trail; trail.isPickable = false; trail.parent = root;
  trail.rotation.x = Math.PI / 2;
  trail.position.z = -g.size * (trailLen * 0.5 + 0.35);
  let ring = null;
  if (orb) {
    ring = BABYLON.MeshBuilder.CreateTorus('bolt-ring', { diameter: g.size * 1.5, thickness: g.size * 0.22, tessellation: 12 }, scene);
    ring.material = mats.solid; ring.isPickable = false; ring.parent = root;
    ring.rotation.x = Math.PI / 3;
  }
  return { mesh: root, ring };
}

function spawnFlash(scene, at, g, mats, fx) {
  const m = BABYLON.MeshBuilder.CreateSphere('muzzle-flash', { diameter: g.size * 1.7, segments: 6 }, scene);
  m.material = mats.core; m.isPickable = false;
  m.position.set(at.x, at.y, at.z);
  fx.push({ mesh: m, age: 0, life: 90, vx: 0, vy: 0, vz: 0, shrink: true });
}

function spawnBurst(scene, pos, g, mats, fx, target = null) {
  const orb = g.style === 'orb';
  const ring = BABYLON.MeshBuilder.CreateTorus('hit-ring', { diameter: g.size * (orb ? 2.4 : 1.4), thickness: g.size * 0.28, tessellation: 16 }, scene);
  ring.material = mats.solid; ring.isPickable = false;
  ring.position.set(target?.x ?? pos.x, (target?.y ?? 0) + 2, target?.z ?? pos.z);
  fx.push({ mesh: ring, age: 0, life: orb ? 320 : 220, vx: 0, vy: 0, vz: 0, expand: orb ? 5.5 : 3.2 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + (pos.x % 1), spd = 120 + (i % 2) * 70;
    const sp = BABYLON.MeshBuilder.CreateSphere('spark', { diameter: g.size * 0.45, segments: 4 }, scene);
    sp.material = i % 2 ? mats.core : mats.solid; sp.isPickable = false;
    sp.position.set(pos.x, pos.y, pos.z);
    fx.push({ mesh: sp, age: 0, life: 220, vx: Math.cos(a) * spd, vy: 50 + (i % 3) * 35, vz: Math.sin(a) * spd, shrink: true });
  }
}

function stepFx(fx, dtMs) {
  const dt = dtMs / 1000;
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i];
    f.age += dtMs;
    if (f.age >= f.life) { f.mesh.dispose(); fx.splice(i, 1); continue; }
    const k = f.age / f.life;
    f.mesh.position.x += f.vx * dt; f.mesh.position.y += f.vy * dt; f.mesh.position.z += f.vz * dt;
    if (f.expand) { const s = 1 + k * f.expand; f.mesh.scaling.set(s, 1 - k * 0.7, s); }
    else if (f.shrink) { const s = Math.max(0.05, 1 - k); f.mesh.scaling.set(s, s, s); }
  }
}

// gun: its numbers (GUN unless given: his blaster fires faster, bigger rounds, S474). muzzle(): where its rounds leave from in the
// world, if not the turret's own end (undefined), or null while it cannot fire yet (his arm is not up); onFire(): each round.
export function createJeepGun(scene, jeep, { targets = () => [], gun = GUN, muzzle: own = () => undefined, onFire = () => {} } = {}) {
  const turret = jeep.turret, rounds = [], fx = [], mats = makeMats(scene, gun.color), GUN = gun;
  let aim = null, held = false, wait = 0;
  const nearest = () => {
    const { x, z } = jeep.position, d = t => Math.hypot(t.x - x, t.z - z);
    return targets().filter(t => d(t) < GUN.range).sort((a, b) => d(a) - d(b))[0] ?? null;
  };
  const goal = () => (held ? aim : api.auto ? nearest() : null);
  const pivot = () => {
    const s = jeep.scaling.x;
    return { x: jeep.position.x + Math.sin(jeep.rotation.y) * turret.position.z * s, z: jeep.position.z + Math.cos(jeep.rotation.y) * turret.position.z * s };
  };
  const muzzle = () => {
    const heading = jeep.rotation.y + turret.rotation.y, s = jeep.scaling.x, reach = jeep.gunReach ?? 50 * s, base = pivot();
    return { x: base.x + Math.sin(heading) * reach, y: jeep.position.y + (jeep.gunHigh ?? 66 * s), z: base.z + Math.cos(heading) * reach, heading };
  };
  const fire = out => {
    const at = { ...muzzle(), ...(out && { x: out.x, y: out.y, z: out.z }) };
    const { mesh, ring } = makeBolt(scene, at, GUN, mats);
    spawnFlash(scene, at, GUN, mats, fx);
    rounds.push({ mesh, ring, vx: Math.sin(at.heading) * GUN.speed, vz: Math.cos(at.heading) * GUN.speed, age: 0 });
    onFire();
  };
  const api = {
    rounds,
    auto: false, // (a chicken is on it, S618)
    get firing() { return !!goal(); },
    hold(point) { held = true; aim = point ? { x: point.x, z: point.z } : aim; },
    release() { held = false; },
    update(dtMs) {
      stepFx(fx, dtMs);
      for (const r of rounds) {
        r.age += dtMs;
        r.mesh.position.x += r.vx * dtMs / 1000;
        r.mesh.position.z += r.vz * dtMs / 1000;
        if (r.ring) r.ring.rotation.z += dtMs * 0.015;
        r.struck = targets().find(t => t.hit && Math.hypot(t.x - r.mesh.position.x, t.z - r.mesh.position.z) < (t.r ?? 0));
      }
      for (let i = rounds.length - 1; i >= 0; i--) {
        const r = rounds[i];
        if (r.struck) spawnBurst(scene, r.mesh.position, GUN, mats, fx, r.struck);
        if (r.struck || r.age > GUN.life) rounds.splice(i, 1)[0].mesh.dispose();
        r.struck?.hit();
      }
      const target = goal();
      if (target) {
        const from = pivot(), want = wrap(Math.atan2(target.x - from.x, target.z - from.z) - jeep.rotation.y);
        const turn = wrap(want - turret.rotation.y), step = GUN.turn * dtMs / 1000;
        turret.rotation.y = wrap(turret.rotation.y + Math.max(-step, Math.min(step, turn)));
        wait -= dtMs;
        const out = wait <= 0 && Math.abs(turn) < 0.3 ? own() : null;
        if (out !== null) { fire(out); wait = GUN.ms; }
      } else wait = Math.max(0, wait - dtMs);
    },
    dispose() {
      rounds.splice(0).forEach(r => r.mesh.dispose());
      fx.splice(0).forEach(f => f.mesh.dispose());
      mats.shell.dispose(); mats.trail.dispose();
    },
  };
  return api;
}
