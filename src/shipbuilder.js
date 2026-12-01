// The Hangar (inside your space station, out in Space Rocks) and the Ship Builder.
//
// Hangar: the players' ships, a "Build" button for each, and Fly out.
// Builder: see below.
import { button, el } from './hud.js';
import * as parts from './shipparts.js';
import * as stars from './stars.js';
import { hex, paint } from './world.js';

export const PLAYERS = {
  blue: { name: 'Blue', color: '#2ec4ff' },
  orange: { name: 'Orange', color: '#ff7a45' },
};

// ---------- Hangar ----------

// How many players (1 or 2). Starts at 1; remembered on this device.
export function playerCount() {
  try { return localStorage.getItem('donovan-players') === '2' ? 2 : 1; } catch { return 1; }
}
function setPlayerCount(n) {
  try { localStorage.setItem('donovan-players', String(n)); } catch { /* fine */ }
}

// onPlayers() is called after a player is added or taken away (redraw the hangar).
// onJeep(): the 🚙 My Jeep garage (jeepshop.js).
export function hangarScreen(world, ui, { onBack, onPlay, onBuild, onPlayers, onSettings, onJeep }) {
  const { W, H } = world;
  const root = new BABYLON.TransformNode('hangar', world.scene);

  const title = el('div', 'title');
  title.textContent = '🛠️ My Space Station';
  title.style.top = `${H * 0.12}px`;
  title.style.fontSize = '70px';
  ui.append(title);
  const starBox = el('div', 'star-count');
  starBox.textContent = `⭐ ${stars.count()}`;
  Object.assign(starBox.style, { left: `${W / 2}px`, top: `${H * 0.12 + 70}px`, transform: 'translate(-50%, -50%)' });
  ui.append(starBox);

  const spin = [];
  const two = playerCount() === 2;
  const side = Math.min(260, W * 0.24);
  (two ? ['blue', 'orange'] : ['blue']).forEach((key, i) => {
    const P = PLAYERS[key];
    const x = two ? W / 2 + (i ? 1 : -1) * side : W / 2;
    const y = H * 0.45;
    const model = previewModel(world, key, 150);
    model.parent = root;
    model.position.copyFrom(world.at(x, y, 40));
    spin.push(model);

    const name = el('div', 'label');
    name.textContent = P.name;
    Object.assign(name.style, { left: `${x}px`, top: `${y - 130}px`, color: P.color, fontWeight: 'bold' });
    ui.append(name);
    button(ui, x, y + 140, '🔧 Build', () => onBuild(key), { width: 200, height: 70, fontSize: 30, color: '#3a4070' });
  });

  if (two) {
    // A little ✕ to go back to one player.
    button(ui, W / 2 + side + 130, H * 0.45 - 130, '✕', () => { setPlayerCount(1); onPlayers(); },
      { width: 60, height: 60, fontSize: 30, color: '#6a3a3a' });
  } else {
    // A big + to bring in player 2.
    button(ui, W / 2 + side, H * 0.45, '+', () => { setPlayerCount(2); onPlayers(); },
      { width: 110, height: 110, fontSize: 70, color: PLAYERS.orange.color });
    const tag = el('div', 'label');
    tag.textContent = 'Player 2';
    Object.assign(tag.style, { left: `${W / 2 + side}px`, top: `${H * 0.45 + 90}px`, color: PLAYERS.orange.color, fontWeight: 'bold' });
    ui.append(tag);
  }

  button(ui, W / 2, H * 0.86, '🚀 Fly out', onPlay, { width: 300, height: 96, fontSize: 48, color: '#2ecc71' });
  if (onJeep) button(ui, W / 2 - 330, H * 0.86, '🚙 My Jeep', onJeep, { width: 250, height: 80, fontSize: 32, color: '#3f8f3a' });
  button(ui, 90, 50, '◀ Back', onBack, { width: 140, height: 60, fontSize: 26 });
  button(ui, W - 110, 50, '⚙️ Settings', onSettings, { width: 190, height: 60, fontSize: 24, color: '#3a4070' });

  // Ships turn slowly on show (tilted a bit so you can see they're 3D).
  const stop = world.onFrame((now) => {
    for (const m of spin) {
      m.rotation.x = -0.35;
      m.rotation.y = Math.sin(now / 1400) * 0.5;
    }
  });
  return () => {
    stop();
    for (const m of spin) m.dispose(false, !!m.classic);
    root.dispose(false, false);
  };
}

