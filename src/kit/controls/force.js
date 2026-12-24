// The force (S111, S112, guardrail G27): hold something and the player stands still and points one hand at it; it
// lifts off the ground and stays floating, so things move without him going there. While it floats: press and hold it
// and slide a finger and it follows and drops where you let go; or tap a place it can go and it goes there; or tap
// anywhere else to cancel and it settles back where it came from (S118); or use the choices beside the player: delete
// it, or rotate it (S117). Let go of a dragged thing off the edge of the floor and it is flung away. This is the
// mechanic, the same in every mode; a mode supplies only its rules: what can be lifted and where it may land.
//   rules.lift(source)      takes the thing up from where it was: { node (what floats), from: {x, z}, scale?, reach? }, or null
//                           (reach: how far its near edge is from its middle, where the emblems go just below it).
//   rules.put(pt, thing)    puts it down at pt (thing: what is under the finger, or null): true when it landed.
//   rules.discard()         throws it away (a flung or tapped crate): false when it must not be (a chicken).
//   rules.refuse(node)      the thing cannot go there (a shake).   rules.done(how)  it is over: 'put' or 'discard'.
//   rules.isTarget(pt, thing)  optional: whether a tap there is a place it can go (a circle, the ship); elsewhere cancels.
//   rules.settle()          puts it back exactly where it came from; true when it did. A tap that is not a target does this.
//   rules.canDiscard()      optional: whether it may be deleted (cargo yes, a chicken never): shows the X beside the player.
//   rules.rotate()          optional: turns it (a building, a ship part): shows the rotate emblem beside the player, unless
//                           rules.rotateEmblem() says not (it is turned by a tap on the right thumbstick instead, S390).
//   rules.canConfirm()      optional: true when a check mark shows beside it that sets it down where it floats (a building or the
//                           ship); a tap anywhere else then cancels.
//   rules.catches(at)       optional: true when letting go there sets it down at once, even where a check is asked for (confirm).
//   rules.hover(at, dtMs)   optional: called each frame with where it floats, so the mode can mark where it would land.
//   rules.keep(was, to)    optional: where it may float, for a thing that was at was and is going to to.
//   rules.letGoOnRelease()  optional: true when the finger coming up without moving it settles it back too (a tool that works only
//                           while it is held, S255), instead of leaving it floating.
// The Force is measured (S249, core/force.js): its bar runs down while it holds something, by the weight rules.lift gives
// (weight: 'ship', 'building', 'storage', 'painting' or 'small', the default), and fills again while it holds nothing; empty, it lets go:
// the thing is put down where it floats, or settles back when it cannot be. With the bar empty nothing lifts (a shake).

import { FULL, drainForce, refillForce } from '../../core/force.js';

// grip: how much of the far finger's slide the thing follows.
// push: how fast the right thumbstick moves a floating thing at its full reach (ground units a millisecond, S383).
export const TUNING = Object.freeze({ lift: 55, follow: 0.012, drag: 14, scale: 0.9, push: 0.3, grip: 0.7 });
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Wraps an action map so that while the force holds something, every gesture goes to the force instead: taps place it,
// a hold on the floating thing grabs it, and moves and the end of a drag carry it. Touch lighting still passes through.
export function addForce(actions, force) {
  const handle = actions.handle;
  actions.handle = g => {
    if (!force.active || g.type === 'press' || g.type === 'release' || g.type === 'pinch') return handle(g); // (zooming still works)
    if (g.type === 'tap' || g.type === 'doubleTap') force.tap(g);
    else if (g.type === 'hold' || g.type === 'dragStart') force.grab(g);
    else if (g.type === 'holdMove' || g.type === 'drag') force.move(g);
    else if (g.type === 'holdEnd' || g.type === 'dragEnd') force.release(g);
    return 'force';
  };
  return actions;
}

