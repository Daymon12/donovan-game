// The rifle of light he shoots with (S473, S490): aiming the gun, it grows out of the device on his arm into his hands (his file's clip
// Rifle_Form moves it, kit/aim-pose.js), see-through, in the light of the laser. It flashes at its muzzle with each shot, turns amber and
// red as it gets hot, and folds away as he lowers it. The device's own light comes up whenever he aims, with the rifle or the scanner.
// createRifle(scene, { rifle, muzzle, materials }) gives { shot(), update(dtMs, k, lit, tint, { heat, overheated }) } (k: how far out it is).

// flashMs: the flash of one shot, flash: how long and how thick it is (each row starts with how far on), size: across, in his file's metres.
export const RIFLE = Object.freeze({ flashMs: 110, size: 0.07, device: [0.45, 1.6],
  flash: [[0, 0.83, 0.9], [0.33, 2.2, 1.32], [0.67, 2.6, 0.75], [1, 1.2, 0.2]] });
const DEVICE = 'StreetRaider2_ArmDevice', LIGHT = /^Rifle_/;
const TINTS = Object.freeze({ orange: [1, 0.55, 0.1], amber: [1, 0.52, 0.1], red: [1, 0.14, 0.06], cyan: [0.49, 0.98, 1] });
const lerpRgb = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

// The colour it takes over its own, or null, and how brightly it glows.
function resolveTint(tint, heat, overheated, clock) {
  if (TINTS[tint]) return { rgb: TINTS[tint], glow: 1 };
  if (overheated) {
    const pulse = 0.5 + 0.5 * Math.sin(clock * 0.025);
    return { rgb: lerpRgb(TINTS.red, TINTS.orange, pulse), glow: 1.1 + 0.6 * pulse };
  }
  return heat > 0.18 ? { rgb: lerpRgb(TINTS.cyan, TINTS.amber, Math.min(1, (heat - 0.18) / 0.57)), glow: 1 } : { rgb: null, glow: 1 };
}

// The row of a table at t, between the two either side of it.
export function rowAt(table, t) {
  const next = table.findIndex(row => row[0] >= t);
  if (next < 1) return table[next < 0 ? table.length - 1 : 0].slice(1);
  const a = table[next - 1], b = table[next], k = (t - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((v, i) => v + (b[i + 1] - v) * k);
}

function makeFlash(scene, muzzle) {
  const flash = BABYLON.MeshBuilder.CreateSphere('rifle-flash', { diameter: RIFLE.size, segments: 2 }, scene);
  const light = new BABYLON.StandardMaterial('rifle-flash', scene);
  light.emissiveColor = new BABYLON.Color3(0.8, 1, 1);
  light.disableLighting = true;
  Object.assign(flash, { material: light, parent: muzzle, isPickable: false });
  flash.setEnabled(false);
  return flash;
}

export function createRifle(scene, { rifle, muzzle, materials = [] }) {
  const parts = materials.filter(m => LIGHT.test(m.name)).map(m => ({ m, own: m.emissiveColor.clone(), glow: m.emissiveIntensity ?? 1 }));
  const device = materials.find(m => m.name === DEVICE), flash = makeFlash(scene, muzzle);
  let out = 0, since = Infinity, shown = null, clock = 0;
  rifle.setEnabled(false);
  return {
    flash,
    shot() { since = 0; },
    // Each frame. k (0 to 1): how far out the rifle is; lit (0 to 1): how far up his arm is, for the device's own light.
    update(dtMs, k, lit = 0, tint = null, { heat = 0, overheated = false } = {}) {
      clock += dtMs;
      out = k;
      const { rgb, glow } = resolveTint(tint, heat, overheated, clock), key = rgb ? rgb.map(v => v.toFixed(2)).join() : '';
      if (key !== shown) for (const { m, own } of parts) m.emissiveColor.copyFrom(rgb ? new BABYLON.Color3(...rgb) : own);
      shown = key;
      if (device) device.emissiveIntensity = RIFLE.device[0] + (RIFLE.device[1] - RIFLE.device[0]) * lit;
      const flashing = out > 0 && since < RIFLE.flashMs;
      rifle.setEnabled(out > 0);
      flash.setEnabled(flashing);
      if (flashing) { const [long, thick] = rowAt(RIFLE.flash, since / RIFLE.flashMs); flash.scaling.set(thick, long, thick); }
      for (const { m, glow: full } of parts) m.emissiveIntensity = full * glow * (flashing ? 1.5 : 1);
      since += dtMs;
    },
    dispose() { flash.dispose(); },
  };
}
