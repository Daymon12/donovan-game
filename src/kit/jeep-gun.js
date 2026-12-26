// The jeep's machine gun firing (S183), the same on every planet: the turret swings toward where it aims and fires rounds that
// fly straight and go out after a while. Whoever holds it fires while a finger is held, aiming at it (hold(point), release()); it never
// fires by itself but for a chicken on it (auto: true, S618), at the nearest target in range. targets() lists { x, z, r, hit() } in
// the world: a round that flies within r of one hits it, goes out, and its hit() is called. createJeepGun(scene, jeep) gives { hold,
// release, auto, firing, rounds, update, dispose }.
import { glow, hex } from './paint.js';

// range: how far the ship's turret reaches (ship-turret.js shares these numbers).
export const GUN = Object.freeze({ ms: 650, speed: 700, size: 3.5, color: '#ffd84d', life: 1400, turn: 7, range: 380 });

// Player blaster heat/spin ramp (0-18% snappy accurate, 18-75% ramping rapid fire, 75-99% full machine gun, 100% 1s overheat).
export const BLASTER_RAMP = Object.freeze({
  slowMs: 230, midMs: 135, fastMs: 95, midAt: 0.18, hotAt: 0.75,
  midSpreadDeg: 1.2, hotSpreadDeg: 2.5, heatPerSec: 0.17, heatPerShot: 0.022, coolPerSec: 0.35, overheatMs: 1000,
  recoil: Object.freeze({ cool: 0.6, mid: 1.0, hot: 1.45 }),
});

export function rampStats(heat, r = BLASTER_RAMP) {
  const h = Math.max(0, Math.min(1, heat));
  if (h <= r.midAt) return { ms: r.slowMs, spread: 0, recoil: r.recoil.cool };
  if (h < r.hotAt) {
    const k = (h - r.midAt) / (r.hotAt - r.midAt);
    return { ms: r.slowMs + (r.midMs - r.slowMs) * k, spread: r.midSpreadDeg * k, recoil: r.recoil.cool + (r.recoil.mid - r.recoil.cool) * k };
  }
  const k = (h - r.hotAt) / Math.max(1e-6, 1 - r.hotAt);
  return { ms: r.fastMs, spread: r.midSpreadDeg + (r.hotSpreadDeg - r.midSpreadDeg) * k, recoil: r.recoil.mid + (r.recoil.hot - r.recoil.mid) * k };
}

const TALL = 70; // (how high over the ground a round from the air hits what stands there)
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const HEAT_RGB = Object.freeze({ cool: [125, 249, 255], warm: [255, 140, 26], hot: [255, 59, 48] });
const toHex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const lerpRgb = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

function heatHex(heat, r) {
  if (heat <= r.midAt) return toHex(HEAT_RGB.cool);
  if (heat <= r.hotAt) return toHex(lerpRgb(HEAT_RGB.cool, HEAT_RGB.warm, (heat - r.midAt) / Math.max(1e-6, r.hotAt - r.midAt)));
  return toHex(lerpRgb(HEAT_RGB.warm, HEAT_RGB.hot, Math.min(1, (heat - r.hotAt) / Math.max(1e-6, 1 - r.hotAt))));
}

function makeBoltMats(scene, color) {
  const mat = (name, alpha, tint = color) => {
    const m = new BABYLON.StandardMaterial(name, scene);
    m.emissiveColor = hex(tint);
    m.diffuseColor = new BABYLON.Color3(0, 0, 0);
    m.disableLighting = true;
    m.alpha = alpha;
    m.isGlow = true;
    return m;
  };
  return { solid: glow(scene, color), shell: mat(`bolt-${color}`, 0.68), trail: mat(`trail-${color}`, 0.36) };
}

function makeMats(scene, color) {
  const base = makeBoltMats(scene, color);
  const puff = new BABYLON.StandardMaterial('vent-puff', scene);
  puff.emissiveColor = hex('#d8f6ff');
  puff.diffuseColor = new BABYLON.Color3(0, 0, 0);
  puff.disableLighting = true;
  puff.alpha = 0.45;
  puff.isGlow = true;
  return { ...base, core: glow(scene, '#ffffff'), spark: glow(scene, '#ff5e1a'), puff, byHeat: new Map() };
}

