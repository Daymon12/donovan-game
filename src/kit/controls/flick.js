// A quick flick of the thumb, any way, told from the slower push that only moves him (kit/controls/main-button.js, the top piece of the left
// wheel). It reads how fast the finger itself goes, not where the stick is, so the stick may be all the way out already; the thumb need
// not lift. It is read beside the stick and holds nothing up: the sidestep starts at once.

// How quick a flick is: far (the wheel's own units; the piece is about 100 wide) within ms. A lower far or a longer ms makes the dodge easier
// to set off, the other way harder. dead: the dead zone, how far from where the thumb came down no dodge starts, however quick it is (the
// round thumbstick is 66 from its middle to its edge); one begun in there goes off as the thumb comes out. past: it must get that far past
// where the thumb came down, so letting the stick back to the middle is no flick, while swinging quickly from one side to the other is. rest,
// pause: a thumb that goes less than rest in pause ms has stopped, and what it does next is a new stroke; so is a turn sharper than turn (its
// cosine). least: a move smaller than that is a thumb's own trembling. tick: how long before the first news of a move the thumb set off.
export const FLICK = Object.freeze({ far: 30, ms: 90, dead: 36, past: 10, rest: 5, pause: 60, turn: 0.6, least: 2, tick: 16 });

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// at(x, y, now): where the thumb is from where it came down, in the wheel's units (y down the screen). Gives the way of a flick, { x, y } of
// length 1, once for each, else null.
export function createFlick(tuning = FLICK) {
  let seen = [], start = null, done = false;
  const begin = p => { [seen, start, done] = [[p], p, false]; };
  return {
    down(now) { begin({ x: 0, y: 0, t: now }); },
    at(x, y, now) {
      const p = { x, y, t: now }, last = seen[seen.length - 1], by = gap(p, last);
      if (by < tuning.least) return null;
      const before = seen.findLast(q => now - q.t >= tuning.pause), so = gap(last, start);
      if (before && gap(last, before) < tuning.rest) begin({ ...last, t: Math.max(last.t, now - tuning.tick) });
      else if (so > tuning.least && ((x - last.x) * (last.x - start.x) + (y - last.y) * (last.y - start.y)) / (by * so) < tuning.turn) begin(last);
      seen.push(p);
      while (seen.length > 2 && now - seen[1].t > Math.max(tuning.ms, tuning.pause)) seen.shift();
      if (done) return null;
      const from = seen.find(q => now - q.t <= tuning.ms), d = gap(p, from);
      if (d < tuning.far || Math.hypot(x, y) < tuning.dead) return null;
      const way = { x: (x - from.x) / d, y: (y - from.y) / d };
      if (x * way.x + y * way.y < tuning.past) return null;
      done = true;
      return way;
    },
  };
}
