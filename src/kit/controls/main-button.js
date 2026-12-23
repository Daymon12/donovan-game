// The round controls at the bottom right (S710): a big main button with the tool in his hand, two favourites in a ring round its top, and
// a small button at its lower left that is always the jetpack (in a vehicle its boost).
//   The main button is a plain button: pressed, it works the way he faces, a tap once and a hold over and over; a finger sliding on it
//   does nothing (the walking stick steers). stick(): what it does now, or null: it is dim (scanner-stick.js, createGunStick).
//   A tap on a favourite puts its tool on the main button, and what was there in its place; held, it opens the panel (tool-panel.js).
// They sit in the right thumbstick's area (areas.js), so the player can move them as one. A finger on them is theirs alone; between
// and beside them it is the game's. trio(): three choices in the ring instead of two, the third the undo (build mode).
// attachMainButton(target, ui, { area(), alpha(), stick(), trio(), tool(slot), swap(slot), open(slot), jet: { shown(), down(), up(), lit() } })
// gives { update(), dispose(), layout() }. wheelLayout(box, W, H) is where everything is, in pixels; hitWheel(layout, x, y, trio) what is there.
import { el, svg } from '../../core/ui.js';
import { toolIcon } from './tool-icons.js';

// (as drawn on a 1180 x 820 screen, in pixels; angles in degrees, up is 90)
const SHAPE = Object.freeze({ main: 66, rim: 82, ring: [88, 142], slots: { one: [123, 168], two: [72, 117] }, jet: { angle: 200, far: 123, r: 33 }, gap: 10 });
const TRIO = Object.freeze({ one: [138, 168], two: [105, 135], undo: [72, 102] });
const SCREEN = 820, LEAST = 0.62, LONG_MS = 450, VIEW = 170; // (VIEW: half the drawing's size, its middle the main button's)
const spot = (angle, far) => [Math.cos(angle * Math.PI / 180) * far, -Math.sin(angle * Math.PI / 180) * far];

// Actual outer bounds of the 4 buttons in SVG units: left -154..+82 (w 236, mid -36), top -142..+82 (h 224, mid -30).
const wheelFit = (box, W, H) => {
  const bw = W * (box.r - box.l), bh = H * (box.b - box.t);
  return { cx: W * (box.l + box.r) / 2, cy: H * (box.t + box.b) / 2, k: Math.max(0.35, Math.min(2.2, Math.min(bw / 244, bh / 232))) };
};

export function wheelLayout(box, W, H) {
  const { cx, cy, k } = wheelFit(box, W, H), out = (SHAPE.rim + SHAPE.gap) * k;
  const within = (v, least, most) => Math.max(least, Math.min(most, v));
  return { k, x: within(cx + 36 * k, 160 * k, W - out), y: within(cy + 30 * k, 150 * k, H - out) };
}

export function hitWheel({ x: cx, y: cy, k }, x, y, trio = false) {
  const dx = (x - cx) / k, dy = (y - cy) / k, d = Math.hypot(dx, dy), angle = Math.atan2(-dy, dx) * 180 / Math.PI;
  const [jx, jy] = spot(SHAPE.jet.angle, SHAPE.jet.far), J = SHAPE.jet.r + 5; // (each as drawn, no more: between the buttons the touch is the game’s)
  if (Math.hypot(dx - jx, dy - jy) <= J) return 'jet';
  if (d <= SHAPE.rim) return 'main';
  if (d < SHAPE.ring[0] || d > SHAPE.ring[1]) return null;
  const slots = trio ? TRIO : SHAPE.slots;
  return Object.keys(slots).find(slot => angle >= slots[slot][0] && angle <= slots[slot][1]) ?? null;
}

const piece = ([a, b], [near, far]) => {
  const at = (angle, r) => spot(angle, r).map(v => v.toFixed(1)).join(' ');
  return `M${at(a, near)} A${near} ${near} 0 0 0 ${at(b, near)} L${at(b, far)} A${far} ${far} 0 0 1 ${at(a, far)} Z`;
};