// The player's ship as a model `size` pixels across: their built ship, or the classic one.
export function previewModel(world, player, size) {
  const design = parts.load(player);
  const color = PLAYERS[player].color;
  if (!design) {
    const m = world.spawn('ship', size);
    m.rotation.y = Math.PI;
    paint(m, (c) => (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 0.3 ? hex(color) : c));
    const holder = new BABYLON.TransformNode('preview', world.scene);
    m.parent = holder;
    holder.classic = true; // its paint is its own (safe to throw away with it)
    return holder;
  }
  const b = parts.bounds(design);
  return parts.buildModel(world.scene, design, color, size / Math.max(b.w, b.h, 3));
}

// ---------- Builder ----------
//
// Build your ship's body first (the cockpit and hull pieces), then put parts
// on it: guns on top, boosters and the hook on the back, wings on the sides.
// Pick a part (or drag it): green squares = it fits there, red = it can't go.
// Tap a part on the ship to pick it: the left panel tells you about it (and
// can take it off), the right panel paints it.
// New parts cost stars ⭐ (earned in every game). Changes are saved straight away.

const STAT_ROWS = [
  ['Speed', '⭐', 'speedStars'],
  ['Gas', '⛽', 'gasStars'],
  ['Armor', '❤️', 'armorStars'],
];

