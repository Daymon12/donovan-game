// The kid in the red jacket (the Street Raider): the player on foot and in vehicle seats, his bones, his clips and what is on his arm.
import { loadModel } from '../core/assets.js';
import { createScannerEffect } from './scanner-effect.js';
import { createRifle } from './rifle.js';
import { GAIT, aiming, turnToward } from './gait.js';
import { HOLDS, createAimPose } from './aim-pose.js';
import { createBallPose } from './ball-pose.js';
import { createBlink } from './blink.js';
import { createRidePose } from './ride-pose.js';
import { ROLL } from './dodge.js';
import { BLEND, CLIPS, STRIDE, createTurnSense, easeHold, moveMix, strideMs } from './kid-moves.js';

const MODEL = 'assets/characters/street-raider.glb'; // (made by tools/blender/kid-into-game.py, then kid_eyelids.py and add-roll.py)
const WAVE = 'Explorer_Wave', POSE = 'Explorer_Idle'; // (POSE: his arms and legs hanging: what the carry, point and seat poses turn from)
// (never played: the poses he aims in, one shot's kick and the rifle taking shape, read by kit/aim-pose.js)
const AIMS = Object.freeze({ device: { pose: 'Kid_Aim' }, rifle: { pose: 'Rifle_Aim', shot: 'Rifle_Fire', make: 'Rifle_Form' } });
// Model height in his file's metres and the default offsets used before the loaded model's own nozzles take over.
export const KID = Object.freeze({ height: 1.65, nozzle: Object.freeze({ up: 0.581, back: 0.262, side: 0.105, width: 0.107 }) });
const MODEL_HEIGHT = KID.height;
const ARM_UP = 0.75; // (how far into the pose, and the rifle out, before he fires)

// Turning the existing player root also makes his head face the current camera. Movement cancels the greeting.
export function faceCamera(person, camera) {
  const at = camera?.globalPosition ?? camera?.position;
  if (!at) return;
  const dx = at.x - person.position.x, dz = at.z - person.position.z;
  if (Math.hypot(dx, dz) > 0.01) person.rotation.y = Math.atan2(dx, dz);
}

const STEPS = Object.keys(STRIDE);
const findClip = (state, name) => state.groups.find(group => group.name === name);

function stopClips(state) {
  for (const group of state.groups) group.stop();
}

function play(state, name, loop = true) {
  if (state.current === name) return;
  stopClips(state);
  state.current = name;
  const clip = findClip(state, name);
  clip?.start(loop, 1, clip.from, clip.to);
}

// How far into his stride he is (0 to 1), from a step clip already playing, so one that joins in starts on the same foot.
function strideAt(state) {
  for (const name of STEPS) {
    const clip = state.weights[name] > 0 ? findClip(state, name) : null, at = clip?.animatables?.[0]?.masterFrame;
    if (Number.isFinite(at)) return (at - clip.from) / (clip.to - clip.from);
  }
  return 0;
}

// Moves a clip to a frame without touching him: Babylon's goToFrame writes the whole clip onto his bones at once (a jolt for a
// frame), or, told to mind the weight, puts it in the mix a second time (he flickered bigger, or vanished). So his pose is put back,
// and the clip comes in with the next frame's mix, by its weight.
function cueClip(clip, frame) {
  const kept = (clip.targetedAnimations ?? []).map(({ target, animation }) => [target, animation.targetProperty, target[animation.targetProperty]]);
  clip.goToFrame(frame);
  for (const [target, property, value] of kept) target[property] = value;
}

function startClip(state, name) {
  const clip = findClip(state, name), steps = name in STRIDE;
  if (!clip) return;
  const into = steps ? strideAt(state) : 0;
  clip.start(true, 1, clip.from, clip.to);
  cueClip(clip, clip.from + (clip.to - clip.from) * into);
}

// Each frame the clips' weights ease toward the mix ({ clip: share }); only clips that show are playing. The steps share one stride,
// as long as the ground he is covering asks for, so his feet stay together while they blend and never skate.
function locomote(state, mix, dtMs) {
  const fresh = state.current !== 'move', stepping = STEPS.some(name => mix[name]);
  const resting = mix[CLIPS.look] && state.weights[CLIPS.stand] > 0.3; // (from standing busy, or down from the jetpack)
  const k = fresh ? 1 : Math.min(1, dtMs / (mix[ROLL.clip] ? ROLL.fadeMs : stepping ? BLEND.stepMs : resting ? BLEND.restMs : BLEND.fadeMs));
  if (fresh) {
    stopClips(state);
    state.current = 'move';
    state.weights = {};
  }
  const w = state.weights;
  for (const name of new Set([...Object.keys(w), ...Object.keys(mix)])) {
    if (!(name in w)) { startClip(state, name); w[name] = 0; }
    w[name] += ((mix[name] ?? 0) - w[name]) * k;
    if (!mix[name] && w[name] < 0.005) { findClip(state, name)?.stop(); delete w[name]; }
  }
  const sum = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  for (const name of Object.keys(w)) { w[name] /= sum; const clip = findClip(state, name); if (clip) clip.weight = w[name]; }
  const ms = strideMs(w, state.speed);
  for (const name of STEPS) if (w[name]) { const clip = findClip(state, name); if (clip) clip.speedRatio = STRIDE[name].ms / ms; }
}

