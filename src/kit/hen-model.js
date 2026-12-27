// The owner's chicken models (assets/chickens, from blender/characters): loaded once for a place and shared. Every chicken there draws the
// same shapes and the same colour pictures, in one draw; near the view it is the fine shape, else the light one. Its movements are read off
// the file's bones once, as it loads, into a picture the graphics chip moves the shape by, so thirty chickens cost no bones each frame.
// dressHen(scene, parent, { model, feathers }, scale) puts one under parent and gives { ready, move(how, speed, dtMs) (how: 'stand',
// 'go' or 'run', at speed metres a second for one its size; standing it looks about and pecks),
// peck() (now), light(level) (0 to 1, touched), clip (what it does now), meshes, error, dispose() }.
import { loadModel, loadTexture } from '../core/assets.js';

const FILES = Object.freeze({
  hen: { file: 'assets/chickens/chicken.glb', white: null, rust: 'assets/chickens/chicken-rust.jpg', gold: 'assets/chickens/chicken-gold.jpg',
    cocoa: 'assets/chickens/chicken-cocoa.jpg' },
  farmer: { file: 'assets/chickens/chicken-farmer.glb', white: null, rust: 'assets/chickens/chicken-farmer-rust.jpg',
    gold: 'assets/chickens/chicken-farmer-gold.jpg', cocoa: 'assets/chickens/chicken-farmer-cocoa.jpg' },
  military: { file: 'assets/chickens/chicken-military.glb', white: null, rust: 'assets/chickens/chicken-military-rust.jpg',
    gold: 'assets/chickens/chicken-military-gold.jpg', cocoa: 'assets/chickens/chicken-military-cocoa.jpg' },
  chick: { file: 'assets/chickens/chick.glb', yellow: null },
});
export const MODELS = Object.freeze(Object.keys(FILES));
// How far from the view (game units) the light shape takes over from the fine one.
export const NEAR = 300;
// How fast its feet carry each model as its file has them (metres a second, tools/blender/hen-steps.py prints them). Its steps go as quick as
// it does, so its feet stay where they are set down and it never floats: between least and most times that; faster than most, it runs.
const GROWN = Object.freeze({ walk: 0.315, run: 0.896 });
export const STEPS = Object.freeze({ hen: GROWN, farmer: GROWN, military: GROWN, chick: Object.freeze({ walk: 0.197, run: 0.523 }), least: 0.5,
  most: Object.freeze({ walk: 3, run: 2.6 }) });
const CLIPS = Object.freeze({ stand: 'Idle', walk: 'Walk', run: 'Run', peck: 'Peck', look: 'LookAround' });
// How long it stands before it pecks or looks about (ms: at least, at most more).
const REST = [1200, 4200];
const FPS = 30; // (how many poses a second of each movement are kept)
const LIT = 0.35;

// A load that fails (the wifi dropped) is tried again; failed for good, the next chicken made tries anew.
async function loadHen(file, scene, retryMs = 1500, tries = 3) {
  try {
    return await loadModel(file, scene);
  } catch (error) {
    if (tries <= 1 || scene.isDisposed) throw error;
    await new Promise(done => setTimeout(done, retryMs));
    return loadHen(file, scene, retryMs, tries - 1);
  }
}

// Every pose of the movements a chicken uses, one row each of its bones' matrices: { texture, clips: { [name]: { first, count } } }.
function readMoves(scene, container) {
  const [skeleton] = container.skeletons, clips = {}, rows = [];
  for (const name of Object.values(CLIPS)) {
    const clip = container.animationGroups.find(group => group.name === name);
    if (!clip) continue; // (a chick does not look about)
    const { from, to } = clip, count = Math.max(1, Math.round((to - from) / 60 * FPS)); // (the file's frames: 60 a second)
    clips[name] = { first: rows.length, count };
    clip.start(true, 1, from, to);
    for (let i = 0; i < count; i++) {
      clip.goToFrame(from + (to - from) * i / count);
      skeleton.prepare(true);
      rows.push(Float32Array.from(skeleton.getTransformMatrices(container.meshes.find(mesh => mesh.skeleton))));
    }
    clip.stop();
  }
  const wide = rows[0].length, all = new Float32Array(wide * rows.length);
  rows.forEach((row, i) => all.set(row, i * wide));
  const T = BABYLON.Texture, texture = BABYLON.RawTexture.CreateRGBATexture(all, wide / 4, rows.length, scene, false, false,
    T.NEAREST_NEAREST, BABYLON.Engine.TEXTURETYPE_FLOAT);
  texture.name = `${container.meshes[0].name}-moves`;
  return { texture, clips, rows: rows.length };
}

// The place's shared models: { [model]: promise of { container, moves, paints } }.
function sharedOf(scene, model) {
  const shared = scene.henModels ??= {};
  shared[model] ??= loadHen(FILES[model].file, scene).then(container => {
    if (!container || scene.isDisposed) return null;
    const moves = readMoves(scene, container);
    for (const clip of [...container.animationGroups]) clip.dispose();
    container.animationGroups = [];
    return { container, moves, paints: {} };
  }).catch(error => {
    delete shared[model];
    throw error;
  });
  return shared[model];
}

