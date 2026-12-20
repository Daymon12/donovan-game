// The floating thumbstick (S382): on foot, a finger put down in the bottom-left area brings up a stick right under it.
// It steers him like the held finger did: a push walks him that way, his speed ramping with the push up to walking speed
// (reached at walk of the stick's reach, and kept from there); its full reach lights the jetpack only where canFly()
// says so (a place keeps the jetpack on its own pad, S468, and lets the full reach boost a vehicle). There is no run. Pulling
// back puts it out; letting go stops him. The rest of the screen keeps its gestures (kit/controls/gestures.js): the
// stick claims only its own finger. createStick is plain logic; attachStick wires it to the canvas and draws it
// (.stick and its knob, drawn by the page's CSS). On a PC, attachKeys drives the same stick from the keyboard: W A S D walk
// him and Space with them lights the jetpack (a key press is how the game knows there is a keyboard).
// The right thumbstick (S383) is the same kind of stick in the bottom-right area (RIGHT). It comes up only while it has
// something to do: while the Force holds a thing (createForceStick), a push moves the floating thing that way, faster
// further out, and letting go puts it down where it floats, as the finger does; the arrow keys (ARROWS) drive it on a PC. A quick
// tap there (down and up within tap ms, sliding less than slop) turns the thing as the rotate emblem does (S387); R on a PC.
// In the jeep with a chicken on its gun, the same area takes the gun over (createGunStick, S388): a push points the turret that
// way and it fires; letting go hands it back to the chicken, which shoots by itself again.
import { el } from '../../core/ui.js';
import { AREAS, inArea } from './areas.js';

// Board pixels. box: where on the screen the stick answers (kit/controls/areas.js; the player can move it, S386), always clear of
// the back swipe at the edges (edge). creep: the slowest walk, just past the dead spot; walk: the share of the reach where he gets to
// walking speed. tap: the longest a finger may stay down for a tap (ms; the right stick, S387), and slop: how far it may slide.
export const TUNING = Object.freeze({ radius: 45, dead: 6, // (half the size it was: owner 2026-12-13)
  walk: 0.6, jet: 0.92, ahead: 400, edge: 70, creep: 0.15, tap: 300, slop: 20, box: AREAS.left });
// The right stick: the same, in the bottom-right corner.
export const RIGHT = Object.freeze({ ...TUNING, box: AREAS.right });

// The stage for a push of d board pixels from where the finger touched down: none, walk or jet.
export function stageOf(d, tuning = TUNING) {
  if (d < tuning.dead) return 'none';
  const k = d / tuning.radius;
  return k >= tuning.jet ? 'jet' : 'walk';
}

// The pace for a push of d: from creep just past the dead spot up to 1 (walking speed) at walk of the reach, then 1.
export function paceOf(d, tuning = TUNING) {
  const k = Math.min(1, Math.max(0, (d - tuning.dead) / (tuning.radius * tuning.walk - tuning.dead)));
  return tuning.creep + (1 - tuning.creep) * k;
}

// Whether a spot (board pixels) on a board W x H is in the stick's area (box, or the tuning's own), clear of the edges.
export function inZone(x, y, W, H, tuning = TUNING, box = tuning.box) {
  return x >= tuning.edge && x <= W - tuning.edge && inArea(box, x, y, W, H);
}

// The ground directions of a camera's screen: forward (screen up) and right, each { x, z } of length 1.
export function cameraAxes(camera) {
  const t = camera.getTarget?.() ?? camera.target, p = camera.position;
  const fx = t.x - p.x, fz = t.z - p.z, f = Math.hypot(fx, fz) || 1;
  return { forward: { x: fx / f, z: fz / f }, right: { x: fz / f, z: -fx / f } };
}

// walker: kit/walker.js, or anything that moves the same way (a vehicle: kit/site/flight.js stickMover; walker.ahead: how
// far ahead it aims). view(): cameraAxes of the camera now. canFly(): the jetpack may light. onFoot(x, y): the stick works (x, y: where a finger
// lands, so a place can keep a spot of its own there).
export function createStick(walker, { view, canFly = () => true, onFoot = () => true, tuning = TUNING } = {}) {
  let origin = null, push = null, stage = 'none', lit = false;
  const aim = () => {
    const { forward, right } = view(), [sx, sy] = push, d = Math.hypot(sx, sy);
    const dx = (right.x * sx - forward.x * sy) / d, dz = (right.z * sx - forward.z * sy) / d, p = walker.node.position;
    const ahead = walker.ahead ?? tuning.ahead; // (a vehicle aims further ahead, so it never slows for the goal)
    walker.goTo({ x: p.x + dx * ahead, z: p.z + dz * ahead });
  };
  const jet = on => {
    if (on === lit) return;
    lit = on;
    walker.jetpack(on);
  };
  const stick = {
    ready: (x, y) => onFoot(x, y),
    down(x, y) {
      origin = { x, y };
      push = [0, 0];
      stage = 'none';
    },
    // The knob's offset, kept within the stick's reach.
    move(x, y) {
      if (!origin) return { x: 0, y: 0 };
      push = [x - origin.x, y - origin.y];
      const d = Math.hypot(...push), k = Math.min(1, tuning.radius / (d || 1));
      stage = stageOf(d, tuning);
      if (stage === 'none') walker.stop();
      else aim();
      walker.pace(stage === 'walk' ? paceOf(d, tuning) : 1);
      jet(stage === 'jet' && canFly());
      return { x: push[0] * k, y: push[1] * k };
    },
    // Every frame: the place he heads for stays ahead of him.
    update() {
      if (origin && stage !== 'none') aim();
    },
    up() {
      if (!origin) return;
      origin = null;
      stage = 'none';
      walker.stop();
      walker.pace(1);
      jet(false);
    },
    get active() {
      return !!origin;
    },
  };
  return stick;
}