// How fast he really goes over the ground (units a ms), evened out over a few frames: walls, stairs and the stick all count.
function senseSpeed(person, state, dtMs) {
  const { x, z } = person.position, was = state.at ?? { x, z }, now = Math.hypot(x - was.x, z - was.z) / Math.max(1, dtMs);
  state.at = { x, z };
  if (now < 1) state.speed += (now - state.speed) * Math.min(1, dtMs / 40); // (faster than that he was set down somewhere else)
}

// The dodge he is in (kit/dodge.js), or null.
const rollOf = person => (!person.seated && !person.riding && person.rolling) || null;

function handsBusy(person, state) {
  return !!(state.air || aiming(person) || state.ball?.busy);
}

function interrupted(person, state) {
  return state.moving || !!rollOf(person) || handsBusy(person, state) || !person.isEnabled();
}

// Whatever turns him at once (the laser, the Force, a wave), his body swings round after it.
function swingRound(person, state, dtMs) {
  const to = person.rotation.y;
  if (person.riding || state.rode) return sitOnBike(person, state, to);
  state.facing = person.seated ? to : turnToward(state.facing ?? to, rollOf(person)?.way ?? to, dtMs, GAIT.turn); // (rolling, only his body turns)
  state.visual.rotation.y = state.facing - to;
}

// On the cruiser (S494) he tips as it does, about the same points; getting on, he slides from where he walked up to where the clip starts.
function sitOnBike(person, state, to) {
  const { tip = { turn: 0, pitch: 0, x: 0, y: 0, z: 0 }, slide = null } = person.riding ?? {}, k = slide ? slide.k * slide.k * (3 - 2 * slide.k) : 0;
  state.rode = !!person.riding;
  state.facing = to;
  state.visual.rotation.set(tip.pitch, k ? slide.turn * k : 0, tip.turn);
  state.visual.position.set(tip.x + (k ? slide.x * k : 0), tip.y, tip.z + (k ? slide.z * k : 0));
}

// The way he goes against the way he faces (the laser and the Force turn him, S489), and his turns on the spot. In the
// air he stands: no jump, kick or fall (S492).
function showMoves(person, state, dtMs) {
  const moving = state.moving && !state.air, busy = !!person.seated || handsBusy(person, state);
  senseSpeed(person, state, dtMs);
  const turn = state.turns.update(state.facing, dtMs);
  if (rollOf(person)) return showRoll(person, state, dtMs);
  state.roll = null;
  const mix = moveMix({ moving, busy, speed: state.speed, armed: !!person.gunAiming && !state.air,
    rel: aiming(person) ? (person.heading ?? state.facing) - state.facing : 0, turn: person.seated || state.air ? null : turn });
  locomote(state, mix, dtMs);
}

// The dodge's clip from its start, as fast as the roll goes.
function showRoll(person, state, dtMs) {
  const roll = rollOf(person), clip = findClip(state, ROLL.clip), again = state.roll !== roll && state.weights[ROLL.clip] > 0;
  state.roll = roll;
  locomote(state, { [ROLL.clip]: 1 }, dtMs);
  if (!clip) return;
  if (again) cueClip(clip, clip.from); // (the last one is still fading out)
  clip.speedRatio = ROLL.clipMs / ROLL.ms;
}

// Nothing stands in for him, so a load that fails (the wifi dropped) is tried again before giving up.
async function loadKid(scene, state, retryMs, tries = 3) {
  try {
    return await loadModel(MODEL, scene);
  } catch (error) {
    if (tries <= 1 || state.disposed) throw error;
    await new Promise(done => setTimeout(done, retryMs));
    return loadKid(scene, state, retryMs, tries - 1);
  }
}

