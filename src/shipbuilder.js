// The Hangar (before Space Rocks) and the Ship Builder.
//
// Hangar: both players' ships, a "Build" button for each, and Play.
// Builder: drag a part from the right onto the grid (or tap a part, then tap
// a square). Green squares show where it can go: it has to touch the ship.
// Tap a part on the ship to take it off. Changes are saved straight away.
import { button, el } from './hud.js';
import * as parts from './shipparts.js';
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
export function hangarScreen(world, ui, { onBack, onPlay, onBuild, onPlayers, onSettings }) {
  const { W, H } = world;
  const root = new BABYLON.TransformNode('hangar', world.scene);

  const title = el('div', 'title');
  title.textContent = 'Hangar';
  title.style.top = `${H * 0.12}px`;
  title.style.fontSize = '70px';
  ui.append(title);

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

  button(ui, W / 2, H * 0.86, '▶ Play', onPlay, { width: 280, height: 96, fontSize: 48, color: '#2ecc71' });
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

export function builderScreen(world, ui, player, { onDone }) {
  const { W, H } = world;
  const { color, name } = PLAYERS[player];
  const scene = world.scene;
  const root = new BABYLON.TransformNode('builder', scene);
  let design = parts.load(player) || parts.starterShip();
  let selected = null;    // part id picked in the list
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
  Object.assign(title.style, { left: `${gx + gridW / 2}px`, top: `${gy - 50}px`, color, fontWeight: 'bold', fontSize: '40px' });
  ui.append(title);

  // Grid squares (3D tiles under the ship); they light up where a part can go.
  const tileMat = (c, a) => {
    const m = new BABYLON.StandardMaterial('tile', scene);
    m.diffuseColor = BABYLON.Color3.Black();
    m.emissiveColor = hex(c);
    m.alpha = a;
    m.disableLighting = true;
    return m;
  };
  const mats = { off: tileMat('#1e2350', 0.9), ok: tileMat('#1f8f4f', 0.8), bad: tileMat('#a83232', 0.8) };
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
  const nose = el('div', 'small');
  nose.textContent = '▲ front';
  Object.assign(nose.style, { left: `${gx + gridW / 2}px`, top: `${gy - 18}px`, transform: 'translate(-50%, -50%)' });
  ui.append(nose);

  // --- Stats ---
  const statBox = el('div', 'ship-stats');
  Object.assign(statBox.style, { left: `${gx + gridW / 2}px`, top: `${gy + gridW + 34}px` });
  ui.append(statBox);

  // --- Part list ---
  // (Upright there's less room: all the parts in one flow, no group titles.)
  const list = el('div', landscape ? 'part-list tap' : 'part-list compact tap');
  Object.assign(list.style, landscape
    ? { left: `${W - listW - 20}px`, top: '90px', width: `${listW}px`, bottom: '110px' }
    : { left: '20px', top: `${gy + gridW + 80}px`, width: `${listW}px`, bottom: '110px' });
  ui.append(list);
  const tilesById = {};
  for (const [group, ids] of parts.PALETTE) {
    const h = el('div', 'part-group');
    h.textContent = group;
    list.append(h);
    const row = el('div', 'part-row');
    for (const id of ids) {
      const P = parts.PARTS[id];
      const b = el('div', 'part-btn');
      b.innerHTML = `<div class="part-icon">${P.icon}</div><div class="part-name">${P.name}</div><div class="part-size">${P.w}×${P.h}</div>`;
      b.addEventListener('pointerdown', (e) => startDrag(e, id));
      row.append(b);
      tilesById[id] = b;
    }
    list.append(row);
  }

  // --- Buttons ---
  button(ui, W / 2 - 230, H - 52, '↺ Start over', () => { design = parts.starterShip(); changed(); },
    { width: 200, height: 64, fontSize: 26, color: '#3a4070' });
  button(ui, W / 2, H - 52, '✓ Done', () => onDone(), { width: 200, height: 72, fontSize: 34, color: '#2ecc71' });
  button(ui, W / 2 + 230, H - 52, 'Classic ship', () => { parts.save(player, null); onDone(); },
    { width: 200, height: 64, fontSize: 24, color: '#3a4070' });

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
    select(id);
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
    if (!cell) return;
    const occ = parts.occupancy(design);
    const i = occ.get(`${cell.c},${cell.r}`);
    if (i !== undefined) {
      // Tap a part on the ship: take it off (and anything only it was holding).
      if (design[i].id === 'core') return;
      const before = design.length;
      const p = design[i];
      design = parts.removePart(design, i);
      const P = parts.PARTS[p.id];
      world.burst(gx + (p.col + P.w / 2) * CB, gy + (p.row + P.h / 2) * CB,
        { count: 6 + 3 * (before - design.length), color, size: [6, 14], dist: [30, 90], ms: 400 });
      changed();
    } else if (selected) {
      place(selected, anchor(selected, cell));
    }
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
    if (drag.moved && cell) place(drag.id, anchor(drag.id, cell));
    drag.ghost.remove();
    drag = null;
    showSpots(null);
  };
  stage.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);

  function place(id, at) {
    if (!parts.canPlace(design, id, at.col, at.row)) {
      world.shake(120, 4);
      return;
    }
    design = [...design, { id, col: at.col, row: at.row }];
    const P = parts.PARTS[id];
    world.burst(gx + (at.col + P.w / 2) * CB, gy + (at.row + P.h / 2) * CB,
      { count: 8, color: '#ffffff', size: [4, 10], dist: [20, 60], ms: 300, h: 60 });
    changed();
  }

  function select(id) {
    selected = id;
    for (const [k, b] of Object.entries(tilesById)) b.classList.toggle('on', k === id);
    showSpots(null);
  }

  // Light the squares: green where the picked part could go; while dragging,
  // the squares it would cover (green = fits, red = doesn't).
  function showSpots(at) {
    for (const t of tiles) t.material = mats.off;
    if (!selected) return;
    if (at) {
      const ok = parts.canPlace(design, selected, at.col, at.row);
      for (const [c, r] of parts.cellsOf({ id: selected, ...at })) {
        if (c >= 0 && r >= 0 && c < parts.GRID && r < parts.GRID) tileAt(c, r).material = ok ? mats.ok : mats.bad;
      }
      return;
    }
    for (let r = 0; r < parts.GRID; r++) {
      for (let c = 0; c < parts.GRID; c++) {
        if (parts.canPlace(design, selected, c, r)) {
          for (const [cc, rr] of parts.cellsOf({ id: selected, col: c, row: r })) tileAt(cc, rr).material = mats.ok;
        }
      }
    }
  }

  function changed() {
    parts.save(player, design);
    if (model) model.dispose(false, false);
    model = parts.buildModel(scene, design, color, CB);
    model.parent = root;
    const b = parts.bounds(design);
    model.position.copyFrom(world.at(gx + b.cx * CB, gy + b.cy * CB, 10));
    const s = parts.stats(design);
    statBox.innerHTML = `<span>Speed ${'⭐'.repeat(s.speedStars)}</span><span>Armor ❤️ ${s.maxHealth}</span><span>Guns 🔫 ${s.guns}</span>`;
    showSpots(null);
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
    stage.removeEventListener('pointerdown', down);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    if (drag) drag.ghost.remove();
    for (const m of Object.values(mats)) m.dispose();
    root.dispose(false, false);
  };
}
