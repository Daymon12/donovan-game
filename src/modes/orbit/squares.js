// The big ship's floors as squares seen from above (S534), read from the model by tools/blender/export-orbit.py, and the way round on
// them: createSquares(decks) gives { at(level, x, z) (metres): { y, solid } or null where there is no floor, way(level, from, to): the
// corners to go by, the last of them where he ends up (the nearest he can get), or null when he cannot go at all }.

const AROUND = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4], [1, -1, 1.4], [-1, 1, 1.4], [-1, -1, 1.4]];
const STEP_UP = 0.45; // (metres between one square and the next that he can step)

export function createSquares(decks) {
  const { cols, square: size } = decks, rows = decks.lower.length / cols;
  const cell = (x, z) => [Math.floor((x - decks.x) / size), Math.floor((z - decks.z) / size)];
  const spot = n => ({ x: decks.x + (n % cols + 0.5) * size, z: decks.z + (Math.floor(n / cols) + 0.5) * size });
  const read = (level, i, j) => {
    const v = i >= 0 && i < cols && j >= 0 && j < rows ? decks[level][j * cols + i] : decks.none;
    if (v === decks.none) return null;
    const solid = v > decks.solid / 2;
    return { y: (solid ? v - decks.solid : v) / 1000, solid };
  };
  const at = (level, x, z) => read(level, ...cell(x, z));
  const free = (level, a, b) => !!b && !b.solid && (!a || a.solid || Math.abs(b.y - a.y) < STEP_UP);

  // Straight from one spot to another without leaving the floor or touching anything?
  const clear = (level, a, b) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (size / 3));
    let last = at(level, a.x, a.z);
    for (let i = 1; i <= n; i++) {
      const next = at(level, a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n);
      if (!free(level, last, next)) return false;
      last = next;
    }
    return true;
  };

  // Every square he can reach from here, nearest first, until the one he wants: where each was come to from.
  const spread = (level, start, goal) => {
    const from = new Map([[start, start]]), cost = new Map([[start, 0]]), rings = [[start]];
    for (let r = 0; r < rings.length; r++) {
      for (const n of rings[r] ?? []) {
        if (Math.round(cost.get(n) * 5) !== r) continue; // (a shorter way to it was found since)
        if (n === goal) return from;
        const i = n % cols, j = Math.floor(n / cols), here = read(level, i, j);
        for (const [di, dj, far] of AROUND) {
          const next = read(level, i + di, j + dj), m = n + dj * cols + di, c = cost.get(n) + far;
          if (!free(level, here, next) || (cost.get(m) ?? Infinity) <= c) continue;
          if (far > 1 && !(free(level, here, read(level, i + di, j)) && free(level, here, read(level, i, j + dj)))) continue; // (no cut corners)
          cost.set(m, c);
          from.set(m, n);
          (rings[Math.round(c * 5)] ??= []).push(m);
        }
      }
    }
    return from;
  };

  return {
    at,
    way(level, a, b) {
      if (clear(level, a, b)) return [b];
      const [i, j] = cell(a.x, a.z), [p, q] = cell(b.x, b.z), start = j * cols + i, goal = q * cols + p;
      if (!read(level, i, j)) return null;
      const from = spread(level, start, p >= 0 && p < cols ? goal : -1);
      const away = n => { const s = spot(n); return Math.hypot(s.x - b.x, s.z - b.z); };
      let end = from.has(goal) ? goal : [...from.keys()].reduce((best, n) => (away(n) < away(best) ? n : best));
      const spots = [end === goal ? { x: b.x, z: b.z } : spot(end)];
      while (end !== start) { end = from.get(end); spots.unshift(spot(end)); }
      // Only the corners: from each spot, straight to the farthest one in sight.
      const corners = [];
      for (let here = a, n = 0; n < spots.length;) {
        let far = n;
        for (let m = spots.length - 1; m > n; m--) if (clear(level, here, spots[m])) { far = m; break; }
        here = spots[far];
        corners.push(here);
        n = far + 1;
      }
      return corners;
    },
  };
}
