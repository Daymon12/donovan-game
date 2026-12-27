// Models with bones, drawn cheaply (the owner's chickens and zombies): a file is loaded once for a place and shared. Each one there draws the
// same shapes in one draw; near the view the fine shape (its mesh ends in _Near), else the light one (_Far). Its movements are read off the
// file's bones once, as it loads, into a picture the graphics chip moves the shape by, so a crowd costs no bones each frame. sharedModel(scene,
// file, names) (names: its movements) gives a promise of { container, moves, paints }; placeModel(scene, parent, shared, { paint, near, scale,
// blend }) puts one under parent (blend: ms it takes from one movement into the next; 0: at once): { holder, meshes, clips }, clips being { now,
// has(name), done, play(name, { loop, from }) (from: how far through it it starts, 0 to 1; else anywhere), pose(k, dtMs) (it is just this far
// through it now), step(dtMs, pace), settle(k, dtMs) (goes on to the pose k of the way through, 0 to 1, and stays there) }.
import { loadModel } from '../core/assets.js';

const FPS = 30; // (how many poses a second of each movement are kept)

// A load that fails (the wifi dropped) is tried again; failed for good, the next one made tries anew.
async function loadAgain(file, scene, retryMs = 1500, tries = 3) {
  try {
    return await loadModel(file, scene);
  } catch (error) {
    if (tries <= 1 || scene.isDisposed) throw error;
    await new Promise(done => setTimeout(done, retryMs));
    return loadAgain(file, scene, retryMs, tries - 1);
  }
}

// Every pose of the movements it uses, one row each of its bones' matrices: { texture, clips: { [name]: { first, count } } }.
function readMoves(scene, container, names) {
  const [skeleton] = container.skeletons, clips = {}, rows = [];
  for (const name of names) {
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
  return { texture, clips, rows: rows.length, all, wide };
}

export function sharedModel(scene, file, names) {
  const shared = scene.bakedModels ??= {};
  shared[file] ??= loadAgain(file, scene).then(container => {
    if (!container || scene.isDisposed) return null;
    const moves = readMoves(scene, container, names);
    for (const clip of [...container.animationGroups]) clip.dispose();
    container.animationGroups = [];
    return { container, moves, paints: {} };
  }).catch(error => {
    delete shared[file];
    throw error;
  });
  return shared[file];
}

export function placeModel(scene, parent, shared, { paint = shared.container.materials[0], near, scale, blend = 0 }) {
  const { container, moves } = shared, holder = new BABYLON.TransformNode('baked-model', scene);
  const [root] = container.rootNodes, poses = new BABYLON.BakedVertexAnimationManager(scene);
  holder.parent = parent;
  holder.rotationQuaternion = root.rotationQuaternion.clone(); // (the file's way round, z the other way, into the game's)
  holder.scaling.copyFrom(root.scaling).scaleInPlace(scale);
  poses.texture = moves.texture;
  const meshes = container.meshes.filter(mesh => mesh.skeleton).map(mesh => {
    const copy = new BABYLON.Mesh(mesh.name, scene); // (not mesh.clone, which measures the whole posed shape again: 12 ms each)
    mesh.geometry.applyToMesh(copy);
    Object.assign(copy, { parent: holder, skeleton: mesh.skeleton, sideOrientation: mesh.sideOrientation, material: paint,
      isPickable: false, bakedVertexAnimationManager: poses }); // (a finger finds its owner's box)
    return copy;
  });
  const find = end => meshes.find(mesh => mesh.name.endsWith(end));
  find('_Near').addLODLevel(near, find('_Far'));
  const mixed = blend ? createMix(scene, moves, poses, holder) : null;
  return { holder, meshes, clips: createClips(moves, poses, mixed, blend) };
}

// Its own little picture of one pose, for the moments between two movements: draw(row, k) shows it k of the way (0 to 1) from the pose it
// was in at keep() to this row; end() goes back to the shared picture.
function createMix(scene, { texture, all, wide }, poses, holder) {
  const T = BABYLON.Texture, from = new Float32Array(wide), now = new Float32Array(wide);
  let own = null, row = 0;
  holder.onDisposeObservable?.add(() => own?.dispose());
  const end = () => { if (own && poses.texture === own) { poses.texture = texture; poses.setAnimationParameters(0, texture.getSize().height - 1, row, 0); } };
  return {
    end,
    saw: shown => { row = shown; },
    keep() {
      from.set(own && poses.texture === own ? now : all.subarray(row * wide, (row + 1) * wide));
      own ??= BABYLON.RawTexture.CreateRGBATexture(now, wide / 4, 1, scene, false, false, T.NEAREST_NEAREST, BABYLON.Engine.TEXTURETYPE_FLOAT);
      poses.texture = own;
      poses.setAnimationParameters(0, 0, 0, 0);
    },
    draw(shown, k) {
      const soft = k * k * (3 - 2 * k), at = shown * wide;
      row = shown;
      for (let i = 0; i < wide; i++) now[i] = from[i] + (all[at + i] - from[i]) * soft;
      own.update(now);
    },
  };
}

// What it does now. A movement that goes round starts anywhere in it, so no two go in step.
function createClips({ clips, rows }, poses, mixed, blend) {
  let now = null, at = 0, round = true, left = 0; // (left: ms of going over into it still to come)
  poses.setAnimationParameters(0, rows - 1, 0, 0);
  const show = () => {
    const { first, count } = clips[now];
    const row = first + Math.min(count - 1, Math.floor(at));
    if (left > 0) return mixed.draw(row, 1 - left / blend);
    mixed?.saw(row);
    poses.animationParameters.z = row; // (in place: set anew, every shape's shader is looked over)
  };
  const pass = dtMs => { if (left > 0 && (left -= dtMs) <= 0) mixed.end(); };
  return {
    get now() { return now; },
    get mixing() { return left > 0; },
    has: name => !!clips[name],
    get done() { return !round && at >= clips[now].count; },
    play(name, { loop = true, from = Math.random() } = {}) {
      if (!clips[name] || name === now) return;
      if (mixed && now) { mixed.keep(); left = blend; }
      [now, round, at] = [name, loop, loop ? from * clips[name].count : 0];
      show();
    },
    pose(k, dtMs = 0) {
      pass(dtMs);
      at = k * clips[now].count;
      show();
    },
    step(dtMs, pace) {
      pass(dtMs);
      at += dtMs * FPS / 1000 * pace;
      if (round) at %= clips[now].count;
      show();
    },
    settle(k, dtMs) {
      const { count } = clips[now], more = (Math.floor(k * count) - at + count) % count;
      at = (at + Math.min(more, dtMs * FPS / 1000)) % count;
      show();
    },
  };
}
