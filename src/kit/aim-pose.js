// How he aims (the laser, the Force and the gun, S491): the owner's own pose, from the clip Kid_Aim in his file. Its first frame is the
// pose he holds (the wrist device out in front on his left arm, the forearm along the aim, his right hand under it) and the rest is one
// shot kicking him back. Each frame, after the clips, it is laid over whatever his legs are doing: from the waist up he stands as the
// owner posed him, then he is turned and his arms are raised or lowered until that forearm lies along the aim.

// yaw, up, down: the furthest his arms aim off straight ahead (radians); tilt: how much of the way up or down to a thing his arms
// take (the beam does the rest, so he stands tall with the device at his chest, not bent over it); nod: how much of that his head
// takes; easeMs: into it and out; followMs: how quickly the aim follows; squint: how narrow his eyes go (as in the owner's clip).
export const STANCE = Object.freeze({ yaw: 0.7, up: 0.6, down: 0.4, tilt: 0.45, nod: 0.6, easeMs: 200, followMs: 70, squint: 0.35 });
const FRAME_MS = 1000 / 30; // (the owner's clips are 30 frames a second)

const add = (a, b, k = 1) => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const size = v => Math.hypot(v.x, v.y, v.z);
const unit = v => { const n = size(v) || 1; return { x: v.x / n, y: v.y / n, z: v.z / n }; };
const flat = v => unit({ x: v.x, y: 0, z: v.z });
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

// The way to aim for something at offset from him, no further off straight ahead than his arms go (his body turns the rest).
export function aimWay(offset, ahead, side) {
  const f = dot(offset, ahead), s = dot(offset, side), along = Math.hypot(f, s);
  const yaw = clamp(along ? Math.atan2(s, f) : 0, -STANCE.yaw, STANCE.yaw);
  const pitch = clamp(Math.atan2(offset.y, along || 1) * STANCE.tilt, -STANCE.down, STANCE.up);
  return add(add({ x: 0, y: Math.sin(pitch), z: 0 }, ahead, Math.cos(yaw) * Math.cos(pitch)), side, Math.sin(yaw) * Math.cos(pitch));
}

const V = v => new BABYLON.Vector3(v.x, v.y, v.z);
const placeOf = node => { const p = node.getAbsolutePosition(); return { x: p.x, y: p.y, z: p.z }; };

// Turns a bone about a line in the world. A glTF model is mirrored, and a mirrored parent turns the other way.
function turnBone(node, { axis, angle }) {
  if (Math.abs(angle) < 1e-5) return;
  const world = node.parent.getWorldMatrix(), local = BABYLON.Vector3.TransformNormal(V(axis), world.clone().invert()).normalize();
  const turn = BABYLON.Quaternion.RotationAxis(local, world.determinant() < 0 ? -angle : angle);
  node.rotationQuaternion = turn.multiply(node.rotationQuaternion);
}

// The turn in the world that brings one way onto another.
export function turnFrom(from, to) {
  const a = unit(from), b = unit(to), axis = cross(a, b), n = size(axis);
  return { axis: n > 1e-5 ? unit(axis) : { x: 0, y: 1, z: 0 }, angle: n > 1e-5 ? Math.atan2(n, dot(a, b)) : 0 };
}

const BONES = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LeftHandMiddle1',
  'LeftHandThumb1', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'RightHandMiddle1', 'RightHandThumb1'];

// The clip as poses, one for each of its frames: { bone: { turn, place } } for his hips and everything above them.
function readPoses(clip, bones) {
  const count = Math.round((clip.to - clip.from) / ((clip.targetedAnimations[0]?.animation.framePerSecond ?? 60) / 30)) + 1;
  const poses = Array.from({ length: count }, () => ({}));
  for (const { target, animation } of clip.targetedAnimations) {
    const name = Object.keys(bones).find(bone => bones[bone] === target);
    const part = { rotationQuaternion: 'turn', position: 'place' }[animation.targetProperty];
    if (!name || !part) continue;
    poses.forEach((pose, i) => {
      (pose[name] ??= {})[part] = animation.evaluate(clip.from + (clip.to - clip.from) * i / Math.max(1, count - 1)).clone();
    });
  }
  return poses.every(pose => Object.keys(bones).every(name => pose[name]?.turn && pose[name].place)) ? poses : null;
}