function makeBolt(scene, at, g, mats) {
  const orb = g.style === 'orb', root = new BABYLON.TransformNode('round', scene);
  root.position.set(at.x, at.y, at.z);
  root.rotation.y = at.heading;
  if (at.pitch) root.rotation.x = at.pitch;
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

function spawnVent(scene, at, g, mats, fx) {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + (at.heading ?? 0);
    const puff = BABYLON.MeshBuilder.CreateSphere('vent-puff', { diameter: g.size * 0.9, segments: 6 }, scene);
    puff.material = mats.puff; puff.isPickable = false;
    puff.position.set(at.x, at.y, at.z);
    fx.push({ mesh: puff, age: 0, life: 320, vx: Math.cos(a) * 28, vy: 55 + i * 18, vz: Math.sin(a) * 28, puff: 2.1 });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4, spd = 95 + (i % 2) * 55;
    const sp = BABYLON.MeshBuilder.CreateSphere('vent-spark', { diameter: g.size * 0.38, segments: 4 }, scene);
    sp.material = mats.spark; sp.isPickable = false;
    sp.position.set(at.x, at.y, at.z);
    fx.push({ mesh: sp, age: 0, life: 240, vx: Math.cos(a) * spd, vy: 45 + i * 15, vz: Math.sin(a) * spd, shrink: true });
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
    else if (f.puff) { const s = 1 + k * f.puff; f.mesh.scaling.set(s, s, s); }
    else if (f.shrink) { const s = Math.max(0.05, 1 - k); f.mesh.scaling.set(s, s, s); }
  }
}

