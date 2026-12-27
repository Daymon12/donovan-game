// He never runs at the screen: seen from close behind, the farthest the walking stick turns him from the way the view looks is side on. A
// push farther round than that is a turn: he runs a curve side on while the view swings round after him, until it is behind him and he
// goes the way the push pointed. That way is kept on the ground, not on the screen, so the stick held back is one turn and not a circle; a
// push another way, or a new one, is read by the view as it is then. The swing speeds up and slows down softly and has a top speed.
// createTurnRound({ look(), faces(), on() }) gives { axes(push) (stick.js's view(), for this push { x, y }), swing (while the view has to
// come round: how much is left, in radians, else null), update() (each frame, after the stick) }. look() and faces(): the ways the view
// and he face, as a rotation; on(): is it so now (not in a vehicle, nor while he aims).
export const TUNING = Object.freeze({ side: 1.6, same: 0.6, done: 0.12, most: 2.9, rate: 0.003, cap: 0.0021, soft: 0.01 });
// (radians. side: side on, just past a right angle; same: how far the thumb may slide and still be the same push, which steers; done: near
// enough behind him; most: the farthest he turns at once, so he never goes round by way of the screen. rate, cap and soft are the swing's:
// its share of what is left each ms, its top speed a ms (about 120 degrees a second), and how softly it comes to a speed: camera.js)

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function createTurnRound({ look, faces, on, tuning = TUNING }) {
  let turn = null, asked = false; // (turn: { from, base, left, swings }: the push it began with, the way the view looked then, how much is left)
  const heading = way => ({ forward: { x: Math.sin(way), z: Math.cos(way) }, right: { x: Math.cos(way), z: -Math.sin(way) } });
  return {
    axes([x, y]) {
      const view = look(), push = Math.atan2(x, -y);
      if (!on()) { turn = null; return heading(view); }
      asked = true;
      if (turn && Math.abs(wrap(push - turn.from)) > tuning.same) turn = null;
      if (!turn && Math.abs(push) > tuning.side) turn = { from: push, base: view, left: push, swings: true };
      if (turn) turn.left += wrap(turn.base + push - view - turn.left); // (never the other way round, however far it is)
      const want = Math.max(-tuning.side, Math.min(tuning.side, turn ? turn.left : push)), now = wrap(faces() - view), by = want - now;
      const way = Math.abs(by) > tuning.most ? now + Math.sign(by) * tuning.most : want;
      return heading(view + way - push);
    },
    get swing() { return turn?.swings ? turn.left : null; },
    update() {
      if (!asked) turn = null; // (the stick was let go)
      asked = false;
      if (turn && Math.abs(turn.left) < tuning.done) turn.swings = false;
      else if (turn && Math.abs(turn.left) > tuning.side) turn.swings = true;
    },
  };
}
