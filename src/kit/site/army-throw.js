// Mini-capsule throw & mine-laying Army Chickens:
// - Hold the capsule button (~0.32s) to cock it back (shows aiming arc & landing ring); hold again to put throwing away.
// - Walk over grown chickens while cocked to absorb them into mini-capsules (saved across board switches).
// - Tap the capsule button while cocked to throw a mini-capsule: it flies, bounces, rolls ~1s, and pops out that exact chicken!
// - Army Chickens have 3 HP (1-hit KO from bosses), lay blinking land-mine eggs that blow zombies into goop, and go POOF when KO'd.
import { modelRoot, place } from '../paint.js';
import { makeHen, HATCHES } from '../hen.js';
import { JEEP_CHICKEN } from '../../core/save.js';
import { ridden } from './ridden.js';

const THROW_DIST = 265, ARC_H = 125, FLY_MS = 460, ROLL_MS = 950, ROLL_DIST = 68;
const MAX_POCKET = 6, MAX_CHICKENS = 5, MAX_MINES = 14, MINE_INTERVAL_MS = 2300, MINE_ARM_MS = 400;
const MINE_TRIGGER_R = 46, MINE_BLAST_R = 110, ABSORB_R = 46;
const HEN_FAST = 0.215, HEN_TIRED = 0.105, STAMINA_FULL_MS = 10000, STAMINA_END_MS = 17500;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const groundAt = (s, x, z) => (s.ground?.heightAt ?? s.heightAt)?.(x, z) ?? 0;

function glowMat(root, hex, alpha = 1) {
  const m = root.material(hex);
  if (m.emissiveColor && m.diffuseColor) m.emissiveColor = m.diffuseColor.scale(0.85);
  m.alpha = alpha;
  return m;
}

function makeAimPreview(scene, parent) {
  const root = modelRoot('capsule-aim', scene);
  root.parent = parent;
  const dotMat = glowMat(root, '#38e8ff', 0.85), ringMat = glowMat(root, '#ffaa2b', 0.72);
  const dots = Array.from({ length: 12 }, (_, i) => {
    const d = BABYLON.MeshBuilder.CreateSphere(`aim-dot-${i}`, { diameter: i === 11 ? 10 : 6.5, segments: 6 }, scene);
    place(d, i === 11 ? ringMat : dotMat, root);
    return d;
  });
  const ring = BABYLON.MeshBuilder.CreateCylinder('aim-ring', { diameter: 42, height: 1.6, tessellation: 20 }, scene);
  place(ring, ringMat, root);
  root.setEnabled(false);
  return {
    root,
    show(from, to, groundY, hasAmmo) {
      root.setEnabled(true);
      dotMat.alpha = hasAmmo ? 0.85 : 0.3;
      ringMat.alpha = hasAmmo ? 0.72 : 0.22;
      for (let i = 0; i < dots.length; i++) {
        const u = (i + 1) / dots.length;
        const x = from.x + (to.x - from.x) * u, z = from.z + (to.z - from.z) * u;
        const y = from.y + (groundY - from.y) * u + ARC_H * 4 * u * (1 - u);
        dots[i].position.set(x, y, z);
      }
      ring.position.set(to.x, groundY + 1.5, to.z);
    },
    hide() { root.setEnabled(false); },
    dispose() { root.dispose(); },
  };
}

function makeMiniCapsule(scene, parent) {
  const root = modelRoot('mini-capsule', scene), body = new BABYLON.TransformNode('mini-cap-spin', scene);
  body.parent = root;
  root.parent = parent;
  const hull = root.material('#1f3b4d'), seam = glowMat(root, '#38f0ff', 1), cap = root.material('#ff9f2e');
  place(BABYLON.MeshBuilder.CreateCylinder('cap-mid', { diameter: 14, height: 16, tessellation: 10 }, scene), hull, body, 0, 0, 0);
  place(BABYLON.MeshBuilder.CreateSphere('cap-top', { diameter: 14, segments: 8 }, scene), cap, body, 0, 8, 0);
  place(BABYLON.MeshBuilder.CreateSphere('cap-bot', { diameter: 14, segments: 8 }, scene), hull, body, 0, -8, 0);
  place(BABYLON.MeshBuilder.CreateCylinder('cap-ring', { diameter: 15.6, height: 2.8, tessellation: 12 }, scene), seam, body, 0, 0, 0);
  return { root, body };
}