// player: the person who points (kit/person.js); walker: stopped while it floats; find(g): the thing under a gesture
// ({ kind, node } or null); pickFloor(x, y): the point on the floor under a finger, or null off the floor.
// choices: kit/controls/choices.js, the emblems beside the player (optional). bar: kit/forcebar.js, the Force bar over him (optional).
// level(): his Force level (S264), scaling what holding costs; rules.weight(): optional, what the thing weighs now (a bundle, S262).
// confirm(): true when a thing is set down only by setDown() (the hologram panel's check, S477): letting go of it, or of the
// thumbstick, keeps it floating where it is, and a tap on a place moves it there without setting it down.
export function createForce({ player, walker, find, pickFloor, rules, choices = null, bar = null, tuning = TUNING, level = () => 1,
  confirm = () => false, root = null }) {
  let state = null, power = FULL;
  const over = how => {
    choices?.hide();
    state = null;
    player.pointing = false;
    player.forceTarget = player.forceSource = null;
    rules.done(how);
  };
  const refuse = () => { rules.refuse(state.node); return false; };
  // Where on the floor the finger is, against where the thing is: the difference stays, so it never jumps.
  const keepGrip = (at, g) => {
    const pt = g && pickFloor(g.x, g.y);
    state.offset = pt ? { x: at.x - pt.x, z: at.z - pt.z } : { x: 0, z: 0 };
  };
  // Let go over a place that takes it by itself (the pod, S706): it is set down there without the check.
  const caught = () => state.moved && !!rules.catches?.(state.at);
  const canRotate = () => !!rules.rotate && (rules.canRotate?.() ?? true);
  // The emblems beside him: rotate when the mode can turn it, an X when it may be deleted.
  const showChoices = () => {
    const list = [];
    if (canRotate() && (rules.rotateEmblem?.() ?? true)) list.push({ id: 'rotate', press: () => rules.rotate() });
    if (rules.canDiscard?.()) list.push({ id: 'delete', press: () => discard() });
    if (rules.canConfirm?.()) list.push({ id: 'confirm', press: () => put(state.at, null) });
    choices?.show(list, state.node, state.reach);
  };
  const put = (pt, thing) => (rules.put(pt, thing) ? (over('put'), true) : refuse());
  const settle = () => (rules.settle?.() ? (over('put'), true) : refuse()); // (cancel: back where it came from, S118)
  const discard = () => (rules.discard() ? (over('discard'), true) : refuse()); // (a chicken is never thrown away)
  // The bar is empty: it is put down where it floats, or else settles back where it came from.
  const letGo = () => {
    const { x, z } = state.node.position;
    if (rules.put({ x, z }, null)) over('put');
    else settle();
  };
  return {
    get active() {
      return !!state;
    },
    // How much Force is left, 0 (empty) to 1 (full).
    get power() {
      return power;
    },
    set power(v) {
      power = Math.max(0, Math.min(FULL, v));
    },
    // Lifts what is under the finger (source is the mode's own description of it; g is the gesture that grabbed it). It
    // keeps the spot it was grabbed by, so it follows the finger from where it is and never jumps to one place first.
    begin(source, g = null) {
      if (state) return false;
      if (power <= 0) return rules.refuse(source.node), false; // (no Force left: it fills again first)
      const lifted = rules.lift(source);
      if (!lifted) return rules.refuse(source.node), false;
      const { node, from } = lifted;
      state = { node, weight: lifted.weight ?? 'small', reach: lifted.reach ?? 30, at: { x: from.x, z: from.z }, grab: true, first: null };
      Object.assign(state, { moved: false, clock: 0, offset: { x: 0, z: 0 } });
      keepGrip(from, g);
      player.pointing = true;
      player.forceTarget = node;
      player.forceSource = source.node; // (what was grabbed: the hologram panel showing it closes when it is dropped)
      walker.stop();
      node.parent = root; // (it floats on its own, no longer carried)
      node.position.set(from.x, 0, from.z);
      node.scaling.setAll(lifted.scale ?? tuning.scale ?? TUNING.scale);
      showChoices();
      return true;
    },
    // A press and hold on the floating thing: slide a finger to move it.
    grab(g) {
      if (find(g)?.node !== state.node) return;
      Object.assign(state, { grab: true, first: null, moved: false });
      keepGrip(state.node.position, g);
    },
    move(g) {
      const pt = state.grab && pickFloor(g.x, g.y);
      if (!pt) return;
      state.first ??= { x: pt.x, z: pt.z };
      state.at = { x: pt.x + state.offset.x, z: pt.z + state.offset.z };
      if (far(state.first, pt) > (tuning.drag ?? TUNING.drag)) state.moved = true;
    },
    // The finger came up: a dragged thing drops where it is (off the floor it is flung away); a held-still one stays floating.
    release(g) {
      if (!state.grab) return;
      state.grab = false;
      if (!state.moved) return rules.letGoOnRelease?.() ? settle() : undefined; // (a thing that works only while held: back it goes)
      if (rules.letGoOnRelease?.()) return settle();
      if (caught()) return void put(state.at, null);
      if (confirm()) return; // (it floats where it was dragged until the check, S477)
      if (pickFloor(g.x, g.y)) put(state.at, null); // (where the thing is, not where the finger is)
      else if (rules.canDiscard?.() === false) settle();
      else discard();
    },
    // A tap while it floats: on a place it can go sends it there; on the thing itself or anywhere else cancels, and it
    // settles back where it came from (S118). A thing the finger dragged and could not put down stays where it was dragged.
    tap(g) {
      const thing = find(g), pt = pickFloor(g.x, g.y);
      if (confirm()) { // (S477: a tap on a place moves it there; only the check sets it down)
        if (pt && thing?.node !== state.node) Object.assign(state, { at: { x: pt.x, z: pt.z }, moved: true });
        if (caught()) put(state.at, null);
        return;
      }
      if (thing?.node === state.node) return state.moved ? put(state.at, null) : settle();
      if (pt && (rules.isTarget?.(pt, thing) ?? true)) return put(pt, thing);
      return settle();
    },
    // The right thumbstick (S383): push is { x, z } on the ground, up to 1 long for the stick's full reach, or null.
    steer(push) {
      if (state) state.push = push;
    },
    // A tap in the right thumbstick's area (or R, S387): turns it as the rotate emblem does, when it can turn. way -1 turns it
    // the other way (three quarter turns: the hologram panel's rotate left, S477).
    rotate(way = 1) {
      if (!state || !canRotate()) return;
      for (let i = way < 0 ? 3 : 1; i > 0; i--) rules.rotate();
      state.turned = true;
    },
    // The check (S477): sets it down where it floats, true when it went down (else it shakes and floats on).
    setDown() {
      return !!state && put(state.at, null);
    },
    // Still as it was lifted: neither moved nor turned.
    get untouched() {
      return !!state && !state.moved && !state.turned;
    },
    get canRotate() {
      return !!state && canRotate();
    },
    // A remote grip (the scanner's finger once it locks): the finger at (x, y) holds the thing as if it touched it at the
    // screen spot (ax, ay) where the thing stands, so it follows the finger's slide at once (grip of it), no top speed.
    // It moves by how far the floor under that spot moved, so a push (steer) at the screen's edge adds to the drag, never jumps back.
    reach(x, y, ax, ay) {
      if (state) state.remote = { x, y, ax, ay, last: pickFloor(ax, ay) };
    },
    reachMove(x, y) {
      const r = state?.remote, k = tuning.grip ?? TUNING.grip, pt = r && pickFloor(r.ax + (x - r.x) * k, r.ay + (y - r.y) * k);
      if (!pt) return;
      if (r.last) state.at = { x: state.at.x + pt.x - r.last.x, z: state.at.z + pt.z - r.last.z };
      r.last = { x: pt.x, z: pt.z };
      Object.assign(state, { pushed: true, moved: true });
    },
    // Puts what it holds back exactly where it came from (CAPSULIZE pressed while it floats, S444): true when it did.
    cancel() {
      return !!state && settle();
    },
    discard() {
      return !!state && discard();
    },
    // The thumbstick let go: a thing it pushed is put down where it floats; one it never pushed stays floating.
    drop() {
      if (state) state.remote = null;
      if (state?.pushed && (!confirm() || caught())) put(state.at, null);
    },
    // Each frame: the floating thing drifts to where it is going, bobbing, and the player turns to point at it.
    update(dtMs) {
      power = state ? drainForce(power, rules.weight?.() ?? state.weight, dtMs, level()) : refillForce(power, dtMs);
      bar?.set(power, !!state);
      if (!state) return;
      const { node } = state, k = Math.min(1, dtMs * (tuning.follow ?? TUNING.follow));
      state.clock += dtMs;
      if (state.push) {
        const step = (tuning.push ?? TUNING.push) * dtMs;
        state.at = { x: state.at.x + state.push.x * step, z: state.at.z + state.push.z * step };
        Object.assign(state, { pushed: true, moved: true });
      }
      state.at = rules.keep?.(node.position, state.at) ?? state.at;
      const { at } = state; // (after the push, so this frame's push shows this frame: 1:1 on x/z for all moves)
      node.position.x = at.x;
      node.position.z = at.z;
      node.position.y += ((tuning.lift ?? TUNING.lift) + Math.sin(state.clock / 300) * 3 - node.position.y) * k;
      player.rotation.y = Math.atan2(node.position.x - player.position.x, node.position.z - player.position.z);
      rules.hover?.({ x: node.position.x, z: node.position.z }, dtMs);
      choices?.update();
      if (power <= 0) letGo();
    },
  };
}
