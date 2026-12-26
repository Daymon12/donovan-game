// The rifle of light (src/kit/rifle.js, S473, S490): away it shows nothing; out, each shot flashes at its muzzle; hot, it changes
// colour; the device on his arm lights up as his arm does. How he holds it is tested in kit-kid-aim.tests.mjs.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { createRifle, rowAt, RIFLE } = await import('../src/kit/rifle.js');

const glowing = name => ({ name, emissiveIntensity: 1, emissiveColor: { r: 0, g: 0.8, b: 0.9,
  clone() { return { r: this.r, g: this.g, b: this.b }; }, copyFrom(c) { Object.assign(this, { r: c.r, g: c.g, b: c.b }); } } });
function made() {
  const scene = new BABYLON.Scene({}), rifle = new BABYLON.TransformNode('rifle', scene), muzzle = new BABYLON.TransformNode('muzzle', scene);
  const lines = glowing('Rifle_Lines'), skin = glowing('street-raider'), device = glowing('StreetRaider2_ArmDevice');
  return { rifle, lines, skin, device, gun: createRifle(scene, { rifle, muzzle, materials: [lines, skin, device] }) };
}

run({
  'it shows only while it is out': () => {
    const { gun, rifle } = made();
    assert.equal(rifle.isEnabled(), false);
    gun.update(16, 0.4, 0.4); assert.ok(rifle.isEnabled());
    gun.update(16, 0); assert.equal(rifle.isEnabled(), false);
  },
  'each shot flashes for a moment, only while it is out': () => {
    const { gun } = made();
    gun.shot(); gun.update(16, 0); assert.equal(gun.flash.isEnabled(), false);
    gun.shot(); gun.update(16, 1); assert.ok(gun.flash.isEnabled());
    gun.update(RIFLE.flashMs, 1); gun.update(16, 1); assert.equal(gun.flash.isEnabled(), false);
  },
  'the device\'s light comes up with his arm, for the rifle or the scanner': () => {
    const { gun, device } = made();
    gun.update(16, 0, 0); assert.equal(device.emissiveIntensity, RIFLE.device[0]);
    gun.update(16, 0, 1); assert.equal(device.emissiveIntensity, RIFLE.device[1]);
  },
  'it goes amber as it heats, red when it is too hot, and back to its own colour; he does not': () => {
    const { gun, lines, skin } = made(), own = lines.emissiveColor.clone();
    gun.update(16, 1, 1, null, { heat: 0.1 }); assert.deepEqual(lines.emissiveColor.clone(), own);
    gun.update(16, 1, 1, null, { heat: 0.9 }); assert.ok(lines.emissiveColor.r > 0.9 && lines.emissiveColor.b < 0.3);
    gun.update(16, 1, 1, null, { heat: 1, overheated: true }); assert.ok(lines.emissiveColor.r > 0.9 && lines.emissiveColor.g < 0.6);
    gun.update(16, 1, 1, 'orange'); assert.ok(lines.emissiveColor.g < 0.6 && lines.emissiveColor.g > 0.5);
    gun.update(16, 1); assert.deepEqual(lines.emissiveColor.clone(), own); assert.equal(skin.emissiveColor.r, 0);
  },
  'a table row between two others is between them, and stays at its ends': () => {
    assert.deepEqual([-1, 0, 0.5, 1, 2].map(t => rowAt([[0, 1], [1, 3]], t)[0]), [1, 1, 2, 3, 3]);
  },
});
