// A zombie's model and what it leaves on the ground (S272, S273, S276): the owner's five zombies (assets/zombies, from blender/characters), each
// at its own size: the standard one, the runner, the farmer, the second boss and the main boss. makeZombie(scene, kind) gives its node at once,
// facing +z; its model comes in when its file has loaded (node.ready). node.animateZombie(dtMs, speed, { hurry, up, act }) is one frame of its
// life (speed: units a ms; 0: it stands about; hurry: it is after someone; up: how far it is up off the ground, 0 lying to 1; act: what it does
// standing: 'Idle', 'Look', 'Sniff', 'Roar', 'Shove'; else as it likes), node.flash(on) lights it white when hit. A hole with a ring of dug-up
// dirt that it climbs out of; a burst of bits when it is knocked out. Its weapons (S285): every zombie's are its hands, which reach what is on
// the ground, not the air.
import { modelRoot, place, glow } from './paint.js';
import { HEIGHT } from './person.js';
import { sharedModel, placeModel } from './baked-model.js';

const METRE = HEIGHT / 1.65; // (game units in a metre)
const NEAR = 520; // (how far from the view the light shape takes over)

export const WEAPONS = Object.freeze({ hands: Object.freeze({ reaches: Object.freeze(['ground']) }) });
export const ARMED = Object.freeze({ 'zombie-normal': ['hands'], 'zombie-fast': ['hands'],
  'zombie-farmer': ['hands'], 'zombie-medium': ['hands'], 'zombie-boss': ['hands'] });
// What an enemy's weapons can reach: 'ground' (on the land) or 'air' (a ship flying).
export const reaches = (kind, where) => (ARMED[kind] ?? []).some(w => WEAPONS[w]?.reaches.includes(where));

// Each kind: its file; feet: how fast its walk, and its hurry (Run) if it has one, carry it (metres a second, the file's own numbers), so its
// steps go as quick as it does; tall and wide (metres) for a finger; size: its hole and burst; and the colours of the bits it bursts into. Each
// file has them stand about (Idle, Look), sniff the air, walk, run and get up off the ground (GetUp); the bosses roar, and the second shoves;
// from tools/blender/zombie-moves.py.
export const LOOKS = Object.freeze({
  'zombie-normal': { file: 'assets/zombies/zombie-normal.glb', feet: { Walk: 0.449, Run: 2.47 }, tall: 1.75, wide: 0.9, size: 1,
    bits: ['#8fbf73', '#5a6f8a', '#4a3b2e'] },
  'zombie-fast': { file: 'assets/zombies/zombie-fast.glb', feet: { Walk: 1.578, Run: 3.245 }, tall: 1.8, wide: 0.9, size: 1,
    bits: ['#9cc47d', '#e8792b', '#3d3d4a'] },
  'zombie-farmer': { file: 'assets/zombies/zombie-farmer.glb', feet: { Walk: 0.438, Run: 2.41 }, tall: 1.9, wide: 1, size: 1,
    bits: ['#8fbf73', '#b5533c', '#4d6a94'] },
  'zombie-medium': { file: 'assets/zombies/zombie-medium.glb', feet: { Walk: 1.272, Run: 3.35 }, tall: 2.4, wide: 1.2, size: 1.4,
    bits: ['#b5a86a', '#7a3f34', '#3b2f2a'] },
  'zombie-boss': { file: 'assets/zombies/zombie-boss.glb', feet: { Walk: 2.31, Run: 6.084 }, tall: 4.5, wide: 2.4, size: 2.2,
    bits: ['#7fa36a', '#5b2d5e', '#2c2433'] },
});
const MOVES = Object.freeze(['Idle', 'Look', 'Sniff', 'Walk', 'Run', 'GetUp', 'Roar', 'Shove', 'Stomp']);
const ONCE = Object.freeze({ Roar: 1.3, Shove: 1.25, Stomp: 1.5 }); // (done once, this many times as quick as in the file)
const QUICK = [0.6, 1.8]; // (its steps go between this many times as quick as in its file)
const BLEND = 260; // (ms from one movement into the next)
const shadowCache = new WeakMap();
function zombieShadowMat(scene) {
  if (shadowCache.has(scene)) return shadowCache.get(scene);
  const mat = new BABYLON.StandardMaterial('zombie-shadow-mat', scene);
  mat.diffuseColor = new BABYLON.Color3(0.05, 0.03, 0.06);
  mat.specularColor = new BABYLON.Color3(0, 0, 0);
  mat.alpha = 0.42;
  if (BABYLON.DynamicTexture && typeof document !== 'undefined') {
    const tex = new BABYLON.DynamicTexture('zombie-shadow-tex', { width: 128, height: 128 }, scene, true);
    const ctx = tex.getContext?.();
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      g.addColorStop(0, 'rgba(10, 6, 14, 0.95)');
      g.addColorStop(0.55, 'rgba(10, 6, 14, 0.45)');
      g.addColorStop(1, 'rgba(10, 6, 14, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      tex.hasAlpha = true;
      tex.update();
      mat.diffuseTexture = tex;
      mat.opacityTexture = tex;
      mat.alpha = 0.85;
    }
  }
  shadowCache.set(scene, mat);
  return mat;
}

