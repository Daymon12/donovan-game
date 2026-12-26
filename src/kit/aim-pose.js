// How he aims, with the device on his arm (the laser and the Force) or with the rifle (S491). Each is a clip in his file whose first
// frame is the pose he holds: Kid_Aim (the device out in front on his left arm, his right hand under it) and Rifle_Aim (both hands on
// the rifle, its stock at his shoulder). A second clip is one shot kicking him back (for the device, the rest of its own clip), and the
// rifle has one that makes it: it grows out of the device into his hands. Each frame, after the clips, the pose is laid over whatever his
// legs are doing: from the waist up he stands as posed, then he is turned and raised or lowered until the line he aims along (his forearm,
// or the barrel) lies along the aim.

// yaw, up, down: the furthest his arms aim off straight ahead (radians); tilt: how much of the way up or down to a thing his arms
// take (the beam does the rest, so he stands tall with the device at his chest, not bent over it); nod: how much of that his head
// takes; easeMs: into it and out; followMs: how quickly the aim follows.
export const STANCE = Object.freeze({ yaw: 0.7, up: 0.6, down: 0.4, tilt: 0.45, nod: 0.6, easeMs: 240, followMs: 70 });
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

const SIDES = ['L', 'R'], both = names => SIDES.flatMap(side => names.map(name => `${name}.${side}`));
const FINGERS = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].flatMap(name => [1, 2, 3].map(i => `${name}${i}`));
const BONES = ['Spine', 'Chest', 'Neck', 'Head', ...both(['Shoulder', 'UpperArm', 'LowerArm', 'Hand']), ...both(FINGERS)];
// along: the line that points at the aim, from the first to the second (barrel: the way the second lies, as the muzzle is above the
// grip); lift: what turns up and down with it; nod: how much of that his head takes besides.
export const HOLDS = Object.freeze({
  device: Object.freeze({ along: ['LowerArm.L', 'Hand.L'], lift: ['UpperArm.L', 'UpperArm.R'], nod: STANCE.nod, more: [] }),
  rifle: Object.freeze({ along: ['Rifle', 'Muzzle'], barrel: true, lift: ['Chest'], nod: STANCE.nod - 1, more: ['Rifle'] }),
});
const PARTS = Object.freeze({ rotationQuaternion: 'turn', position: 'place', scaling: 'size' });

// A clip as poses, one for each of its frames: { bone: { turn, place, size } }; what the clip leaves alone is as he rests.
function readPoses(clip, bones) {
  const count = Math.round((clip.to - clip.from) / ((clip.targetedAnimations[0]?.animation.framePerSecond ?? 60) / 30)) + 1;
  const poses = Array.from({ length: count }, () => Object.fromEntries(Object.entries(bones).map(([name, node]) => [name,
    { turn: node.rotationQuaternion.clone(), place: node.position.clone(), size: node.scaling.clone() }])));
  let read = 0;
  for (const { target, animation } of clip.targetedAnimations) {
    const name = Object.keys(bones).find(bone => bones[bone] === target), part = PARTS[animation.targetProperty];
    if (!name || !part) continue;
    read++;
    poses.forEach((pose, i) => {
      pose[name][part] = animation.evaluate(clip.from + (clip.to - clip.from) * i / Math.max(1, count - 1)).clone();
    });
  }
  return read ? poses : null;
}

// What a shot adds to each bone, frame by frame, over the pose he holds.
function kicks(names, held, shot) {
  return shot.map(pose => Object.fromEntries(names.map(name => [name, {
    turn: held[name].turn.conjugate().multiply(pose[name].turn), place: pose[name].place.subtract(held[name].place) }])));
}

// The clips, read. Made while he rests (before any clip has moved him); null without the bones or the pose.
function readHold(find, { pose, shot, make }, how) {
  const names = [...BONES, ...how.more], bones = Object.fromEntries(['Hips', ...names, ...how.along].map(name => [name, find(name)]));
  if (!pose || !Object.values(bones).every(node => node?.rotationQuaternion && node.parent)) return null;
  const poses = readPoses(pose, bones), fired = shot ? readPoses(shot, bones) : poses?.slice(1);
  if (!poses || !fired) return null;
  return { names, bones, held: poses[0], shot: kicks(names, shot ? fired[0] : poses[0], fired), made: (make && readPoses(make, bones)) ?? [poses[0]] };
}

