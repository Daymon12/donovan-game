// Tests the wrist device opening into a gun (src/kit/wrist-gun.js, S473, S490): shut it shows nothing; opened, the see-through blaster
// grows to its full size over WRIST_GUN.ms and lights up as it comes; each shot flashes; shut again, it folds away. How it rides his
// real arm is tested in kit-kid-aim.tests.mjs.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { createWristGun, rowAt, WRIST_GUN } = await import('../src/kit/wrist-gun.js');

const glowing = (name, alpha = 1) => ({ name, alpha,
  emissiveColor: { r: 1, clone() { return { r: this.r, scale: k => ({ r: k }) }; }, copyFrom(c) { this.r = c.r; } } });
function device() {
  const scene = new BABYLON.Scene({}), blaster = new BABYLON.TransformNode('Scanner_Blaster', scene);
  const pulse = new BABYLON.TransformNode('Scanner_Pulse', scene);
  const shell = glowing('Scanner | Translucent cyan shell | Deployment', 0.23);
  const diode = glowing('Scanner | Blue projector diode'), strap = glowing('Scanner | Graphite strap');
  return { blaster, pulse, shell, diode, strap, gun: createWristGun({ blaster, pulse, materials: [shell, diode, strap] }) };
}

run({
  'the blaster grows out of the device, a little over and back to its size, fading in, and folds away again (S490)': () => {
    const { gun, blaster, shell, strap } = device();
    gun.update(16, false);
    assert.equal(gun.opened, 0);
    assert.equal(blaster.isEnabled(), false, 'shut: nothing shows');
    gun.update(WRIST_GUN.ms / 2, true);
    assert.ok(blaster.isEnabled() && blaster.scaling.x > 0.5 && blaster.scaling.x < 1, 'half way');
    assert.ok(Math.abs(shell.alpha - 0.115) < 1e-9, 'and half as solid');
    gun.update(WRIST_GUN.ms, true);
    assert.deepEqual([gun.opened, blaster.scaling.x, blaster.scaling.y, blaster.scaling.z, shell.alpha, strap.alpha], [1, 1, 1, 1, 0.23, 1]);
    gun.update(WRIST_GUN.ms * 2, false);
    assert.equal(blaster.isEnabled(), false);
  },
  'each shot flashes at its muzzle for a moment, only while it is out': () => {
    const { gun, pulse } = device();
    gun.shot(); gun.update(16, false);
    assert.equal(pulse.isEnabled(), false);
    gun.update(WRIST_GUN.ms, true); gun.update(WRIST_GUN.ms, true);
    gun.shot(); gun.update(16, true);
    assert.ok(pulse.isEnabled());
    gun.update(WRIST_GUN.flashMs, true); gun.update(16, true);
    assert.equal(pulse.isEnabled(), false);
  },
  'the device\'s own lights come up with his arm, for the gun or the scanner, and are off at his side': () => {
    const { gun, diode } = device();
    gun.update(16, false, 0.5); assert.equal(diode.emissiveColor.r, 0.5);
    gun.update(16, false, 0); assert.equal(diode.emissiveColor.r, 0);
  },
  'a table row between two others is between them, and stays at its ends': () => {
    const table = [[0, 1], [1, 3]];
    assert.deepEqual([-1, 0, 0.5, 1, 2].map(t => rowAt(table, t)[0]), [1, 1, 2, 3, 3]);
  },
  'shifts toward amber/orange at high heat and flashes red/orange when overheated': () => {
    const { gun, shell } = device();
    shell.emissiveColor.copyFrom = c => Object.assign(shell.emissiveColor, c);
    gun.update(300, true, 1, null, { heat: 0.2, overheated: false });
    assert.ok(shell.emissiveColor.b > 0.9, '0-35% stays cool cyan');
    gun.update(16, true, 1, null, { heat: 0.9, overheated: false });
    assert.ok(shell.emissiveColor.r > 0.9 && shell.emissiveColor.b < 0.3, '75-99% shifts toward hot amber/orange');
    gun.update(16, true, 1, null, { heat: 1, overheated: true });
    assert.ok(shell.emissiveColor.r > 0.9 && shell.emissiveColor.g < 0.6 && shell.emissiveColor.b < 0.15, 'overheat flashes hot red/orange');
  },
});
