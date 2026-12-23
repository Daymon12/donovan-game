// Tests the round controls at the bottom right (src/kit/controls/main-button.js, src/kit/controls/tool-panel.js, src/kit/controls/tool-icons.js,
// S710) and the zoom bar (src/kit/controls/pads.js, S465): where each piece is on any screen; the main button is a plain button, told of
// its finger alone; a tap on a favourite swaps it with the tool in his hand and a long press opens the panel that changes it; the small
// button is the jetpack's, and Space; and the tools in the save (src/kit/controls/areas.js), never one in two places.
import fixture from './helpers/fixture.cjs';
import { install as installDom, fire as press } from './helpers/fake-dom.mjs';
const { run, assert } = fixture;
installDom();
const { attachZoomBar } = await import('../src/kit/controls/pads.js');
const { attachMainButton, wheelLayout, hitWheel, attachLeftWheel, leftWheelLayout, hitLeftWheel } = await import('../src/kit/controls/main-button.js');
const { createToolPanel } = await import('../src/kit/controls/tool-panel.js');
const { createScanHud } = await import('../src/kit/controls/scan-hud.js');
const { toolIcon } = await import('../src/kit/controls/tool-icons.js');
const { AREAS, TOOLS, ACTIONS, CHOICES, toolOf, equip, equippedOf, opacityOf, stepOpacity } = await import('../src/kit/controls/areas.js');

const W = 1180, H = 820, at = (slot, l = wheelLayout(AREAS.right, W, H)) => { // (a spot on a piece)
  const [angle, far] = { main: [0, 0], one: [145, 115], two: [95, 115], jet: [200, 123] }[slot], a = angle * Math.PI / 180;
  return [l.x + Math.cos(a) * far * l.k, l.y - Math.sin(a) * far * l.k];
};
const atLeft = (slot, l = leftWheelLayout(AREAS.left, W, H)) => {
  const [angle, far] = { main: [0, 0], three: [85, 115], four: [35, 115], zoom: [340, 123] }[slot], a = angle * Math.PI / 180;
  return [l.x + Math.cos(a) * far * l.k, l.y - Math.sin(a) * far * l.k];
};
function world() {
  const listeners = {}, ui = document.createElement('div'), log = [], save = {}, w = { ui, log, save, clock: 0, usable: true, flies: true };
  const target = { clientWidth: W, clientHeight: H, getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: H }),
    addEventListener: (t, fn) => { (listeners[t] ??= []).push(fn); },
    removeEventListener: (t, fn) => { listeners[t] = listeners[t].filter(f => f !== fn); } };
  const win = { addEventListener: (t, fn) => { (listeners['win-' + t] ??= []).push(fn); }, removeEventListener() {} };
  const stick = { down: () => log.push('press'), move: (x, y) => (log.push('aim'), { x: 12, y: -5 }), up: () => log.push('let go') };
  const wheel = attachMainButton(target, ui, { area: () => AREAS.right, stick: () => (w.usable ? stick : null),
    tool: slot => equippedOf(save, slot), swap: slot => equip(save, 'main', equippedOf(save, slot)), open: slot => { log.push('panel'); panel.open(slot); },
    jet: { shown: () => w.flies, down: () => log.push('jet on'), up: () => log.push('jet off'), lit: () => false } }, { win, now: () => w.clock });
  const panel = createToolPanel(target, ui, { place: wheel.layout, current: slot => equippedOf(save, slot), pick: (slot, tool) => equip(save, slot, tool) });
  const fire = (type, [x, y], id = 1) => {
    let stopped = false;
    for (const fn of [...listeners[type] ?? []]) if (!stopped) fn({ pointerId: id, clientX: x, clientY: y, stopImmediatePropagation() { stopped = true; } });
    return stopped;
  };
  const key = (type, code) => (listeners['win-' + type] ?? []).forEach(fn => fn({ code, repeat: false, preventDefault() {} }));
  const worn = () => ['main', 'one', 'two'].map(slot => equippedOf(save, slot));
  return Object.assign(w, { wheel, panel, fire, key, worn });
}