function makeMineEgg(scene, parent, x, y, z) {
  const root = modelRoot('mine-egg', scene);
  root.parent = parent;
  root.position.set(x, y, z);
  const shell = root.material('#4b6136'), band = root.material('#2a3026'), ledMat = glowMat(root, '#ff2e2e', 1);
  const egg = BABYLON.MeshBuilder.CreateSphere('mine-shell', { diameter: 17, segments: 8 }, scene);
  place(egg, shell, root, 0, 9.5, 0).scaling.set(0.84, 1.18, 0.84);
  place(BABYLON.MeshBuilder.CreateCylinder('mine-band', { diameter: 15.2, height: 3.2, tessellation: 10 }, scene), band, root, 0, 9.5, 0);
  const led = BABYLON.MeshBuilder.CreateSphere('mine-led', { diameter: 4.5, segments: 6 }, scene);
  place(led, ledMat, root, 0, 19.5, 0);
  return { root, led, ledMat };
}

function makeFlash(scene, parent, x, y, z, hex, maxScale = 3.2, ms = 340) {
  const root = modelRoot('army-flash', scene);
  root.parent = parent;
  root.position.set(x, y + 6, z);
  const mat = glowMat(root, hex, 0.85);
  const ring = BABYLON.MeshBuilder.CreateCylinder('flash-ring', { diameter: 32, height: 3, tessellation: 16 }, scene);
  place(ring, mat, root);
  let t = 0;
  return {
    root,
    update(dtMs) {
      t += dtMs;
      const k = Math.min(1, t / ms), sc = 0.4 + k * maxScale;
      ring.scaling.set(sc, 1 - k * 0.7, sc);
      mat.alpha = (1 - k) * 0.85;
      if (t < ms) return true;
      root.dispose();
      return false;
    },
  };
}

function makePoof(scene, parent, x, y, z, big = true) {
  const root = modelRoot('chicken-poof', scene), ms = big ? 480 : 320, count = big ? 8 : 5;
  root.parent = parent;
  root.position.set(x, y + 16, z);
  const mats = ['#ffffff', '#fff2cc', '#ffd966'].map(c => glowMat(root, c, 0.9));
  const puffs = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2, dia = (big ? 16 : 9) + (i % 3) * 4;
    const m = BABYLON.MeshBuilder.CreateSphere('poof-puff', { diameter: dia, segments: 6 }, scene);
    place(m, mats[i % mats.length], root);
    return { m, vx: Math.cos(a) * (big ? 0.08 : 0.06), vz: Math.sin(a) * (big ? 0.08 : 0.06), vy: 0.05 + (i % 3) * 0.02 };
  });
  let t = 0;
  return {
    root,
    update(dtMs) {
      t += dtMs;
      const k = Math.min(1, t / ms), sc = 0.5 + k * (big ? 1.5 : 0.9);
      for (const p of puffs) {
        p.m.position.set(p.m.position.x + p.vx * dtMs, p.m.position.y + p.vy * dtMs, p.m.position.z + p.vz * dtMs);
        p.m.scaling.setAll(sc * (1 - k * 0.45));
      }
      for (const mat of mats) mat.alpha = (1 - k) * 0.9;
      if (t < ms) return true;
      root.dispose();
      return false;
    },
  };
}

function boardClamp(s, x, z, home, pad = 28) {
  const box = s.edge?.();
  if (box && home.inBoard) {
    return { x: clamp(x, box.x0 + pad, box.x1 - pad), z: clamp(z, box.z0 + pad, box.z1 - pad) };
  }
  const dx = x - home.x, dz = z - home.z, d = Math.hypot(dx, dz), lim = 210;
  if (d <= lim) return { x, z };
  return { x: home.x + (dx / d) * lim, z: home.z + (dz / d) * lim };
}

function pickWander(s, home) {
  const box = s.edge?.();
  if (box && home.inBoard) {
    const pad = 42;
    return { x: box.x0 + pad + Math.random() * Math.max(20, box.x1 - box.x0 - pad * 2),
      z: box.z0 + pad + Math.random() * Math.max(20, box.z1 - box.z0 - pad * 2) };
  }
  const a = Math.random() * Math.PI * 2, r = 70 + Math.random() * 120;
  return { x: home.x + Math.cos(a) * r, z: home.z + Math.sin(a) * r };
}