// The one material for these feathers: the file's own, or the same with another picture.
function paintOf(scene, { container, paints }, { model, feathers }) {
  const own = container.materials[0], picture = FILES[model][feathers];
  if (!picture) return own;
  if (!paints[feathers]) {
    const paint = own.clone(`${own.name}-${feathers}`);
    for (const key of ['albedoTexture', 'bumpTexture']) if (paint[key] !== own[key]) paint[key]?.dispose();
    paint.bumpTexture = own.bumpTexture;
    paint.albedoTexture = loadTexture(picture, scene);
    paints[feathers] = paint;
  }
  return paints[feathers];
}

function place(scene, parent, shared, look, scale) {
  const { container, moves } = shared, holder = new BABYLON.TransformNode('hen-model', scene), paint = paintOf(scene, shared, look);
  const [root] = container.rootNodes, poses = new BABYLON.BakedVertexAnimationManager(scene);
  holder.parent = parent;
  holder.rotationQuaternion = root.rotationQuaternion.clone(); // (the file's way round, z the other way, into the game's)
  holder.scaling.copyFrom(root.scaling).scaleInPlace(scale);
  poses.texture = moves.texture;
  const meshes = container.meshes.filter(mesh => mesh.skeleton).map(mesh => {
    const copy = new BABYLON.Mesh(mesh.name, scene); // (not mesh.clone, which measures the whole posed shape again: 12 ms a chicken)
    mesh.geometry.applyToMesh(copy);
    Object.assign(copy, { parent: holder, skeleton: mesh.skeleton, sideOrientation: mesh.sideOrientation, material: paint,
      isPickable: false, bakedVertexAnimationManager: poses }); // (a finger finds kit/hen.js's box)
    return copy;
  });
  const find = end => meshes.find(mesh => mesh.name.endsWith(end));
  find('_Near').addLODLevel(NEAR, find('_Far'));
  return { holder, meshes, clips: createClips(moves, poses) };
}

// What it does now. A movement that goes round starts anywhere in it, so no two chickens go in step.
function createClips({ clips, rows }, poses) {
  let now = null, at = 0, round = true;
  poses.setAnimationParameters(0, rows - 1, 0, 0);
  const show = () => {
    const { first, count } = clips[now];
    poses.animationParameters.z = first + Math.min(count - 1, Math.floor(at)); // (in place: set anew, every shape's shader is looked over)
  };
  return {
    get now() { return now; },
    has: name => !!clips[name],
    get done() { return !round && at >= clips[now].count; },
    play(name, { loop = true } = {}) {
      if (!clips[name] || name === now) return;
      [now, round, at] = [name, loop, loop ? Math.random() * clips[name].count : 0];
      show();
    },
    step(dtMs, pace) {
      at += dtMs * FPS / 1000 * pace;
      if (round) at %= clips[now].count;
      show();
    },
  };
}

export function dressHen(scene, parent, look, scale) {
  let made = null, clips = null, gone = false, error = null, rest = REST[0] * Math.random(), lit = 0;
  const idle = dtMs => {
    if (clips.now === CLIPS.peck || clips.now === CLIPS.look) { if (clips.done) clips.play(CLIPS.stand); return; }
    clips.play(CLIPS.stand);
    if ((rest -= dtMs) > 0) return;
    rest = REST[0] + Math.random() * REST[1];
    clips.play(clips.has(CLIPS.look) && Math.random() < 0.35 ? CLIPS.look : CLIPS.peck, { loop: false });
  };
  const light = level => {
    lit = level;
    for (const mesh of made?.meshes ?? []) Object.assign(mesh, { renderOverlay: lit > 0, overlayColor: BABYLON.Color3.White(), overlayAlpha: LIT * lit });
  };
  const ready = sharedOf(scene, look.model).then(shared => {
    if (!shared || gone || scene.isDisposed) return false;
    made = place(scene, parent, shared, look, scale);
    ({ clips } = made);
    clips.play(CLIPS.stand);
    if (lit) light(lit);
    return true;
  }).catch(problem => { error = String(problem.message ?? problem); return false; });
  return {
    ready,
    light,
    get error() { return error; },
    get clip() { return clips?.now ?? null; },
    get meshes() { return made?.meshes ?? []; },
    move(how, speed, dtMs) {
      if (!clips) return;
      const own = STEPS[look.model], gait = how === 'go' && speed <= own.walk * STEPS.most.walk ? 'walk' : 'run';
      if (how === 'stand') idle(dtMs);
      else clips.play(CLIPS[gait]);
      clips.step(dtMs, how === 'stand' ? 1 : Math.max(STEPS.least, Math.min(STEPS.most[gait], speed / own[gait])));
    },
    peck() { if (clips && clips.now !== CLIPS.peck) { clips.play(CLIPS.stand); clips.play(CLIPS.peck, { loop: false }); } },
    dispose() {
      gone = true;
      made?.holder.dispose();
      made = clips = null;
    },
  };
}
