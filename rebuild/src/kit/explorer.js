// The Blender kid (S419, assets/characters/kid.blend, rigged on the explorer's bones and clips) replaces only the on-foot
// player's drawing. Its GLB carries named skeletal clips; walking,
// force/carry/tool poses, jet flame, skin changes and disposal still belong to the existing person and site controls.
import { loadModel } from '../core/assets.js';
import { createScannerEffect } from './scanner-effect.js';
import { createWristGun } from './wrist-gun.js';

const MODEL = 'assets/characters/kid.glb';
const CLIPS = { wave: 'Explorer_Wave', idle: 'Explorer_Idle', walk: 'Kid_Walk', run: 'Kid_Run' }; // (the owner's Mixamo walk and run)
const MOVES = [CLIPS.idle, CLIPS.walk, CLIPS.run];
// The walk turns into the run as the push on the stick goes from runFrom to runAt of his top pace (S422); fadeMs: how long a
// change of clip takes to blend in, so he never snaps from one to another.
// The helmet's glass (S423): see-through but plainly there, a light blue bubble with a shine and a faint glow.
export const GLASS = Object.freeze({ alpha: 0.2, roughness: 0.25, glow: '#1d4a57' });
export const BLEND = Object.freeze({ runFrom: 0.5, runAt: 0.9, fadeMs: 180 });
// The kid in his file's units: from his boots' soles to the top of his hair, and the bottoms of his jetpack's two tanks
// (up from the soles, back from his middle, out to each side; width: the flame's mouth), where person.js lights the jets.
export const KID = Object.freeze({ height: 3.075, nozzle: Object.freeze({ up: 1.208, back: 0.488, side: 0.335, width: 0.2 }) });
const MODEL_HEIGHT = KID.height;

// Turning the existing player root also makes his head face the current camera. Movement cancels the greeting.
export function faceCamera(person, camera) {
  const at = camera?.globalPosition ?? camera?.position;
  if (!at) return;
  const dx = at.x - person.position.x, dz = at.z - person.position.z;
  if (Math.hypot(dx, dz) > 0.01) person.rotation.y = Math.atan2(dx, dz);
}

function play(state, name, loop = true) {
  if (state.current === name) return;
  for (const group of state.groups) group.stop();
  state.current = name;
  const clip = state.groups.find(group => group.name === name);
  clip?.start(loop, 1, clip.from, clip.to);
}

// How much of the idle, the walk and the run he shows: standing, all idle; moving, the walk giving way to the run with the pace.
export function moveWeights(moving, pace) {
  if (!moving) return [1, 0, 0];
  const run = Math.max(0, Math.min(1, (pace - BLEND.runFrom) / (BLEND.runAt - BLEND.runFrom)));
  return [0, 1 - run, run];
}

// The three loop together; each frame their weights ease toward the targets (they always add up to one), and the walk and
// the run stretch to one shared stride so their feet stay in step while they blend.
function locomote(state, targets, dtMs) {
  const clips = MOVES.map(name => state.groups.find(group => group.name === name));
  if (state.current !== 'move') {
    for (const group of state.groups) group.stop();
    state.current = 'move';
    state.weights = [...targets];
    for (const clip of clips) clip?.start(true, 1, clip.from, clip.to);
  }
  const k = Math.min(1, dtMs / BLEND.fadeMs);
  state.weights = state.weights.map((w, i) => w + (targets[i] - w) * k);
  clips.forEach((clip, i) => { if (clip) clip.weight = state.weights[i]; });
  const [, walk, run] = clips, [, ww, rw] = state.weights, share = rw / (ww + rw || 1);
  const walkLen = walk ? walk.to - walk.from : 1, runLen = run ? run.to - run.from : 1, stride = walkLen * (1 - share) + runLen * share;
  if (walk) walk.speedRatio = walkLen / stride;
  if (run) run.speedRatio = runLen / stride;
}

function interrupted(person, state) {
  return state.moving || state.air || person.carrying || person.pointing || person.using != null || !person.isEnabled();
}

// Setup returns immediately; while the file loads, the existing shape model remains usable. A late load after leaving
// the place is disposed, rather than adding meshes into a scene that the player already left.
export function attachExplorer(person, scene, height) {
  const state = { groups: [], current: null, moving: false, air: false, waving: false, greeted: false, disposed: false };
  const fallback = person.getChildMeshes?.().filter(mesh => mesh !== person.flame && !person.jetFlames?.includes(mesh)) ?? [];
  const api = {
    state,
    pose(moving, air, pace = 1) { Object.assign(state, { moving, air, pace }); },
    wave() {
      if (!state.container || interrupted(person, state)) return false;
      state.greeted = true;
      state.waving = true;
      faceCamera(person, scene.activeCamera);
      play(state, CLIPS.wave, false);
      return true;
    },
    update(dtMs = 16) {
      state.dtMs = dtMs;
      if (!state.container || state.disposed) return;
      if (!state.greeted) { state.greeted = true; api.wave(); }
      if (state.waving && interrupted(person, state)) state.waving = false;
      if (!state.waving) locomote(state, moveWeights(state.moving && !state.air, state.pace ?? 1), dtMs);
      syncJacket(person, state);
    },
  };
  person.onDisposeObservable.add(() => disposeExplorer(scene, state));
  api.ready = loadModel(MODEL, scene).then(container => {
    if (!container) return false;
    if (state.disposed) { container.dispose(); return false; }
    setupExplorer(person, scene, container, state, height, fallback);
    return true;
  }).catch(error => {
    state.error = String(error.message ?? error);
    state.container?.dispose();
    state.visual?.dispose();
    state.container = null;
    if (!state.disposed) for (const mesh of fallback) mesh.setEnabled(true);
    return false;
  });
  return api;
}

