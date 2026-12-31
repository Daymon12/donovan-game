// Sculpted toxic bile-amber boils, ruptured craters, murky smoke, and geyser eruptions (shared by kit/horde-view.js respawns and
// kit/site/infestation.js). Uses Blender GLBs under assets/models/ with zero extra render passes for mobile.
import { loadModel } from '../core/assets.js';
import { modelRoot, glow } from './paint.js';

export const BOIL_FILES = Object.freeze({
  boil: 'assets/models/zombie-boil.glb',
  crater: 'assets/models/zombie-crater.glb',
  bossBoil: 'assets/models/boss-boil.glb',
  bossCrater: 'assets/models/boss-crater.glb',
  deadTree: 'assets/models/dead-tree.glb',
  boulder: 'assets/models/boulder.glb',
});
const SCALE = 58;
const assetCache = new WeakMap(), smokeCache = new WeakMap();

function getAsset(scene, url) {
  let map = assetCache.get(scene);
  if (!map) assetCache.set(scene, map = new Map());
  if (!map.has(url)) map.set(url, Promise.resolve(loadModel(url, scene)).catch(() => null));
  return map.get(url);
}

export function attachGlb(scene, url, parent, onReady, scale = SCALE) {
  let gone = false, inst = null;
  getAsset(scene, url).then(container => {
    if (gone || !container || scene.isDisposed) return;
    inst = container.instantiateModelsToScene(name => `${name}-${Math.random().toString(36).slice(2, 6)}`);
    for (const node of inst.rootNodes) {
      node.parent = parent;
      node.scaling.setAll(scale);
      for (const m of node.getChildMeshes?.() ?? []) m.isPickable = false;
    }
    onReady?.();
  });
  return { dispose() { gone = true; inst?.dispose?.(); } };
}

export function makeEruption(scene, x, z, { boss = false, mini = false, parent = null, y = 0 } = {}) {
  const root = modelRoot('boil-eruption', scene), M = BABYLON.MeshBuilder;
  Object.assign(root, { parent });
  root.position.set(x, y + 4, z);
  const bileMat = glow(scene, boss ? '#d4eb2c' : '#b2cc34');
  const oliveMat = root.material(boss ? '#3b4a18' : '#536120', { shine: 0.35 });
  const mudMat = root.material('#29241e', { shine: 0.1 });
  const count = mini ? 10 : boss ? 28 : 18, sc = mini ? 0.7 : boss ? 1.55 : 1;
  const blobs = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + (i % 3) * 0.25, spd = (0.04 + (i % 5) * 0.025) * sc;
    const mat = i % 3 === 0 ? bileMat : i % 3 === 1 ? oliveMat : mudMat;
    const mesh = M.CreateSphere('ooze-blob', { diameter: (4.5 + (i % 4) * 2.4) * sc, segments: 5 }, scene);
    Object.assign(mesh, { material: mat, parent: root, isPickable: false });
    return { mesh, vx: Math.cos(a) * spd, vz: Math.sin(a) * spd, vy: (0.24 + (i % 4) * 0.075) * sc, y: 0 };
  });
  const ring = mini ? null : M.CreateTorus('erupt-ring', { diameter: 42 * sc, thickness: 4.5 * sc, tessellation: 20 }, scene);
  if (ring) Object.assign(ring, { material: bileMat, parent: root, isPickable: false, position: new BABYLON.Vector3(0, 2, 0) });
  let age = 0, life = mini ? 720 : boss ? 1250 : 950;
  return {
    root,
    update(dtMs) {
      age += dtMs;
      const k = Math.min(1, age / life);
      for (const b of blobs) {
        b.vy -= 0.00085 * dtMs;
        b.y = Math.max(0, b.y + b.vy * dtMs);
        b.mesh.position.set(b.mesh.position.x + b.vx * dtMs, b.y, b.mesh.position.z + b.vz * dtMs);
        b.mesh.scaling.setAll(Math.max(0.05, 1 - k * 0.85));
      }
      if (ring) { ring.scaling.set(0.6 + k * 2.6, 1, 0.6 + k * 2.6); ring.visibility = Math.max(0, 1 - k); }
      if (age < life) return true;
      bileMat.dispose();
      root.dispose();
      return false;
    },
    dispose() { bileMat.dispose(); root.dispose(); },
  };
}