// find(name): one of his bones; visual: the node he is drawn under; clips: { pose, shot?, make? }; how: one of HOLDS.
export function createAimPose(find, visual, clips, how = HOLDS.device) {
  const read = readHold(find, clips, how);
  if (!read) return null;
  const { names, bones, held, shot, made } = read, still = BABYLON.Quaternion.Identity();
  const upright = held.Hips.turn.multiply(held.Spine.turn); // (his waist as it was posed, whatever his hips do now)
  const settle = () => { for (const name of names) bones[name].computeWorldMatrix(true); bones[how.along[1]].computeWorldMatrix(true); };
  const line = () => (how.barrel ? BABYLON.Vector3.TransformNormal(BABYLON.Axis.Y, bones[how.along[1]].getWorldMatrix())
    : add(placeOf(bones[how.along[1]]), placeOf(bones[how.along[0]]), -1));
  let k = 0, way = null, since = Infinity, kickScale = 1;

  // The way he faces on the floor and the way to his right.
  const facing = () => {
    const m = visual.computeWorldMatrix(true), to = axis => unit(BABYLON.Vector3.TransformNormal(axis, m));
    return { ahead: to(BABYLON.Axis.Z), side: to(BABYLON.Axis.X) };
  };
  const pose = () => {
    const now = k < 1 ? made[Math.min(made.length - 1, Math.round(k * (made.length - 1)))] : held;
    for (const name of names) {
      bones[name].rotationQuaternion = now[name].turn.clone();
      if (how.more.includes(name)) { bones[name].position.copyFrom(now[name].place); bones[name].scaling.copyFrom(now[name].size); }
    }
    bones.Spine.rotationQuaternion = bones.Hips.rotationQuaternion.conjugate().multiply(upright);
    settle();
    if (made.length > 1 && k < 0.5) return; // (the rifle is not in his hands yet: there is nothing to point)
    turnBone(bones.Spine, turnFrom(flat(line()), flat(way)));
    settle();
    const lift = turnFrom(line(), way);
    for (const name of how.lift) turnBone(bones[name], lift);
    turnBone(bones.Head, { axis: lift.axis, angle: lift.angle * how.nod });
  };
  const scaleTurn = (raw, s) => (s === 1 ? raw : s <= 1 ? BABYLON.Quaternion.Slerp(still, raw, Math.max(0, s))
    : raw.multiply(BABYLON.Quaternion.Slerp(still, raw, Math.min(1, s - 1))));
  const kick = () => {
    const at = since / FRAME_MS, i = Math.floor(at), from = shot[i - 1], to = shot[i];
    if (!to) return;
    for (const name of names) {
      const turn = scaleTurn(BABYLON.Quaternion.Slerp(from?.[name].turn ?? still, to[name].turn, at - i), kickScale);
      const move = BABYLON.Vector3.Lerp(from?.[name].place ?? BABYLON.Vector3.Zero(), to[name].place, at - i);
      bones[name].rotationQuaternion = bones[name].rotationQuaternion.multiply(turn);
      if (how.more.includes(name)) bones[name].position.addInPlace(kickScale === 1 ? move : move.scale(kickScale));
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
        const f = facing(), him = placeOf(visual), from = { x: him.x, y: placeOf(bones['UpperArm.L']).y, z: him.z }; // (from his middle)
        const want = aimWay(target ? add(target, from, -1) : f.ahead, f.ahead, f.side), follow = Math.min(1, dtMs / STANCE.followMs);
        way = way ? unit(add(way, add(want, way, -1), follow)) : want;
      }
      const clips = names.map(name => bones[name].rotationQuaternion.clone());
      pose();
      kick();
      const eased = k * k * (3 - 2 * k);
      if (eased < 1) names.forEach((name, i) => {
        if (!how.more.includes(name)) bones[name].rotationQuaternion = BABYLON.Quaternion.Slerp(clips[i], bones[name].rotationQuaternion, eased);
      });
      settle();
    },
  };
}
