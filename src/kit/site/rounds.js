// The way round the edge of a piece of land, for whoever patrols it (patrol.js). The land is looked at as squares, a few each frame so it
// costs nothing, and the way keeps to the squares nearest the edge, stepping in round whatever stands there.
// Where the way has to come back by the same squares, there and back are two lanes side by side, so a line on it passes itself.
// createRounds({ x0, x1, z0, z1 }, { size, inset, deep, lane }) (size: a square; inset: how far inside the edge; deep: how much farther a
// square feels for each it lies further in; lane: how far each lane is from the middle) gives { look(count, free(spot)) (true when all has
// been looked at and something is new), ring() (the spots all the way round: { x, z, corner, at (in a lane: the middle of its square) }),
// way(from, to) (the spots from one to another) }.
const AROUND = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4], [1, -1, 1.4], [-1, 1, 1.4], [-1, -1, 1.4]];
const FINE = 5; // (how finely the ways are told apart by length)

export function createRounds(edge, { size, inset, deep, lane = 0 }) {
  const box = { x0: edge.x0 + inset, x1: edge.x1 - inset, z0: edge.z0 + inset, z1: edge.z1 - inset };
  const cols = Math.max(2, Math.floor((box.x1 - box.x0) / size) + 1), rows = Math.max(2, Math.floor((box.z1 - box.z0) / size) + 1);
  const dx = (box.x1 - box.x0) / (cols - 1), dz = (box.z1 - box.z0) / (rows - 1), all = cols * rows;
  const spot = n => ({ x: box.x0 + (n % cols) * dx, z: box.z0 + Math.floor(n / cols) * dz });
  const depth = n => { const i = n % cols, j = Math.floor(n / cols); return Math.min(i, cols - 1 - i, j, rows - 1 - j); };
  let seen = new Uint8Array(all), next = new Uint8Array(all), at = 0, first = true;

  const beside = (n, each) => {
    const i = n % cols, j = Math.floor(n / cols), open = (a, b) => a >= 0 && a < cols && b >= 0 && b < rows && seen[b * cols + a] === 1;
    for (const [di, dj, far] of AROUND) {
      if (open(i + di, j + dj) && (far === 1 || (open(i + di, j) && open(i, j + dj)))) each(n + dj * cols + di, far); // (no cut corners)
    }
  };
  // Only the biggest piece that hangs together counts: nobody is sent where they cannot get.
  const keepBiggest = () => {
    const piece = new Int32Array(all), sizes = [0];
    for (let n = 0; n < all; n++) {
      if (!seen[n] || piece[n]) continue;
      const id = sizes.length, todo = [n];
      piece[n] = id;
      for (const m of todo) beside(m, k => { if (!piece[k]) { piece[k] = id; todo.push(k); } });
      sizes.push(todo.length);
    }
    const biggest = sizes.indexOf(Math.max(...sizes));
    for (let n = 0; n < all; n++) if (piece[n] !== biggest) seen[n] = 0;
  };
  const nearest = ({ x, z }) => {
    let best = -1, least = Infinity;
    for (let n = 0; n < all; n++) {
      const p = seen[n] ? spot(n) : null, d = p ? Math.hypot(p.x - x, p.z - z) : Infinity;
      if (d < least) [best, least] = [n, d];
    }
    return best;
  };
  // The squares from one to another, the shortest way, where a square further in feels farther.
  const path = (start, goal, inward) => {
    const from = new Map([[start, start]]), cost = new Map([[start, 0]]), rings = [[start]];
    for (let r = 0; r < rings.length && !(rings[r] ?? []).includes(goal); r++) {
      for (const n of rings[r] ?? []) {
        if (Math.round(cost.get(n) * FINE) !== r) continue; // (a shorter way to it was found since)
        beside(n, (m, far) => {
          const c = cost.get(n) + far * (1 + inward * depth(m));
          if ((cost.get(m) ?? Infinity) <= c) return;
          cost.set(m, c);
          from.set(m, n);
          (rings[Math.round(c * FINE)] ??= []).push(m);
        });
      }
    }
    const squares = [];
    for (let n = goal; n !== start && from.has(n); n = from.get(n)) squares.unshift(n);
    return squares;
  };

  // Each to the right of the way it goes there, where the way comes by twice.
  const lanes = squares => squares.map(({ n, corner }, i) => {
    const at = spot(n), a = spot(squares.at(i - 1).n), b = spot(squares[(i + 1) % squares.length].n), d = Math.hypot(b.x - a.x, b.z - a.z);
    if (corner || !d || !squares.some((q, k) => q.n === n && k !== i)) return { ...at, corner };
    return { x: at.x + (b.z - a.z) / d * lane, z: at.z - (b.x - a.x) / d * lane, corner, at };
  });

  return {
    look(count, free) {
      for (let k = 0; k < count && at < all; k++, at++) next[at] = free(spot(at)) ? 1 : 0;
      if (at < all) return false;
      at = 0;
      const old = this.raw, changed = first || next.some((v, n) => v !== old[n]);
      if (!changed) return false;
      first = false;
      this.raw = next.slice();
      seen = next;
      next = new Uint8Array(all);
      keepBiggest();
      return true;
    },
    raw: null,
    ring() {
      const corners = [[box.x0, box.z0], [box.x1, box.z0], [box.x1, box.z1], [box.x0, box.z1]]
        .map(([x, z]) => nearest({ x, z }));
      if (corners.some(n => n < 0)) return [];
      return lanes(corners.flatMap((c, i) => path(c, corners[(i + 1) % 4], deep).map(n => ({ n, corner: n === corners[(i + 1) % 4] }))));
    },
    way(from, to) {
      const [a, b] = [nearest(from), nearest(to)];
      return a < 0 ? [] : [spot(a), ...path(a, b, 0).map(spot)];
    },
  };
}