function smokeMat(scene, boss) {
  let pair = smokeCache.get(scene);
  if (!pair) smokeCache.set(scene, pair = {});
  const key = boss ? 'boss' : 'norm';
  if (pair[key]) return pair[key];
  const mat = new BABYLON.StandardMaterial(`boil-smoke-${key}`, scene);
  mat.emissiveColor = BABYLON.Color3.FromHexString(boss ? '#5d6b24' : '#4f5732');
  mat.diffuseColor = new BABYLON.Color3(0, 0, 0);
  mat.disableLighting = true;
  mat.alpha = 0.42;
  if (BABYLON.DynamicTexture && typeof document !== 'undefined') {
    const tex = new BABYLON.DynamicTexture(`boil-smoke-tex-${key}`, { width: 128, height: 128 }, scene, true);
    const ctx = tex.getContext?.();
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
      g.addColorStop(0, boss ? 'rgba(110, 125, 42, 0.70)' : 'rgba(92, 102, 58, 0.56)');
      g.addColorStop(0.45, boss ? 'rgba(64, 74, 28, 0.36)' : 'rgba(58, 64, 42, 0.26)');
      g.addColorStop(1, 'rgba(26, 30, 18, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      tex.hasAlpha = true;
      tex.update();
      mat.diffuseTexture = tex;
      mat.opacityTexture = tex;
      mat.alpha = 0.9;
    }
  }
  return (pair[key] = mat);
}

function makeAtmosphere(scene, parent, boss) {
  const sm = smokeMat(scene, boss), glowMat = glow(scene, boss ? '#d9f035' : '#b8cf42'), M = BABYLON.MeshBuilder;
  const puffs = Array.from({ length: boss ? 9 : 5 }, (_, i) => {
    const p = M.CreatePlane?.('boil-smoke', { size: boss ? 62 : 38 }, scene)
      ?? M.CreateSphere('boil-smoke', { diameter: boss ? 40 : 24, segments: 4 }, scene);
    Object.assign(p, { material: sm, parent, isPickable: false, billboardMode: BABYLON.Mesh?.BILLBOARDMODE_ALL ?? 7 });
    return { mesh: p, a: (i / (boss ? 9 : 5)) * Math.PI * 2, r: (boss ? 22 : 12) + (i % 3) * 8, phase: i * 0.71 };
  });
  const motes = Array.from({ length: boss ? 7 : 4 }, (_, i) => {
    const m = M.CreateSphere('spore-mote', { diameter: boss ? 3.8 : 2.6, segments: 4 }, scene);
    Object.assign(m, { material: glowMat, parent, isPickable: false });
    return { mesh: m, a: (i / (boss ? 7 : 4)) * Math.PI * 2, r: (boss ? 28 : 14) + (i % 3) * 8, phase: i * 1.1 };
  });
  return {
    update(t, intensity = 1) {
      for (const p of puffs) {
        const cyc = (t * (boss ? 0.00024 : 0.00028) + p.phase) % 1, rise = cyc * (boss ? 105 : 68);
        p.mesh.position.set(Math.cos(p.a + cyc * 1.1) * (p.r + cyc * 16), 8 + rise, Math.sin(p.a + cyc * 1.1) * (p.r + cyc * 16));
        p.mesh.scaling.setAll((0.45 + cyc * 1.35) * intensity);
        p.mesh.visibility = Math.sin(cyc * Math.PI) * intensity;
      }
      for (const m of motes) {
        const cyc = (t * 0.00036 + m.phase) % 1, rise = cyc * (boss ? 86 : 52);
        m.mesh.position.set(Math.cos(m.a + cyc * 2.1) * m.r, 6 + rise, Math.sin(m.a + cyc * 2.1) * m.r);
        m.mesh.scaling.setAll(Math.sin(cyc * Math.PI) * intensity);
      }
    },
    dispose() { glowMat.dispose(); for (const p of puffs) p.mesh.dispose(); for (const m of motes) m.mesh.dispose(); },
  };
}

