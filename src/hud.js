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
  // ⚡ heat ring round the shoot button: green, yellow, red... too hot!
  const heatRing = el('div', 'heat-ring');
  const ring = big + 16;
  Object.assign(heatRing.style, { left: `${cx - ring / 2}px`, top: `${cy - ring / 2}px`, width: `${ring}px`, height: `${ring}px` });
  powers.append(heatRing);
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
  let hookBtn = null;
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
  const fuelSecs = fuel.appendChild(el('div', 'fuel-secs')); // reserve countdown
  // Damage meter, next to the gas (open space too): one block per health,
  // bottom to top. Each rock you bump into knocks one out.
  const damage = el('div', 'damage');
  const dmgBlocks = [];
  for (let i = 0; i < ship.maxHealth; i++) dmgBlocks.push(damage.appendChild(el('span')));
  const gauges = el('div', 'gauges');
  gauges.append(damage, fuel);
  gauges.style.display = 'none';
  info.append(score, health, lives, gauges);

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
    dmgBlocks.forEach((b, i) => {
      b.style.background = i < ship.health ? color : 'transparent';
      b.style.boxShadow = i < ship.health ? `0 0 6px ${color}` : 'none';
    });
    damage.classList.toggle('low', left <= 0.3);
    icons.forEach((s, i) => s.classList.toggle('used', i >= ship.lives));
  }
  draw();
  ship.onChange = draw;

  return {
    el: panel,
    // Every frame: shade each power button by how much cool-down is left.
    update(now) {
      for (const key of Object.keys(buttons)) {
        const left = ship.cooldownLeft(key, now);
        buttons[key].cool.style.height = `${Math.round(left * 100)}%`;
      }
      fire.cool.style.height = `${Math.round(ship.cooldownLeft(ship.power, now) * 100)}%`;
      // Lightning heat.
      const zap = ship.power === 'electric';
      heatRing.style.display = zap ? '' : 'none';
      const over = zap && now < ship.overheatUntil;
      fire.classList.toggle('overheat', over);
      if (zap) {
        const h = over ? 1 : ship.heat;
        const col = over || h > 0.8 ? '#ff3b3b' : h > 0.5 ? '#ffd84d' : '#2ecc71';
        heatRing.style.background = `conic-gradient(${col} ${Math.round(h * 360)}deg, rgba(255, 255, 255, 0.12) 0deg)`;
        fireName.textContent = over ? `Too hot! ${Math.ceil((ship.overheatUntil - now) / 1000)}` : POWERS[ship.power].name;
      }
      if (hookBtn) hookBtn.classList.toggle('on', !!ship.tow);
    },
    // Open space: the 🔥 button becomes the 🗺️ map (onMap), and a Boost
    // button appears - hold it to fire the thrusters (onBoost(true/false)).
    // mapIcon: what the map button shows ('🔍' when it's the zoom button instead).
    spaceMode({ onMap, onBoost, hook, onHook, mapIcon = '🗺️' }) {
      const old = buttons.lava;
      delete buttons.lava;
      const mapBtn = el('div', 'power map-btn tap');
      mapBtn.textContent = mapIcon;
      mapBtn.style.fontSize = `${Math.round(small * 0.5)}px`;
      mapBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        onMap();
      });
      old.replaceWith(mapBtn);
      smalls[smalls.indexOf(old)] = mapBtn;
      // 🪝 Grappling hook (only if the ship has one): tap to grab, tap to let go.
      if (hook) {
        hookBtn = el('div', 'power hook-btn tap');
        hookBtn.textContent = '🪝';
        hookBtn.style.fontSize = `${Math.round(small * 0.5)}px`;
        hookBtn.style.setProperty('--on', '#ffe9a8');
        hookBtn.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          onHook();
        });
        powers.append(hookBtn);
        smalls.push(hookBtn);
      }
      arrange();
      if (ship.power === 'lava') ship.setPower('electric');
      draw();

      // Boost: its own button (hold it down), a bit bigger than the power buttons.
      const size = Math.round(small * 1.3);
      const boost = el('div', 'boost-btn tap');
      const left = cx + big / 2 + small + 26;
      Object.assign(boost.style, { left: `${left}px`, top: `${cy - size / 2}px`, width: `${size}px`, height: `${size}px` });
      const icon = boost.appendChild(el('div', 'boost-icon'));
      icon.textContent = '🚀';
      icon.style.fontSize = `${Math.round(size * 0.4)}px`;
      const word = boost.appendChild(el('div', 'boost-name'));
      word.textContent = 'Boost';
      word.style.fontSize = `${Math.round(size * 0.18)}px`;
      let finger = null;
      boost.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (finger !== null) return;
        finger = e.pointerId;
        boost.classList.add('pressed');
        onBoost(true);
      });
      const letGo = (e) => {
        if (e.pointerId !== finger) return;
        finger = null;
        boost.classList.remove('pressed');
        onBoost(false);
      };
      window.addEventListener('pointerup', letGo);
      window.addEventListener('pointercancel', letGo);
      powers.append(boost);
      powers.style.width = `${left + size + 8}px`;
    },
    // 0..1 of a tank. Pulses when it's getting low.
    // reserve = { frac, secs } once the tank is empty: the gauge turns yellow
    // and counts down.
    setFuel(f, reserve = null) {
      health.style.display = 'none';
      lives.style.display = 'none';
      gauges.style.display = '';
      fuel.classList.toggle('reserve', !!reserve);
      fuelFill.style.height = `${Math.round((reserve ? reserve.frac : f) * 100)}%`;
      fuelSecs.textContent = reserve ? String(Math.ceil(reserve.secs)) : '';
      fuel.classList.toggle('low', !reserve && f < 0.3);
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