// The right stick while the Force holds something (kit/controls/force.js): a push moves the floating thing on the
// ground the way it points, by the share of the stick's reach (force.steer); letting go puts it down (force.drop).
// A quick tap (a finger may slide a little) turns it instead and leaves it floating (force.rotate, S387). now(): the clock in ms.
export function createForceStick(force, { view, tuning = RIGHT, now = () => performance.now() } = {}) {
  let origin = null, since = 0, slid = 0;
  return {
    ready: () => force.active,
    down(x, y) {
      origin = { x, y };
      since = now();
      slid = 0;
    },
    move(x, y) {
      if (!origin) return { x: 0, y: 0 };
      const sx = x - origin.x, sy = y - origin.y, d = Math.hypot(sx, sy), k = Math.min(1, tuning.radius / (d || 1));
      slid = Math.max(slid, d);
      if (d < tuning.dead) force.steer(null);
      else {
        const { forward, right } = view(), s = Math.min(1, d / tuning.radius) / d;
        force.steer({ x: (right.x * sx - forward.x * sy) * s, z: (right.z * sx - forward.z * sy) * s });
      }
      return { x: sx * k, y: sy * k };
    },
    update() {},
    up() {
      if (!origin) return;
      origin = null;
      force.steer(null);
      if (slid < tuning.slop && now() - since <= tuning.tap) this.tap();
      else force.drop();
    },
    // A tap (or R on a PC): turns what floats, when it can turn.
    tap() {
      force.rotate();
    },
    get active() {
      return !!origin;
    },
  };
}

// The right stick in the jeep (S388): gun is kit/jeep-gun.js. ready(): he may fire it (at the wheel, S602). from(): where the jeep
// is. Past the dead spot, the gun aims that way (a point ahead of the jeep, kept there as it moves) and fires; letting go releases it.
// facing(): which way it works the moment it is pressed, { x, z } (S710): the way he faces, until the finger moves. Let go, the gun is told
// whether that was only a tap (a short press that did not slide). hold's finger is for what is dragged over the
// ground (the shadow fence, S711): null until the finger slides, then { from, at }, where it went down and is now, in pixels; from the
// keys (down's keys), { push }: { x, z } on the ground, up to 1 long, or null.
export function createGunStick(gun, { view, ready, from, tuning = RIGHT, facing = null, now = () => performance.now() } = {}) {
  let origin = null, dir = null, since = 0, slid = 0, far = 0, at = null, byKeys = false;
  const aim = () => {
    const p = from(), push = far ? { x: dir.x * far, z: dir.z * far } : null;
    const finger = slid < tuning.dead ? null : byKeys ? { push } : { from: origin, at };
    gun.hold({ x: p.x + dir.x * tuning.ahead, z: p.z + dir.z * tuning.ahead }, finger);
  };
  return {
    ready: () => ready(),
    down(x, y, keys = false) {
      [origin, since, slid, far, dir] = [{ x, y }, now(), 0, 0, facing?.() ?? null];
      [at, byKeys] = [origin, keys];
      if (dir) aim();
    },
    move(x, y) {
      if (!origin) return { x: 0, y: 0 };
      const sx = x - origin.x, sy = y - origin.y, d = Math.hypot(sx, sy), k = Math.min(1, tuning.radius / (d || 1));
      slid = Math.max(slid, d);
      at = { x, y };
      far = d >= tuning.dead ? Math.min(1, d / tuning.radius) : 0;
      if (far) {
        const { forward, right } = view();
        dir = { x: (right.x * sx - forward.x * sy) / d, z: (right.z * sx - forward.z * sy) / d };
        aim();
      }
      return { x: sx * k, y: sy * k };
    },
    // Every frame: the aim stays the same way from the jeep as it drives.
    update() {
      if (origin && dir && ready()) aim();
    },
    up() {
      if (!origin) return;
      origin = dir = null;
      gun.release(slid < tuning.slop && now() - since <= tuning.tap);
    },
    get active() {
      return !!origin;
    },
  };
}