function makeGlowHalo(scene, parent, { size = 72, hex = '#b8cc32', y = 8 } = {}) {
  const plane = BABYLON.MeshBuilder.CreatePlane?.('crater-halo', { size }, scene);
  if (!plane) return { dispose() {} };
  const mat = new BABYLON.StandardMaterial('crater-halo-mat', scene);
  mat.emissiveColor = BABYLON.Color3.FromHexString(hex);
  mat.diffuseColor = new BABYLON.Color3(0, 0, 0);
  mat.disableLighting = true;
  mat.alphaMode = BABYLON.Engine?.ALPHA_ADD ?? 1;
  mat.alpha = 0.48;
  if (BABYLON.DynamicTexture && typeof document !== 'undefined') {
    const tex = new BABYLON.DynamicTexture('crater-halo-tex', { width: 128, height: 128 }, scene, true);
    const ctx = tex.getContext?.();
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
      g.addColorStop(0, 'rgba(220, 240, 90, 0.80)');
      g.addColorStop(0.4, 'rgba(155, 180, 42, 0.34)');
      g.addColorStop(1, 'rgba(60, 72, 18, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      tex.hasAlpha = true;
      tex.update();
      mat.diffuseTexture = tex;
      mat.opacityTexture = tex;
    }
  }
  Object.assign(plane, { material: mat, parent, isPickable: false, position: new BABYLON.Vector3(0, y, 0) });
  plane.rotation.x = Math.PI / 2;
  return { plane, dispose() { mat.diffuseTexture?.dispose?.(); mat.dispose(); plane.dispose(); } };
}

export function makeBoil(scene, x, z, { boss = false, parent = null, y = 0, turn = 0 } = {}) {
  const root = modelRoot(boss ? 'boss-boil' : 'zombie-boil', scene), M = BABYLON.MeshBuilder;
  Object.assign(root, { parent });
  root.position.set(x, y, z);
  root.rotation.y = turn;
  const boilHolder = new BABYLON.TransformNode('boil-holder', scene), craterHolder = new BABYLON.TransformNode('crater-holder', scene);
  boilHolder.parent = craterHolder.parent = root;
  craterHolder.setEnabled(false);
  let ruptured = false, smokeLevel = 0.35;
  const boilInst = attachGlb(scene, boss ? BOIL_FILES.bossBoil : BOIL_FILES.boil, boilHolder, () => boilHolder.setEnabled(!ruptured));
  const craterInst = attachGlb(scene, boss ? BOIL_FILES.bossCrater : BOIL_FILES.crater, craterHolder, () => craterHolder.setEnabled(ruptured));
  const ringMat = boss ? glow(scene, '#c4dc28') : null;
  const ring = boss ? M.CreateTorus('boss-boil-ring', { diameter: 145, thickness: 3.5, tessellation: 24 }, scene) : null;
  if (ring) Object.assign(ring, { material: ringMat, parent: root, isPickable: false, position: new BABYLON.Vector3(0, 2.5, 0) });
  const halo = makeGlowHalo(scene, root, { size: boss ? 150 : 88, hex: boss ? '#d4ec2e' : '#a8bd34', y: 4 });
  const atmo = makeAtmosphere(scene, root, boss);
  root.scaling.setAll(0.01);
  return {
    root,
    setGrowth(k, t) {
      const pulse = 1 + Math.sin(t * (boss ? 0.014 : 0.008)) * (boss ? 0.12 : 0.06) * k;
      const sc = Math.max(0.01, (0.12 + k * 0.94) * pulse);
      root.scaling.set(sc, sc * (boss ? 1.1 : 1), sc);
      smokeLevel = 0.3 + k * 0.65;
      if (ring) ring.scaling.setAll(0.6 + ((t * 0.0012) % 1) * 1.1);
    },
    rupture() {
      [ruptured, smokeLevel] = [true, 1];
      boilHolder.setEnabled(false);
      craterHolder.setEnabled(true);
      if (ring) ring.setEnabled(false);
      root.scaling.setAll(1.06);
    },
    shrink(k) { root.scaling.setAll(Math.max(0.01, 1.06 * (1 - k))); smokeLevel = Math.max(0, 1 - k); },
    tick(t) { atmo.update(t, smokeLevel); if (halo.plane) halo.plane.scaling.setAll(0.88 + Math.sin(t * 0.005) * 0.14); },
    dispose() { halo.dispose(); atmo.dispose(); boilInst.dispose(); craterInst.dispose(); ringMat?.dispose(); root.dispose(); },
  };
}