// What a shot adds to each bone, frame by frame, over the pose he holds.
function kicks([held, ...shot]) {
  return shot.map(pose => Object.fromEntries(BONES.map(name => [name, {
    turn: held[name].turn.conjugate().multiply(pose[name].turn), place: pose[name].place.subtract(held[name].place) }])));
}

// find(name): one of his bones; visual: the node he is drawn under; clip: Kid_Aim. Returns null without the bones or the clip.
export function createAimPose(find, visual, clip) {
  const bones = Object.fromEntries(['Hips', ...BONES].map(name => [name, find(name)]));
  if (!clip || !Object.values(bones).every(node => node?.rotationQuaternion && node.parent)) return null;
  const poses = readPoses(clip, bones);
  if (!poses) return null;
  const [held] = poses, shot = kicks(poses), still = BABYLON.Quaternion.Identity();
  const upright = held.Hips.turn.multiply(held.Spine.turn); // (his waist as it was posed, whatever his hips do now)
  const settle = () => { for (const name of BONES) bones[name].computeWorldMatrix(true); };
  const forearm = () => add(placeOf(bones.LeftHand), placeOf(bones.LeftForeArm), -1);
  let k = 0, way = null, since = Infinity, kickScale = 1;

  // The way he faces on the floor and the way to his right.
  const facing = () => {
    const m = visual.computeWorldMatrix(true), to = axis => unit(BABYLON.Vector3.TransformNormal(axis, m));
    return { ahead: to(BABYLON.Axis.Z), side: to(BABYLON.Axis.X) };
  };
  const pose = () => {
    for (const name of BONES) {
      bones[name].rotationQuaternion = held[name].turn.clone();
      bones[name].position.copyFrom(held[name].place);
    }
    bones.Spine.rotationQuaternion = bones.Hips.rotationQuaternion.conjugate().multiply(upright);
    settle();
    turnBone(bones.Spine, turnFrom(flat(forearm()), flat(way)));
    settle();
    const lift = turnFrom(forearm(), way);
    for (const name of ['LeftArm', 'RightArm']) turnBone(bones[name], lift);
    turnBone(bones.Head, { axis: lift.axis, angle: lift.angle * STANCE.nod });
  };
  const scaleTurn = (raw, s) => (s === 1 ? raw : s <= 1 ? BABYLON.Quaternion.Slerp(still, raw, Math.max(0, s))
    : raw.multiply(BABYLON.Quaternion.Slerp(still, raw, Math.min(1, s - 1))));
  const kick = () => {
    const at = since / FRAME_MS, i = Math.floor(at), from = shot[i - 1], to = shot[i];
    if (!to) return;
    for (const name of BONES) {
      const turn = scaleTurn(BABYLON.Quaternion.Slerp(from?.[name].turn ?? still, to[name].turn, at - i), kickScale);
      const move = BABYLON.Vector3.Lerp(from?.[name].place ?? BABYLON.Vector3.Zero(), to[name].place, at - i);
      bones[name].rotationQuaternion = bones[name].rotationQuaternion.multiply(turn);
      bones[name].position.addInPlace(kickScale === 1 ? move : move.scale(kickScale));
    }
  };
  return {
    get k() { return k; },
    shot(scale = 1) { since = 0; kickScale = scale; },
    // target: a place in the world, or null for straight ahead; on: he is aiming.
    update(dtMs, on, target) {
      k = clamp(k + (on ? 1 : -1) * dtMs / STANCE.easeMs, 0, 1);
      since += dtMs;
      if (!k) { way = null; return; }
      bones.Hips.computeWorldMatrix(true);
      settle();
      if (on) {
        const f = facing(), him = placeOf(visual), from = { x: him.x, y: placeOf(bones.LeftArm).y, z: him.z }; // (from his middle)
        const want = aimWay(target ? add(target, from, -1) : f.ahead, f.ahead, f.side), follow = Math.min(1, dtMs / STANCE.followMs);
        way = way ? unit(add(way, add(want, way, -1), follow)) : want;
      }
      const clips = BONES.map(name => ({ turn: bones[name].rotationQuaternion.clone(), place: bones[name].position.clone() }));
      pose();
      kick();
      const eased = k * k * (3 - 2 * k);
      if (eased < 1) BONES.forEach((name, i) => {
        bones[name].rotationQuaternion = BABYLON.Quaternion.Slerp(clips[i].turn, bones[name].rotationQuaternion, eased);
        bones[name].position = BABYLON.Vector3.Lerp(clips[i].place, bones[name].position, eased);
      });
      settle();
    },
  };
}
