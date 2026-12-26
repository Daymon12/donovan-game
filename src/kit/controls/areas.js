// The control areas (S385, S386, S469): where on the screen the left thumbstick, the round controls (the main button that is the right
// thumbstick, its favourites and the jetpack, kit/controls/main-button.js, S710) and the zoom strip answer a finger, and where the hologram
// panel is, each a box in shares of the screen ({ l, t, r, b }, 0 to 1 from the top left). The player can move and resize them behind the
// controls door (kit/controls/area-editor.js); what they set is kept in the save (save.controls), and an area never set, or
// set to something broken, is its default here.

export const AREAS = Object.freeze({
  left: Object.freeze({ l: 0.01, t: 0.69, r: 0.23, b: 0.98 }), // (tight around left wheel + zoom)
  right: Object.freeze({ l: 0.77, t: 0.69, r: 0.99, b: 0.98 }), // (tight around the 4 right buttons)
  zoom: Object.freeze({ l: 0, t: 0.15, r: 0.1, b: 0.6 }), // (the strip at the left edge, S384, S469)
  holo: Object.freeze({ l: 0.55, t: 0.04, r: 0.87, b: 0.63 }), // (the hologram panel grown to its full size, S467, S470)
  holoSmall: Object.freeze({ l: 0.68, t: 0.04, r: 0.87, b: 0.32 }), // (the small card it opens as, inside the big one)
});
// How see-through each control is (S480, S481): one of LEVELS, solid to hidden, stepped round behind the controls door and kept in
// the save (save.controls.see). All start solid.
export const LEVELS = Object.freeze([1, 2 / 3, 1 / 3, 0]);
export const ZOOM_STOPS = Object.freeze([0, 0.55, 1]); // [far/top-down, mid/normal, close/third-person]
export function zoomStopsOf(save) {
  const s = save?.controls?.zoomStops;
  return Array.isArray(s) && s.length === 3 && s.every(v => Number.isFinite(v) && v >= 0 && v <= 1) ? [...s] : [...ZOOM_STOPS];
}
export function setZoomStop(save, i, value) {
  const stops = zoomStopsOf(save);
  stops[i] = Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
  save.controls = { ...save.controls, zoomStops: stops };
  return stops;
}
// How high he flies up on his jetpack (the zoom button), as a share from the lowest (0) to the highest (1).
export const FLY_HIGH = 0.27;
export function flyHighOf(save) {
  const v = save?.controls?.flyHigh;
  return Number.isFinite(v) && v >= 0 && v <= 1 ? v : FLY_HIGH;
}
export function setFlyHigh(save, value) {
  save.controls = { ...save.controls, flyHigh: Math.round(Math.max(0, Math.min(1, value)) * 100) / 100 };
}
export function resetZoomStops(save) {
  const { zoomStops: _z, flyHigh: _f, ...controls } = save.controls ?? {};
  save.controls = controls;
  return [...ZOOM_STOPS];
}
export function opacityOf(save, name) {
  const v = save?.controls?.see?.[name];
  return LEVELS.includes(v) ? v : 1;
}
export function stepOpacity(save, name) {
  const next = LEVELS[(LEVELS.indexOf(opacityOf(save, name)) + 1) % LEVELS.length];
  save.controls = { ...save.controls, see: { ...save?.controls?.see, [name]: next } };
  return next;
}

// The tools of the device on his arm (S708): the scanner (with the Force), the blaster, digging, laying fences, undo/redo, and backpack.
// One is on the main button, in his hand; four favourites sit around the two wheels (one, two on the right; three, four on the left).
// Tapping a favourite equips it onto main without changing the favourite (both show the same emblem). The four favourites stay distinct.
export const TOOLS = Object.freeze(['scanner', 'blaster', 'dig', 'fence', 'undo', 'backpack']);
export const ACTIONS = Object.freeze([]);
export const CHOICES = Object.freeze([...TOOLS]);
export const FAVS = Object.freeze(['one', 'two', 'three', 'four']);
export const SLOTS = Object.freeze(['main', ...FAVS]);
const EQUIPPED = Object.freeze({ main: 'scanner', one: 'blaster', two: 'dig', three: 'undo', four: 'backpack' });
const good = worn => TOOLS.includes(worn.main)
  && FAVS.every(slot => CHOICES.includes(worn[slot]))
  && new Set(FAVS.map(slot => worn[slot])).size === FAVS.length;