function setupExplorer(person, scene, container, state, height, fallback) {
  state.container = container;
  container.addAllToScene();
  state.groups = container.animationGroups;
  for (const group of state.groups) group.stop();
  const model = new BABYLON.TransformNode('explorer-visual', scene);
  model.parent = person;
  model.scaling.setAll(height / MODEL_HEIGHT);
  const nodes = [...container.transformNodes, ...container.meshes];
  for (const node of nodes) if (!node.parent) node.parent = model;
  state.visual = model;
  state.jacket = person.jacket.diffuseColor.toHexString();
  const glass = container.materials.find(mat => mat.name === 'Explorer | Clear helmet dome');
  if (glass) Object.assign(glass, { alpha: GLASS.alpha, roughness: GLASS.roughness, emissiveColor: BABYLON.Color3.FromHexString(GLASS.glow) });
  state.shirt = container.materials.find(mat => mat.name.startsWith('Explorer | Dusty blue shirt'));
  for (const mesh of fallback) mesh.setEnabled(false);
  const wave = state.groups.find(group => group.name === CLIPS.wave);
  if (!wave) throw Error('Explorer_Wave is missing from the character asset');
  wave.onAnimationGroupEndObservable.add(() => { state.waving = false; });
  setupPoses(person, scene, state, nodes);
  const emitter = nodes.find(node => node.name === 'Scanner_Emitter');
  if (emitter) state.effect = createScannerEffect(scene, () => {
    emitter.parent?.computeWorldMatrix(true);
    emitter.computeWorldMatrix(true);
    return emitter.getAbsolutePosition().clone();
  }, container.materials.find(mat => mat.name.startsWith('Explorer | Scanner cyan')));
  if (emitter) state.wristGun = createWristGun(scene, emitter); // (opens when the gun is chosen, person.gunMode, S473)
}

function syncJacket(person, state) {
  const color = person.jacket.diffuseColor.toHexString();
  if (color === state.jacket) return;
  state.jacket = color;
  state.shirt?.albedoColor?.copyFrom(person.jacket.diffuseColor);
}

// The game already expresses carry, point and tool use as arm angles. Apply those over the idle pose after skeletal
// animation, so swapping the drawing does not remove the existing controls. The old limb nodes stay as pose inputs.
function setupPoses(person, scene, state, nodes) {
  const idle = state.groups.find(group => group.name === CLIPS.idle);
  idle?.start(true, 1, idle.from, idle.to);
  idle?.goToFrame(idle.from);
  const find = name => nodes.find(node => node.name === `mixamorig:${name}`);
  state.limbs = ['RightArm', 'LeftArm', 'RightUpLeg', 'LeftUpLeg'].map(name => {
    const node = find(name);
    return { node, down: node?.rotationQuaternion?.clone() };
  });
  idle?.stop();
  state.poseObserver = scene.onAfterAnimationsObservable?.add(() => {
    applyPoses(person, state);
    const target = person.forceTarget ?? person.scanTarget ?? person.scanPoint;
    state.effect?.update(state.dtMs ?? 16, person.pointing ? target : null, person.scanProgress ?? 0,
      { scanning: !!person.scanning }); // (a scan fills the ring)
    state.wristGun?.update(state.dtMs ?? 16, !!person.gunMode);
  });
}

function applyPoses(person, state) {
  if (state.waving || (!state.air && !person.seated && !person.carrying && !person.pointing && person.using == null)) return;
  const axis = BABYLON.Vector3.TransformNormal(BABYLON.Axis.X, person.getWorldMatrix()).normalize();
  for (let i = 0; i < state.limbs.length; i++) {
    if (i > 1 && !state.air && !person.seated) continue; // (legs: in the air, or sitting)
    const { node, down } = state.limbs[i];
    if (!node || !down) continue;
    const angle = (i < 2 ? person.arms[i] : person.legs[i - 2]).rotation.x;
    node.rotationQuaternion.copyFrom(poseRotation(node.parent.computeWorldMatrix(true), axis, angle, down));
  }
}

// Convert the existing person's world-space limb rotation into the imported bone parent's coordinate system.
export function poseRotation(parentWorld, worldAxis, angle, down) {
  const inverse = parentWorld.clone().invert();
  const local = BABYLON.Vector3.TransformNormal(worldAxis, inverse).normalize();
  // A glTF handedness conversion reflects the bone parent: rotation axes are pseudovectors, so their sign flips too.
  const handedness = parentWorld.determinant() < 0 ? -1 : 1;
  return BABYLON.Quaternion.RotationAxis(local, angle * handedness).multiply(down);
}

function disposeExplorer(scene, state) {
  state.disposed = true;
  if (state.poseObserver) scene.onAfterAnimationsObservable?.remove(state.poseObserver);
  state.effect?.dispose();
  state.container?.dispose();
  state.visual?.dispose();
}
