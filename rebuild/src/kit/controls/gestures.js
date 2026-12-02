// Gestures (guardrail G25): turns pointer events from a finger, a mouse or a pen into the same five gestures, so the
// game plays the same on phone, tablet and PC: tap, double tap, hold (with its moves and its end), and drag (start,
// move, end).
// "Run into" is not a pointer gesture: places detect it with kit/walker.js. createGestures is plain logic (tested with
// made-up times); attachGestures wires it to the canvas. Ported from the old per-game touch code in spirit only.

export const TUNING = Object.freeze({ tapMs: 250, holdMs: 450, moveSlop: 12, doubleMs: 300, doubleSlop: 30 });

// emit({ type, x, y, ... }): type is tap, doubleTap, hold, holdMove (the held finger slides), holdEnd, dragStart, drag,
// dragEnd. attachGestures also says press (a finger went down) and release (it came up or was cancelled), so a thing can
// show it is touched at once (S108); they are signals, not actions.
export function createGestures(emit, { tuning = TUNING } = {}) {
  let down = null, lastTap = null;
  const far = (a, b, d) => Math.hypot(a.x - b.x, a.y - b.y) > d;
  return {
    down(x, y, t) {
      down = { x, y, t, state: 'pressing' };
    },
    move(x, y, t) {
      if (!down) return;
      if (down.state === 'pressing' && far(down, { x, y }, tuning.moveSlop)) {
        down.state = 'dragging';
        emit({ type: 'dragStart', x: down.x, y: down.y });
      }
      if (down.state === 'dragging') emit({ type: 'drag', x, y });
      if (down.state === 'holding') emit({ type: 'holdMove', x, y });
      this.tick(t);
    },
    // Called every frame too, so a finger held still becomes a hold without moving.
    tick(t) {
      if (down?.state === 'pressing' && t - down.t >= tuning.holdMs) {
        down.state = 'holding';
        emit({ type: 'hold', x: down.x, y: down.y });
      }
    },
    up(x, y, t) {
      if (!down) return;
      const was = down;
      down = null;
      if (was.state === 'dragging') return emit({ type: 'dragEnd', x, y });
      if (was.state === 'holding') return emit({ type: 'holdEnd', x, y });
      if (t - was.t > tuning.tapMs) return undefined;
      const tap = { x: was.x, y: was.y, t };
      const double = lastTap && t - lastTap.t <= tuning.doubleMs && !far(lastTap, tap, tuning.doubleSlop);
      lastTap = double ? null : tap;
      return emit({ type: double ? 'doubleTap' : 'tap', x: was.x, y: was.y });
    },
    cancel() {
      down = null;
    },
  };
}

// Wires gestures to an element (the 3D canvas). Positions are in the canvas's own pixels, so they match what the
// engine draws even while the stage is scaled to fit the screen. Returns a function that unwires everything.
export function attachGestures(target, emit, { now = () => performance.now() } = {}) {
  const g = createGestures(emit);
  let active = null;
  const at = e => {
    const r = target.getBoundingClientRect();
    return [(e.clientX - r.left) * (target.clientWidth / r.width), (e.clientY - r.top) * (target.clientHeight / r.height)];
  };
  const on = {
    pointerdown: e => {
      if (active !== null) return;
      active = e.pointerId;
      g.down(...at(e), now());
      emit({ type: 'press', x: at(e)[0], y: at(e)[1] });
    },
    pointermove: e => { if (e.pointerId === active) g.move(...at(e), now()); },
    pointerup: e => {
      if (e.pointerId !== active) return;
      active = null;
      g.up(...at(e), now());
      emit({ type: 'release', x: at(e)[0], y: at(e)[1] });
    },
    pointercancel: e => {
      if (e.pointerId !== active) return;
      active = null;
      g.cancel();
      emit({ type: 'release', x: 0, y: 0 });
    },
  };
  for (const [type, fn] of Object.entries(on)) target.addEventListener(type, fn);
  const timer = setInterval(() => g.tick(now()), 50);
  timer.unref?.(); // (in node tests the timer never keeps a finished test running)
  return () => {
    clearInterval(timer);
    for (const [type, fn] of Object.entries(on)) target.removeEventListener(type, fn);
  };
}