export function makeZombie(scene, kind = 'zombie-normal') {
  const look = LOOKS[kind] ?? LOOKS['zombie-normal'], node = new BABYLON.TransformNode('zombie', scene);
  const pose = new BABYLON.TransformNode('zombie-pose', scene), wide = look.wide * METRE, tall = look.tall * METRE;
  pose.parent = node;
  const shadow = BABYLON.MeshBuilder.CreatePlane?.('zombie-shadow', { size: wide * 1.45 }, scene)
    ?? BABYLON.MeshBuilder.CreateCylinder('zombie-shadow', { diameter: wide * 1.35, height: 0.4, tessellation: 14 }, scene);
  Object.assign(shadow, { parent: node, material: zombieShadowMat(scene), isPickable: false });
  if (shadow.name && BABYLON.MeshBuilder.CreatePlane) shadow.rotation.x = Math.PI / 2;
  shadow.position.y = 0.8;
  node.shadow = shadow;
  const box = BABYLON.MeshBuilder.CreateBox('zombie-touch', { width: wide, height: tall, depth: wide }, scene);
  Object.assign(box, { parent: pose, visibility: 0 }); // (what a finger finds)
  box.position.y = tall / 2;
  let made = null, gone = false, pace = 0;
  Object.assign(node, { kind, look, error: null, flash(on) {
    for (const mesh of made?.meshes ?? []) {
      if (mesh.renderOverlay !== on) Object.assign(mesh, { renderOverlay: on, overlayColor: BABYLON.Color3.White(), overlayAlpha: 0.7 });
    }
  } });
  node.ready = sharedModel(scene, look.file, MOVES).then(shared => {
    if (!shared || gone || scene.isDisposed) return false;
    made = placeModel(scene, pose, shared, { near: NEAR, scale: METRE, blend: BLEND });
    made.clips.play('Idle');
    return true;
  }).catch(problem => { node.error = String(problem.message ?? problem); return false; });
  Object.defineProperty(node, 'meshes', { get: () => made?.meshes ?? [] });
  Object.defineProperty(node, 'moving', { get: () => made?.clips.now ?? null });
  node.animateZombie = (dtMs, speed = 0, opts = {}) => {
    const { hurry = false, up = null, act = null, pound = 0, hunch = 0, twitch = 0, tilt = 0, frenzy = false, climb = 1 } = opts;
    const clips = made?.clips;
    pace += (speed * 1000 / METRE - pace) * Math.min(1, dtMs / 120); // (metres a second; a stumble does not stop its legs)
    const hasPunch = !!clips?.has('Shove');
    const lunge = !hasPunch && up === null && pound > 0 ? Math.sin((pound / 340) * Math.PI) : 0;
    const coil = !hasPunch && up === null && lunge === 0 ? hunch : 0;
    const heave = climb < 1 ? 1 - climb : 0; // (leans one shoulder & arm upward first while clawing out of a boil)
    const still = up === null && pace < look.feet.Walk * 0.2;
    pose.rotation.x = heave ? -heave * 0.42 : lunge * 0.28 - coil * 0.14;
    pose.rotation.z = heave ? Math.sin(climb * Math.PI * 2.5) * 0.26 * heave + heave * 0.22 : (still && pound <= 0 ? tilt : 0);
    pose.rotation.y = still && pound <= 0 ? twitch : 0;
    pose.position.z = lunge * 9 * look.size - coil * 3 * look.size;
    if (!clips) return;
    if (up !== null) {
      clips.play('GetUp', { loop: false });
      return void clips.pose(up, dtMs);
    }
    if (ONCE[act] && clips.has(act)) {
      clips.play(act, { loop: frenzy });
      return void clips.step(dtMs, frenzy ? 1.85 : ONCE[act]);
    }
    if (pace < look.feet.Walk * 0.2) {
      if (act && !ONCE[act]) clips.play(act);
      else if (clips.now !== 'Idle' && clips.now !== 'Look') clips.play(Math.random() < 0.5 ? 'Look' : 'Idle');
      return void clips.step(dtMs, 1);
    }
    const gait = hurry && look.feet.Run ? 'Run' : 'Walk';
    clips.play(gait);
    clips.step(dtMs, Math.max(QUICK[0], Math.min(QUICK[1], pace / look.feet[gait])));
  };
  node.onDisposeObservable?.add(() => {
    gone = true;
    made?.holder.dispose();
    made = null;
  });
  return node;
}

