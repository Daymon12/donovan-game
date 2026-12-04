// A zombie's model and what it leaves on the ground (S272, S273, S276): the four types, as tall as the player, arms stretched out
// in front and bobbing, legs shuffling; flash(on) lights it white when hit; a hole with a ring of dug-up dirt that it climbs out
// of; a burst of bits when it is knocked out. Ported from the old src/zombie.js (makeZombie, armsForward, bobZombieArms, makeHole)
// with shapes like kit/person.js instead of the old game's model files: the normal one (green, torn blue shirt, shuffles), the
// fast one (thin, orange shirt, runs), the medium boss (the old big zombie, 1.25 times as big, reddish) and the big boss (2.2
// times, about jeep-sized). Its weapons (S285): every zombie's are its hands, which reach what is on the ground, not the air.
import { modelRoot, place, glow } from './paint.js';

export const WEAPONS = Object.freeze({ hands: Object.freeze({ reaches: Object.freeze(['ground']) }) });
export const ARMED = Object.freeze({ 'zombie-normal': ['hands'], 'zombie-fast': ['hands'], 'zombie-medium': ['hands'], 'zombie-boss': ['hands'] });
// What an enemy's weapons can reach: 'ground' (on the land) or 'air' (a ship flying).
export const reaches = (kind, where) => (ARMED[kind] ?? []).some(w => WEAPONS[w]?.reaches.includes(where));

// Each type's look: skin, shirt and trousers, how thin, how big, and how fast its arms bob and legs swing (the old ARM_BOB_SPEED).
export const LOOKS = Object.freeze({
  'zombie-normal': { skin: '#8fbf73', shirt: '#5a6f8a', pants: '#4a3b2e', thin: 1, size: 1, bob: 4, stride: 0.45 },
  'zombie-fast': { skin: '#9cc47d', shirt: '#e8792b', pants: '#3d3d4a', thin: 0.8, size: 1, bob: 9, stride: 0.7 },
  'zombie-medium': { skin: '#b5a86a', shirt: '#7a3f34', pants: '#3b2f2a', thin: 1.1, size: 1.25, bob: 3.5, stride: 0.4 },
  'zombie-boss': { skin: '#7fa36a', shirt: '#5b2d5e', pants: '#2c2433', thin: 1.15, size: 2.2, bob: 3, stride: 0.35 },
});
const HIPS = 24, REACH = -1.35, BOB = 0.22;

function limb(node, scene, material, x, y, len, w) {
  const pivot = new BABYLON.TransformNode('limb', scene);
  pivot.parent = node;
  pivot.position.set(x, y, 0);
  place(BABYLON.MeshBuilder.CreateBox('limb', { width: w, height: len, depth: w }, scene), material, pivot, 0, -len / 2, 0);
  return pivot;
}

export function makeZombie(scene, kind = 'zombie-normal') {
  const look = LOOKS[kind] ?? LOOKS['zombie-normal'], node = modelRoot('zombie', scene), M = BABYLON.MeshBuilder;
  const skin = node.material(look.skin), shirt = node.material(look.shirt), pants = node.material(look.pants);
  const body = new BABYLON.TransformNode('zombie-body', scene);
  body.parent = node;
  body.scaling.set(look.size * look.thin, look.size, look.size * look.thin);
  place(M.CreateCapsule('body', { radius: 7, height: 24, tessellation: 8 }, scene), shirt, body, 0, HIPS + 11, 0);
  const head = place(M.CreateSphere('head', { diameter: 13, segments: 8 }, scene), skin, body, 0, HIPS + 29, 1.5);
  head.rotation.z = 0.2; // (its head hangs to one side)
  for (const x of [-2.5, 2.5]) place(M.CreateSphere('eye', { diameter: 2.4, segments: 6 }, scene), glow(scene, '#ff4a2e'), body, x, HIPS + 30, 7.5);
  node.arms = [-9, 9].map(x => limb(body, scene, skin, x, HIPS + 20, 17, 4));
  node.legs = [-3.6, 3.6].map(x => limb(body, scene, pants, x, HIPS, 24, 5));
  const shadow = place(M.CreateCylinder('zombie-shadow', { diameter: 26, height: 0.4, tessellation: 14 }, scene), node.material('#000000'), node, 0, 0.6, 0);
  shadow.material.alpha = 0.3;
  shadow.scaling.set(look.size, 1, look.size);
  Object.assign(node, { kind, look, skins: [skin, shirt, pants], phase: Math.random() * Math.PI * 2 });
  node.arms.forEach(arm => { arm.rotation.x = REACH; });
  return node;
}

// One frame of its walk: the legs swing with the distance walked and the arms bob up and down in turns (t: time in ms).
export function shuffle(zombie, walked, t) {
  const a = Math.sin(walked * 0.12 / zombie.look.size) * zombie.look.stride * 1.3;
  zombie.legs[0].rotation.x = a;
  zombie.legs[1].rotation.x = -a;
  zombie.arms.forEach((arm, i) => { arm.rotation.x = REACH + Math.sin(t / 1000 * zombie.look.bob + zombie.phase + i * Math.PI) * BOB; });
}

// Hit: it lights up white for a moment.
export function flash(zombie, on) {
  for (const m of zombie.skins) m.emissiveColor = on ? new BABYLON.Color3(0.9, 0.9, 0.9) : new BABYLON.Color3(0, 0, 0);
}

// A hole in the ground: a dark pit with a ring of dug-up dirt and a few clumps round it (the old makeHole), for a zombie this big.
// Starts closed; open(k) opens it (0 to 1), fill(k) fills the pit in and fade(k) fades the dirt away.
export function makeHole(scene, x, z, size = 1, scale = 0.77) {
  const hole = modelRoot('hole', scene), M = BABYLON.MeshBuilder, dirt = hole.material('#8a6a44'), dark = hole.material('#2a1d12');
  hole.position.set(x, 0, z);
  const parts = [place(M.CreateCylinder('hole-ring', { diameter: 86, height: 4, tessellation: 12 }, scene), dirt, hole, 0, 1, 0)];
  const pit = place(M.CreateCylinder('pit', { diameter: 60, height: 2, tessellation: 12 }, scene), dark, hole, 0, 3, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + i * 0.4, clump = M.CreateBox('clump', { size: 8 + (i % 3) * 3 }, scene);
    parts.push(place(clump, dirt, hole, Math.cos(a) * 48, 4, Math.sin(a) * 48));
    clump.rotation.y = a;
  }
  const wide = size * scale;
  hole.scaling.set(0, 1, 0);
  return Object.assign(hole, {
    open: k => hole.scaling.set(k * wide, 1, k * wide),
    fill: k => pit.scaling.set(1 - k, 1, 1 - k),
    fade: k => { dirt.alpha = 1 - k; },
  });
}

// Knocked out: bits of it fly out and fall, and it is gone (S281). Gives update(dtMs) -> false once it is over.
// colours: the bits' own colours instead of the zombie's (a wrecked building's explosion, S307).
export function makeBurst(scene, x, z, kind, { size = 1, ms = 600, colours: own = null } = {}) {
  const look = LOOKS[kind] ?? LOOKS['zombie-normal'], root = modelRoot('zombie-burst', scene);
  root.position.set(x, 30 * size, z);
  const colours = (own ?? [look.skin, look.shirt, look.pants]).map(c => root.material(c));
  const bits = Array.from({ length: 10 }, (_, n) => {
    const a = n / 10 * Math.PI * 2, bit = BABYLON.MeshBuilder.CreateBox('burst-bit', { size: 6 * size }, scene);
    place(bit, colours[n % 3], root);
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