function drawWheel(ui) {
  const g = (name, at, ...kids) => svg('g', { class: name, transform: `translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})` }, ...kids);
  const slots = Object.fromEntries(Object.keys(TRIO).map(slot => {
    const face = svg('g', { class: 'wheel-face' }), glass = svg('path', { class: 'wheel-glass' });
    return [slot, { face, glass, node: svg('g', { class: 'wheel-slot' }, glass, face) }];
  }));
  let shape = null;
  const arrange = trio => { // (two choices in the ring, or three)
    const next = trio ? TRIO : SHAPE.slots;
    if (next === shape) return;
    shape = next;
    for (const [slot, angles] of Object.entries(shape)) {
      const at = spot((angles[0] + angles[1]) / 2, (SHAPE.ring[0] + SHAPE.ring[1]) / 2).map(v => v.toFixed(1));
      slots[slot].face.setAttribute('transform', `translate(${at.join(' ')})`);
      slots[slot].glass.setAttribute('d', piece(angles, SHAPE.ring));
    }
  };
  const knobFace = svg('g', { class: 'wheel-face' });
  const knob = svg('g', { class: 'wheel-knob' }, svg('circle', { r: SHAPE.main, class: 'wheel-glass' }), knobFace);
  const jetFace = svg('g', { class: 'wheel-face', transform: 'scale(0.78)' }, toolIcon('jet'));
  const jet = g('wheel-jet', spot(SHAPE.jet.angle, SHAPE.jet.far), svg('circle', { r: SHAPE.jet.r + 5, class: 'wheel-base' }),
    svg('circle', { r: SHAPE.jet.r, class: 'wheel-glass' }), jetFace);
  const root = svg('svg', { viewBox: `${-VIEW} ${-VIEW} ${2 * VIEW} ${2 * VIEW}` }, svg('circle', { r: SHAPE.rim, class: 'wheel-base' }),
    slots.one.node, slots.two.node, slots.undo.node, jet, knob);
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
  return { node, slots, knob, jet, arrange,
    wear: (slot, tool) => (slot === 'main' ? wear(slot, knobFace, tool, 1.35) : wear(slot, slots[slot].face, tool, 0.82)) };
}

// The mirrored left wheel: the walking thumbstick in the middle, two favourites (three, four) above, a curved strafe slider when on foot,
// and a round zoom button at lower right.
const LEFT_SHAPE = Object.freeze({ main: 66, rim: 82, ring: [88, 142], strafe: [36, 144], strafeKnob: [70, 110],
  slots: { three: [63, 108], four: [12, 57] }, zoom: { angle: 340, far: 128, r: 26 }, gap: 10 });

export function leftWheelLayout(box, W, H) {
  const { cx, cy, k } = wheelFit(box, W, H), out = (LEFT_SHAPE.rim + LEFT_SHAPE.gap) * k;
  const within = (v, least, most) => Math.max(least, Math.min(most, v));
  return { k, x: within(cx - 36 * k, out, W - 160 * k), y: within(cy + 30 * k, 150 * k, H - out) };
}

export function hitLeftWheel({ x: cx, y: cy, k }, x, y, strafeOn = false) {
  const dx = (x - cx) / k, dy = (y - cy) / k, d = Math.hypot(dx, dy), angle = Math.atan2(-dy, dx) * 180 / Math.PI;
  const [zx, zy] = spot(LEFT_SHAPE.zoom.angle, LEFT_SHAPE.zoom.far), Z = LEFT_SHAPE.zoom.r + 4;
  const railY = Math.max(zy - 88, Math.min(zy, dy));
  if (Math.hypot(dx - zx, dy - railY) <= Z) return 'zoom';
  if (d <= LEFT_SHAPE.rim) return 'main';
  if (d < LEFT_SHAPE.ring[0] || d > LEFT_SHAPE.ring[1]) return null;
  if (strafeOn && angle >= LEFT_SHAPE.strafe[0] && angle <= LEFT_SHAPE.strafe[1]) return 'strafe';
  return Object.keys(LEFT_SHAPE.slots).find(slot => angle >= LEFT_SHAPE.slots[slot][0] && angle <= LEFT_SHAPE.slots[slot][1]) ?? null;
}

