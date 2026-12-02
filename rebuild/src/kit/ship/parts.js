// Spaceship parts: a ship is a list of parts on a 7 x 7 grid, { id, col, row, color?, finish? } (col/row = the part's
// top-left square; row 0 is the nose). Body parts (cockpit and hulls) make the shape; the rest sits on top, at the
// back or on the sides. This is the data and grid geometry the model and the station need; placing rules, stats and
// prices come with the ship builder (R7). Ported in part from the old src/shipparts.js (which R7 finishes).

export const GRID = 7;
export const CORE_AT = { col: 3, row: 3 };

// place: body / top / back / side. kind: what it is. w, h: squares. look: how a body or wing piece is drawn.
export const PARTS = {
  core: { place: 'body', kind: 'core', w: 1, h: 1, icon: '🧑‍🚀' },
  hullL: { place: 'body', kind: 'hull', look: 'frame', w: 1, h: 1, icon: '🔲' },
  hull1: { place: 'body', kind: 'hull', look: 'hull', w: 1, h: 1, icon: '⬜' },
  hull2: { place: 'body', kind: 'hull', look: 'hull', w: 1, h: 2, icon: '▮' },
  hull4: { place: 'body', kind: 'hull', look: 'hull', w: 2, h: 2, icon: '⬛' },
  tank: { place: 'body', kind: 'hull', look: 'tank', w: 1, h: 2, icon: '🛢️', noTop: true },
  armor: { place: 'body', kind: 'hull', look: 'armor', w: 1, h: 1, icon: '🛡️' },
  wing: { place: 'side', kind: 'wing', look: 'swept', w: 1, h: 1, icon: '◢' },
  delta: { place: 'side', kind: 'wing', look: 'delta', w: 1, h: 1, icon: '🔺' },
  stubby: { place: 'side', kind: 'wing', look: 'stubby', w: 1, h: 1, icon: '▬' },
  solar: { place: 'side', kind: 'wing', look: 'solar', w: 1, h: 1, icon: '🟦' },
  thrust: { place: 'back', kind: 'booster', w: 1, h: 1, icon: '🔥' },
  ion: { place: 'back', kind: 'booster', w: 1, h: 1, icon: '💠' },
  bigboost: { place: 'back', kind: 'booster', w: 1, h: 2, icon: '🚀' },
  hook: { place: 'back', kind: 'hook', w: 1, h: 1, icon: '🪝' },
  blaster: { place: 'top', kind: 'gun', w: 1, h: 1, icon: '🔫' },
  twin: { place: 'top', kind: 'gun', w: 1, h: 1, icon: '⏸️' },
  spread: { place: 'top', kind: 'gun', w: 1, h: 1, icon: '🔱' },
  laser: { place: 'top', kind: 'gun', w: 1, h: 2, icon: '⚡' },
  cannon: { place: 'top', kind: 'gun', w: 2, h: 2, icon: '💣' },
  turret: { place: 'top', kind: 'gun', w: 1, h: 1, icon: '🎯' },
  gasTank: { place: 'top', kind: 'tank', w: 1, h: 1, icon: '⛽' },
  repair: { place: 'top', kind: 'repair', w: 1, h: 1, icon: '🔧' },
};

// A new ship starts like this.
export function starterShip() {
  return [{ id: 'core', col: 3, row: 3 }, { id: 'hull1', col: 3, row: 2 }, { id: 'blaster', col: 3, row: 2 },
    { id: 'wing', col: 2, row: 3 }, { id: 'wing', col: 4, row: 3 }, { id: 'thrust', col: 3, row: 4 }];
}

// A saved design is usable when it has a cockpit and every part is known; anything else gets the starter ship.
export const usable = parts => Array.isArray(parts) && parts.some(p => p.id === 'core') && parts.every(p => PARTS[p.id]);

export function cellsOf(p) {
  const P = PARTS[p.id], out = [];
  for (let r = 0; r < P.h; r++) for (let c = 0; c < P.w; c++) out.push([p.col + c, p.row + r]);
  return out;
}

export const key = (c, r) => `${c},${r}`;

// What is on each square: base = body / wing / booster / hook, top = what sits on it ("col,row" -> part index).
export function layers(parts) {
  const base = new Map(), top = new Map();
  parts.forEach((p, i) => {
    const m = PARTS[p.id].place === 'top' ? top : base;
    for (const [c, r] of cellsOf(p)) m.set(key(c, r), i);
  });
  return { base, top };
}

export function bounds(parts) {
  let c0 = GRID, r0 = GRID, c1 = 0, r1 = 0;
  for (const p of parts) for (const [c, r] of cellsOf(p)) {
    c0 = Math.min(c0, c); r0 = Math.min(r0, r); c1 = Math.max(c1, c + 1); r1 = Math.max(r1, r + 1);
  }
  return { c0, r0, c1, r1, cx: (c0 + c1) / 2, cy: (r0 + r1) / 2, w: c1 - c0, h: r1 - r0 };
}

// Which way a wing points: -1 = out to the left, 1 = out to the right.
export function wingSide(parts, p) {
  const j = layers(parts).base.get(key(p.col - 1, p.row));
  return j !== undefined && PARTS[parts[j].id].place === 'body' ? 1 : -1;
}

// Hull squares (the cockpit not counted): how much room the ship has for slots (S30; the rule is in core/rules.js).
export const hullSquares = parts => parts.filter(p => PARTS[p.id].kind === 'hull').reduce((n, p) => n + PARTS[p.id].w * PARTS[p.id].h, 0);