// Setup returns immediately; he appears once his file has loaded, and until then he can already move. A late load after leaving
// the place is disposed, rather than adding meshes into a scene that the player already left.
export function attachExplorer(person, scene, height, { retryMs = 1500 } = {}) {
  const state = { groups: [], current: null, moving: false, air: false, waving: false, greeted: false, disposed: false, weights: {},
    turns: createTurnSense(), speed: 0, facing: null, at: null };
  const api = {
    state,
    pose(moving, air) { Object.assign(state, { moving, air }); },
    // The ground slid under him (S569, kit/walker.js shift): how fast his legs go counts only his own steps.
    shift(dx, dz) { if (state.at) state.at = { x: state.at.x + dx, z: state.at.z + dz }; },
    wave() {
      if (!state.container || interrupted(person, state)) return false;
      state.greeted = true;
      state.waving = true;
      faceCamera(person, scene.activeCamera);
      play(state, WAVE, false);
      return true;
    },
    update(dtMs = 16) {
      state.dtMs = dtMs;
      if (!state.container || state.disposed) return;
      if (!state.greeted) { state.greeted = true; api.wave(); }
      if (state.waving && interrupted(person, state)) state.waving = false;
      swingRound(person, state, dtMs);
      if (!state.waving) showMoves(person, state, dtMs);
    },
    // Where his gun's rounds leave from in the world: null until his arm is up, undefined without his model (the gun then has its own).
    muzzle() {
      if (!state.rifle || !state.gun) return undefined;
      return person.gunAiming && state.gun.k >= ARM_UP ? worldPlace(state.muzzle) : null;
    },
    // A round has left: the kick and the flash.
    shot(recoil = 1) { state.gun?.shot(recoil); state.rifle?.shot(); },
    // The building ball (kit/ball-pose.js): hold() has it ready in his hand; throw(done) throws it, done(place) as it leaves his hand
    // (null, at once, while his model is not there); drop() puts it away.
    ball: {
      hold: () => state.ball?.hold(),
      throw: done => (state.ball ? state.ball.throw(done) : done(null)),
      drop: () => state.ball?.drop(),
    },
    // Shakes his head "no" (e.g. backpack is full / at MAX).
    shakeHead() { state.headShake = 520; },
  };
  person.onDisposeObservable.add(() => disposeExplorer(scene, state));
  api.ready = loadKid(scene, state, retryMs).then(container => {
    if (!container) return false;
    if (state.disposed) { container.dispose(); return false; }
    setupExplorer(person, scene, container, state, height);
    return true;
  }).catch(error => {
    state.error = String(error.message ?? error);
    state.container?.dispose();
    state.visual?.dispose();
    state.container = null;
    return false;
  });
  return api;
}

function setupExplorer(person, scene, container, state, height) {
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
  state.nozzles = ['Left', 'Right'].map(side => nodes.find(node => node.name === `Jet_Nozzle_${side}`));
  const wave = findClip(state, WAVE);
  if (!wave) throw Error('Explorer_Wave is missing from the character asset');
  wave.onAnimationGroupEndObservable.add(() => { state.waving = false; });
  setupPoses(person, scene, state, nodes);
  setupDevice(scene, container, state, name => nodes.find(node => node.name === name));
}

// The device on his left arm: the laser from its front, and the rifle and the building ball that grow out of it (S490).
function setupDevice(scene, container, state, find) {
  const emitter = find('Scanner_Emitter'), rifle = find('StreetRaider2_Rifle'), ball = find('StreetRaider2_Ball');
  if (emitter) state.effect = createScannerEffect(scene, () => worldPlace(emitter));
  state.muzzle = find('Muzzle');
  if (rifle && state.muzzle) state.rifle = createRifle(scene, { rifle, muzzle: state.muzzle, materials: container.materials });
  state.ball = createBallPose(state.groups, find, ball);
  state.blink = createBlink(container.meshes);
}

function worldPlace(node) {
  for (const each of [node.parent?.parent, node.parent, node]) each?.computeWorldMatrix(true); // (the laser and the muzzle ride his arm)
  return node.getAbsolutePosition().clone();
}

