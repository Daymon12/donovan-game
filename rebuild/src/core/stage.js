// The stage: the one place that knows the real screen. The game is landscape only: it sizes a landscape board to the
// shape of the screen it starts on (the short side is always 834 board pixels, an iPad Pro 11" in points) and scales it
// to fit, asks a phone to lock sideways, and covers the game with a turn-sideways picture while a touch screen is held
// upright. It stops the iPad's magnifier and zoom gestures, and turns a swipe in from the left edge (or Escape) into Back.
// Ported from the old src/main.js (fit) and src/touch.js (touch fixes, edge swipe).

const SHORT_SIDE = 834;
const ASPECT = { min: 1.3, max: 2.2 };
const EDGE = 28;      // a back swipe starts this close to the left edge (CSS pixels)...
const DISTANCE = 90;  // ...and slides this far right

// Board size for a window of w x h: the short side is fixed, the long side follows the screen's shape.
export function boardSize(w, h) {
  const aspect = Math.min(ASPECT.max, Math.max(ASPECT.min, Math.max(w, h) / Math.min(w, h)));
  const long = Math.round(SHORT_SIDE * aspect);
  return { W: long, H: SHORT_SIDE };
}

// Landscape only. Phones that can lock (Android, the installed app) are asked on each press until one lock holds; an
// iPhone or iPad cannot be locked from a web page, so while a touch screen is upright a picture of a phone turning
// sideways (drawn by the page's CSS, .turn-sideways; no words) covers the game.
function keepLandscape(win, doc) {
  const cover = doc.createElement('div');
  cover.append(doc.createElement('div'));
  doc.body.append(cover);
  const touch = () => win.matchMedia?.('(pointer: coarse)').matches ?? true;
  const check = () => {
    cover.className = win.innerHeight > win.innerWidth && touch() ? 'turn-sideways show' : 'turn-sideways';
  };
  check();
  win.addEventListener('resize', check);
  let locked = false;
  win.addEventListener('pointerdown', () => {
    const lock = !locked && win.screen?.orientation?.lock;
    if (!lock) return;
    // A browser that cannot lock refuses; the cover still asks the player to turn the phone.
    lock.call(win.screen.orientation, 'landscape').then(() => { locked = true; }, () => false);
  }, true);
}

// Touches the game handles itself; scrolling lists, links and text boxes are left alone.
function leaveAlone(target) {
  return typeof target?.closest === 'function' && !!target.closest('input, textarea, select, a, button, [contenteditable]');
}

function stopIpadGestures(doc) {
  doc.addEventListener('touchstart', e => { if (!leaveAlone(e.target)) e.preventDefault(); }, { passive: false });
  for (const name of ['selectstart', 'contextmenu', 'gesturestart']) doc.addEventListener(name, e => e.preventDefault());
}

// A left-edge swipe calls back(); the arrow that follows the finger is drawn by the page's CSS (.edge-back).
function edgeSwipe(win, doc, back) {
  const arrow = doc.createElement('div');
  arrow.className = 'edge-back';
  doc.body.append(arrow);
  let swipe = null;
  const show = k => {
    arrow.style.opacity = String(Math.min(1, k));
    arrow.style.transform = `translate(${-60 + Math.min(1, k) * 76}px, -50%)`;
  };
  win.addEventListener('pointerdown', e => {
    if (swipe || e.clientX > EDGE || e.pointerType === 'mouse') return;
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
    arrow.style.top = `${e.clientY}px`;
  }, true);
  win.addEventListener('pointermove', e => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x, dy = Math.abs(e.clientY - swipe.y);
    if (dy > 80 && dy > dx) { swipe = null; show(0); return; }
    show(Math.max(0, dx) / DISTANCE);
  }, true);
  const end = e => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const done = e.type === 'pointerup' && e.clientX - swipe.x >= DISTANCE;
    swipe = null;
    show(0);
    if (done) back();
  };
  win.addEventListener('pointerup', end, true);
  win.addEventListener('pointercancel', end, true);
}

// {W, H, canvas, ui, pixelRatio(), onBack(fn), onPress(fn)}: the board, the 3D canvas, the layer for on-screen controls,
// and every press anywhere (sound uses it to wake up on the iPad).
export function createStage(win = globalThis.window, doc = globalThis.document) {
  const { W, H } = boardSize(win.innerWidth, win.innerHeight);
  const stage = doc.getElementById('stage'), canvas = doc.getElementById('view'), ui = doc.getElementById('ui');
  stage.style.width = `${W}px`;
  stage.style.height = `${H}px`;
  const fit = () => {
    const s = Math.min(win.innerWidth / W, win.innerHeight / H);
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
  };
  fit();
  win.addEventListener('resize', fit);
  keepLandscape(win, doc);
  stopIpadGestures(doc);
  const backs = [];
  const back = () => backs.forEach(fn => fn());
  edgeSwipe(win, doc, back);
  win.addEventListener('keydown', e => { if (e.key === 'Escape') back(); });
  return {
    W, H, canvas, ui,
    pixelRatio: () => Math.min(win.devicePixelRatio || 1, 2), // sharp on retina, never more than 2x
    onBack: fn => backs.push(fn),
    onPress: fn => win.addEventListener('pointerdown', () => fn(), { capture: true }),
  };
}
