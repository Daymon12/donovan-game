// What fences hold on a landing site (S322): the ground a schooled chicken may wander, found from a square (the one outside its pen's
// gate) by spreading square by square across the land without crossing a fence or gate section (fences.js, S244, S260: a gate is shut
// to chickens). On a capsule board (where grid.canDig bounds the board), the board's edges bound it like a pen so chickens never leave.
// fencedGround(grid, fences, from, limit) gives { enclosed, squares: [{ i, j }] }.

// The land's back-left corner from its grid (square 0, 0 is the yard's back-left one).
const corner = grid => {
  const m = grid.middle(0, 0);
  return { left: m.x - grid.size / 2, back: m.z + grid.size / 2 };
};

// Every square edge a fence or gate stands on: 'h:i:j' is the edge above row j (between rows j - 1 and j) at column i, 'v:i:j' the
// edge left of column i at row j.
export function fenceEdges(grid, fences) {
  const S = grid.size, { left, back } = corner(grid), edges = new Set();
  for (const f of fences) {
    const len = f.len ?? S, across = Math.abs(Math.sin(f.turn ?? 0)) > 0.5, n = Math.max(1, Math.round(len / S));
    for (let k = 0; k < n; k++) {
      const along = -len / 2 + (k + 0.5) * S; // (the middle of each square-long piece of it)
      if (across) edges.add(`v:${Math.round((f.x - left) / S)}:${Math.floor((back - (f.z + along)) / S)}`);
      else edges.add(`h:${Math.floor((f.x + along - left) / S)}:${Math.round((back - f.z) / S)}`);
    }
  }
  return edges;
}

export function fencedGround(grid, fences, from, limit = 600) {
  const edges = fenceEdges(grid, fences), seen = new Set([`${from.i},${from.j}`]), squares = [from], todo = [from];
  // Each way out of square (i, j): the square it reaches and the edge it crosses.
  const ways = (i, j) => [[i + 1, j, `v:${i + 1}:${j}`], [i - 1, j, `v:${i}:${j}`], [i, j + 1, `h:${i}:${j + 1}`], [i, j - 1, `h:${i}:${j}`]];
  while (todo.length) {
    const { i, j } = todo.shift();
    for (const [a, b, edge] of ways(i, j)) {
      if (edges.has(edge) || seen.has(`${a},${b}`) || (grid.canDig && !grid.canDig(a, b))) continue;
      seen.add(`${a},${b}`);
      squares.push({ i: a, j: b });
      if (squares.length > limit) return { enclosed: false, squares: [] };
      todo.push({ i: a, j: b });
    }
  }
  return { enclosed: true, squares };
}