// A hole in the ground: a dark pit with a ring of dug-up dirt and a few clumps round it, for a zombie this big.
// Starts closed; open(k) opens it (0 to 1), fill(k) fills the pit in and fade(k) fades the dirt away.
export function makeHole(scene, x, z, size = 1) {
  const hole = modelRoot('hole', scene), M = BABYLON.MeshBuilder, dirt = hole.material('#8a6a44'), dark = hole.material('#2a1d12');
  hole.position.set(x, 0, z);
  const parts = [place(M.CreateCylinder('hole-ring', { diameter: 86, height: 4, tessellation: 12 }, scene), dirt, hole, 0, 1, 0)];
  const pit = place(M.CreateCylinder('pit', { diameter: 60, height: 2, tessellation: 12 }, scene), dark, hole, 0, 3, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + i * 0.4, clump = M.CreateBox('clump', { size: 8 + (i % 3) * 3 }, scene);
    parts.push(place(clump, dirt, hole, Math.cos(a) * 48, 4, Math.sin(a) * 48));
    clump.rotation.y = a;
  }
  hole.scaling.set(0, 1, 0);
  return Object.assign(hole, {
    open: k => hole.scaling.set(k * size, 1, k * size),
    fill: k => pit.scaling.set(1 - k, 1, 1 - k),
    fade: k => { dirt.alpha = 1 - k; },
  });
}

const GOOP_COLOURS = Object.freeze(['#7bc936', '#c8df3c', '#3b5420', '#9ee64a']);

function goopMaterial(root, hex, bright) {
  const m = root.material(hex);
  if (m.specularColor) m.specularColor = new BABYLON.Color3(0.75, 0.95, 0.45);
  m.specularPower = 64;
  if (m.emissiveColor) m.emissiveColor = new BABYLON.Color3(bright * 0.18, bright * 0.28, bright * 0.04);
  return m;
}

function makeCubeBurst(scene, root, own, size, ms) {
  const colours = own.map(c => root.material(c));
  const bits = Array.from({ length: 10 }, (_, n) => {
    const a = n / 10 * Math.PI * 2, bit = BABYLON.MeshBuilder.CreateBox('burst-bit', { size: 6 * size }, scene);
    place(bit, colours[n % colours.length], root);
    return { bit, vx: Math.cos(a) * 0.18 * size, vz: Math.sin(a) * 0.18 * size, vy: 0.25 + (n % 4) * 0.05 };
  });
  let t = 0;
  return {
    root,
    update(dtMs) {
      t += dtMs;
      for (const b of bits) {
        b.vy -= 0.0012 * dtMs;
        b.bit.position.set(b.bit.position.x + b.vx * dtMs, Math.max(-30 * size, b.bit.position.y + b.vy * dtMs), b.bit.position.z + b.vz * dtMs);
      }
      if (t < ms) return true;
      root.dispose();
      return false;
    },
  };
}