// Wires a stick to the canvas: a finger down in the area is the stick's (the gestures never see it) and the stick shows
// under it in the ui layer. area(): where it answers now (the player's, from the save, S386). Returns a function that unwires it.
// rest(): how see-through it is when no finger is on it (S481): 0 hidden, as before; above 0 it rests in the middle of its box at
// that opacity (when it can be used: stick.ready()). The cleanup it gives has refresh(), to call each frame.
// look: a class of its own ('walk': the big round one with arrows, S710), which stays where it rests while a finger is on it.
export function attachStick(target, ui, stick, tuning = TUNING, { area = () => tuning.box, rest = () => 0, look = '' } = {}) {
  const knob = el('div', { class: 'stick-knob' }), plain = `stick ${look}`.trim(), base = el('div', { class: plain }, knob);
  const stays = () => !!look && rest() > 0;
  ui.append(base);
  let id = null;
  const resting = () => {
    if (id !== null) return;
    const k = rest(), b = area(), W = target.clientWidth, H = target.clientHeight;
    if (!(k > 0) || !stick.ready()) { base.className = plain; return; }
    const size = look ? Math.max(0.62, Math.min(1, H / 820)) : 1, half = look ? 98 * size : 0; // (whole on the screen)
    const within = (v, most) => Math.max(half, Math.min(most - half, v));
    Object.assign(base.style, { left: `${within(W * (b.l + b.r) / 2, W)}px`, top: `${within(H * (b.t + b.b) / 2, H)}px`, opacity: String(k) });
    if (look) base.style.transform = `translate(-50%, -50%) scale(${size})`;
    knob.style.transform = 'translate(-50%, -50%)';
    base.className = `${plain} show rest`;
  };
  const at = e => {
    const r = target.getBoundingClientRect();
    return [(e.clientX - r.left) * (target.clientWidth / r.width), (e.clientY - r.top) * (target.clientHeight / r.height)];
  };
  const mine = e => e.pointerId === id && (e.stopImmediatePropagation(), true);
  const on = {
    pointerdown: e => {
      const [x, y] = at(e);
      if (id !== null || !stick.ready(x, y) || !inZone(x, y, target.clientWidth, target.clientHeight, tuning, area())) return;
      e.stopImmediatePropagation();
      id = e.pointerId;
      stick.down(x, y);
      Object.assign(base.style, stays() ? { opacity: '1' } : { left: `${x}px`, top: `${y}px`, opacity: '1' });
      knob.style.transform = 'translate(-50%, -50%)';
      base.className = `${plain} show`;
      target.setPointerCapture?.(id); // (last: it refuses a finger the browser no longer knows, and nothing may hang on that)
    },
    pointermove: e => {
      if (!mine(e)) return;
      const k = stick.move(...at(e));
      knob.style.transform = `translate(calc(-50% + ${k.x}px), calc(-50% + ${k.y}px))`;
    },
    pointerup: e => {
      if (!mine(e)) return;
      id = null;
      stick.up();
      base.className = plain;
      resting();
    },
  };
  on.pointercancel = on.pointerup;
  for (const [type, fn] of Object.entries(on)) target.addEventListener(type, fn, { capture: true });
  const off = () => {
    for (const [type, fn] of Object.entries(on)) target.removeEventListener(type, fn, { capture: true });
    if (stick.active) stick.up();
    base.remove();
  };
  off.refresh = resting;
  return off;
}

const KEYS = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] };
export const ARROWS = Object.freeze({ ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0] });

// Wires W A S D and Space to a stick (or other keys: keys, and boost for full reach, or null for none; tapKey: a key that taps
// the stick, S387). Keys typed into a text box are left alone. Returns a function that unwires it.
export function attachKeys(win, stick, tuning = TUNING, { keys = KEYS, boost = 'Space', tapKey = null } = {}) {
  const held = new Set();
  const typing = e => typeof e.target?.closest === 'function' && !!e.target.closest('input, textarea, select, [contenteditable]');
  const steer = () => {
    let x = 0, y = 0;
    for (const code of held) if (keys[code]) [x, y] = [x + keys[code][0], y + keys[code][1]];
    if (!x && !y) return stick.active && stick.up();
    if (!stick.active) stick.down(0, 0, true);
    const reach = boost && held.has(boost) ? tuning.radius : tuning.radius * (tuning.walk + tuning.jet) / 2, d = Math.hypot(x, y);
    return stick.move((x / d) * reach, (y / d) * reach);
  };
  const on = {
    keydown: e => {
      if (tapKey && e.code === tapKey && !e.repeat && !typing(e) && stick.ready()) return e.preventDefault?.(), stick.tap();
      if (typing(e) || !(e.code in keys || (boost && e.code === boost)) || !stick.ready()) return;
      e.preventDefault?.();
      held.add(e.code);
      steer();
    },
    keyup: e => {
      if (held.delete(e.code)) steer();
    },
    blur: () => {
      held.clear();
      steer();
    },
  };
  for (const [type, fn] of Object.entries(on)) win.addEventListener(type, fn);
  return () => {
    for (const [type, fn] of Object.entries(on)) win.removeEventListener(type, fn);
  };
}