function drawLeftWheel(ui, showSlots = true) {
  const g = (name, at, ...kids) => svg('g', { class: name, transform: `translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})` }, ...kids);
  const slots = Object.fromEntries(Object.entries(LEFT_SHAPE.slots).map(([slot, angles]) => {
    const face = g('wheel-face', spot((angles[0] + angles[1]) / 2, (LEFT_SHAPE.ring[0] + LEFT_SHAPE.ring[1]) / 2));
    const glass = svg('path', { d: piece(angles, LEFT_SHAPE.ring), class: 'wheel-glass' });
    return [slot, { face, node: svg('g', { class: 'wheel-slot' }, glass, face) }];
  }));
  const arrows = svg('g', { class: 'wheel-arrows' },
    svg('path', { d: 'M0 -52 L-8 -40 H8 Z M0 52 L-8 40 H8 Z M-52 0 L-40 -8 V8 Z M52 0 L40 -8 V8 Z', class: 'icon-fill' }));
  const knob = svg('g', { class: 'wheel-knob' }, svg('circle', { r: LEFT_SHAPE.main, class: 'wheel-glass' }), arrows);
  const zoomRail = svg('rect', { x: -7, y: -96, width: 14, height: 104, rx: 7, class: 'wheel-zoom-rail' });
  const zoomTicks = [0, -44, -88].map(y => g('wheel-zoom-step', [0, y])); // (a dot, or that step's emblem, small)
  const zoomFill = svg('rect', { x: -4, y: -44, width: 8, height: 48, rx: 4, class: 'wheel-zoom-fill' });
  const zoomFace = svg('g', { class: 'wheel-face wheel-zoom-face', transform: 'scale(0.66)' });
  const zoomKnob = svg('g', { class: 'wheel-zoom-knob' },
    svg('circle', { r: LEFT_SHAPE.zoom.r + 4, class: 'wheel-base' }),
    svg('circle', { r: LEFT_SHAPE.zoom.r, class: 'wheel-glass' }), zoomFace);
  const zoom = g('wheel-zoom', spot(LEFT_SHAPE.zoom.angle, LEFT_SHAPE.zoom.far), zoomRail, zoomFill, ...zoomTicks, zoomKnob);
  const strafeFace = g('wheel-face', spot(90, (LEFT_SHAPE.ring[0] + LEFT_SHAPE.ring[1]) / 2),
    svg('g', { transform: 'scale(0.82)' }, toolIcon('strafe')));
  const strafeKnob = svg('g', { class: 'wheel-strafe-knob' },
    svg('path', { d: piece(LEFT_SHAPE.strafeKnob, LEFT_SHAPE.ring), class: 'wheel-glass' }), strafeFace);
  const strafe = svg('g', { class: 'wheel-strafe hide' },
    svg('path', { d: piece(LEFT_SHAPE.strafe, LEFT_SHAPE.ring), class: 'wheel-strafe-track' }), strafeKnob);
  const arcs = showSlots ? [slots.three.node, slots.four.node] : [];
  const root = svg('svg', { viewBox: `${-VIEW} ${-VIEW} ${2 * VIEW} ${2 * VIEW}` }, svg('circle', { r: LEFT_SHAPE.rim, class: 'wheel-base' }),
    ...arcs, strafe, zoom, knob);
  const node = el('div', { class: 'wheel wheel-left' }, root);
  ui.append(node);
  const worn = {};
  const wear = (slot, tool) => {
    if (worn[slot] === tool) return;
    worn[slot] = tool;
    const face = slots[slot].face;
    for (const old of [...face.children]) old.remove();
    const icon = toolIcon(tool);
    icon.setAttribute('transform', 'scale(0.82)');
    face.append(icon);
  };
  let face, steps;
  const wearZoom = (name, names) => {
    if (name !== face) {
      face = name;
      for (const old of [...zoomFace.children]) old.remove();
      zoomFace.append(toolIcon(name));
    }
    if (String(names) === steps) return;
    steps = String(names);
    zoomTicks.forEach((tick, i) => {
      for (const old of [...tick.children]) old.remove();
      const small = names && svg('g', { transform: 'scale(0.3)' }, toolIcon(names[i]));
      tick.append(...(small ? [svg('circle', { r: 11 }), small] : [svg('circle', { r: 3, class: 'wheel-zoom-tick' })]));
    });
  };
  return { node, slots, strafe, strafeKnob, knob, zoom, zoomKnob, zoomFill, wear, wearZoom };
}