const fillRest = worn => {
  const used = new Set([worn.one, worn.two].filter(Boolean));
  const free = ['undo', 'backpack', ...CHOICES].filter(c => !used.has(c));
  return { ...worn, three: worn.three ?? free.shift(), four: worn.four ?? free.shift() };
};
// (a save from when there were two pads, 'probe' and 'gun', and controls.stick said which was in use)
const fromPads = ({ equipped: { probe, gun }, stick }) => {
  const [main, one] = stick === 'gun' ? [gun, probe] : [probe, gun];
  return fillRest({ main, one, two: TOOLS.findLast(tool => !['undo', 'backpack'].includes(tool) && tool !== main && tool !== one) });
};
const slotsOf = save => {
  const worn = save?.controls?.equipped;
  const now = worn?.probe ? fromPads(save.controls) : worn && worn.three === undefined ? fillRest(worn) : worn;
  return now && good(now) ? now : EQUIPPED;
};
export const equippedOf = (save, slot) => slotsOf(save)[slot];
export const toolOf = save => equippedOf(save, 'main');
export function equip(save, slot, tool) {
  const next = { ...slotsOf(save) };
  if (!CHOICES.includes(tool) || !next[slot]) return;
  if (slot === 'main') {
    if (!TOOLS.includes(tool)) return;
    next.main = tool;
  } else {
    const held = FAVS.find(other => other !== slot && next[other] === tool);
    if (held) next[held] = next[slot];
    next[slot] = tool;
  }
  const { stick, ...controls } = save.controls ?? {};
  save.controls = { ...controls, equipped: next };
}
// The smallest a box may be made, as a share of the screen each way.
export const MIN = 0.08;

const round = v => Math.round(v * 1e4) / 1e4;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sound = a => !!a && ['l', 't', 'r', 'b'].every(k => Number.isFinite(a[k])) && a.r > a.l && a.b > a.t;

// The area called name (one of AREAS) in this save, or its default.
export function areaOf(save, name) {
  const saved = save?.controls?.[name];
  return sound(saved) ? saved : AREAS[name];
}

// Keeps an area in the save; null puts it back to its default.
export function setArea(save, name, box) {
  const controls = { ...save.controls };
  if (box) controls[name] = { l: box.l, t: box.t, r: box.r, b: box.b };
  else delete controls[name];
  save.controls = controls;
}

// Whether a spot (pixels) on a screen W x H is in a box.
export function inArea(box, x, y, W, H) {
  return x >= W * box.l && x <= W * box.r && y >= H * box.t && y <= H * box.b;
}

// A box after a drag of dx, dy (shares of the screen): by its middle ('move') it moves and stays on the screen at the same size;
// by a corner ('tl', 'tr', 'bl', 'br') that corner follows, never past the screen's edge and never smaller than MIN.
export function dragBox(box, how, dx, dy) {
  let { l, t, r, b } = box;
  if (how === 'move') {
    const mx = clamp(dx, -l, 1 - r), my = clamp(dy, -t, 1 - b);
    [l, r, t, b] = [l + mx, r + mx, t + my, b + my];
  } else {
    if (how.includes('l')) l = clamp(l + dx, 0, r - MIN);
    if (how.includes('r')) r = clamp(r + dx, l + MIN, 1);
    if (how.includes('t')) t = clamp(t + dy, 0, b - MIN);
    if (how.includes('b')) b = clamp(b + dy, t + MIN, 1);
  }
  return { l: round(l), t: round(t), r: round(r), b: round(b) };
}
