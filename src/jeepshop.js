// My Jeep 🚙: the jeep garage in your space station.
//
// Buy parts for your Zombie Jeep jeep with stars ⭐ (the same pile the ship
// builder uses), then choose which ones to put on. The jeep only has room
// for SLOTS parts at a time, so you pick: take one off to put another on.
// Bought parts stay yours. Saved on this device.
import { button, el } from './hud.js';
import * as stars from './stars.js';

export const SLOTS = 2; // parts on the jeep at once

export const PARTS = {
  armor: { icon: '🛡️', name: 'Armor', note: '3 extra hits', price: 150 },
  big: { icon: '🔧', name: 'Big Jeep', note: 'Tows 2 trailers', price: 200 },
  turbo: { icon: '⚡', name: 'Turbo', note: 'Drives faster', price: 120 },
  magnet: { icon: '🧲', name: 'Magnet', note: 'Pulls potions to you', price: 120 },
};

const KEY = 'donovan-jeep';

// { owned: ['armor', ...], on: ['armor', ...] }
export function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY)) || {};
    const owned = (d.owned || []).filter((k) => PARTS[k]);
    const on = (d.on || []).filter((k) => owned.includes(k)).slice(0, SLOTS);
    return { owned, on };
  } catch {
    return { owned: [], on: [] };
  }
}

function save(d) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* not remembered */ }
}

// The parts on the jeep right now (Zombie Jeep fits these).
export function attached() {
  return load().on;
}

// The garage screen: a card for each part. Tap a card to buy it, put it on,
// or take it off.
export function jeepScreen(world, ui, { onDone }) {
  const { W, H } = world;
  const title = el('div', 'title');
  title.textContent = '🚙 My Jeep';
  title.style.top = `${H * 0.12}px`;
  title.style.fontSize = '70px';
  ui.append(title);
  const starBox = el('div', 'star-count');
  Object.assign(starBox.style, { left: `${W / 2}px`, top: `${H * 0.12 + 70}px`, transform: 'translate(-50%, -50%)' });
  ui.append(starBox);
  const slotsEl = el('div', 'jeep-slots');
  Object.assign(slotsEl.style, { left: `${W / 2}px`, top: `${H * 0.29}px` });
  ui.append(slotsEl);
  const note = el('div', 'jeep-note');
  Object.assign(note.style, { left: `${W / 2}px`, top: `${H * 0.8}px` });
  ui.append(note);
  let noteTimer;
  const say = (text) => {
    note.textContent = text;
    note.classList.remove('show');
    void note.offsetWidth;
    note.classList.add('show');
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => note.classList.remove('show'), 2200);
  };

  const keys = Object.keys(PARTS);
  const step = Math.min(250, (W - 60) / keys.length);
  const cards = keys.map((k, i) => {
    const P = PARTS[k];
    const card = el('div', 'jeep-card tap');
    Object.assign(card.style, { left: `${W / 2 + (i - (keys.length - 1) / 2) * step}px`, top: `${H * 0.53}px`, width: `${step - 22}px` });
    card.innerHTML = `<div class="jeep-icon">${P.icon}</div><div class="jeep-name">${P.name}</div><div class="jeep-what">${P.note}</div><div class="jeep-state"></div>`;
    card.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      press(k);
    });
    ui.append(card);
    return { k, card };
  });

  const draw = () => {
    const d = load();
    starBox.textContent = `⭐ ${stars.count()}`;
    slotsEl.textContent = `On the jeep: ${'🟩'.repeat(d.on.length)}${'⬜'.repeat(SLOTS - d.on.length)}  (${d.on.length} of ${SLOTS})`;
    for (const { k, card } of cards) {
      const owned = d.owned.includes(k);
      const on = d.on.includes(k);
      card.classList.toggle('on', on);
      card.classList.toggle('owned', owned);
      card.querySelector('.jeep-state').textContent = on ? '✓ On' : owned ? 'Put on' : `⭐ ${PARTS[k].price}`;
    }
  };

  const press = (k) => {
    const d = load();
    if (!d.owned.includes(k)) {
      if (!stars.spend(PARTS[k].price)) {
        say(`Need ⭐ ${PARTS[k].price} - get stars by playing!`);
        return;
      }
      d.owned.push(k);
      say(`${PARTS[k].icon} ${PARTS[k].name} is yours!`);
      if (d.on.length < SLOTS) d.on.push(k);
    } else if (d.on.includes(k)) {
      d.on = d.on.filter((x) => x !== k);
      say(`${PARTS[k].icon} Taken off`);
    } else if (d.on.length >= SLOTS) {
      say(`Only ${SLOTS} parts fit - take one off first`);
      return;
    } else {
      d.on.push(k);
      say(`${PARTS[k].icon} ${PARTS[k].name} is on!`);
    }
    save(d);
    draw();
  };

  draw();
  button(ui, W / 2, H * 0.9, '◀ Station', onDone, { width: 260, height: 80, fontSize: 36 });
  return () => clearTimeout(noteTimer);
}
