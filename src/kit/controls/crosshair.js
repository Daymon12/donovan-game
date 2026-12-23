// Aiming crosshair (Option 1: glowing V-chevron cradle + center dot) projected ahead of the player with recoil climb, dynamic scale,
// and heat color shifts (cyan -> amber/orange -> red on overheat, orange on capsule shot).
import { el, svg } from '../../core/ui.js';

const KICK_PX = 10, MAX_RECOIL = 64, HOLD_MS = 175, SETTLE_RATE = 6.5;
const CYAN = [101, 232, 255], AMBER = [255, 140, 26], HOT = [255, 59, 48], RED = '#ff3b30', ORANGE = '#ff8c1a';

const toHex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const lerpRgb = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

function heatColor(heat, overheated, capFlashMs) {
  if (overheated) return RED;
  if (capFlashMs > 0) return ORANGE;
  if (heat <= 0.18) return toHex(CYAN);
  if (heat <= 0.75) return toHex(lerpRgb(CYAN, AMBER, (heat - 0.18) / 0.57));
  return toHex(lerpRgb(AMBER, HOT, Math.min(1, (heat - 0.75) / 0.25)));
}

function buildReticle() {
  const art = svg('svg', { viewBox: '-40 -40 80 80', class: 'crosshair-svg' },
    svg('path', { d: 'M-24 -8 L-13 3 M24 -8 L13 3', class: 'crosshair-wing' }),
    svg('path', { d: 'M-22 -6 L0 16 L22 -6', class: 'crosshair-chevron' }),
    svg('path', { d: 'M-16 -5 L-10 1 M16 -5 L10 1', class: 'crosshair-accent' }),
    svg('circle', { cx: 0, cy: 0, r: 3.8, class: 'crosshair-dot' }));
  return el('div', { class: 'crosshair hide', attrs: { 'aria-hidden': 'true' } }, art);
}

export function createCrosshair(ui) {
  const node = buildReticle();
  ui.append(node);
  let recoilTarget = 0, recoilY = 0, holdMs = 0, kickPulse = 0, capFlashMs = 0, activeMs = 0;
  let visible = false, curScale = 1, curColor = toHex(CYAN), engaged = false;
  const place = pos => {
    if (!pos) return;
    node.style.transform = `translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px) scale(${curScale.toFixed(3)})`;
  };
  return {
    get visible() { return visible; },
    get engaged() { return engaged; },
    get recoil() { return recoilY; },
    get recoilTarget() { return recoilTarget; },
    get scale() { return curScale; },
    get color() { return curColor; },
    kick(strength = 1, { capsule = false } = {}) {
      recoilTarget = Math.min(MAX_RECOIL, recoilTarget + strength * KICK_PX);
      holdMs = HOLD_MS;
      kickPulse = 1;
      activeMs = Math.max(activeMs, 360);
      if (capsule) capFlashMs = Math.max(capFlashMs, 420);
    },
    reposition(pos) { if (visible && pos) place(pos); },
    update(dtMs, { show = false, pos = null, heat = 0, overheated = false, firing = false, capsule = false } = {}) {
      kickPulse = Math.max(0, kickPulse - dtMs / 90);
      capFlashMs = capsule ? Math.max(capFlashMs, 160) : Math.max(0, capFlashMs - dtMs);
      if (firing || overheated || capsule) activeMs = 360;
      else activeMs = Math.max(0, activeMs - dtMs);
      if (firing && !overheated && holdMs > 0) holdMs = Math.max(0, holdMs - dtMs);
      else {
        holdMs = 0;
        recoilTarget *= Math.exp(-SETTLE_RATE * dtMs / 1000);
        if (recoilTarget < 0.25) recoilTarget = 0;
      }
      const rate = recoilY < recoilTarget ? Math.min(1, dtMs / 32) : Math.min(1, dtMs / 140);
      recoilY += (recoilTarget - recoilY) * rate;
      if (recoilTarget === 0 && recoilY < 0.25) recoilY = 0;
      visible = !!(show && pos);
      engaged = firing || overheated || capFlashMs > 0 || activeMs > 0;
      curScale = 1 + Math.max(0, (heat - 0.18) / 0.82) * 0.48 + (recoilY / MAX_RECOIL) * 0.2 + kickPulse * 0.1;
      curColor = heatColor(heat, overheated, capFlashMs);
      if (!visible) { node.className = 'crosshair hide'; return; }
      const state = `${engaged ? ' engaged' : ''}${overheated ? ' overheat' : capFlashMs > 0 ? ' capsule' : heat >= 0.75 ? ' hot' : ''}`;
      node.className = `crosshair${state}`;
      node.style.color = curColor;
      place(pos);
    },
    dispose() { node.remove(); },
  };
}
