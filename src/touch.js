// iPad touch fixes, for every screen:
//
// - No magnifying glass. iPadOS shows its loupe when a finger is held down
//   (or tapped, then held) even with text selection turned off in the CSS.
//   Cancelling the touch's default stops it. The game uses pointer events,
//   so it still gets every touch. (Lists that scroll, buttons that use
//   click, and text boxes are left alone.)
// - Swipe in from the left edge to go back, like the iPad's own back swipe.
//   findBack() returns what to do (or null when there's nowhere to go back to).

const EDGE = 28;        // start this close to the left edge of the screen (CSS pixels)...
const DISTANCE = 90;    // ...and slide this far right to go back

function leaveAlone(target) {
  if (!(target instanceof Element)) return false;
  if (target.closest('input, textarea, select, button, a, [contenteditable]')) return true;
  // Something that scrolls with a finger (like the ship parts list).
  for (let e = target; e && e !== document.body; e = e.parentElement) {
    if (/pan/.test(getComputedStyle(e).touchAction)) return true;
  }
  return false;
}

export function setUpTouch({ findBack = () => null } = {}) {
  const noDefault = (e) => {
    if (!leaveAlone(e.target)) e.preventDefault();
  };
  document.addEventListener('touchstart', noDefault, { passive: false });
  document.addEventListener('selectstart', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  // (Holding two fingers still makes iOS try to zoom on some screens.)
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  // ---- Swipe from the left edge: back ----
  const hint = document.createElement('div');
  hint.className = 'edge-back';
  hint.textContent = '◀';
  document.body.append(hint);
  let swipe = null;
  const show = (k) => {
    hint.style.opacity = String(Math.min(1, k));
    hint.style.transform = `translate(${-60 + Math.min(1, k) * 76}px, -50%) scale(${k >= 1 ? 1.15 : 1})`;
  };
  window.addEventListener('pointerdown', (e) => {
    if (swipe || e.clientX > EDGE || e.pointerType === 'mouse') return;
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, back: findBack() };
    if (!swipe.back) swipe = null;
    else hint.style.top = `${e.clientY}px`;
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const dx = e.clientX - swipe.x;
    const dy = Math.abs(e.clientY - swipe.y);
    if (dy > 80 && dy > dx) {
      // Going up or down, not across: it's a normal touch after all.
      swipe = null;
      show(0);
      return;
    }
    show(Math.max(0, dx) / DISTANCE);
  }, true);
  const end = (e) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const done = e.type === 'pointerup' && e.clientX - swipe.x >= DISTANCE;
    const { back } = swipe;
    swipe = null;
    show(0);
    if (done) back();
  };
  window.addEventListener('pointerup', end, true);
  window.addEventListener('pointercancel', end, true);
}

// The game's own Back (or Home) button on screen, pressed like a finger would.
export function pressBackButton(ui) {
  const visible = (b) => b.offsetParent !== null && getComputedStyle(b).visibility !== 'hidden';
  const b = [...ui.querySelectorAll('.btn')].find((x) => /^\s*(◀|🏠)/.test(x.textContent) && visible(x));
  return b ? () => b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })) : null;
}