export function builderScreen(world, ui, player, { onDone }) {
  const { W, H } = world;
  const { color, name } = PLAYERS[player];
  const scene = world.scene;
  const root = new BABYLON.TransformNode('builder', scene);
  let design = parts.load(player) || parts.starterShip();
  let picked = null;      // part id picked in the list (to place)
  let chosen = null;      // index of a part on the ship that's been tapped
  let model = null;

  // --- Layout: grid on the left (or top, upright), part list on the right (or bottom) ---
  const landscape = W > H;
  const listW = landscape ? Math.min(420, W * 0.36) : W - 40;
  const CB = Math.floor(landscape
    ? Math.min((H - 190) / parts.GRID, (W - listW - 80) / parts.GRID)
    : Math.min((W - 80) / parts.GRID, (H * 0.45) / parts.GRID));
  const gridW = CB * parts.GRID;
  const gx = landscape ? Math.round((W - listW - gridW) / 2) : Math.round((W - gridW) / 2);
  const gy = landscape ? Math.round((H - gridW) / 2 + 30) : 150;

  const title = el('div', 'label');
  title.textContent = `${name}'s ship`;
  Object.assign(title.style, { left: `${gx + gridW / 2}px`, top: `${gy - 62}px`, color, fontWeight: 'bold', fontSize: '40px' });
  ui.append(title);
  const nose = el('div', 'small');
  nose.textContent = '▲ front';
  Object.assign(nose.style, { left: `${gx + gridW / 2}px`, top: `${gy - 22}px`, transform: 'translate(-50%, -50%)' });
  ui.append(nose);
  // Your stars (top right).
  const starBox = el('div', 'star-count');
  Object.assign(starBox.style, { right: '24px', top: '24px' });
  ui.append(starBox);
  const drawStars = () => { starBox.textContent = `⭐ ${stars.count()}`; };
  drawStars();

  // Grid squares (3D tiles under the ship): green = fits, red = doesn't.
  const tileMat = (c, a) => {
    const m = new BABYLON.StandardMaterial('tile', scene);
    m.diffuseColor = BABYLON.Color3.Black();
    m.emissiveColor = hex(c);
    m.alpha = a;
    m.disableLighting = true;
    return m;
  };
  const mats = {
    off: tileMat('#1e2350', 0.9), ok: tileMat('#1f8f4f', 0.85), bad: tileMat('#a83232', 0.85),
    no: tileMat('#4a1f2a', 0.85), sel: tileMat('#b8962e', 0.9),
  };
  const glowLayer = scene.getGlowLayerByName('glow'); // (the squares shouldn't glow)
  const tiles = [];
  for (let r = 0; r < parts.GRID; r++) {
    for (let c = 0; c < parts.GRID; c++) {
      const t = BABYLON.MeshBuilder.CreateBox('tile', { width: CB - 4, height: 2, depth: CB - 4 }, scene);
      t.position.copyFrom(world.at(gx + (c + 0.5) * CB, gy + (r + 0.5) * CB, -20));
      t.material = mats.off;
      t.parent = root;
      if (glowLayer) glowLayer.addExcludedMesh(t);
      tiles.push(t);
    }
  }
  const tileAt = (c, r) => tiles[r * parts.GRID + c];

  // --- Stats ---
  const statBox = el('div', 'ship-stats');
  Object.assign(statBox.style, { left: `${gx + gridW / 2}px`, top: `${gy + gridW + 34}px` });
  ui.append(statBox);

  // --- Side panels: details (left), paint (right). They slide in over the
  // edges of the grid when something is picked. ---
  const PANE = 230;
  const leftX = gx - PANE - 12 >= 8 ? gx - PANE - 12 : 8;
  const rightRoom = (landscape ? W - listW - 20 : W) - (gx + gridW);
  const rightX = rightRoom >= PANE + 16 ? gx + gridW + 12 : (landscape ? W - listW - 20 : W) - PANE - 8;
  const details = el('div', 'side-pane details-pane tap');
  Object.assign(details.style, { left: `${leftX}px`, top: `${gy}px`, width: `${PANE}px` });
  const paintPane = el('div', 'side-pane paint-pane tap right');
  Object.assign(paintPane.style, { left: `${rightX}px`, top: `${gy}px`, width: `${PANE}px` });
  for (const pane of [details, paintPane]) pane.addEventListener('pointerdown', (e) => e.stopPropagation());
  ui.append(details, paintPane);

  // --- Part list ---
  // (Upright there's less room: all the parts in one flow, no group titles.)
  const list = el('div', landscape ? 'part-list tap' : 'part-list compact tap');
  Object.assign(list.style, landscape
    ? { left: `${W - listW - 20}px`, top: '90px', width: `${listW}px`, bottom: '110px' }
    : { left: '20px', top: `${gy + gridW + 80}px`, width: `${listW}px`, bottom: '110px' });
  ui.append(list);
  const btnById = {};
  function drawList() {
    list.innerHTML = '';
    // Blueprints: ready-made ships to start from.
    const bpHead = el('div', 'part-group');
    bpHead.textContent = 'Start from';
    list.append(bpHead);
    const bpRow = el('div', 'part-row');
    for (const [k, bp] of Object.entries(parts.BLUEPRINTS)) {
      const b = el('div', 'part-btn blueprint');
      b.innerHTML = `<div class="part-icon">${bp.icon}</div><div class="part-name">${bp.name}</div><div class="part-size">ship</div>`;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        design = bp.parts.map((p) => ({ ...p }));
        pick(null);
        changed();
        world.burst(gx + gridW / 2, gy + gridW / 2, { count: 16, color, size: [6, 14], dist: [60, 160], ms: 500, h: 60 });
      });
      bpRow.append(b);
      void k;
    }
    list.append(bpRow);
    for (const [group, ids] of parts.PALETTE) {
      const h = el('div', 'part-group');
      h.textContent = group;
      list.append(h);
      const row = el('div', 'part-row');
      for (const id of ids) {
        const P = parts.PARTS[id];
        const locked = !parts.isOwned(id);
        const b = el('div', locked ? 'part-btn locked' : 'part-btn');
        b.innerHTML = `<div class="part-icon">${P.icon}</div><div class="part-name">${P.name}</div>`
          + (locked ? `<div class="part-price">🔒 ${P.price}⭐</div>` : `<div class="part-size">${P.w}×${P.h}</div>`);
        b.addEventListener('pointerdown', (e) => startDrag(e, id));
        row.append(b);
        btnById[id] = b;
      }
      list.append(row);
    }
    for (const [k, b] of Object.entries(btnById)) b.classList.toggle('on', k === picked);
  }
  drawList();

  // --- Buttons ---
  button(ui, W / 2 - 230, H - 52, '↺ Start over', () => { design = parts.starterShip(); pick(null); changed(); },
    { width: 200, height: 64, fontSize: 26, color: '#3a4070' });
  const doneBtn = button(ui, W / 2, H - 52, '✓ Done', () => {
    if (!parts.canFly(design)) {
      flashHint('Add a booster! 🔥');
      return;
    }
    onDone();
  }, { width: 200, height: 72, fontSize: 34, color: '#2ecc71' });
  button(ui, W / 2 + 230, H - 52, 'Classic ship', () => { parts.save(player, null); onDone(); },
    { width: 200, height: 64, fontSize: 24, color: '#3a4070' });
  const hint = el('div', 'builder-hint');
  Object.assign(hint.style, { left: `${W / 2}px`, top: `${H - 112}px` });
  ui.append(hint);
  let hintTimer = 0;
  function flashHint(text) {
    hint.textContent = text;
    hint.classList.add('show');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint.classList.remove('show'), 1800);
  }

  // --- Touch ---
  const stage = document.getElementById('stage');
  const toBoard = (e) => {
    const r = stage.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  };
  const cellAt = (p) => {
    const c = Math.floor((p.x - gx) / CB);
    const r = Math.floor((p.y - gy) / CB);
    return c >= 0 && r >= 0 && c < parts.GRID && r < parts.GRID ? { c, r } : null;
  };
  // With your finger on square (c, r), where does a part's top-left go? (Finger = its middle.)
  const anchor = (id, cell) => {
    const P = parts.PARTS[id];
    return { col: cell.c - Math.floor((P.w - 1) / 2), row: cell.r - Math.floor((P.h - 1) / 2) };
  };

  let drag = null; // { id, ghost, moved, pointerId }
  function startDrag(e, id) {
    e.stopPropagation();
    pick(id);
    if (!parts.isOwned(id)) return; // locked: just show what it is (and the Buy button)
    const ghost = el('div', 'part-ghost');
    ghost.textContent = parts.PARTS[id].icon;
    ui.append(ghost);
    drag = { id, ghost, moved: false, pointerId: e.pointerId, start: toBoard(e) };
    moveGhost(drag.start);
  }
  function moveGhost(p) {
    drag.ghost.style.left = `${p.x}px`;
    drag.ghost.style.top = `${p.y}px`;
    const cell = cellAt(p);
    showSpots(cell && anchor(drag.id, cell));
  }

  const down = (e) => {
    const cell = cellAt(toBoard(e));
    if (!cell) {
      pick(null); // tapped empty space: put everything down, close the panels
      return;
    }
    const i = parts.partAt(design, cell.c, cell.r);
    // With a part picked, tap an empty square to put it there (or a hull, for things on top).
    if (picked && parts.isOwned(picked)) {
      const at = anchor(picked, cell);
      if (parts.canPlace(design, picked, at.col, at.row)) {
        place(picked, at);
        return;
      }
      if (i === undefined) {
        nope(picked, at);
        return;
      }
    }
    // Tap a part on the ship: pick it (tap it again to put it down).
    if (i !== undefined) choose(chosen === i ? null : i);
    else choose(null);
  };
  const move = (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const p = toBoard(e);
    if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 12) drag.moved = true;
    moveGhost(p);
  };
  const up = (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const p = toBoard(e);
    const cell = cellAt(p);
    if (drag.moved && cell) {
      const at = anchor(drag.id, cell);
      if (parts.canPlace(design, drag.id, at.col, at.row)) place(drag.id, at);
      else nope(drag.id, at);
    }
    drag.ghost.remove();
    drag = null;
    showSpots(null);
  };
  stage.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);

  function place(id, at) {
    design = [...design, { id, col: at.col, row: at.row }];
    const P = parts.PARTS[id];
    world.burst(gx + (at.col + P.w / 2) * CB, gy + (at.row + P.h / 2) * CB,
      { count: 8, color: '#ffffff', size: [4, 10], dist: [20, 60], ms: 300, h: 60 });
    changed();
  }

  // It can't go there: flash the squares red, and say why.
  function nope(id, at) {
    const P = parts.PARTS[id];
    for (const [c, r] of parts.cellsOf({ id, ...at })) {
      if (c >= 0 && r >= 0 && c < parts.GRID && r < parts.GRID) tileAt(c, r).material = mats.bad;
    }
    world.shake(120, 4);
    flashHint(`${P.icon} ${parts.WHERE[P.place]}${P.front ? ', with space in front' : ''}${P.place === 'back' ? ', with space behind' : ''}`);
    setTimeout(() => showSpots(null), 350);
  }

  // Pick a part in the list (null = none).
  function pick(id) {
    picked = id;
    chosen = null;
    for (const [k, b] of Object.entries(btnById)) b.classList.toggle('on', k === id);
    showSpots(null);
    drawPanels();
  }

  // Pick a part that's on the ship (its index, or null).
  function choose(i) {
    chosen = i;
    if (i !== null) {
      picked = null;
      for (const b of Object.values(btnById)) b.classList.remove('on');
    }
    showSpots(null);
    drawPanels();
  }

  // Light the squares. Picked part: green where it fits (and, while dragging,
  // the squares it would cover: green = fits, red = doesn't). Chosen part: gold.
  function showSpots(at) {
    for (const t of tiles) t.material = mats.off;
    if (chosen !== null && design[chosen]) {
      for (const [c, r] of parts.cellsOf(design[chosen])) tileAt(c, r).material = mats.sel;
      return;
    }
    if (!picked || !parts.isOwned(picked)) return;
    if (at) {
      const ok = parts.canPlace(design, picked, at.col, at.row);
      for (const [c, r] of parts.cellsOf({ id: picked, ...at })) {
        if (c >= 0 && r >= 0 && c < parts.GRID && r < parts.GRID) tileAt(c, r).material = ok ? mats.ok : mats.bad;
      }
      return;
    }
    for (let r = 0; r < parts.GRID; r++) {
      for (let c = 0; c < parts.GRID; c++) {
        if (parts.canPlace(design, picked, c, r)) {
          for (const [cc, rr] of parts.cellsOf({ id: picked, col: c, row: r })) tileAt(cc, rr).material = mats.ok;
        }
      }
    }
  }

  // --- The panels ---
  function drawPanels() {
    const id = chosen !== null ? design[chosen]?.id : picked;
    if (!id) {
      details.classList.remove('show');
      paintPane.classList.remove('show');
      return;
    }
    const P = parts.PARTS[id];
    // Left: what it is, what it does, where it goes.
    details.innerHTML = '';
    const head = el('div', 'pane-head');
    head.innerHTML = `<div class="pane-icon">${P.icon}</div><div class="pane-name">${P.name}</div>`;
    const say = el('div', 'pane-say');
    say.textContent = P.say || '';
    details.append(head, say);
    if (P.bad) {
      const bad = el('div', 'pane-bad');
      bad.textContent = `⚠️ ${P.bad}`;
      details.append(bad);
    }
    const effects = el('div', 'pane-effects');
    const row = (label, v) => `<div><span>${label}</span><span>${v}</span></div>`;
    let fx = '';
    if (P.thrust) fx += row('Speed', '▲'.repeat(Math.round(P.thrust * 1.5)));
    if (P.gas) fx += row('Gas', '▲'.repeat(Math.max(1, Math.round(P.gas * 3))));
    if (P.armor) fx += row('Armor', '▲'.repeat(P.armor));
    if (P.agility) fx += row('Turning', '▲'.repeat(Math.max(1, Math.round(P.agility * 60))));
    if (P.cool) fx += row('Cooling ⚡', '▲▲');
    if (P.weight >= 1) fx += row('Weight', '▼'.repeat(Math.min(3, Math.round(P.weight))));
    if (P.wingGun) fx += row('Gun spot', P.wingGun === 'small' ? 'small guns' : 'any small gun');
    effects.innerHTML = fx;
    details.append(effects);
    const where = el('div', 'pane-where');
    where.textContent = `📍 ${parts.WHERE[P.place]}${P.front ? ' (space in front)' : ''}${P.place === 'back' ? ' (space behind)' : ''}`;
    details.append(where);
    if (chosen !== null && id !== 'core') {
      const rm = el('div', 'btn tap pane-btn');
      rm.textContent = '🗑 Remove';
      rm.style.background = '#a83232';
      rm.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const p = design[chosen];
        const before = design.length;
        design = parts.removePart(design, chosen);
        world.burst(gx + (p.col + P.w / 2) * CB, gy + (p.row + P.h / 2) * CB,
          { count: 6 + 3 * (before - design.length), color, size: [6, 14], dist: [30, 90], ms: 400 });
        chosen = null;
        changed();
      });
      details.append(rm);
    }
    if (chosen === null && !parts.isOwned(id)) {
      const have = stars.count();
      const buy = el('div', 'btn tap pane-btn');
      if (have >= P.price) {
        buy.textContent = `Buy for ${P.price} ⭐`;
        buy.style.background = '#2ecc71';
        buy.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          if (!stars.spend(P.price)) return;
          parts.own(id);
          drawStars();
          drawList();
          pick(id);
          world.burst(leftX + PANE / 2, gy + 120, { count: 16, color: '#ffd84d', size: [6, 12], dist: [40, 110], ms: 500, h: 80 });
        });
      } else {
        buy.textContent = `Need ${P.price - have} more ⭐`;
        buy.style.background = '#555a7a';
        const tip = el('div', 'pane-say');
        tip.textContent = 'Earn stars by playing any game - even more with two players!';
        details.append(tip);
      }
      details.append(buy);
    }
    details.classList.add('show');

    // Right: paint (only for a part on the ship that can be painted).
    if (chosen === null || !parts.paintable(id)) {
      paintPane.classList.remove('show');
      return;
    }
    drawPaint();
    paintPane.classList.add('show');
  }

  let mirror = true; // paint both sides
  function drawPaint() {
    const p = design[chosen];
    paintPane.innerHTML = '';
    const head = el('div', 'pane-head');
    head.innerHTML = `<div class="pane-icon">🎨</div><div class="pane-name">${parts.PARTS[p.id].kind === 'booster' ? 'Flame color' : 'Paint'}</div>`;
    paintPane.append(head);
    const dots = el('div', 'paint-dots');
    for (const c of parts.COLORS) {
      const d = el('div', 'paint-dot');
      d.style.background = c;
      if (p.color === c) d.classList.add('on');
      d.addEventListener('pointerdown', (e) => { e.stopPropagation(); paintIt({ color: c }); });
      dots.append(d);
    }
    paintPane.append(dots);
    if (parts.PARTS[p.id].kind !== 'booster') {
      const fin = el('div', 'paint-finish');
      for (const [k, label] of Object.entries(parts.FINISHES)) {
        const b = el('div', 'paint-opt');
        b.textContent = label;
        if ((p.finish || 'matte') === k) b.classList.add('on');
        b.addEventListener('pointerdown', (e) => { e.stopPropagation(); paintIt({ finish: k, color: p.color || color }); });
        fin.append(b);
      }
      paintPane.append(fin);
    }
    const both = el('div', `paint-opt wide${mirror ? ' on' : ''}`);
    both.textContent = '🪞 Both sides';
    both.addEventListener('pointerdown', (e) => { e.stopPropagation(); mirror = !mirror; drawPaint(); });
    const all = el('div', 'paint-opt wide');
    all.textContent = '🖌 Paint all like it';
    all.addEventListener('pointerdown', (e) => { e.stopPropagation(); paintIt({}, true); });
    const reset = el('div', 'paint-opt wide');
    reset.textContent = '↺ Normal';
    reset.addEventListener('pointerdown', (e) => { e.stopPropagation(); paintIt({ color: undefined, finish: undefined }); });
    paintPane.append(both, all, reset);
  }

  // Paint the chosen part (and its twin on the other side, or all of its kind).
  function paintIt(change, everyOne = false) {
    const p = design[chosen];
    const look = { color: p.color, finish: p.finish, ...change };
    const kind = parts.PARTS[p.id].kind;
    const targets = new Set([chosen]);
    if (everyOne) design.forEach((q, i) => { if (parts.PARTS[q.id].kind === kind) targets.add(i); });
    else if (mirror) { const j = parts.mirrorOf(design, chosen); if (j !== null) targets.add(j); }
    design = design.map((q, i) => (targets.has(i) ? { ...q, color: look.color, finish: look.finish } : q));
    changed(true);
    drawPaint();
  }

  function changed(keepChoice = false) {
    parts.save(player, design);
    if (!keepChoice) chosen = null;
    if (model) model.dispose(false, false);
    model = parts.buildModel(scene, design, color, CB);
    model.parent = root;
    const b = parts.bounds(design);
    model.position.copyFrom(world.at(gx + b.cx * CB, gy + b.cy * CB, 10));
    const s = parts.stats(design);
    statBox.innerHTML = STAT_ROWS.map(([label, icon, k]) => `<span>${label} ${icon.repeat(s[k])}</span>`).join('')
      + `<span>Guns 🔫 ${s.guns}</span>`;
    doneBtn.classList.toggle('dim', !parts.canFly(design));
    showSpots(null);
    drawPanels();
  }
  changed();

  // Boosters flicker while you build (so you can see they're engines).
  const stop = world.onFrame((now) => {
    if (!model) return;
    for (const p of model.parts) {
      if (p.node.flame) p.node.flame.scaling.y = 0.8 + 0.25 * Math.sin(now / 60 + p.col * 2);
    }
  });

  return () => {
    stop();
    clearTimeout(hintTimer);
    stage.removeEventListener('pointerdown', down);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    if (drag) drag.ghost.remove();
    for (const m of Object.values(mats)) m.dispose();
    root.dispose(false, false);
  };
}
