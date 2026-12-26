// How he throws the building ball: three clips in his file, laid on his bones each frame after the others. Ball_Form (it grows out of the
// device into his left hand), Ball_Aim (he stands ready, over and over) and Ball_Throw (it leaves his hand at letGoMs). Standing, the
// whole of him takes the pose; walking, his legs keep to the walk. The ball in his hand is his file's; the one that flies is the thrower's
// (kit/site/build-throw.js). createBallPose(clips, find, ball) gives { hold(), throw(done(place)), drop(), busy, update(dtMs, walking) }.
import { reader } from './ride-pose.js';

export const BALL_CLIPS = Object.freeze({ form: 'Ball_Form', aim: 'Ball_Aim', throw: 'Ball_Throw' });
// easeMs: into the pose and out of it; legsMs: his legs, as he sets off or stops; readyAt: how far formed it must be to be thrown.
export const BALL = Object.freeze({ letGoMs: 133, easeMs: 140, legsMs: 160, readyAt: 0.7 });
const LEGS = /^(Hips|UpperLeg|LowerLeg|Foot)/, FRAME_MS = 1000 / 60; // (a clip's own frames, as Babylon counts them)

export function createBallPose(clips, find, ball) {
  const found = Object.fromEntries(Object.entries(BALL_CLIPS).map(([key, name]) => [key, clips.find(c => c.name === name)]));
  if (!ball || !Object.values(found).every(Boolean)) return null;
  const poses = {}, ms = {}, bone = find('Ball'), props = ['rotationQuaternion', 'position', 'scaling'];
  for (const [key, clip] of Object.entries(found)) {
    poses[key] = reader(clip, props);
    ms[key] = (clip.to - clip.from) * FRAME_MS * 60 / (clip.targetedAnimations[0]?.animation.framePerSecond ?? 60);
  }
  let phase = null, t = 0, w = 0, legs = 1, done = null, last = [];
  ball.setEnabled(false);
  const go = to => { phase = to; t = 0; };
  const letGo = () => {
    bone.computeWorldMatrix(true);
    const f = done, at = bone.getAbsolutePosition().clone();
    done = null;
    f?.(at);
  };
  // Which clip shows now, and how far through it.
  const step = dtMs => {
    t += dtMs;
    if (done && phase !== 'throw' && (phase === 'aim' || t >= ms.form * BALL.readyAt)) go('throw');
    else if (phase === 'form' && t >= ms.form) go('aim');
    else if (phase === 'throw' && t >= ms.throw) phase = null;
    if (phase) last = poses[phase](phase === 'aim' ? (t % ms.aim) / ms.aim : Math.min(1, t / ms[phase]));
  };
  const put = () => {
    const k = w * w * (3 - 2 * w);
    for (const [node, property, value] of last) {
      const part = LEGS.test(node.name) ? k * legs : k;
      if (node === bone) node[property].copyFrom(value);
      else if (property === 'rotationQuaternion') node[property].copyFrom(BABYLON.Quaternion.Slerp(node[property], value, part));
      else if (property === 'position') node[property].copyFrom(BABYLON.Vector3.Lerp(node[property], value, part));
    }
  };
  return {
    get busy() { return !!phase; },
    hold() { if (!phase || (phase === 'throw' && !done)) go('form'); },
    // Throws it, once it has formed: done(place) as it leaves his hand.
    throw(then) { if (!phase) go('form'); done = then; },
    drop() { if (phase !== 'throw') { phase = null; done = null; } },
    update(dtMs, walking) {
      if (phase) step(dtMs);
      w = Math.max(0, Math.min(1, w + (phase ? 1 : -1) * dtMs / BALL.easeMs));
      legs = Math.max(0, Math.min(1, legs + (walking ? -1 : 1) * dtMs / BALL.legsMs));
      if (w) put();
      const inHand = !!phase && !(phase === 'throw' && t >= BALL.letGoMs);
      ball.setEnabled(inHand);
      if (phase === 'throw' && !inHand && done) letGo();
    },
  };
}
