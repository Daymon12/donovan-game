// The control areas (S385, S386, S469): where on the screen the left thumbstick, the right thumbstick, the zoom strip and the pads
// (the jetpack, and what the right thumbstick does: probe or gun, kit/controls/pads.js) answer a finger,
// each a box in shares of the screen ({ l, t, r, b }, 0 to 1 from the top left). The player can move and resize them behind the
// controls door (kit/controls/area-editor.js); what they set is kept in the save (save.controls), and an area never set, or
// set to something broken, is its default here.

export const AREAS = Object.freeze({
  left: Object.freeze({ l: 0, t: 0.65, r: 0.3, b: 1 }), // (the bottom-left corner, S385)
  right: Object.freeze({ l: 0.75, t: 0.65, r: 1, b: 1 }), // (the bottom-right corner, S385)
  zoom: Object.freeze({ l: 0, t: 0.15, r: 0.1, b: 0.6 }), // (the strip at the left edge, S384, S469)
  probe: Object.freeze({ l: 0.89, t: 0.2, r: 0.99, b: 0.32 }), // (the right thumbstick scans and lifts, S466)
  gun: Object.freeze({ l: 0.89, t: 0.34, r: 0.99, b: 0.46 }), // (the right thumbstick aims and fires, S466)
  jet: Object.freeze({ l: 0.89, t: 0.48, r: 0.99, b: 0.62 }), // (held: the jetpack, S468)
  holo: Object.freeze({ l: 0.55, t: 0.04, r: 0.87, b: 0.9 }), // (the hologram panel grown to its full size, S467, S470)
  holoSmall: Object.freeze({ l: 0.68, t: 0.04, r: 0.87, b: 0.32 }), // (the small card it opens as, inside the big one)
});
// How see-through each control is (S480, S481): one of LEVELS, solid to hidden, stepped round behind the controls door and kept in
// the save (save.controls.see). The thumbsticks start hidden (they show only under a finger); shown, they rest in their box.
export const LEVELS = Object.freeze([1, 2 / 3, 1 / 3, 0]);
const HIDDEN_AT_FIRST = Object.freeze(['left', 'right']);
export function opacityOf(save, name) {
  const v = save?.controls?.see?.[name];
  return LEVELS.includes(v) ? v : HIDDEN_AT_FIRST.includes(name) ? 0 : 1;
}
export function stepOpacity(save, name) {
  const next = LEVELS[(LEVELS.indexOf(opacityOf(save, name)) + 1) % LEVELS.length];
  save.controls = { ...save.controls, see: { ...save?.controls?.see, [name]: next } };
  return next;
}

// Which pad the right thumbstick follows (S466): 'probe' or 'gun', named for what each holds at first. Kept in the save with the areas.
export const STICK_MODES = Object.freeze(['probe', 'gun']);
export const stickModeOf = save => (STICK_MODES.includes(save?.controls?.stick) ? save.controls.stick : 'probe');
export function setStickMode(save, mode) {
  if (STICK_MODES.includes(mode)) save.controls = { ...save.controls, stick: mode };
}
// The tools of the device on his arm (S708, S709): the scanner (with the Force), the blaster, digging and laying fences. The two pads are
// slots, each equipped with one of them; the pad in use (stickModeOf) says which is in his hand. No tool is on both: equipping one
// that is on the other pad swaps the two.
export const TOOLS = Object.freeze(['scanner', 'blaster', 'dig', 'fence']);
const EQUIPPED = Object.freeze({ probe: 'scanner', gun: 'blaster' });
const slotsOf = save => {
  const { probe, gun } = save?.controls?.equipped ?? EQUIPPED;
  return TOOLS.includes(probe) && TOOLS.includes(gun) && probe !== gun ? { probe, gun } : EQUIPPED;
};
export const equippedOf = (save, pad) => slotsOf(save)[pad];
export const toolOf = save => equippedOf(save, stickModeOf(save));
export function equip(save, pad, tool) {
  const now = slotsOf(save), other = pad === 'probe' ? 'gun' : 'probe';
  if (!TOOLS.includes(tool) || !now[pad]) return;
  save.controls = { ...save.controls, equipped: { [pad]: tool, [other]: now[other] === tool ? now[pad] : now[other] } };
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
