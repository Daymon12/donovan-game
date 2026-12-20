// The round controls at the bottom right (S710): a big main button with the tool in his hand, two favourites in a ring round its top, and
// a small button at its lower left that is always the jetpack (in a vehicle its boost).
//   The main button is the right thumbstick: pressed, it works the way he faces, a tap once and a hold over and over; moved, its knob
//   aims (stick(): the one to use now, or null: it is dim). What is done with it is the stick's (scanner-stick.js, createGunStick).
//   A tap on a favourite puts its tool on the main button, and what was there in its place; held, it opens the panel (tool-panel.js).
// They sit in the right thumbstick's area (areas.js), so the player can move them as one. A finger on them is theirs alone; beside them it is
// the game's, but for while the Force holds a thing: then the whole area is the button (grabs()).
// attachMainButton(target, ui, { area(), alpha(), stick(), grabs(), tool(slot), swap(slot), open(slot), jet: { shown(), down(), up(), lit() } })
// gives { update(), dispose(), layout() }. wheelLayout(box, W, H) is where everything is, in pixels; hitWheel(layout, x, y) what is there.
import { el, svg } from '../../core/ui.js';
import { inArea } from './areas.js';
import { toolIcon } from './tool-icons.js';

// (as drawn on a 1180 x 820 screen, in pixels; angles in degrees, up is 90)
const SHAPE = Object.freeze({ main: 66, rim: 82, ring: [88, 142], slots: { one: [123, 168], two: [72, 117] }, jet: { angle: 200, far: 123, r: 33 }, gap: 10 });
const SCREEN = 820, LEAST = 0.62, LONG_MS = 450, VIEW = 170; // (VIEW: half the drawing's size, its middle the main button's)
const spot = (angle, far) => [Math.cos(angle * Math.PI / 180) * far, -Math.sin(angle * Math.PI / 180) * far];

export function wheelLayout(box, W, H) {
  const k = Math.max(LEAST, Math.min(1, H / SCREEN)), out = (SHAPE.rim + SHAPE.gap) * k;
  const within = (v, least, most) => Math.max(least, Math.min(most, v));
  return { k, x: within(W * (box.l + box.r) / 2, 160 * k, W - out), y: within(H * (box.t + box.b) / 2, 150 * k, H - out) };
}

export function hitWheel({ x: cx, y: cy, k }, x, y) {
  const dx = (x - cx) / k, dy = (y - cy) / k, d = Math.hypot(dx, dy), angle = Math.atan2(-dy, dx) * 180 / Math.PI;
  const [jx, jy] = spot(SHAPE.jet.angle, SHAPE.jet.far), J = SHAPE.jet.r + 8;
  if (Math.hypot(dx - jx, dy - jy) <= J) return 'jet';
  if (d <= SHAPE.rim + 3) return 'main';
  if (d > SHAPE.ring[1] + 8) return null;
  return Object.keys(SHAPE.slots).find(slot => angle >= SHAPE.slots[slot][0] - 3 && angle <= SHAPE.slots[slot][1] + 3) ?? null;
}

const piece = ([a, b], [near, far]) => {
  const at = (angle, r) => spot(angle, r).map(v => v.toFixed(1)).join(' ');
  return `M${at(a, near)} A${near} ${near} 0 0 0 ${at(b, near)} L${at(b, far)} A${far} ${far} 0 0 1 ${at(a, far)} Z`;
};

function drawWheel(ui) {
  const g = (name, at, ...kids) => svg('g', { class: name, transform: `translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})` }, ...kids);
  const slots = Object.fromEntries(Object.entries(SHAPE.slots).map(([slot, angles]) => {
    const face = g('wheel-face', spot((angles[0] + angles[1]) / 2, (SHAPE.ring[0] + SHAPE.ring[1]) / 2));
    const glass = svg('path', { d: piece(angles, SHAPE.ring), class: 'wheel-glass' });
    return [slot, { face, node: svg('g', { class: 'wheel-slot' }, glass, face) }];
  }));
  const knobFace = svg('g', { class: 'wheel-face' });
  const knob = svg('g', { class: 'wheel-knob' }, svg('circle', { r: SHAPE.main, class: 'wheel-glass' }), knobFace);
  const jetFace = svg('g', { class: 'wheel-face', transform: 'scale(0.78)' }, toolIcon('jet'));
  const jet = g('wheel-jet', spot(SHAPE.jet.angle, SHAPE.jet.far), svg('circle', { r: SHAPE.jet.r + 5, class: 'wheel-base' }),
    svg('circle', { r: SHAPE.jet.r, class: 'wheel-glass' }), jetFace);
  const root = svg('svg', { viewBox: `${-VIEW} ${-VIEW} ${2 * VIEW} ${2 * VIEW}` }, svg('circle', { r: SHAPE.rim, class: 'wheel-base' }),
    slots.one.node, slots.two.node, jet, knob);
  const node = el('div', { class: 'wheel' }, root);
  ui.append(node);
  const worn = {}; // (what each shows now)
  const wear = (slot, face, tool, scale) => {
    if (worn[slot] === tool) return;
    worn[slot] = tool;
    for (const old of [...face.children]) old.remove();
    const icon = toolIcon(tool);
    icon.setAttribute('transform', `scale(${scale})`);
    face.append(icon);
  };
  return { node, slots, knob, jet,
    wear: (slot, tool) => (slot === 'main' ? wear(slot, knobFace, tool, 1.35) : wear(slot, slots[slot].face, tool, 0.82)) };
}