run({
  'the pieces are whole on every screen, and a finger finds the one under it; beside them the game has it': () => {
    for (const [w, h] of [[1180, 820], [1024, 768], [812, 375], [667, 375], [1920, 1080]]) {
      const l = wheelLayout(AREAS.right, w, h);
      assert.ok(l.x + 82 * l.k < w && l.y + 82 * l.k < h && l.x - 160 * l.k >= 0 && l.y - 142 * l.k >= 0, `${w} x ${h}: whole`);
      for (const slot of ['main', 'one', 'two', 'jet']) assert.equal(hitWheel(l, ...at(slot, l)), slot, `${w} x ${h}`);
      assert.equal(hitWheel(l, l.x - 260 * l.k, l.y), null);
    }
  },
  'in build mode the ring has three choices, the undo the third; the gaps between them are the game’s': () => {
    const l = wheelLayout(AREAS.right, W, H), rad = Math.PI / 180;
    const on = angle => [l.x + Math.cos(angle * rad) * 115 * l.k, l.y - Math.sin(angle * rad) * 115 * l.k];
    assert.deepEqual([153, 120, 87].map(a => hitWheel(l, ...on(a), true)), ['one', 'two', 'undo']);
    assert.deepEqual([136.5, 103.5].map(a => hitWheel(l, ...on(a), true)), [null, null]);
    assert.equal(hitWheel(l, ...on(87)), 'two', 'otherwise two, as ever');
  },
  'the round controls are in their place and wear their emblems from the start, before the first frame': () => {
    const { wheel, ui } = world(), { x, k } = wheel.layout(), node = ui.children[0];
    assert.equal(node.style.left, `${x - 170 * k}px`);
    assert.ok(JSON.stringify(node.children[0].children.at(-1).children.map(c => c.children.length)).includes('1'), 'the tool in his hand is on it');
  },
  'the main button is a plain button: pressed and let go are its tool’s, a finger sliding on it aims nothing and the knob stays put': () => {
    const w = world(), knob = () => w.ui.children[0].children[0].children.at(-1);
    assert.equal(w.fire('pointerdown', at('main')), true, 'claimed');
    w.wheel.update();
    assert.ok(knob().attrs.class.includes('lit'));
    w.fire('pointermove', [at('main')[0] + 40, at('main')[1]]);
    assert.ok(!knob().attrs.transform?.includes('12.0'), 'the knob stays');
    w.fire('pointerup', at('main'));
    assert.deepEqual(w.log, ['press', 'let go'], 'never aimed');
    assert.equal(w.fire('pointerdown', [500, 400], 2), false, 'a finger elsewhere is the game’s');
    w.usable = false;
    w.wheel.update();
    assert.ok(knob().attrs.class.includes('dim'), 'nothing to do with it now');
    assert.equal(w.fire('pointerdown', at('main'), 3), false);
  },
  'a tap on a favourite puts it on the main button without changing the favourite; both show the same emblem': () => {
    const w = world();
    assert.deepEqual(w.worn(), ['scanner', 'blaster', 'dig']);
    w.fire('pointerdown', at('two')); w.clock += 100; w.fire('pointerup', at('two'));
    assert.deepEqual(w.worn(), ['dig', 'blaster', 'dig']);
    w.wheel.update();
    const icon = node => (node.attrs.class ?? '').match(/^icon icon-(\w+)$/)?.[1];
    const icons = node => [icon(node), ...node.children.flatMap(icons)].filter(Boolean);
    assert.deepEqual(icons(w.ui.children[0]).sort(), ['blaster', 'dig', 'dig', 'jet']);
    assert.deepEqual(w.log, [], 'the stick and the jetpack know nothing of it');
  },
  'held, a favourite opens the panel of all the tools; a tap on one makes it that favourite; a finger elsewhere only shuts it': () => {
    const w = world();
    w.fire('pointerdown', at('one')); w.clock += 500; w.wheel.update(); w.fire('pointerup', at('one'));
    assert.ok(w.panel.isOpen);
    assert.deepEqual(w.worn(), ['scanner', 'blaster', 'dig'], 'a long press swaps nothing');
    assert.deepEqual(w.panel.buttons.map(b => b.name), [...CHOICES]);
    press(w.panel.buttons[3].node, 'click', { stopPropagation() {} });
    assert.ok(!w.panel.isOpen);
    assert.deepEqual(w.worn(), ['scanner', 'fence', 'dig']);
    w.panel.open('two');
    w.fire('pointerdown', [300, 300]);
    assert.ok(!w.panel.isOpen);
    assert.deepEqual(w.worn(), ['scanner', 'fence', 'dig']);
  },
  'only the drawn buttons take a touch: between and around them it is the game’s, on both wheels': () => {
    const on = (angle, far, l) => [l.x + Math.cos(angle * Math.PI / 180) * far * l.k, l.y - Math.sin(angle * Math.PI / 180) * far * l.k];
    const r = wheelLayout(AREAS.right, W, H), left = leftWheelLayout(AREAS.left, W, H);
    for (const [angle, far] of [[95, 85], [95, 146], [65, 115], [200, 123 + 40], [20, 90]]) {
      assert.equal(hitWheel(r, ...on(angle, far, r)), null, `right ${angle}, ${far}`);
    }
    for (const [angle, far] of [[85, 85], [85, 146], [110, 115], [60, 115], [0, 90], [200, 90]]) {
      assert.equal(hitLeftWheel(left, ...on(angle, far, left)), null, `left ${angle}, ${far}`);
    }
    const [zx, zy] = on(340, 128, left);
    assert.equal(hitLeftWheel(left, zx + 33 * left.k, zy), null, 'beside the zoom button');
  },
  'the small button is the jetpack’s while held, and so is Space; where it has no use it is not there': () => {
    const w = world();
    w.fire('pointerdown', at('jet')); w.fire('pointerup', at('jet'));
    w.key('keydown', 'Space'); w.key('keyup', 'Space');
    assert.deepEqual(w.log, ['jet on', 'jet off', 'jet on', 'jet off']);
    w.flies = false;
    assert.equal(w.fire('pointerdown', at('jet')), false);
  },
  'two fingers: he aims with one while the other holds the jetpack': () => {
    const w = world();
    w.fire('pointerdown', at('main'), 1); w.fire('pointerdown', at('jet'), 2); w.fire('pointerup', at('main'), 1); w.fire('pointerup', at('jet'), 2);
    assert.deepEqual(w.log, ['press', 'jet on', 'let go', 'jet off']);
  },
  'the tools in the save: favourites stay distinct from each other while main may match any favourite; a broken save starts over': () => {
    const save = {}, worn = () => ['main', 'one', 'two'].map(slot => equippedOf(save, slot));
    equip(save, 'one', 'scanner');
    assert.deepEqual([worn(), toolOf(save)], [['scanner', 'scanner', 'dig'], 'scanner'], 'main and favourite may share an emblem');
    equip(save, 'main', 'banana'); equip(save, 'jet', 'fence');
    assert.deepEqual(worn(), ['scanner', 'scanner', 'dig']);
    save.controls = { equipped: { main: 'dig', one: 'dig', two: 'dig', three: 'undo', four: 'backpack' } };
    assert.deepEqual(worn(), ['scanner', 'blaster', 'dig'], 'duplicate favourites fall back to defaults');
    save.controls = { equipped: { probe: 'fence', gun: 'dig' }, stick: 'gun' };
    assert.deepEqual(worn(), ['dig', 'fence', 'blaster']);
    for (const name of [...TOOLS, ...ACTIONS, 'jet', 'zoom', 'hammer', 'binoculars', 'focus'])
      assert.ok(toolIcon(name).children.length, `${name} has an emblem`);
  },
  'the left wheel mirrors the right wheel on every screen, holds two more favourites and a round zoom button': () => {
    for (const [w, h] of [[1180, 820], [1024, 768], [812, 375], [667, 375], [1920, 1080]]) {
      const l = leftWheelLayout(AREAS.left, w, h);
      assert.ok(l.x - 82 * l.k >= 0 && l.y + 82 * l.k < h && l.x + 160 * l.k <= w && l.y - 142 * l.k >= 0, `${w} x ${h}: whole`);
      for (const slot of ['main', 'three', 'four', 'zoom']) assert.equal(hitLeftWheel(l, ...atLeft(slot, l)), slot, `${w} x ${h}`);
      assert.equal(hitLeftWheel(l, l.x + 260 * l.k, l.y), null);
    }
    const listeners = {}, ui = document.createElement('div'), log = [], save = {};
    const target = { clientWidth: W, clientHeight: H, getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: H }),
      addEventListener: (t, fn) => { (listeners[t] ??= []).push(fn); },
      removeEventListener: (t, fn) => { listeners[t] = listeners[t].filter(f => f !== fn); } };
    const stick = { ready: () => true, down: () => log.push('walk down'),
      move: () => (log.push('walk move'), { x: 10, y: 0 }), up: () => log.push('walk up') };
    const left = attachLeftWheel(target, ui, { area: () => AREAS.left, stick: () => stick, tool: slot => equippedOf(save, slot),
      swap: slot => log.push(`swap:${slot}`), open: slot => log.push(`open:${slot}`), zoom: { shown: () => true, tap: () => log.push('zoom') } });
    const fire = (type, [x, y], id = 1) => {
      for (const fn of [...listeners[type] ?? []]) fn({ pointerId: id, clientX: x, clientY: y, stopImmediatePropagation() {} });
    };
    fire('pointerdown', atLeft('main')); fire('pointermove', [atLeft('main')[0] + 30, atLeft('main')[1]]); fire('pointerup', atLeft('main'));
    fire('pointerdown', atLeft('zoom')); fire('pointerup', atLeft('zoom'));
    fire('pointerdown', atLeft('three')); fire('pointerup', atLeft('three'));
    fire('pointerdown', atLeft('four')); fire('pointerup', atLeft('four'));
    assert.deepEqual(log, ['walk down', 'walk move', 'walk up', 'zoom', 'swap:three', 'swap:four']);
    left.dispose();
  },
  'zoom slider stays clear of the left thumbstick along its full rail and tracks finger drag 1:1': () => {
    const l = leftWheelLayout(AREAS.left, W, H), [zx, zy] = [Math.cos(340 * Math.PI / 180) * 128, -Math.sin(340 * Math.PI / 180) * 128];
    for (const cy of [0, -44, -88]) {
      assert.ok(Math.hypot(zx, zy + cy) >= 82 + 26 + 8, `clear of thumbstick rim at cy=${cy}`);
      assert.equal(hitLeftWheel(l, l.x + zx * l.k, l.y + (zy + cy) * l.k), 'zoom', `hits zoom at cy=${cy}`);
    }
    assert.equal(hitLeftWheel(l, l.x + 81 * l.k, l.y), 'main', 'thumbstick rim stays main');
    assert.equal(hitLeftWheel(l, ...atLeft('four', l)), 'four', 'slot four stays four');
    const listeners = {}, ui = document.createElement('div');
    let lv = 0.5;
    const target = { clientWidth: W, clientHeight: H, getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: H }),
      addEventListener: (t, fn) => { (listeners[t] ??= []).push(fn); },
      removeEventListener: (t, fn) => { listeners[t] = listeners[t].filter(f => f !== fn); } };
    const left = attachLeftWheel(target, ui, { area: () => AREAS.left, stick: () => null, tool: () => 'undo',
      swap: () => {}, open: () => {}, zoom: { shown: () => true, level: () => lv, down() { this.base = lv; },
        move: (dx, dy, rail) => { lv = Math.max(0, Math.min(1, 0.5 - dy / rail)); }, up() {} } });
    const fire = (type, [x, y], id = 1) => {
      for (const fn of [...listeners[type] ?? []]) fn({ pointerId: id, clientX: x, clientY: y, stopImmediatePropagation() {} });
    };
    const [sx, sy] = [l.x + zx * l.k, l.y + (zy - 44) * l.k];
    fire('pointerdown', [sx, sy]);
    fire('pointermove', [sx, sy - 44 * l.k]);
    assert.ok(Math.abs(lv - 1) < 1e-6, 'dragging full remaining rail height reaches 1.0 immediately');
    const zoomKnob = ui.children[0].children[0].children.find(c => c.attrs.class?.includes('wheel-zoom')).children.at(-1);
    assert.equal(zoomKnob.attrs.transform, 'translate(0.0 -88.0)', 'knob updates immediately on pointermove');
    fire('pointermove', [sx, sy + 44 * l.k]);
    assert.ok(Math.abs(lv - 0) < 1e-6, 'dragging down full remaining rail reaches 0.0 immediately');
    assert.equal(zoomKnob.attrs.transform, 'translate(0.0 0.0)');
    fire('pointerup', [sx, sy + 44 * l.k]);
    left.dispose();
  },
  'undo and backpack both equip onto main without changing their favourite slots; old 3-slot saves gain three and four': () => {
    const save = { controls: { equipped: { main: 'scanner', one: 'blaster', two: 'dig' } } };
    assert.equal(equippedOf(save, 'three'), 'undo');
    assert.equal(equippedOf(save, 'four'), 'backpack');
    equip(save, 'main', 'backpack');
    assert.equal(equippedOf(save, 'main'), 'backpack', 'backpack goes on main');
    assert.equal(equippedOf(save, 'four'), 'backpack', 'favourite stays backpack');
    equip(save, 'main', 'undo');
    assert.equal(equippedOf(save, 'main'), 'undo', 'undo goes on main');
    assert.equal(equippedOf(save, 'three'), 'undo', 'favourite stays undo');
  },
  'the zoom bar’s marker shows how far in the view is: top all the way in, bottom all the way out (S465)': () => {
    const ui = document.createElement('div');
    let k = 1;
    const bar = attachZoomBar(ui, { area: () => AREAS.zoom, inness: () => k });
    bar.update();
    const mark = ui.children[0].children.find(c => c.className === 'zoom-mark');
    assert.equal(mark.style.top, '0%');
    k = 0.25; bar.update();
    assert.equal(mark.style.top, '75%');
  },
  'the zoom strip starts at the left edge, and the hologram’s small square inside its big one, clear of the round controls (S469, S470)': () => {
    assert.ok(AREAS.zoom.r <= 0.15, 'left edge');
    const { holo: big, holoSmall: small } = AREAS, l = wheelLayout(AREAS.right, W, H);
    assert.ok(small.l >= big.l && small.r <= big.r && small.t >= big.t && small.b <= big.b, 'small inside big');
    assert.ok(big.b * H < l.y - 142 * l.k);
  },
  'each box has a see-through level, stepped by the controls door: solid, two thirds, a third, hidden (S480, S481)': () => {
    const save = {}, seen = [];
    for (const name of ['left', 'right', 'zoom']) assert.equal(opacityOf(save, name), 1, 'solid at first');
    for (let i = 0; i < 4; i++) { stepOpacity(save, 'right'); seen.push(opacityOf(save, 'right')); }
    assert.deepEqual(seen.map(v => Math.round(v * 100)), [67, 33, 0, 100], 'steps round');
  },
  'scan hud shows count badge after scanning, toggles 2-square tray open/closed, and fires capsulize': () => {
    const ui = document.createElement('div'), list = [];
    let packed = 0;
    const hud = createScanHud(ui, { items: () => list, onCapsulize: () => { packed++; } });
    const [badge, tray] = ui.children;
    assert.ok(badge.className.includes('hide'), 'hidden at 0 scanned');
    assert.ok(!hud.isOpen && tray.className.includes('hide'));
    list.push('jeep');
    hud.update();
    assert.ok(!badge.className.includes('hide'), 'badge visible at 1');
    list.push('cruiser');
    hud.update();
    assert.equal(tray.children[0].children.length, 2, 'two scanned cards in grid');
    hud.toggle();
    assert.ok(hud.isOpen && !tray.className.includes('hide'));
    press(tray.children[1], 'click', { stopPropagation() {} });
    assert.equal(packed, 1, 'capsulize button fires');
    hud.close();
    assert.ok(!hud.isOpen && tray.className.includes('hide'));
    hud.dispose();
  },
});
