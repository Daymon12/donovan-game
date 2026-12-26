// Which of the kid's clips he shows (his file's locomotion pack, from Mixamo): the steps for the way he is going against the way he
// is facing and the turns on the spot. In the air (the jetpack) he just stands. kit/explorer.js plays what this says.

export const CLIPS = Object.freeze({ look: 'Kid_Idle', stand: 'Kid_Stand', walk: 'Kid_Walk', run: 'Kid_Run', walkBack: 'Kid_Walk_Back',
  runBack: 'Kid_Run_Back', walkLeft: 'Kid_Strafe_Walk_Left', runLeft: 'Kid_Strafe_Run_Left', walkRight: 'Kid_Strafe_Walk_Right',
  runRight: 'Kid_Strafe_Run_Right', turnLeft: 'Kid_Turn_Left', turnRight: 'Kid_Turn_Right', quickLeft: 'Kid_Turn90_Left',
  quickRight: 'Kid_Turn90_Right' });
// With the rifle out he stands and walks as one does with a rifle; running he runs as ever.
export const ARMED = Object.freeze({ [CLIPS.look]: 'Rifle_Idle', [CLIPS.stand]: 'Rifle_Idle', [CLIPS.walk]: 'Rifle_Walk',
  [CLIPS.walkBack]: 'Rifle_WalkBack', [CLIPS.walkLeft]: 'Rifle_StrafeLeft', [CLIPS.walkRight]: 'Rifle_StrafeRight' });
// The clips that step along: they share one stride, so their feet stay together while they blend.
export const WALKS = Object.freeze([CLIPS.walk, CLIPS.walkBack, CLIPS.walkLeft, CLIPS.walkRight]);
export const RUNS = Object.freeze([CLIPS.run, CLIPS.runBack, CLIPS.runLeft, CLIPS.runRight]);
// The walk turns into the run as his speed over the ground goes from runFrom to runAt (units a ms, S422); fadeMs: how long a change of
// clip takes to blend in, so he never snaps from one to another; stepMs: the same for a step clip, quicker: his feet are
// going before he is, and his speed already makes the change from walk to run a smooth one; restMs: settling into looking round.
export const BLEND = Object.freeze({ runFrom: 0.05, runAt: 0.16, fadeMs: 180, stepMs: 70, restMs: 350 });
// The step clips as they were made: how long one stride (both feet) takes, and the ground it covers at his size in the game (the
// run's thighs swing half as far again as the pack's, so he runs in long strides; its ground is as measured in the game).
const walkStride = ground => Object.freeze({ ms: 1033, ground }), runStride = ground => Object.freeze({ ms: 700, ground });
const step = (ms, ground) => Object.freeze({ ms, ground });
export const STRIDE = Object.freeze({ [CLIPS.walk]: walkStride(38.5), [CLIPS.walkBack]: walkStride(38.5), [CLIPS.walkLeft]: walkStride(40),
  [CLIPS.walkRight]: walkStride(40), [CLIPS.run]: runStride(95.6), [CLIPS.runBack]: runStride(95.6), [CLIPS.runLeft]: runStride(67.7),
  [CLIPS.runRight]: runStride(67.7), Rifle_Walk: step(1367, 31.7), Rifle_WalkBack: step(1400, 36.1), Rifle_StrafeLeft: step(1433, 25.3),
  Rifle_StrafeRight: step(1033, 33.5) });
// The quickest and slowest a stride may go (ms): pushing at a wall he treads slowly; half way through turning back he does not buzz.
const QUICKEST = 300, SLOWEST = 2400;
// Turning on the spot: he steps round from slow (radians a ms) on, quickly from quick on, and for holdMs after he stops turning.
const TURN = Object.freeze({ slow: 0.001, quick: 0.006, holdMs: 300 });
// holdMs: how long his arms and legs take to go into a pose over the clip (sitting, carrying, using a tool) and to come out of it again.
export const HOLD_MS = 180;

const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// { clip: how much of it }, adding up to one. rel: the way he goes less the way he faces (positive: to his right).
export function moveMix({ armed = false, ...how } = {}) {
  const mix = plainMix(how);
  return armed ? Object.fromEntries(Object.entries(mix).map(([clip, share]) => [ARMED[clip] ?? clip, share])) : mix;
}

function plainMix({ moving = false, speed = 0, rel = 0, busy = false, turn = null }) {
  if (!moving) return { [turn ?? (busy ? CLIPS.stand : CLIPS.look)]: 1 };
  const run = Math.max(0, Math.min(1, (speed - BLEND.runFrom) / (BLEND.runAt - BLEND.runFrom)));
  const ahead = Math.cos(rel), side = Math.sin(rel), all = Math.abs(ahead) + Math.abs(side), mix = {};
  const add = (walkClip, runClip, share) => {
    if (share < 0.01) return;
    if (run < 1) mix[walkClip] = share * (1 - run);
    if (run > 0) mix[runClip] = share * run;
  };
  if (ahead > 0) add(CLIPS.walk, CLIPS.run, ahead / all); else add(CLIPS.walkBack, CLIPS.runBack, -ahead / all);
  if (side > 0) add(CLIPS.walkRight, CLIPS.runRight, side / all); else add(CLIPS.walkLeft, CLIPS.runLeft, -side / all);
  const sum = Object.values(mix).reduce((a, b) => a + b, 0);
  for (const clip of Object.keys(mix)) mix[clip] /= sum;
  return mix;
}

// How long one stride takes (ms) so that the steps he shows cover the ground he covers: his feet never skate.
export function strideMs(weights, speed) {
  const ground = name => (weights[name] ?? 0) * STRIDE[name].ground;
  const all = Object.keys(STRIDE).reduce((sum, name) => sum + (weights[name] ?? 0), 0) || 1;
  const both = clip => ground(clip) + ground(ARMED[clip]); // (with the rifle or without)
  const ahead = both(CLIPS.walk) + ground(CLIPS.run) - both(CLIPS.walkBack) - ground(CLIPS.runBack);
  const side = both(CLIPS.walkRight) + ground(CLIPS.runRight) - both(CLIPS.walkLeft) - ground(CLIPS.runLeft);
  return Math.max(QUICKEST, Math.min(SLOWEST, Math.hypot(ahead, side) / all / Math.max(speed, 1e-6)));
}

// Watches the way he faces; says which turning clip he needs while he is being turned on the spot, or null.
export function createTurnSense() {
  let last = null, clip = null, left = 0;
  return {
    update(facing, dtMs) {
      const by = last === null ? 0 : wrap(facing - last), rate = Math.abs(by) / Math.max(1, dtMs);
      last = facing;
      left = Math.max(0, left - dtMs);
      if (rate >= TURN.slow) {
        const quick = rate >= TURN.quick || (left > 0 && (clip === CLIPS.quickLeft || clip === CLIPS.quickRight));
        clip = by > 0 ? (quick ? CLIPS.quickRight : CLIPS.turnRight) : (quick ? CLIPS.quickLeft : CLIPS.turnLeft);
        left = TURN.holdMs;
      }
      return left > 0 ? clip : null;
    },
  };
}

// How far one arm or leg is into a pose held over the clip, 0 (all clip) to 1: it eases both ways and never switches.
export function easeHold(k, held, dtMs) {
  return Math.max(0, Math.min(1, k + (held ? 1 : -1) * dtMs / HOLD_MS));
}
