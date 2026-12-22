// The wrist device as a gun (S473, S490): aiming the gun, the see-through blaster in his file (Scanner_Blaster, on his left forearm) grows
// up out of the device in blue light that matches the laser, flashes at its muzzle (Scanner_Pulse) with each shot, and folds back in
// as he lowers his arm. The device's own two lights come on whenever he aims, with the gun or the scanner.
// createWristGun({ blaster, pulse, materials }) gives { opened (0 shut to 1 fully out), shot(), update(dtMs, open, lit) }.

// ms: how long it takes to grow or fold; flashMs: the flash of one shot; grow: how wide, high and long it is on the way out, a little
// over at the end, and flash: how long and how thick the flash is, both as in the owner's animation (each row starts with how far on).
export const WRIST_GUN = Object.freeze({ ms: 260, flashMs: 110,
  grow: [[0, 0, 0, 0], [0.1, 0.23, 0.14, 0.48], [0.27, 0.55, 0.37, 0.76], [0.5, 0.78, 0.61, 0.87], [0.7, 0.93, 0.86, 0.97], [0.87, 1.023, 1.045, 1.016],
    [1, 1, 1, 1]],
  flash: [[0, 0.83, 0.9], [0.33, 1.36, 1.32], [0.67, 1.59, 0.75], [1, 1.2, 0.2]] });
const LIGHTS = ['Scanner | Blue projector diode', 'Scanner | Glowing teal trim'];
const TINTS = Object.freeze({ orange: [1, 0.55, 0.1], amber: [1, 0.52, 0.1], red: [1, 0.14, 0.06], cyan: [0.49, 0.98, 1] });
const lerpRgb = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

function resolveTint(tint, heat, overheated, clock) {
  if (tint && TINTS[tint]) return { rgb: TINTS[tint], intensity: null };
  if (overheated) {
    const pulse = 0.5 + 0.5 * Math.sin(clock * 0.025);
    return { rgb: lerpRgb(TINTS.red, TINTS.orange, pulse), intensity: 2.6 + 1.4 * pulse };
  }
  if (heat > 0.18) {
    const k = Math.min(1, (heat - 0.18) / 0.57);
    return { rgb: lerpRgb(TINTS.cyan, TINTS.amber, k), intensity: null };
  }
  return { rgb: null, intensity: null };
}

// The row of a table at t, between the two either side of it.
export function rowAt(table, t) {
  const next = table.findIndex(row => row[0] >= t);
  if (next < 1) return table[next < 0 ? table.length - 1 : 0].slice(1);
  const a = table[next - 1], b = table[next], k = (t - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((v, i) => v + (b[i + 1] - v) * k);
}

const snapHolo = m => ({ m, alpha: m.alpha,
  albedoColor: m.albedoColor?.clone?.(), diffuseColor: m.diffuseColor?.clone?.(), emissiveColor: m.emissiveColor?.clone?.() });
const tintHolo = (h, c) => {
  for (const key of ['albedoColor', 'diffuseColor', 'emissiveColor']) {
    if (h.m[key]?.copyFrom && (c || h[key])) h.m[key].copyFrom(c ?? h[key]);
  }
};

export function createWristGun({ blaster, pulse, materials = [] }) {
  const G = WRIST_GUN, holo = materials.filter(m => m.name.endsWith('| Deployment')).map(snapHolo);
  const lights = materials.filter(m => LIGHTS.includes(m.name)).map(m => ({ m, glow: m.emissiveColor.clone() }));
  for (const { m } of holo) { m.disableLighting = true; m.emissiveIntensity = 2.4; }
  for (const { m } of lights) m.emissiveIntensity = 2.2;
  let opened = 0, glow = null, since = Infinity, curTint = undefined, clock = 0;
  blaster.setEnabled(false);
  pulse.setEnabled(false);
  return {
    get opened() { return opened; },
    shot() { since = 0; },
    // Each frame. open: he is aiming the gun; lit (0 to 1): how far up his arm is, for the device's own lights.
    update(dtMs, open, lit = 0, tint = null, { heat = 0, overheated = false } = {}) {
      clock += dtMs;
      opened = Math.max(0, Math.min(1, opened + (open ? 1 : -1) * dtMs / G.ms));
      const { rgb, intensity } = resolveTint(tint, heat, overheated, clock);
      const tintKey = rgb ? rgb.map(v => v.toFixed(2)).join(',') : '';
      const c = rgb && typeof BABYLON !== 'undefined' ? new BABYLON.Color3(...rgb) : null;
      const holoC = typeof BABYLON !== 'undefined' ? new BABYLON.Color3(...(rgb ?? TINTS.cyan)) : null;
      if (tintKey !== curTint) for (const h of holo) tintHolo(h, holoC);
      if (lit !== glow || tintKey !== curTint) for (const { m, glow: full } of lights) m.emissiveColor.copyFrom((c ?? full).scale(lit));
      glow = lit;
      curTint = tintKey;
      blaster.setEnabled(opened > 0);
      const flashing = opened > 0 && since < G.flashMs;
      pulse.setEnabled(flashing);
      if (flashing) { const [long, thick] = rowAt(G.flash, since / G.flashMs); pulse.scaling.set(long, thick, thick); }
      since += dtMs;
      if (!opened) return;
      blaster.scaling.set(...rowAt(G.grow, opened));
      for (const { m, alpha } of holo) { m.alpha = alpha * opened; m.emissiveIntensity = intensity ?? (flashing ? 3.5 : 2.4); }
    },
  };
}