// The game already expresses carry, point and tool use as arm angles. Apply those over the idle pose after skeletal
// animation, so swapping the drawing does not remove the existing controls. The old limb nodes stay as pose inputs.
function setupPoses(person, scene, state, nodes) {
  const find = name => nodes.find(node => node.name === name), clipsOf = names => Object.fromEntries(Object.entries(names)
    .map(([key, name]) => [key, findClip(state, name)]));
  state.aim = createAimPose(find, state.visual, clipsOf(AIMS.device)); // (read while he still rests)
  state.gun = createAimPose(find, state.visual, clipsOf(AIMS.rifle), HOLDS.rifle);
  const idle = findClip(state, POSE);
  idle?.start(true, 1, idle.from, idle.to);
  idle?.goToFrame(idle.from);
  state.limbs = ['UpperArm.R', 'UpperArm.L', 'UpperLeg.R', 'UpperLeg.L'].map(name => {
    const node = find(name);
    return { node, down: node?.rotationQuaternion?.clone(), hold: 0, posed: null };
  });
  state.head = find('Head');
  state.ride = createRidePose(state.groups);
  idle?.stop();
  state.poseObserver = scene.onAfterAnimationsObservable?.add(() => {
    if (!person.riding) applyPoses(person, state);
    applyAim(person, state);
    if (!person.seated && !person.riding) state.ball?.update(state.dtMs ?? 16, state.moving || state.air);
    applyHeadShake(state);
    state.ride?.update(state.dtMs ?? 16, person.riding);
    syncJetNozzles(person, state.nozzles);
    const target = person.forceTarget ?? person.scanTarget ?? person.scanPoint;
    state.effect?.update(state.dtMs ?? 16, person.pointing && !person.noLaser ? target : null, person.scanProgress ?? 0,
      { scanning: !!person.scanning }); // (a scan fills the ring)
    const gun = state.gun?.k ?? 0;
    state.blink?.update(state.dtMs ?? 16, Math.max(gun, state.aim?.k ?? 0));
    state.rifle?.update(state.dtMs ?? 16, gun, Math.max(gun, state.aim?.k ?? 0, person.throwing ? 1 : 0), person.gunColor ?? null,
      { heat: person.gunHeat ?? 0, overheated: !!person.gunOverheated });
  });
}

function syncJetNozzles(person, nozzles) {
  if (!person.flame?.isEnabled() || !nozzles.every(Boolean)) return;
  // Convert animated nozzle positions into flame-local coordinates, including the current flicker scale.
  const inverse = person.flame.computeWorldMatrix(true).clone().invert();
  nozzles.forEach((nozzle, index) => {
    nozzle.computeWorldMatrix(true);
    BABYLON.Vector3.TransformCoordinatesToRef(nozzle.getAbsolutePosition(), inverse, person.jetFlames[index].parent.position);
  });
}

function applyHeadShake(state) {
  if (!state.headShake || !state.head?.rotationQuaternion) return;
  state.headShake = Math.max(0, state.headShake - (state.dtMs ?? 16));
  const k = state.headShake / 520, yaw = Math.sin(k * Math.PI * 4) * 0.45 * Math.sin(k * Math.PI);
  state.head.rotationQuaternion.multiplyInPlace(BABYLON.Quaternion.RotationAxis(BABYLON.Axis.Y, yaw));
}

// Aiming (kit/aim-pose.js): with the device out at the laser or the held thing, or with the rifle, straight ahead.
function applyAim(person, state) {
  const at = person.forceTarget ?? person.scanTarget ?? person.scanPoint;
  const target = person.pointing && at ? (at.x === undefined ? at.getAbsolutePosition() : at) : null;
  const free = !person.seated && !state.waving && !rollOf(person), gun = !!person.gunAiming && !person.pointing;
  state.gun?.update(state.dtMs ?? 16, free && gun, null);
  state.aim?.update(state.dtMs ?? 16, free && !gun && !person.throwing && aiming(person), target);
}

// Each arm and leg eases into its pose and back out to the clip, from wherever it was held, so letting go never snaps it.
function applyPoses(person, state) {
  const legs = person.seated, arms = legs;
  const axis = BABYLON.Vector3.TransformNormal(BABYLON.Axis.X, state.visual.computeWorldMatrix(true)).normalize();
  state.limbs.forEach((limb, i) => {
    const { node, down } = limb, held = !state.waving && !!(i < 2 ? arms : legs);
    if (!node || !down) return;
    limb.hold = person.seated && held ? 1 : easeHold(limb.hold, held, state.dtMs ?? 16);
    if (!limb.hold) return;
    const angle = (i < 2 ? person.arms[i] : person.legs[i - 2]).rotation.x;
    if (held || !limb.posed) limb.posed = poseRotation(node.parent.computeWorldMatrix(true), axis, angle, down);
    const k = limb.hold * limb.hold * (3 - 2 * limb.hold);
    node.rotationQuaternion.copyFrom(k < 1 ? BABYLON.Quaternion.Slerp(node.rotationQuaternion, limb.posed, k) : limb.posed);
  });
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
  state.rifle?.dispose();
  state.container?.dispose();
  state.visual?.dispose();
}
