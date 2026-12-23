// A button that a tap presses and a held finger drags: dragButton(element, tap, letGo(element under the finger where it was let go)).
// Gives back a function that says whether it is being dragged.
const DRAG = 10; // (a finger moved this far drags it)

export function dragButton(tile, tap, letGo) {
  let start = null, dragging = false;
  tile.addEventListener('pointerdown', e => {
    start = { x: e.clientX, y: e.clientY };
    dragging = false;
    tile.setPointerCapture?.(e.pointerId);
  });
  tile.addEventListener('pointermove', e => {
    if (!start) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    dragging ||= Math.hypot(dx, dy) > DRAG;
    if (dragging) Object.assign(tile.style, { transform: `translate(${dx}px, ${dy}px)`, zIndex: '5', opacity: '0.85' });
  });
  const end = e => {
    if (!start) return;
    start = null;
    if (!dragging) return void tap();
    tile.style.visibility = 'hidden';
    const target = document.elementFromPoint(e.clientX, e.clientY);
    Object.assign(tile.style, { transform: '', zIndex: '', opacity: '', visibility: '' });
    letGo(target);
    dragging = false;
  };
  tile.addEventListener('pointerup', end);
  tile.addEventListener('pointercancel', end);
  return () => dragging;
}
