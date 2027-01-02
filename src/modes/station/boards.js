// The four boards of light on the top deck, two on each side, all built on alike (their squares come in the station's file). They share one
// land (kit/site/turf.js), whose squares are the ones drawn on them: a row of them over both boards of a side, with a gap where a border is.
// createBoards(boards (the header's), K) gives { list ([{ side, x0, x1, z0, z1, y }], in the site's units), at(x, z) (the board there, or
// null), spotAt(x, z) (which of the list is there, a board on it or not, or -1), keep(was, to) (where a thing that was on a board may be),
// grid, size, squares() (turf.js's), shows(here) (here(n): is there a board on the list's nth spot now; all, till told) }.
import { TUNING } from './tuning.js';

const within = (v, a, b) => Math.max(a, Math.min(b, v));
const { cells, rim } = TUNING.board;

// Where a board's squares begin and end along one way: the two at its border are narrower by it.
const cutsOf = ([lo, hi]) => Array.from({ length: cells + 1 }, (_, n) => (n === 0 ? lo + rim : n === cells ? hi - rim : lo + (hi - lo) * n / cells));
const spans = (boards, way) => [...new Map(boards.map(b => [b[way][0], b[way]])).values()].sort((a, b) => a[0] - b[0]);

export function createBoards(boards, K) {
  const list = boards.map(b => ({ side: b.side, x0: b.x[0] / K, x1: b.x[1] / K, z0: b.z[0] / K, z1: b.z[1] / K }));
  let here = () => true;
  const spotAt = (x, z) => list.findIndex(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1);
  const at = (x, z) => { const n = spotAt(x, z); return n >= 0 && here(n) ? list[n] : null; };
  const lines = way => spans(boards, way).flatMap(cutsOf).map(v => v / K);
  // (two boards each way, so the squares between the two are the gap: number `cells` of them)
  const xs = lines('x'), zs = lines('z').reverse(), n = xs.length - 1, half = (n + 1) / 2, size = (boards[0].x[1] - boards[0].x[0]) / cells / K;
  const edge = (cuts, k, way) => cuts[k] ?? (k < 0 ? cuts[0] + k * size * way : cuts.at(-1) + (k - n) * size * way);
  const find = (cuts, v, way) => {
    if ((v - cuts[0]) * way < 0) return -1;
    const k = cuts.findIndex((c, i) => i && (v - c) * way < 0);
    return k < 0 ? n : k - 1;
  };
  const box = (i, j) => ({ x0: edge(xs, i + half, 1), x1: edge(xs, i + half + 1, 1), z1: edge(zs, j, -1), z0: edge(zs, j + 1, -1) });
  const clear = k => k >= 0 && k < n && k !== cells;
  const grid = { box,
    square: (x, z) => ({ i: find(xs, x, 1) - half, j: find(zs, z, -1) }),
    middle: (i, j) => { const b = box(i, j); return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }; },
    on(i, j) {
      if (!clear(i + half) || !clear(j)) return false;
      const { x, z } = grid.middle(i, j);
      return !!at(x, z);
    } };
  const pad = rim / K;
  return { list, at, spotAt, shows(fn) { here = fn; }, grid, size, squares: () => ({ across: n + 1, deep: n }),
    keep(was, to) {
      if (!at(was.x, was.z) || at(to.x, to.z)) return to;
      const spots = list.filter((_, n) => here(n)).map(b => ({ x: within(to.x, b.x0 + pad, b.x1 - pad), z: within(to.z, b.z0 + pad, b.z1 - pad) }));
      return spots.sort((a, b) => Math.hypot(a.x - to.x, a.z - to.z) - Math.hypot(b.x - to.x, b.z - to.z))[0];
    } };
}
