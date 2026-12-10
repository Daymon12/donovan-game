// The control areas (S385, S386): where on the screen the left thumbstick, the right thumbstick and the zoom strip answer a finger,
// each a box in shares of the screen ({ l, t, r, b }, 0 to 1 from the top left). The player can move and resize them behind the
// controls door (kit/controls/area-editor.js); what they set is kept in the save (save.controls), and an area never set, or
// set to something broken, is its default here.

export const AREAS = Object.freeze({
  left: Object.freeze({ l: 0, t: 0.65, r: 0.3, b: 1 }), // (the bottom-left corner, S385)
  right: Object.freeze({ l: 0.75, t: 0.65, r: 1, b: 1 }), // (the bottom-right corner, S385)
  zoom: Object.freeze({ l: 0.86, t: 0.15, r: 1, b: 0.6 }), // (the strip at the right edge, S384)
});
// The smallest a box may be made, as a share of the screen each way.
export const MIN = 0.08;

const round = v => Math.round(v * 1e4) / 1e4;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sound = a => !!a && ['l', 't', 'r', 'b'].every(k => Number.isFinite(a[k])) && a.r > a.l && a.b > a.t;

// The area called name (left, right or zoom) in this save, or its default.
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
