// How he aims (the laser, the Force and the gun, S491): the wrist device held out on a bent left arm with the forearm along the laser,
// his right hand steadying it, chest and head turned to where he aims and his eyes narrowed. It is laid over whatever his legs are
// doing, each frame, after the clips: the joints are worked out in the world, then each bone is swung to them from the clip's pose.

// yaw, up, down: the furthest his arms aim off straight ahead (radians); tilt: how much of the way up or down to a thing his arms
// take (the beam does the rest, so he stands tall with the device at his chest, not bent over it); lean: how far he leans into it; blade: the turn of his
// chest that brings the right hand within reach; upper: the way his upper arm goes (ahead, out, down); brace: where the right hand
// holds (along the forearm, under it); easeMs: into it and out; followMs: how quickly the aim follows; squint: how narrow his eyes go.
export const STANCE = Object.freeze({ yaw: 0.7, up: 0.6, down: 0.4, tilt: 0.45, lean: 0.06, blade: 0.25, upper: Object.freeze([0.93, 0.2, 0.3]),
  brace: Object.freeze([0.6, 1.5]), easeMs: 200, followMs: 70, squint: 0.35 });

const add = (a, b, k = 1) => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const size = v => Math.hypot(v.x, v.y, v.z);
const unit = v => { const n = size(v) || 1; return { x: v.x / n, y: v.y / n, z: v.z / n }; };
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const UP = Object.freeze({ x: 0, y: 1, z: 0 });

// Where the elbow goes for a hand at a spot: bent toward pole; a hand out of reach gives a straight arm toward it.
export function elbowAt(shoulder, hand, upper, fore, pole) {
  const to = add(hand, shoulder, -1), way = unit(to), d = clamp(size(to), Math.abs(upper - fore) + 0.01, upper + fore - 0.001);
  const along = (upper * upper - fore * fore + d * d) / (2 * d), off = Math.sqrt(Math.max(0, upper * upper - along * along));
  return add(add(shoulder, way, along), unit(add(pole, way, -dot(pole, way))), off);
}

// The way to aim for something at offset from him, no further off straight ahead than his arms go (his body turns the rest).
export function aimWay(offset, ahead, side) {
  const f = dot(offset, ahead), s = dot(offset, side), flat = Math.hypot(f, s);
  const yaw = clamp(flat ? Math.atan2(s, f) : 0, -STANCE.yaw, STANCE.yaw);
  const pitch = clamp(Math.atan2(offset.y, flat || 1) * STANCE.tilt, -STANCE.down, STANCE.up);
  return add(add({ x: 0, y: Math.sin(pitch), z: 0 }, ahead, Math.cos(yaw) * Math.cos(pitch)), side, Math.sin(yaw) * Math.cos(pitch));
}

// The joints of both arms for aiming that way, from his two shoulders. side: the way to his right.
export function stance(left, right, way, ahead, side, upper, fore) {
  const [on, out, down] = STANCE.upper, [along, under] = STANCE.brace;
  const below = unit(add({ x: 0, y: -1, z: 0 }, way, way.y)); // (straight down, squared to the forearm)
  const leftElbow = add(left, unit(add(add(add({ x: 0, y: 0, z: 0 }, way, on), side, -out), below, down)), upper);
  const leftHand = add(leftElbow, way, fore);
  let rightHand = add(add(leftElbow, way, along), below, under);
  const reach = add(rightHand, right, -1), most = (upper + fore) * 0.985;
  if (size(reach) > most) rightHand = add(right, unit(reach), most);
  return { leftElbow, leftHand, rightHand, rightElbow: elbowAt(right, rightHand, upper, fore, add(ahead, UP, -0.8)) };
}

const V = v => new BABYLON.Vector3(v.x, v.y, v.z);
const placeOf = node => { const p = node.getAbsolutePosition(); return { x: p.x, y: p.y, z: p.z }; };

// Turns a bone about a line in the world. A glTF model is mirrored, and a mirrored parent turns the other way.
function turnBone(node, axis, angle) {
  if (Math.abs(angle) < 1e-5) return;
  const world = node.parent.getWorldMatrix(), local = BABYLON.Vector3.TransformNormal(V(axis), world.clone().invert()).normalize();
  const turn = BABYLON.Quaternion.RotationAxis(local, world.determinant() < 0 ? -angle : angle);
  node.rotationQuaternion = turn.multiply(node.rotationQuaternion);
  node.computeWorldMatrix(true);
}