export function attachMainButton(target, ui, { area, alpha = () => 1, stick, grabs = () => false, tool, swap, open, jet }, { win = globalThis.window,
  now = () => performance.now() } = {}) {
  const drawn = drawWheel(ui), fingers = new Map(); // (finger -> { what, at, long, stick })
  const at = e => {
    const r = target.getBoundingClientRect();
    return [(e.clientX - r.left) * (target.clientWidth / r.width), (e.clientY - r.top) * (target.clientHeight / r.height)];
  };
  const layout = () => wheelLayout(area(), target.clientWidth, target.clientHeight);
  const push = ({ x, y }) => drawn.knob.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
  const using = () => [...fingers.values()].find(f => f.what === 'main');
  const begin = {
    main(finger, x, y) {
      finger.stick = !using() && stick();
      finger.stick?.down?.(x, y);
      return !!finger.stick;
    },
    jet: () => (jet.shown() ? (jet.down(), true) : false),
    one: () => true,
    two: () => true,
  };
  const finish = {
    main({ stick: used }) { used.up(); push({ x: 0, y: 0 }); },
    jet: () => jet.up(),
    one: f => f.long || swap('one'),
    two: f => f.long || swap('two'),
  };
  const on = {
    pointerdown: e => {
      const [x, y] = at(e);
      const what = hitWheel(layout(), x, y) ?? (grabs() && inArea(area(), x, y, target.clientWidth, target.clientHeight) ? 'main' : null);
      const finger = { what, since: now(), long: false };
      if (!what || !begin[what](finger, x, y)) return;
      e.stopImmediatePropagation();
      fingers.set(e.pointerId, finger);
      target.setPointerCapture?.(e.pointerId); // (last: it refuses a finger the browser no longer knows)
    },
    pointermove: e => {
      const finger = fingers.get(e.pointerId);
      if (!finger) return;
      e.stopImmediatePropagation();
      if (finger.stick) push(finger.stick.move(...at(e)));
    },
    pointerup: e => {
      const finger = fingers.get(e.pointerId);
      if (!finger) return;
      e.stopImmediatePropagation();
      fingers.delete(e.pointerId);
      finish[finger.what](finger);
    },
  };
  on.pointercancel = on.pointerup;
  for (const [type, fn] of Object.entries(on)) target.addEventListener(type, fn, { capture: true });
  const typing = e => typeof e.target?.closest === 'function' && !!e.target.closest('input, textarea, select, [contenteditable]');
  const key = {
    keydown: e => { if (e.code === 'Space' && !e.repeat && !typing(e) && jet.shown()) { e.preventDefault?.(); jet.down(); } },
    keyup: e => { if (e.code === 'Space') jet.up(); },
  };
  for (const [type, fn] of Object.entries(key)) win?.addEventListener?.(type, fn);
  const api = {
    layout,
    update() {
      const { x, y, k } = layout(), busy = what => [...fingers.values()].some(f => f.what === what);
      for (const finger of fingers.values()) {
        if (!(finger.what in drawn.slots) || finger.long || now() - finger.since < LONG_MS) continue;
        finger.long = true;
        open(finger.what);
      }
      const size = `${2 * VIEW * k}px`;
      Object.assign(drawn.node.style, { left: `${x - VIEW * k}px`, top: `${y - VIEW * k}px`, width: size, height: size, opacity: String(alpha()) });
      for (const slot of ['main', 'one', 'two']) drawn.wear(slot, tool(slot));
      for (const [slot, { node }] of Object.entries(drawn.slots)) node.setAttribute('class', `wheel-slot${busy(slot) ? ' lit' : ''}`);
      drawn.knob.setAttribute('class', `wheel-knob${using() ? ' lit' : stick() ? '' : ' dim'}`);
      drawn.jet.setAttribute('class', `wheel-jet${jet.lit() || busy('jet') ? ' lit' : ''}${jet.shown() ? '' : ' hide'}`);
    },
    dispose() {
      for (const [type, fn] of Object.entries(on)) target.removeEventListener(type, fn, { capture: true });
      for (const [type, fn] of Object.entries(key)) win?.removeEventListener?.(type, fn);
      for (const finger of fingers.values()) if (finger.what === 'main' || finger.what === 'jet') finish[finger.what](finger);
      fingers.clear();
      drawn.node.remove();
    },
  };
  api.update(); // (in its place before the first frame)
  return api;
}
