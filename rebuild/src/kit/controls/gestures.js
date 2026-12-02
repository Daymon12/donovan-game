// Gestures (guardrail G25): turns pointer events from a finger, a mouse or a pen into the same five gestures, so the
// game plays the same on phone, tablet and PC: tap, double tap, hold (with its moves and its end), and drag (start,
// move, end).
// "Run into" is not a pointer gesture: places detect it with kit/walker.js. createGestures is plain logic (tested with
// made-up times); attachGestures wires it to the canvas. Ported from the old per-game touch code in spirit only.

export const TUNING = Object.freeze({ tapMs: 250, holdMs: 450, moveSlop: 12, doubleMs: 300, doubleSlop: 30 });

// emit({ type, x, y, ... }): type is tap, doubleTap, hold, holdMove (the held finger slides), holdEnd, dragStart, drag,
// dragEnd. A hold or a drag start that came right after a click (a press within doubleMs of a tap, near it) says again: true,
// the click-then-click-and-hold (S123). attachGestures also says press (a finger went down) and release (it came up or was cancelled), so a thing can
// show it is touched at once (S108); they are signals, not actions.
export function createGestures(emit, { tuning = TUNING } = {}) {
  let down = null, lastTap = null, lastClick = null;
  const far = (a, b, d) => Math.hypot(a.x - b.x, a.y - b.y) > d;
  return {
    down(x, y, t) {
      const again = !!lastClick && t - lastClick.t <= tuning.doubleMs && !far(lastClick, { x, y }, tuning.doubleSlop * 2);
      down = { x, y, t, state: 'pressing', again };
    },
    move(x, y, t) {
      if (!down) return;
      if (down.state === 'pressing' && far(down, { x, y }, tuning.moveSlop)) {
        down.state = 'dragging';
        emit({ type: 'dragStart', x: down.x, y: down.y, again: down.again });
      }
      if (down.state === 'dragging') emit({ type: 'drag', x, y });
      if (down.state === 'holding') emit({ type: 'holdMove', x, y });
      this.tick(t);
    },
    // Called every frame too, so a finger held still becomes a hold without moving.
    tick(t) {
      if (down?.state === 'pressing' && t - down.t >= tuning.holdMs) {
        down.state = 'holding';
        emit({ type: 'hold', x: down.x, y: down.y, again: down.again });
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
      lastClick = tap; // (a click of either kind: a press right after it, held, is the second click and hold)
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
  const fingers = new Map();
  let active = null, pinching = false, spread = 0;
  const at = e => {
    const r = target.getBoundingClientRect();
    return [(e.clientX - r.left) * (target.clientWidth / r.width), (e.clientY - r.top) * (target.clientHeight / r.height)];
  };
  const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; };
  const mid = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  // A second finger turns what the first was doing into a pinch: the one-finger gesture is cancelled.
  const startPinch = () => {
    pinching = true;
    spread = gap();
    if (active !== null) { active = null; g.cancel(); emit({ type: 'release', x: 0, y: 0 }); }
  };
  const on = {
    pointerdown: e => {
      fingers.set(e.pointerId, at(e));
      if (fingers.size === 2) return startPinch();
      if (fingers.size > 2 || pinching || active !== null) return;
      active = e.pointerId;
      g.down(...at(e), now());
      emit({ type: 'press', x: at(e)[0], y: at(e)[1] });
    },
    pointermove: e => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, at(e));
      if (pinching && fingers.size === 2) {
        const now2 = gap();
        emit({ type: 'pinch', scale: now2 / spread, ...mid() });
        spread = now2;
      } else if (e.pointerId === active) g.move(...at(e), now());
    },
    pointerup: e => {
      const wasActive = e.pointerId === active;
      fingers.delete(e.pointerId);
      if (pinching) { pinching = fingers.size >= 2; return; }
      if (!wasActive) return;
      active = null;
      g.up(...at(e), now());
      emit({ type: 'release', x: at(e)[0], y: at(e)[1] });
    },
    pointercancel: e => {
      fingers.delete(e.pointerId);
      if (pinching) { pinching = fingers.size >= 2; return; }
      if (e.pointerId !== active) return;
      active = null;
      g.cancel();
      emit({ type: 'release', x: 0, y: 0 });
    },
    wheel: e => { // (a mouse wheel is a pinch: up zooms in)
      e.preventDefault?.();
      emit({ type: 'pinch', scale: Math.exp(-e.deltaY * 0.0015), ...(([x, y]) => ({ x, y }))(at(e)) });
    },
  };
  for (const [type, fn] of Object.entries(on)) target.addEventListener(type, fn, type === 'wheel' ? { passive: false } : undefined);
  const timer = setInterval(() => g.tick(now()), 50);
  timer.unref?.(); // (in node tests the timer never keeps a finished test running)
  return () => {
    clearInterval(timer);
    for (const [type, fn] of Object.entries(on)) target.removeEventListener(type, fn);
  };
}
