// A zombie's model and what it leaves on the ground (S272, S273, S276): the owner's five zombies (assets/zombies, from blender/characters), each
// at its own size: the standard one, the runner, the farmer, the second boss and the main boss. makeZombie(scene, kind) gives its node at once,
// facing +z; its model comes in when its file has loaded (node.ready). node.animateZombie(dtMs, speed, { hurry, up, act }) is one frame of its
// life (speed: units a ms; 0: it stands about; hurry: it is after someone; up: how far it is up off the ground, 0 lying to 1; act: what it does
// standing: 'Idle', 'Look', 'Sniff', 'Roar', 'Shove'; else as it likes), node.flash(on) lights it white when hit. A hole with a ring of dug-up
// dirt that it climbs out of; a burst of bits when it is knocked out. Its weapons (S285): every zombie's are its hands, which reach what is on
// the ground, not the air.
import { modelRoot, place } from './paint.js';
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
  'zombie-medium': { file: 'assets/zombies/zombie-medium.glb', feet: { Walk: 0.942, Run: 3.35 }, tall: 2.4, wide: 1.2, size: 1.4,
    bits: ['#b5a86a', '#7a3f34', '#3b2f2a'] },
  'zombie-boss': { file: 'assets/zombies/zombie-boss.glb', feet: { Walk: 1.635, Run: 6.084 }, tall: 4.5, wide: 2.4, size: 2.2,
    bits: ['#7fa36a', '#5b2d5e', '#2c2433'] },
});
const MOVES = Object.freeze(['Idle', 'Look', 'Sniff', 'Walk', 'Run', 'GetUp', 'Roar', 'Shove']);
const ONCE = Object.freeze({ Roar: 1.3, Shove: 1 }); // (done once, this many times as quick as in the file)
const QUICK = [0.6, 1.8]; // (its steps go between this many times as quick as in its file)
const BLEND = 260; // (ms from one movement into the next)

export function makeZombie(scene, kind = 'zombie-normal') {
  const look = LOOKS[kind] ?? LOOKS['zombie-normal'], node = new BABYLON.TransformNode('zombie', scene);
  const pose = new BABYLON.TransformNode('zombie-pose', scene), wide = look.wide * METRE, tall = look.tall * METRE;
  pose.parent = node;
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
  node.animateZombie = (dtMs, speed = 0, { hurry = false, up = null, act = null } = {}) => {
    const clips = made?.clips;
    pace += (speed * 1000 / METRE - pace) * Math.min(1, dtMs / 120); // (metres a second; a stumble does not stop its legs)
    if (!clips) return;
    if (up !== null) {
      clips.play('GetUp', { loop: false });
      return void clips.pose(up, dtMs);
    }
    if (ONCE[act] && clips.has(act)) {
      clips.play(act, { loop: false });
      return void clips.step(dtMs, ONCE[act]);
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

// Knocked out: bits of it fly out and fall, and it is gone (S281). Gives update(dtMs) -> false once it is over.
// colours: the bits' own colours instead of the zombie's (a wrecked building's explosion, S307).
export function makeBurst(scene, x, z, kind, { size = 1, ms = 600, colours: own = null } = {}) {
  const look = LOOKS[kind] ?? LOOKS['zombie-normal'], root = modelRoot('zombie-burst', scene);
  root.position.set(x, 30 * size, z);
  const colours = (own ?? look.bits).map(c => root.material(c));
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
