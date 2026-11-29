// Each player's strip of buttons and info, drawn with plain HTML on top of
// the 3D view:
//
//   ┌───────────┬────────────────────┬────────┐
//   │     ⚡    │                    │   2    │  ← score
//   │ (⚡)  ❄   │  (ship moves here) │ ▮▮▮▮▮▮ │  ← health (10 blocks)
//   │ Zap   🔥  │                    │ ▲ ▲ △  │  ← ships left
//   └───────────┴────────────────────┴────────┘
//    big shoot button, with the 3 powers   info
//    round it (pick one, the big button
//    shoots it)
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

  // --- The big shoot button, and the small power buttons round it ---
  const powers = el('div', 'powers');
  // Sizes: as big as fits in the strip, small buttons curving round the big one.
  const SPREAD = 0.95; // how far round the curve the small buttons go (radians each way)
  let big = Math.min(150, height - 36);       // the shoot button
  let small = Math.round(Math.min(66, big * 0.46));
  while (big > 60 && (big / 2 + small / 2 + 8) * Math.sin(SPREAD) + small / 2 > height / 2 - 8) {
    big -= 4;
    small = Math.round(Math.min(66, big * 0.46));
  }
  const cx = 18 + big / 2;
  const cy = height / 2;
  const fire = el('div', 'fire-btn tap');
  Object.assign(fire.style, { left: `${cx - big / 2}px`, top: `${cy - big / 2}px`, width: `${big}px`, height: `${big}px` });
  const fireIcon = fire.appendChild(el('div', 'fire-icon'));
  fireIcon.style.fontSize = `${Math.round(big * 0.42)}px`;
  const fireName = fire.appendChild(el('div', 'fire-name'));
  fireName.style.fontSize = `${Math.round(big * 0.15)}px`;
  fire.cool = fire.appendChild(el('div', 'cool'));
  // Hold to shoot (ice charges up while it's held).
  let fireFinger = null;
  fire.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (fireFinger !== null) return;
    fireFinger = e.pointerId;
    ship.fireHeld = true;
    ship.firing = true;
    fire.classList.add('pressed');
    const g = ship.game;
    if (!g.gameOver || g.explore) ship.tryFire(performance.now()); // a quick tap fires right away
  });
  const letGo = (e) => {
    if (e.pointerId !== fireFinger) return;
    fireFinger = null;
    ship.fireHeld = false;
    ship.firing = false;
    fire.classList.remove('pressed');
  };
  window.addEventListener('pointerup', letGo);
  window.addEventListener('pointercancel', letGo);
  powers.append(fire);

  const buttons = {};
  const smalls = [];
  for (const key of Object.keys(POWERS)) {
    const b = el('div', 'power tap');
    b.textContent = POWERS[key].icon;
    b.style.fontSize = `${Math.round(small * 0.5)}px`;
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
    smalls.push(b);
    powers.append(b);
  }
  // Small buttons sit in a curve round the right side of the big one.
  function arrange() {
    const r = big / 2 + small / 2 + 8;
    const spread = SPREAD;
    smalls.forEach((b, i) => {
      const a = -spread + (2 * spread * i) / (smalls.length - 1);
      Object.assign(b.style, {
        width: `${small}px`, height: `${small}px`,
        left: `${cx + Math.cos(a) * r - small / 2}px`, top: `${cy + Math.sin(a) * r - small / 2}px`,
      });
    });
    powers.style.width = `${cx + r + small / 2 + 8}px`;
  }
  arrange();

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
    // The big button shows the power it shoots.
    const P = POWERS[ship.power];
    fireIcon.textContent = P.icon;
    fireName.textContent = P.name;
    fire.style.setProperty('--on', P.color);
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
      fire.cool.style.height = `${Math.round(ship.cooldownLeft(ship.power, now) * 100)}%`;
    },
    // Open space: a 4th button switches the guns off (it saves gas).
    // onToggle(off) is called with true when the guns go off.
    addGunSwitch(onToggle) {
      const b = el('div', 'power gun-switch tap');
      b.style.fontSize = `${Math.round(small * 0.5)}px`;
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
      smalls.push(b);
      arrange();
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