export function attachLeftWheel(target, ui, { area, alpha = () => 1, stick, tool, swap, open, zoom, strafe = null, lit = () => false,
  longOpen = true, showSlots = true }, { now = () => performance.now() } = {}) {
  const drawn = drawLeftWheel(ui, true), fingers = new Map();
  const visible = slot => (typeof showSlots === 'function' ? !!showSlots(slot) : !!showSlots);
  const strafeOn = () => !!strafe?.shown?.();
  const at = e => {
    const r = target.getBoundingClientRect();
    return [(e.clientX - r.left) * (target.clientWidth / r.width), (e.clientY - r.top) * (target.clientHeight / r.height)];
  };
  const layout = () => leftWheelLayout(area(), target.clientWidth, target.clientHeight);
  const push = ({ x, y }) => drawn.knob.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
  const pushZoom = ({ x, y }) => drawn.zoomKnob.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
  const renderZoom = () => {
    drawn.wearZoom(zoom.face?.() ?? 'zoom', zoom.stopFaces?.() ?? null);
    const lv = Math.max(0, Math.min(1, zoom.level?.() ?? 0.5)), cy = -88 * lv;
    pushZoom({ x: 0, y: cy });
    drawn.zoomFill.setAttribute('y', cy.toFixed(1));
    drawn.zoomFill.setAttribute('height', Math.max(6, 4 - cy).toFixed(1));
  };
  const pushStrafe = deg => drawn.strafeKnob.setAttribute('transform', `rotate(${deg.toFixed(1)})`);
  const using = () => [...fingers.values()].find(f => f.what === 'main' || f.what === 'strafe');
  const begin = {
    main(finger, x, y) {
      finger.stick = !using() && stick();
      if (!finger.stick?.ready?.(x, y)) return false;
      finger.stick.down(x, y);
      return true;
    },
    strafe(finger, x, y) {
      if (!strafeOn()) return false;
      strafe.down?.();
      finger.strafeOrigin = [x, y];
      finger.stick = !using() && stick();
      if (finger.stick?.ready?.(x, y)) finger.stick.down(x, y); else finger.stick = null;
      return true;
    },
    zoom(finger, x, y) {
      if (!zoom.shown()) return false;
      finger.zoomOrigin = [x, y];
      finger.moved = false;
      zoom.down?.(x, y);
      return true;
    },
    three: () => true,
    four: () => true,
  };
  const finish = {
    main({ stick: used }) { used.up(); push({ x: 0, y: 0 }); },
    strafe({ stick: used }) { used?.up?.(); push({ x: 0, y: 0 }); pushStrafe(0); strafe?.up?.(); },
    zoom(finger) {
      zoom.up?.();
      if (!finger.moved) zoom.tap?.();
      renderZoom();
    },
    three: f => f.long || swap('three'),
    four: f => f.long || swap('four'),
  };
  const on = {
    pointerdown: e => {
      const [x, y] = at(e), sOn = strafeOn(), hit = hitLeftWheel(layout(), x, y, sOn);
      const what = (hit === 'three' || hit === 'four') && (sOn || !visible(hit)) ? null : hit;
      const finger = { what, since: now(), long: false };
      if (!what || !begin[what](finger, x, y)) return;
      e.stopImmediatePropagation();
      fingers.set(e.pointerId, finger);
      target.setPointerCapture?.(e.pointerId);
    },
    pointermove: e => {
      const finger = fingers.get(e.pointerId);
      if (!finger) return;
      e.stopImmediatePropagation();
      const [x, y] = at(e);
      if (finger.stick) push(finger.stick.move(x, y));
      if (finger.strafeOrigin) {
        const k = layout().k || 1, dx = (x - finger.strafeOrigin[0]) / k;
        pushStrafe(Math.max(-34, Math.min(34, (dx / 58) * 34)));
      } else if (finger.zoomOrigin) {
        const dx = x - finger.zoomOrigin[0], dy = y - finger.zoomOrigin[1];
        if (Math.hypot(dx, dy) > 4) finger.moved = true;
        if (finger.moved) { zoom.move?.(dx, dy, 88 * (layout().k || 1)); renderZoom(); }
      }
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
  const api = {
    layout,
    update() {
      const { x, y, k } = layout(), busy = what => [...fingers.values()].some(f => f.what === what), sOn = strafeOn();
      for (const finger of fingers.values()) {
        if (!longOpen || !(finger.what in drawn.slots) || finger.long || now() - finger.since < LONG_MS) continue;
        finger.long = true;
        open(finger.what);
      }
      const size = `${2 * VIEW * k}px`;
      Object.assign(drawn.node.style, { left: `${x - VIEW * k}px`, top: `${y - VIEW * k}px`, width: size, height: size, opacity: String(alpha()) });
      for (const slot of ['three', 'four']) drawn.wear(slot, tool(slot));
      for (const [slot, { node }] of Object.entries(drawn.slots)) {
        const active = busy(slot) || !!lit(slot), show = !sOn && visible(slot);
        node.setAttribute('class', `wheel-slot${active ? ' lit' : ''}${show ? '' : ' hide'}`);
      }
      drawn.strafe.setAttribute('class', `wheel-strafe${sOn ? '' : ' hide'}`);
      drawn.strafeKnob.setAttribute('class', `wheel-strafe-knob${busy('strafe') ? ' lit' : ''}`);
      drawn.knob.setAttribute('class', `wheel-knob${using() ? ' lit' : stick()?.ready?.() ? '' : ' dim'}`);
      drawn.zoom.setAttribute('class', `wheel-zoom${zoom.lit?.() || busy('zoom') ? ' lit' : ''}${zoom.shown() ? '' : ' hide'}`);
      renderZoom();
    },
    dispose() {
      for (const [type, fn] of Object.entries(on)) target.removeEventListener(type, fn, { capture: true });
      for (const finger of fingers.values()) if (finger.what === 'main' || finger.what === 'strafe') finish[finger.what](finger);
      fingers.clear();
      drawn.node.remove();
    },
  };
  api.update();
  return api;
}

export function attachMainButton(target, ui, { area, alpha = () => 1, stick, trio = () => false, tool, swap, open, jet,
  lit = () => false, tapOpen = false }, { win = globalThis.window, now = () => performance.now() } = {}) {
  const drawn = drawWheel(ui), fingers = new Map(); // (finger -> { what, at, long, stick })
  const at = e => {
    const r = target.getBoundingClientRect();
    return [(e.clientX - r.left) * (target.clientWidth / r.width), (e.clientY - r.top) * (target.clientHeight / r.height)];
  };
  const layout = () => wheelLayout(area(), target.clientWidth, target.clientHeight);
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
    undo: () => true,
  };
  const finish = {
    main({ stick: used }) { used.up(); },
    jet: () => jet.up(),
    one: f => f.long || swap('one'),
    two: f => f.long || swap('two'),
    undo: () => swap('undo'),
  };
  const on = {
    pointerdown: e => {
      const [x, y] = at(e);
      const what = hitWheel(layout(), x, y, trio());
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
        if (tapOpen || !(finger.what in drawn.slots) || finger.long || now() - finger.since < LONG_MS) continue;
        finger.long = true;
        open(finger.what);
      }
      const size = `${2 * VIEW * k}px`;
      Object.assign(drawn.node.style, { left: `${x - VIEW * k}px`, top: `${y - VIEW * k}px`, width: size, height: size, opacity: String(alpha()) });
      const three = trio();
      drawn.arrange(three);
      const faces = Object.fromEntries(['main', 'one', 'two', ...(three ? ['undo'] : [])].map(slot => [slot, tool(slot)]));
      for (const [slot, face] of Object.entries(faces)) if (face) drawn.wear(slot, face);
      for (const [slot, { node }] of Object.entries(drawn.slots)) {
        const active = busy(slot) || !!lit(slot), hidden = faces[slot] === '' || (slot === 'undo' && !three); // ('': nothing to do there)
        node.setAttribute('class', `wheel-slot${active ? ' lit' : ''}${hidden ? ' hide' : ''}`);
      }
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