// Knocked out: zombies splatter into a glossy goopy mess that splashes and puddles on the ground; wrecked buildings burst in cubes (S281, S307).
export function makeBurst(scene, x, z, kind, { size = 1, ms = 600, colours: own = null } = {}) {
  const root = modelRoot('zombie-burst', scene), floorY = -28 * size;
  root.position.set(x, 30 * size, z);
  if (own) return makeCubeBurst(scene, root, own, size, ms);
  const dur = Math.max(ms, 1350), mats = GOOP_COLOURS.map((c, i) => goopMaterial(root, c, i === 2 ? 0.35 : 0.85));
  const globs = Array.from({ length: 14 }, (_, n) => {
    const a = (n / 14) * Math.PI * 2 + (n % 3) * 0.22, spd = (0.09 + (n % 5) * 0.036) * size;
    const dia = (6 + (n % 4) * 2.2) * size;
    const bit = BABYLON.MeshBuilder.CreateSphere('goop-glob', { diameter: dia, segments: 6 }, scene);
    place(bit, mats[n % mats.length], root, Math.cos(a) * 5 * size, (n % 3) * 4 * size, Math.sin(a) * 5 * size);
    return { bit, vx: Math.cos(a) * spd, vz: Math.sin(a) * spd, vy: 0.18 + (n % 4) * 0.065,
      splat: false, sx: 1.7 + (n % 3) * 0.35, sz: 1.5 + ((n + 1) % 3) * 0.35 };
  });
  const pools = Array.from({ length: 4 }, (_, n) => {
    const a = (n / 4) * Math.PI * 2 + 0.4, r = (n === 0 ? 0 : 12 + n * 5) * size;
    const p = BABYLON.MeshBuilder.CreateSphere('goop-pool', { diameter: (16 + (n % 2) * 8) * size, segments: 7 }, scene);
    place(p, mats[n % mats.length], root, Math.cos(a) * r, floorY, Math.sin(a) * r);
    p.scaling.set(0.2, 0.08, 0.2);
    return { p, maxX: 1.45 + (n % 2) * 0.45, maxZ: 1.35 + ((n + 1) % 2) * 0.4 };
  });
  let t = 0;
  return {
    root,
    update(dtMs) {
      t += dtMs;
      const k = Math.min(1, t / dur), melt = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1, grow = Math.min(1, t / 180);
      for (const g of globs) {
        if (!g.splat) {
          g.vy -= 0.00125 * dtMs;
          const ny = g.bit.position.y + g.vy * dtMs;
          g.bit.position.set(g.bit.position.x + g.vx * dtMs, Math.max(floorY, ny), g.bit.position.z + g.vz * dtMs);
          if (ny <= floorY) { g.splat = true; g.vx = g.vz = g.vy = 0; }
          else g.bit.scaling.set(0.78, 1.38, 0.78);
        }
        if (g.splat) g.bit.scaling.set(g.sx * melt, 0.14 * melt, g.sz * melt);
      }
      for (const o of pools) o.p.scaling.set(o.maxX * grow * melt, 0.12 * melt, o.maxZ * grow * melt);
      if (t < dur) return true;
      root.dispose();
      return false;
    },
  };
}

const gridTexCache = new WeakMap(), crackTexCache = new WeakMap();
function shieldGridTex(scene) {
  if (gridTexCache.has(scene)) return gridTexCache.get(scene);
  if (!BABYLON.DynamicTexture || typeof document === 'undefined') return null;
  const tex = new BABYLON.DynamicTexture('shield-grid-tex', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext?.();
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 256);
  // Glowing cyan sci-fi grid cells masked by a soft radial falloff so the ripple lights up the glass outward.
  ctx.strokeStyle = 'rgba(110, 240, 255, 0.92)';
  ctx.lineWidth = 3;
  const step = 28;
  for (let p = 16; p < 256; p += step) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(130, 245, 255, 0.22)';
  for (let x = 16; x < 240; x += step) for (let y = 16; y < 240; y += step) {
    if (((x + y) / step) % 2 === 0) ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
  }
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.82)');
  g.addColorStop(0.85, 'rgba(255,255,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  tex.hasAlpha = true;
  tex.update();
  gridTexCache.set(scene, tex);
  return tex;
}

// Fractured cyan forcefield grid with jagged glowing stress cracks radiating from the Main Boss's impact point.
function shieldCrackTex(scene) {
  if (crackTexCache.has(scene)) return crackTexCache.get(scene);
  if (!BABYLON.DynamicTexture || typeof document === 'undefined') return null;
  const tex = new BABYLON.DynamicTexture('shield-crack-tex', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext?.();
  if (!ctx) return null;
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(90, 232, 255, 0.72)';
  ctx.lineWidth = 2.5;
  for (let p = 16; p < 256; p += 28) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
  }
  // Jagged radiating stress cracks (bright white-cyan core + warning flicker branches)
  for (let i = 0; i < 9; i++) {
    let a = (i / 9) * Math.PI * 2 + (i % 3) * 0.14, x = 128, y = 128;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 250, 220, 0.98)' : 'rgba(180, 250, 255, 0.95)';
    ctx.lineWidth = i % 2 === 0 ? 3.5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      a += Math.sin(i * 7 + s * 13) * 0.42;
      x += Math.cos(a) * (16 + (s % 2) * 8);
      y += Math.sin(a) * (16 + (s % 2) * 8);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.88)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  tex.hasAlpha = true;
  tex.update();
  crackTexCache.set(scene, tex);
  return tex;
}