// gun: its numbers (GUN unless given: his blaster fires faster, bigger rounds, S474). muzzle(): where its rounds leave from in the
// world, if not the turret's own end (undefined), or null while it cannot fire yet (his arm is not up); onFire(): each round.
// aimAt(): a spot { x, y, z } its rounds fly to, up or down, and burst at (the pointer, from the air), or null: level, the way it faces.
export function createJeepGun(scene, jeep,
  { targets = () => [], gun = GUN, muzzle: own = () => undefined, aimAt = () => null, onFire = () => {}, onOverheat = () => {}, rand = Math.random } = {}) {
  const turret = jeep.turret, rounds = [], fx = [], mats = makeMats(scene, gun.color), GUN = gun, ramp = gun.ramp ?? null;
  let aim = null, held = false, wait = 0, heat = 0, cooldown = 0, ventWait = 0;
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
  const shotMats = () => {
    if (!ramp || heat <= ramp.midAt) return mats;
    const bucket = Math.round(Math.min(1, heat) * 8) / 8;
    let m = mats.byHeat.get(bucket);
    if (!m) { m = { ...mats, ...makeBoltMats(scene, heatHex(bucket, ramp)) }; mats.byHeat.set(bucket, m); }
    return m;
  };
  const fire = (out, spread = 0, recoil = 1) => {
    const at = { ...muzzle(), ...(out && { x: out.x, y: out.y, z: out.z }) };
    const spot = aimAt(), flat = spot && Math.hypot(spot.x - at.x, spot.z - at.z), far = spot && Math.hypot(flat, spot.y - at.y);
    if (spot) Object.assign(at, { heading: Math.atan2(spot.x - at.x, spot.z - at.z), pitch: Math.atan2(at.y - spot.y, flat) });
    if (spread) at.heading += (rand() * 2 - 1) * spread * Math.PI / 180;
    const m = shotMats();
    const { mesh, ring } = makeBolt(scene, at, GUN, m);
    spawnFlash(scene, at, GUN, m, fx);
    const over = Math.cos(at.pitch ?? 0) * GUN.speed;
    rounds.push({ mesh, ring, mats: m, vx: Math.sin(at.heading) * over, vy: -Math.sin(at.pitch ?? 0) * GUN.speed, vz: Math.cos(at.heading) * over,
      age: 0, spot, life: spot ? far / GUN.speed * 1000 : GUN.life });
    onFire({ heat, recoil });
  };
  const ventNow = () => {
    const at = own() ?? muzzle();
    if (at) spawnVent(scene, at, GUN, mats, fx);
  };
  const tripOverheat = () => { heat = 1; cooldown = ramp.overheatMs; ventWait = 220; ventNow(); onOverheat(); };
  const stepCool = dtMs => {
    cooldown = Math.max(0, cooldown - dtMs);
    if ((ventWait -= dtMs) <= 0) { ventNow(); ventWait = 220; }
    if (cooldown === 0) { heat = 0; wait = 0; }
  };
  const api = {
    rounds,
    auto: false, // (a chicken is on it, S618)
    get heat() { return heat; },
    get overheated() { return cooldown > 0; },
    get cooldown() { return cooldown; },
    get spread() { return ramp ? rampStats(heat, ramp).spread : 0; },
    get firing() { return !!goal() && cooldown <= 0; },
    hold(point) { held = true; aim = point ? { x: point.x, z: point.z } : aim; },
    release() { held = false; },
    update(dtMs) {
      stepFx(fx, dtMs);
      for (const r of rounds) {
        r.age += dtMs;
        r.mesh.position.x += r.vx * dtMs / 1000;
        r.mesh.position.y += (r.vy ?? 0) * dtMs / 1000;
        r.mesh.position.z += r.vz * dtMs / 1000;
        if (r.ring) r.ring.rotation.z += dtMs * 0.015;
        const low = !r.spot || r.mesh.position.y - r.spot.y < TALL; // (from the air it goes over what it has not come down to)
        r.struck = low && targets().find(t => t.hit && Math.hypot(t.x - r.mesh.position.x, t.z - r.mesh.position.z) < (t.r ?? 0));
      }
      for (let i = rounds.length - 1; i >= 0; i--) {
        const r = rounds[i];
        if (r.struck) spawnBurst(scene, r.mesh.position, GUN, r.mats ?? mats, fx, r.struck);
        else if (r.spot && r.age > r.life) spawnBurst(scene, r.spot, GUN, r.mats ?? mats, fx, r.spot);
        if (r.struck || r.age > r.life) rounds.splice(i, 1)[0].mesh.dispose();
        if (r.struck) r.struck.hit();
      }
      if (ramp && cooldown > 0) return stepCool(dtMs);
      const target = goal();
      if (target) {
        const from = pivot(), want = wrap(Math.atan2(target.x - from.x, target.z - from.z) - jeep.rotation.y);
        const turn = wrap(want - turret.rotation.y), step = GUN.turn * dtMs / 1000;
        turret.rotation.y = wrap(turret.rotation.y + Math.max(-step, Math.min(step, turn)));
        wait -= dtMs;
        const aligned = Math.abs(turn) < 0.3, out = wait <= 0 && aligned ? own() : null;
        if (out !== null) {
          const stats = ramp ? rampStats(heat, ramp) : { ms: GUN.ms, spread: 0, recoil: 1 };
          fire(out, stats.spread, stats.recoil);
          if (ramp) {
            heat = Math.min(1, heat + ramp.heatPerShot);
            if (heat >= 1) tripOverheat(); else wait = rampStats(heat, ramp).ms;
          } else wait = GUN.ms;
        }
        if (ramp && cooldown === 0 && aligned && own() !== null) {
          heat = Math.min(1, heat + ramp.heatPerSec * dtMs / 1000);
          if (heat >= 1) tripOverheat();
        }
      } else {
        wait = Math.max(0, wait - dtMs);
        if (ramp) heat = Math.max(0, heat - ramp.coolPerSec * dtMs / 1000);
      }
    },
    dispose() {
      rounds.splice(0).forEach(r => r.mesh.dispose());
      fx.splice(0).forEach(f => f.mesh.dispose());
      mats.shell.dispose(); mats.trail.dispose(); mats.puff.dispose();
      for (const m of mats.byHeat.values()) { m.shell.dispose(); m.trail.dispose(); }
      mats.byHeat.clear();
    },
  };
  return api;
}