// Swings a bone so that what points one way in the world points another.
function swing(node, from, to) {
  const a = unit(from), b = unit(to), axis = cross(a, b), n = size(axis);
  if (n > 1e-5) turnBone(node, unit(axis), Math.atan2(n, dot(a, b)));
}

const BONES = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LeftHandMiddle1',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'RightHandMiddle1'];

// find(name): one of his bones; visual: the node he is drawn under; call it while he stands facing ahead. Returns null without bones.
export function createAimPose(find, visual) {
  const bones = Object.fromEntries(BONES.map(name => [name, find(name)]));
  if (!Object.values(bones).every(node => node?.rotationQuaternion && node.parent)) return null;
  const settle = () => { for (const name of BONES) bones[name].computeWorldMatrix(true); };
  const facing = () => {
    const m = visual.computeWorldMatrix(true), way = axis => unit(BABYLON.Vector3.TransformNormal(axis, m));
    return { ahead: way(BABYLON.Axis.Z), side: way(BABYLON.Axis.X) };
  };
  const pointer = node => { // (which way ahead is for the chest and the head, in their own terms)
    const own = BABYLON.Vector3.TransformNormal(V(facing().ahead), node.getWorldMatrix().clone().invert());
    return () => unit(BABYLON.Vector3.TransformNormal(own, node.getWorldMatrix()));
  };
  bones.Spine.parent.computeWorldMatrix(true);
  settle();
  const chest = pointer(bones.Spine2), face = pointer(bones.Head);
  let k = 0, way = null;
  const pose = (aim, { ahead, side }) => {
    const flat = unit({ x: aim.x, y: 0, z: aim.z }), across = { x: flat.z, y: 0, z: -flat.x };
    const now = chest(), turn = Math.atan2(dot(now, across), dot(now, flat)); // (how far his chest is off the aim, to his right)
    turnBone(bones.Spine1, UP, -turn - STANCE.blade);
    turnBone(bones.Spine1, across, STANCE.lean - Math.asin(clamp(aim.y, -1, 1)) * 0.2);
    settle();
    swing(bones.Head, face(), unit({ x: aim.x, y: aim.y * 0.6, z: aim.z }));
    settle();
    const b = bones, at = name => placeOf(b[name]), upper = size(add(at('LeftForeArm'), at('LeftArm'), -1));
    const j = stance(at('LeftArm'), at('RightArm'), aim, ahead, side, upper, size(add(at('LeftHand'), at('LeftForeArm'), -1)));
    const reach = (bone, end, to) => { swing(b[bone], add(at(end), at(bone), -1), add(to, at(bone), -1)); settle(); };
    reach('LeftArm', 'LeftForeArm', j.leftElbow);
    reach('LeftForeArm', 'LeftHand', j.leftHand);
    reach('LeftHand', 'LeftHandMiddle1', add(j.leftHand, aim, 5));
    reach('RightArm', 'RightForeArm', j.rightElbow);
    reach('RightForeArm', 'RightHand', j.rightHand);
  };
  return {
    get k() { return k; },
    // target: a place in the world, or null for straight ahead; on: he is aiming.
    update(dtMs, on, target) {
      k = clamp(k + (on ? 1 : -1) * dtMs / STANCE.easeMs, 0, 1);
      if (!k) { way = null; return; }
      const f = facing();
      bones.Spine.parent.computeWorldMatrix(true);
      settle();
      if (on) {
        const him = placeOf(visual), from = { x: him.x, y: placeOf(bones.LeftArm).y, z: him.z }; // (from his middle, so his arms stay parallel)
        const want = aimWay(target ? add(target, from, -1) : f.ahead, f.ahead, f.side), follow = Math.min(1, dtMs / STANCE.followMs);
        way = way ? unit(add(way, add(want, way, -1), follow)) : want;
      }
      const clip = BONES.map(name => bones[name].rotationQuaternion.clone());
      pose(way, f);
      const eased = k * k * (3 - 2 * k);
      if (eased < 1) BONES.forEach((name, i) => {
        bones[name].rotationQuaternion = BABYLON.Quaternion.Slerp(clip[i], bones[name].rotationQuaternion, eased);
      });
      settle();
    },
  };
}