export function createArmyThrow(scene, s, game) {
  const parent = s.root ?? null, aim = makeAimPreview(scene, parent);
  const capsules = [], chickens = [], mines = [], flashes = [];
  let aiming = false, recockT = 0, colorIdx = 0;

  const pocket = () => (s.save.chickenCapsules ??= []);
  const canThrow = () => !s.building?.() && !s.aboard && !s.jeepKit?.driving && !ridden(s);
  const targetSpot = () => {
    const p = s.player.position, ry = s.player.rotation.y;
    const from = { x: p.x + Math.sin(ry) * 14, y: p.y + 42, z: p.z + Math.cos(ry) * 14 };
    const to = { x: p.x + Math.sin(ry) * THROW_DIST, z: p.z + Math.cos(ry) * THROW_DIST };
    return { from, to, y: groundAt(s, to.x, to.z) };
  };
  const dropMine = (x, z) => {
    if (mines.length >= MAX_MINES) mines.shift().mesh.root.dispose();
    const y = groundAt(s, x, z);
    mines.push({ x, z, y, age: 0, mesh: makeMineEgg(scene, parent, x, y, z) });
  };
  const spawnChicken = (x, z, spec) => {
    if (chickens.length >= MAX_CHICKENS) chickens.shift().node.dispose();
    const box = s.edge?.();
    const inBoard = !!box && x >= box.x0 - 20 && x <= box.x1 + 20 && z >= box.z0 - 20 && z <= box.z1 + 20;
    const home = { x, z, inBoard }, spot = boardClamp(s, x, z, home);
    const kind = spec ?? { color: HATCHES[colorIdx++ % HATCHES.length], age: 1, soldier: true };
    const node = makeHen(scene, { color: kind.color ?? 0, age: 1, soldier: !!kind.soldier, farmer: !!kind.farmer });
    node.parent = parent;
    node.position.set(spot.x, groundAt(s, spot.x, spot.z), spot.z);
    flashes.push(makeFlash(scene, parent, spot.x, node.position.y, spot.z, '#5ceeff', 2.4, 300));
    game.sound?.drum?.(true, 0.25);
    chickens.push({ node, x: spot.x, z: spot.z, vx: 0, vz: 0, age: 0, hp: kind.soldier ? 3 : 1, hitCd: 0,
      soldier: !!kind.soldier, home, goal: pickWander(s, home), mineT: 1100, turnT: 0 });
  };
  const launch = (from, to, spec) => {
    const start = from ? { x: from.x, y: from.y, z: from.z } : targetSpot().from;
    const dx = to.x - start.x, dz = to.z - start.z, len = Math.hypot(dx, dz) || 1;
    const cap = makeMiniCapsule(scene, parent);
    cap.root.position.set(start.x, start.y, start.z);
    capsules.push({ cap, spec, phase: 'fly', t: 0, start, to, dirX: dx / len, dirZ: dz / len, rx: to.x, rz: to.z });
    game.sound?.drum?.(true, 0.14);
  };
  const absorbChickens = () => {
    if (!aiming || pocket().length >= MAX_POCKET || !s.followers) return;
    const px = s.player.position.x, pz = s.player.position.z;
    for (const node of [...s.followers.nodes()]) {
      if (pocket().length >= MAX_POCKET) break;
      if (node.who === JEEP_CHICKEN || Math.hypot(node.position.x - px, node.position.z - pz) > ABSORB_R) continue;
      const rec = s.save.chickens?.find(c => c.id === node.who);
      if (!rec || (rec.age ?? 1) < 1 || rec.roam?.inside) continue;
      pocket().push({ color: rec.color ?? 0, soldier: !!rec.soldier, farmer: !!rec.farmer, age: 1 });
      flashes.push(makeFlash(scene, parent, node.position.x, node.position.y, node.position.z, '#ffaa2b', 2.0, 280));
      s.followers.remove(rec.id);
      s.save.chickens.splice(s.save.chickens.indexOf(rec), 1);
      game.sound?.drum?.(true, 0.3);
      game.keep?.();
    }
  };
  const detonate = (mine, horde) => {
    flashes.push(makeFlash(scene, parent, mine.x, mine.y, mine.z, '#ff881a', 3.8, 380));
    game.sound?.drum?.(false, 0.48);
    if (!horde) return;
    for (const z of horde.zombies) {
      if (!horde.shown(z)) continue;
      if (Math.hypot(z.x - mine.x, z.z - mine.z) <= MINE_BLAST_R + (z.r ?? 20)) horde.hit(z, 99);
    }
  };
  const stepCapsules = dtMs => {
    for (let i = capsules.length - 1; i >= 0; i--) {
      const c = capsules[i];
      c.t += dtMs;
      if (c.phase === 'fly') {
        const u = Math.min(1, c.t / FLY_MS), gy = groundAt(s, c.to.x, c.to.z);
        const x = c.start.x + (c.to.x - c.start.x) * u, z = c.start.z + (c.to.z - c.start.z) * u;
        const y = c.start.y + (gy + 8 - c.start.y) * u + ARC_H * 4 * u * (1 - u);
        c.cap.root.position.set(x, y, z);
        c.cap.body.rotation.x += dtMs * 0.014;
        if (u >= 1) { c.phase = 'roll'; c.t = 0; c.rx = c.to.x; c.rz = c.to.z; }
      } else {
        const u = Math.min(1, c.t / ROLL_MS), ease = 1 - (1 - u) * (1 - u);
        const x = c.rx + c.dirX * ROLL_DIST * ease, z = c.rz + c.dirZ * ROLL_DIST * ease;
        const bounce = u < 0.3 ? Math.sin((u / 0.3) * Math.PI) * 20 : 0;
        c.cap.root.position.set(x, groundAt(s, x, z) + 8 + bounce, z);
        c.cap.body.rotation.x += dtMs * 0.018 * (1 - u * 0.75);
        c.cap.body.rotation.z = Math.PI / 2;
        if (u >= 1) { c.cap.root.dispose(); capsules.splice(i, 1); spawnChicken(x, z, c.spec); }
      }
    }
  };
  const evadeVec = (ch, zombies) => {
    let fx = 0, fz = 0, scared = false;
    for (const z of zombies) {
      const dx = ch.x - z.x, dz = ch.z - z.z, d = Math.hypot(dx, dz) || 1;
      if (d > 240) continue;
      scared = true;
      const w = (240 - d) / (d * d) * 180;
      fx += (dx / d) * w;
      fz += (dz / d) * w;
    }
    const box = s.edge?.();
    if (box && ch.home.inBoard) {
      const margin = 95;
      if (ch.x - box.x0 < margin) fx += (margin - (ch.x - box.x0)) * 0.045;
      if (box.x1 - ch.x < margin) fx -= (margin - (box.x1 - ch.x)) * 0.045;
      if (ch.z - box.z0 < margin) fz += (margin - (ch.z - box.z0)) * 0.045;
      if (box.z1 - ch.z < margin) fz -= (margin - (box.z1 - ch.z)) * 0.045;
    }
    const gx = ch.goal.x - ch.x, gz = ch.goal.z - ch.z, gd = Math.hypot(gx, gz) || 1;
    const tx = scared ? fx + (gx / gd) * 0.45 : gx / gd, tz = scared ? fz + (gz / gd) * 0.45 : gz / gd;
    return { tx, tz, scared, gd };
  };
  const hitChicken = (ch, idx, hitter) => {
    const dmg = hitter.kind === 'zombie-boss' || hitter.kind === 'zombie-medium' ? 3 : 1;
    ch.hp -= dmg;
    if (ch.hp <= 0) {
      if (ch.soldier) dropMine(ch.x, ch.z);
      flashes.push(makePoof(scene, parent, ch.x, ch.node.position.y, ch.z, true));
      game.sound?.drum?.(false, 0.32);
      ch.node.dispose();
      chickens.splice(idx, 1);
      return true;
    }
    ch.hitCd = 1100;
    if (ch.soldier) dropMine(ch.x, ch.z);
    flashes.push(makePoof(scene, parent, ch.x, ch.node.position.y, ch.z, false));
    game.sound?.drum?.(false, 0.2);
    return false;
  };
  const stepChickens = (dtMs, zombies) => {
    for (let i = chickens.length - 1; i >= 0; i--) {
      const ch = chickens[i];
      ch.age += dtMs;
      ch.hitCd = Math.max(0, ch.hitCd - dtMs);
      const hitter = ch.hitCd <= 0 ? zombies.find(z => Math.hypot(z.x - ch.x, z.z - ch.z) < (z.r ?? 20) + 20) : null;
      if (hitter && hitChicken(ch, i, hitter)) continue;
      const { tx, tz, scared, gd } = evadeVec(ch, zombies);
      if (gd < 32 || (ch.turnT += dtMs) > 2200) { ch.goal = pickWander(s, ch.home); ch.turnT = 0; }
      const tired = clamp((ch.age - STAMINA_FULL_MS) / (STAMINA_END_MS - STAMINA_FULL_MS), 0, 1);
      const boost = ch.hitCd > 0 ? 1.45 : 1, speed = (HEN_FAST + (HEN_TIRED - HEN_FAST) * tired) * boost;
      const len = Math.hypot(tx, tz) || 1, dx = (tx / len) * speed, dz = (tz / len) * speed;
      const cl = boardClamp(s, ch.x + dx * dtMs, ch.z + dz * dtMs, ch.home);
      ch.vx = (cl.x - ch.x) / (dtMs || 1);
      ch.vz = (cl.z - ch.z) / (dtMs || 1);
      ch.x = cl.x; ch.z = cl.z;
      ch.node.position.set(ch.x, groundAt(s, ch.x, ch.z), ch.z);
      ch.node.rotation.y = Math.atan2(tx, tz);
      ch.node.animateHen?.(dtMs, true, scared || ch.hitCd > 0);
      if (ch.soldier && (ch.mineT -= dtMs) <= 0) { ch.mineT = MINE_INTERVAL_MS; dropMine(ch.x, ch.z); }
    }
  };
  const stepMines = (dtMs, horde, zombies) => {
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i];
      m.age += dtMs;
      const blink = Math.sin(m.age * 0.014) > 0;
      if (m.mesh.ledMat.emissiveColor) m.mesh.ledMat.emissiveColor.set?.(blink ? 1 : 0.25, blink ? 0.15 : 0.04, 0.04);
      if (m.age < MINE_ARM_MS) continue;
      if (zombies.some(z => Math.hypot(z.x - m.x, z.z - m.z) <= MINE_TRIGGER_R + (z.r ?? 20) * 0.5)) {
        m.mesh.root.dispose();
        mines.splice(i, 1);
        detonate(m, horde);
      }
    }
  };
  const cock = () => {
    if (!canThrow()) return false;
    aiming = true;
    recockT = 0;
    s.player.explorer?.ball?.hold?.();
    const t = targetSpot();
    aim.show(t.from, t.to, t.y, pocket().length > 0);
    game.sound?.click?.();
    return true;
  };
  const stow = () => {
    if (!aiming) return false;
    aiming = false;
    recockT = 0;
    aim.hide();
    s.player.explorer?.ball?.drop?.();
    game.sound?.click?.();
    return true;
  };
  const tap = () => {
    if (!aiming) return false;
    if (!pocket().length) {
      s.player.explorer?.shakeHead?.();
      game.sound?.drum?.(false);
      return false;
    }
    const spec = pocket().shift(), t = targetSpot();
    game.keep?.();
    if (s.player.explorer?.ball?.throw) s.player.explorer.ball.throw(from => launch(from, t.to, spec));
    else launch(t.from, t.to, spec);
    recockT = 320; // (re-cock hand after throw animation completes so player can tap again or hold to stow)
    return true;
  };
  return {
    get aiming() { return aiming; },
    get count() { return pocket().length; },
    get full() { return pocket().length >= MAX_POCKET; },
    get capsules() { return capsules; },
    get chickens() { return chickens; },
    get mines() { return mines; },
    cock,
    stow,
    toggleCock: () => (aiming ? stow() : cock()),
    tap,
    hold: cock,
    release: tap,
    cancel: stow,
    prey(area) {
      let best = null, bestD = Infinity;
      const px = s.player.position.x, pz = s.player.position.z;
      for (const ch of chickens) {
        if (area && (ch.x < area.left || ch.x > area.right || ch.z < area.front || ch.z > area.back)) continue;
        const d = Math.hypot(ch.x - px, ch.z - pz);
        if (d < bestD) { bestD = d; best = { x: ch.x, z: ch.z, vx: ch.vx, vz: ch.vz, prey: true }; }
      }
      return best;
    },
    update(dtMs) {
      if (aiming) {
        if (!canThrow()) stow();
        else {
          if (recockT > 0 && (recockT -= dtMs) <= 0) s.player.explorer?.ball?.hold?.();
          absorbChickens();
          const t = targetSpot();
          aim.show(t.from, t.to, t.y, pocket().length > 0);
        }
      }
      const horde = s.zombies?.horde ?? null;
      const zombies = horde ? horde.zombies.filter(horde.shown) : [];
      stepCapsules(dtMs);
      stepChickens(dtMs, zombies);
      stepMines(dtMs, horde, zombies);
      for (let i = flashes.length - 1; i >= 0; i--) if (!flashes[i].update(dtMs)) flashes.splice(i, 1);
    },
    dispose() {
      aim.dispose();
      capsules.splice(0).forEach(c => c.cap.root.dispose());
      chickens.splice(0).forEach(c => c.node.dispose());
      mines.splice(0).forEach(m => m.mesh.root.dispose());
      flashes.splice(0).forEach(f => f.root.dispose());
    },
  };
}