// Expanding glowing cyan grid ripple flush on the glass forcefield; when boss=true, leaves a lingering cracked & flickering grid scar that slowly heals.
export function makeShieldHit(scene, x, z, heading = 0, size = 1, { boss = false } = {}) {
  const root = modelRoot('shield-hit', scene), M = BABYLON.MeshBuilder;
  root.position.set(x, 50 * size, z);
  root.rotation.y = heading;
  const gridMat = new BABYLON.StandardMaterial('shield-grid', scene);
  gridMat.emissiveColor = BABYLON.Color3.FromHexString('#5cebff');
  gridMat.diffuseColor = new BABYLON.Color3(0, 0, 0);
  gridMat.disableLighting = true;
  gridMat.backFaceCulling = false;
  gridMat.alphaMode = BABYLON.Engine?.ALPHA_ADD ?? 1;
  const tex = shieldGridTex(scene);
  if (tex) { gridMat.diffuseTexture = tex; gridMat.opacityTexture = tex; }
  gridMat.alpha = 0.92;
  const sparkMat = glow(scene, '#9af7ff');
  const pane = M.CreatePlane?.('shield-pane', { size: 54 * size }, scene)
    ?? M.CreateCylinder('shield-pane', { diameter: 48 * size, height: 1, tessellation: 6 }, scene);
  Object.assign(pane, { material: gridMat, parent: root, isPickable: false });
  let crackMat = null, crackPane = null;
  if (boss && M.CreatePlane) {
    crackMat = new BABYLON.StandardMaterial('shield-crack', scene);
    crackMat.emissiveColor = BABYLON.Color3.FromHexString('#8cf4ff');
    crackMat.diffuseColor = new BABYLON.Color3(0, 0, 0);
    crackMat.disableLighting = true;
    crackMat.backFaceCulling = false;
    crackMat.alphaMode = BABYLON.Engine?.ALPHA_ADD ?? 1;
    const ctex = shieldCrackTex(scene);
    if (ctex) { crackMat.diffuseTexture = ctex; crackMat.opacityTexture = ctex; }
    crackPane = M.CreatePlane('shield-crack-pane', { size: 96 * size }, scene);
    Object.assign(crackPane, { material: crackMat, parent: root, isPickable: false });
  }
  const sparks = Array.from({ length: boss ? 7 : 4 }, (_, i) => {
    const a = (i / (boss ? 7 : 4)) * Math.PI * 2 + 0.4, s = M.CreateSphere('shield-spark', { diameter: (boss ? 4.4 : 3.4) * size, segments: 4 }, scene);
    Object.assign(s, { material: sparkMat, parent: root, isPickable: false });
    return { mesh: s, vx: Math.cos(a) * 0.17 * size, vy: Math.sin(a) * 0.17 * size };
  });
  let t = 0, rippleMs = 540, life = boss ? 7600 : 540;
  return {
    root,
    update(dtMs) {
      t += dtMs;
      const rk = Math.min(1, t / rippleMs), ease = 1 - (1 - rk) ** 2;
      pane.scaling.setAll(0.45 + ease * 2.15);
      gridMat.alpha = Math.max(0, 0.92 * (1 - rk));
      for (const s of sparks) {
        s.mesh.position.x += s.vx * dtMs;
        s.mesh.position.y += s.vy * dtMs;
        s.mesh.scaling.setAll(Math.max(0.01, 1 - rk));
      }
      if (crackMat) {
        const heal = t < 5000 ? 1 : Math.max(0, 1 - (t - 5000) / (life - 5000));
        const buzz = t < 4800 ? 0.82 + Math.sin(t * 0.032) * 0.14 : 0.9;
        crackMat.alpha = heal * buzz * Math.min(1, t / 120);
      }
      if (t < life) return true;
      gridMat.dispose();
      crackMat?.dispose();
      sparkMat.dispose();
      root.dispose();
      return false;
    },
  };
}
