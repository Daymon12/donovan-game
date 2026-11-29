// Each player's strip of buttons and info, drawn with plain HTML on top of
// the 3D view:
//
//   ┌──────┬─────────────────────────┬────────┐
//   │  ⚡  │                         │   2    │  ← score
//   │  ❄  │     (ship moves here)    │ ▮▮▮▮▮▮ │  ← health (10 blocks)
//   │  🔥  │                         │ ▲ ▲ △  │  ← ships left
//   └──────┴─────────────────────────┴────────┘
//    power                               info
//
// The top player's strip is the same thing turned around (rotated 180°),
// so everything faces them.
import { POWERS } from './bullets.js';
import { MAX_LIVES } from './ship.js';

export const SIDE_COLUMN = 110;   // width of the button / info columns at each side

export function makePanel(ui, ship, { top, y, height, width }) {
  const panel = el('div', 'panel');
  Object.assign(panel.style, {
    left: '0px', top: `${y}px`, width: `${width}px`, height: `${height}px`,
    transform: top ? 'rotate(180deg)' : '',
  });

  // --- Power buttons ---
  const powers = el('div', 'powers');
  powers.style.width = `${SIDE_COLUMN}px`;
  const gap = Math.min(84, (height - 16) / 3);
  const buttons = {};
  for (const key of Object.keys(POWERS)) {
    const b = el('div', 'power tap');
    b.textContent = POWERS[key].icon;
    b.style.height = `${gap - 10}px`;
    b.style.setProperty('--on', POWERS[key].color);
    // Dark shade that shrinks away as the power's cool-down runs out.
    b.cool = b.appendChild(el('div', 'cool'));
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      ship.setPower(key);
      draw();
      b.classList.add('pressed');
      setTimeout(() => b.classList.remove('pressed'), 90);
    });
    buttons[key] = b;
    powers.append(b);
  }

  // --- Score, health, lives ---
  const info = el('div', 'info');
  info.style.width = `${SIDE_COLUMN}px`;
  info.style.color = ship.color;
  const score = el('div', 'score');
  score.textContent = '0';
  const health = el('div', 'health');
  const blocks = [];
  // (A built ship with lots of hull has more health than the classic 10.)
  for (let i = 0; i < ship.maxHealth; i++) blocks.push(health.appendChild(el('span')));
  const lives = el('div', 'lives');
  const icons = [];
  for (let i = 0; i < MAX_LIVES; i++) icons.push(lives.appendChild(el('span')));
  // Fuel gauge (open space only: it takes the place of health and lives).
  const fuel = el('div', 'fuel');
  const fuelFill = fuel.appendChild(el('div', 'fuel-fill'));
  fuel.style.display = 'none';
  info.append(score, health, lives, fuel);

  panel.append(powers, info);
  ui.append(panel);

  function draw() {
    for (const key of Object.keys(buttons)) buttons[key].classList.toggle('on', ship.power === key);
    const left = ship.health / ship.maxHealth;
    const color = left > 0.6 ? '#2ecc71' : left > 0.3 ? '#ffd84d' : '#ff4d4d';
    blocks.forEach((b, i) => {
      b.style.background = i < ship.health ? color : 'transparent';
    });
    icons.forEach((s, i) => s.classList.toggle('used', i >= ship.lives));
  }
  draw();
  ship.onChange = draw;

  return {
    // Every frame: shade each power button by how much cool-down is left.
    update(now) {
      for (const key of Object.keys(buttons)) {
        const left = ship.cooldownLeft(key, now);
        buttons[key].cool.style.height = `${Math.round(left * 100)}%`;
      }
    },
    // Open space: a 4th button switches the guns off (it saves gas).
    // onToggle(off) is called with true when the guns go off.
    addGunSwitch(onToggle) {
      const small = (height - 16) / 4;
      for (const b of Object.values(buttons)) b.style.height = `${small - 10}px`;
      const b = el('div', 'power gun-switch tap');
      b.style.height = `${small - 10}px`;
      b.textContent = '🔫';
      let off = false;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        off = !off;
        b.textContent = off ? '🚫' : '🔫';
        b.classList.toggle('off', off);
        powers.classList.toggle('guns-off', off);
        onToggle(off);
      });
      powers.append(b);
    },
    // 0..1 of a tank. Pulses when it's getting low.
    setFuel(f) {
      health.style.display = 'none';
      lives.style.display = 'none';
      fuel.style.display = '';
      fuelFill.style.height = `${Math.round(f * 100)}%`;
      fuel.classList.toggle('low', f < 0.3);
    },
    setScore(n) {
      score.textContent = String(n);
      score.classList.remove('bump');
      void score.offsetWidth; // restart the little "bump" animation
      score.classList.add('bump');
    },
  };
}

// Make an HTML element with a class name.
export function el(tag, className = '') {
  const e = document.createElement(tag);
  if (className) e.className = className;
  return e;
}

// A big rounded button at (x, y) (its centre), in board pixels.
export function button(parent, x, y, label, onPress, { width = 220, height = 80, fontSize = 34, color = '#5b6ee1' } = {}) {
  const b = el('div', 'btn tap');
  b.textContent = label;
  Object.assign(b.style, {
    left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`,
    fontSize: `${fontSize}px`, background: color,
  });
  b.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    onPress();
  });
  parent.append(b);
  return b;
}
