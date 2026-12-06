// The action map (guardrail G25): what each gesture does to each kind of thing, in one list per place. A gesture is
// handed to the thing under the finger: the first node up its parents with a kind (a ship, a chicken, a person, a
// crate...). If that kind has no action for this gesture, the ground gets it (tap the ground: walk there). The same
// gesture always means the same on the same kind of thing, because every place registers its kinds here.

// How far (in ground units) a tap on the floor may land from a small thing and still reach it: generous, for small
// fingers (players 6 to 14, problem B17).
export const TAP_REACH = 70;

// pick(x, y): { node, point } for what is under that spot, or null. nearby(point): the tappable things to try when a
// tap lands on the floor (the nearest within TAP_REACH wins). Returns { on(kind, actions), handle(gesture) }.
export function createActions(pick, { nearby = () => [], reach = TAP_REACH } = {}) {
  const kinds = new Map();
  let onPinch = null;
  const kindOf = node => {
    for (let n = node; n; n = n.parent) if (n.kind) return n;
    return null;
  };
  return {
    // actions: { tap(target), doubleTap, hold, holdMove, holdEnd, dragStart, drag, dragEnd }; target = { node, point, gesture }.
    on(kind, actions) {
      kinds.set(kind, { ...(kinds.get(kind) || {}), ...actions });
    },
    // The thing under a gesture's finger: { node (the thing with a kind), kind }, or null (the ground or nothing).
    find(gesture) {
      const hit = pick(gesture.x, gesture.y);
      let thing = hit && kindOf(hit.node);
      if (hit?.point && !thing) thing = nearest(nearby(hit.point), hit.point, reach);
      return thing || null;
    },
    // A double tap on something with no double-tap action is a tap: a quick second tap is never lost.
    handle(gesture) {
      if (gesture.type === 'pinch') return onPinch ? (onPinch(gesture), 'pinch') : null; // (the view, not a thing)
      const hit = pick(gesture.x, gesture.y);
      let thing = hit && kindOf(hit.node);
      if (hit?.point && !thing) thing = nearest(nearby(hit.point), hit.point, reach);
      if (thing?.rider) thing = kindOf(thing.parent) ?? thing; // (the driver sitting in it is the vehicle, B75)
      // A double tap on something riding in a thing that has one (the driver in his jeep) is the carrier's (B74).
      if (gesture.type === 'doubleTap') thing = carrierOf(thing, kind => kinds.get(kind)?.doubleTap) ?? thing;
      const forThing = thing && kinds.get(thing.kind);
      if (gesture.type === 'doubleTap' && forThing && !forThing.doubleTap) gesture = { ...gesture, type: 'tap' };
      const own = forThing?.[gesture.type];
      if (own) return own({ node: thing, point: hit.point, gesture }), thing.kind;
      const onGround = kinds.get('ground') || {};
      const ground = onGround[gesture.type] || (gesture.type === 'doubleTap' ? onGround.tap : null);
      if (ground && hit?.point) return ground({ node: null, point: hit.point, gesture }), 'ground';
      return null;
    },
    // What a pinch does (zoom the view): fn({ scale, x, y }), scale above 1 spreading the fingers.
    pinch(fn) {
      onPinch = fn;
    },
    kinds: () => [...kinds.keys()],
  };
}

// Moving before the hold timer starts a drag. Both gesture paths steer through the same handlers.
export function addSteeringGestures(actions, start, follow = start) {
  actions.on('ground', { hold: start, dragStart: start, holdMove: follow, drag: follow });
}

// The jetpack (S101, S121, S123), the same in every place. Press and hold (or press and slide) anywhere, on the floor or on
// the player: while he stands still that only walks him after your finger, like the old farm, so a touch never forces
// the jetpack on you. Your finger is faster than he is, so he is still going when you lift it; press and hold again
// while he is moving and the jetpack lights and he flies after the finger. From a standstill, click and then click
// again fast and hold it down (a press right after a click) lights it too. Letting go, wherever the finger is (even off
// the floor), brings them down and they keep running to where the finger was. A quick tap just walks. The walker cuts
// the jetpack out at its top height (S102). A hold on a thing with its own hold (a slot, a crate) is that thing's.
// walker: kit/walker.js; canFly() says no while the player cannot fly (in the ship).
// On a ladder (S125) a hold on its upper part climbs faster for as long as it is held, and a hold on its lower part lets go
// and the jetpack takes him there. ladderKind: the kind of the ladders.
export function addJetpack(actions, walker, { canFly = () => true, ladderKind = 'ladder' } = {}) {
  let steering = null; // 'walk': he follows the finger on foot; 'jet': the jetpack follows it; 'fast': a quick climb
  const start = (point, gesture) => {
    if (!point) return;
    const jet = canFly() && (walker.walking || walker.climbing || !!gesture?.again); // (already going or climbing, or click click hold: S121, S123)
    steering = jet ? 'jet' : 'walk';
    walker.goTo(point);
    if (jet) walker.jetpack(true);
  };
  const grip = ({ point, gesture }) => {
    if (!walker.climbing) return start(point, gesture);
    if (point.y >= walker.node.position.y) {
      steering = 'fast';
      walker.climbWay(1);
      walker.climbFast(true);
    } else if (canFly()) {
      steering = 'jet';
      walker.goTo(point); // (lets go of the ladder)
      walker.jetpack(true);
    }
    return undefined;
  };
  actions.on(ladderKind, { hold: grip });
  const follow = ({ point }) => { if (steering && point) walker.goTo(point); };
  actions.on('person', { hold: ({ node, gesture }) => start(node.position, gesture) });
  addSteeringGestures(actions, ({ point, gesture }) => start(point, gesture), follow);
  const handle = actions.handle;
  actions.handle = gesture => {
    if ((gesture.type === 'holdEnd' || gesture.type === 'dragEnd') && steering) {
      walker.release?.(); // (the finger let go: a walker busy while held stops, e.g. the jeep's gun, S183)
      if (steering === 'jet') walker.jetpack(false);
      if (steering === 'fast') walker.climbFast(false);
      steering = null;
      return 'jetpack';
    }
    return handle(gesture);
  };
  return actions;
}

// The closest node to a point on the ground, if it is within reach.
// The thing itself if it has the action (has(kind)), else the nearest thing it rides in that has it; null if none.
function carrierOf(thing, has) {
  for (let n = thing; n; n = n.parent) if (n.kind && has(n.kind)) return n;
  return null;
}

function nearest(nodes, point, reach) {
  let best = null, bestD = reach;
  for (const n of nodes) {
    const d = Math.hypot(n.position.x - point.x, n.position.z - point.z);
    if (d <= bestD) { best = n; bestD = d; }
  }
  return best;
}

// pick for a Babylon scene: the mesh under a canvas spot and where on it.
export function scenePicker(scene) {
  return (x, y) => {
    const r = scene.pick(x, y);
    return r?.hit ? { node: r.pickedMesh, point: r.pickedPoint } : null;
  };
}
