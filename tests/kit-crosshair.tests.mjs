// Tests Option 1 crosshair (src/kit/controls/crosshair.js): V-chevron cradle + center dot, recoil climb & smooth settle,
// dynamic scale & heat colors (cyan -> amber/orange -> red on overheat, orange on capsule shot).
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-dom.mjs';

const { run, assert } = fixture;
install();
const { createCrosshair } = await import('../src/kit/controls/crosshair.js');

run({
  'renders Option 1 V-chevron + center dot and hides until shown with a position': () => {
    const ui = document.createElement('div');
    const xhair = createCrosshair(ui);
    assert.equal(ui.children.length, 1);
    const root = ui.children[0];
    assert.equal(root.className, 'crosshair hide');
    const svg = root.children[0];
    assert.equal(svg.tagName, 'SVG');
    assert.ok(svg.children.some(c => c.getAttribute('class') === 'crosshair-chevron'), 'V-chevron path');
    assert.ok(svg.children.some(c => c.getAttribute('class') === 'crosshair-dot'), 'center dot');
    assert.ok(svg.children.some(c => c.getAttribute('class') === 'crosshair-accent'), 'orange accent ticks');
    xhair.update(16, { show: true, pos: { x: 400, y: 250 } });
    assert.equal(xhair.visible, true);
    assert.equal(xhair.engaged, false, 'starts as tiny white dot when idle');
    assert.equal(root.className, 'crosshair');
    assert.ok(root.style.transform.includes('400.0px, 250.0px'));
    xhair.kick(1.0);
    xhair.update(16, { show: true, pos: { x: 400, y: 250 }, firing: true });
    assert.equal(xhair.engaged, true, 'transitions into full gun crosshair when shooting');
    assert.ok(root.className.includes('engaged'));
    assert.ok(root.style.transform.includes('400.0px, 250.0px'), 'center stays locked on bullet aim point during recoil');
    for (let i = 0; i < 30; i++) xhair.update(16, { show: true, pos: { x: 400, y: 250 }, firing: false });
    assert.equal(xhair.engaged, false, 'returns to tiny white dot after firing stops');
    xhair.dispose();
    assert.equal(ui.children.length, 0);
  },
  'recoil climbs without dropping between rapid shots and settles smoothly on release or cooldown': () => {
    const ui = document.createElement('div');
    const xhair = createCrosshair(ui);
    const pos = { x: 500, y: 300 };
    xhair.kick(1.0);
    xhair.update(16, { show: true, pos, firing: true });
    const afterOne = xhair.recoil;
    assert.ok(afterOne > 2, 'first shot kicks upward');
    for (let s = 0; s < 5; s++) {
      for (let f = 0; f < 6; f++) xhair.update(16, { show: true, pos, firing: true }); // 96ms rapid burst
      const before = xhair.recoilTarget;
      xhair.kick(1.4);
      xhair.update(16, { show: true, pos, firing: true });
      assert.ok(xhair.recoilTarget >= before, 'rapid burst does not drop between shots');
    }
    assert.ok(xhair.recoilTarget <= 64 && xhair.recoil > 20, 'climbs toward max recoil height');
    const peak = xhair.recoil;
    for (let f = 0; f < 40; f++) xhair.update(16, { show: true, pos, firing: false });
    assert.ok(xhair.recoil < peak * 0.25, 'letting off settles smoothly back down');
    xhair.kick(1.4);
    xhair.update(16, { show: true, pos, firing: true, overheated: true });
    const hotRecoil = xhair.recoilTarget;
    xhair.update(64, { show: true, pos, firing: false, overheated: true });
    assert.ok(xhair.recoilTarget < hotRecoil, 'cooldown settles recoil too');
    xhair.dispose();
  },
  'scales larger with heat, shifts cyan -> amber/orange -> red on overheat, and flashes orange on capsule shot': () => {
    const ui = document.createElement('div');
    const xhair = createCrosshair(ui);
    const root = ui.children[0], pos = { x: 300, y: 200 };
    xhair.update(16, { show: true, pos, heat: 0.1 });
    const coolScale = xhair.scale, coolColor = xhair.color;
    assert.equal(coolColor, '#65e8ff');
    xhair.update(16, { show: true, pos, heat: 0.85 });
    assert.ok(xhair.scale > coolScale + 0.2, 'scales up as heat rises');
    assert.ok(root.className.includes('hot'));
    assert.notEqual(xhair.color, coolColor, 'shifts toward amber/orange');
    xhair.update(16, { show: true, pos, heat: 1, overheated: true });
    assert.equal(xhair.color, '#ff3b30');
    assert.ok(root.className.includes('overheat'));
    xhair.update(16, { show: true, pos, heat: 0, overheated: false, capsule: true });
    assert.equal(xhair.color, '#ff8c1a');
    assert.ok(root.className.includes('capsule'));
    xhair.dispose();
  },
});
