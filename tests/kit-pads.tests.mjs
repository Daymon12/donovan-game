// Tests the pads and the zoom bar (src/kit/controls/pads.js, S465, S466, S468, S469): a finger put down in a pad is the pad's
// alone (the game behind never sees it), down() and up() follow it; each pad sits in its box and glows while lit; Space holds the
// jetpack pad; the zoom bar's marker shows how far in the view is. The areas' defaults and the right thumbstick's mode
// (src/kit/controls/areas.js): the zoom strip starts at the left edge, the pads at the right, probe is the mode until changed.
import fixture from './helpers/fixture.cjs';
import { install as installDom, fire as press } from './helpers/fake-dom.mjs';
const { run, assert } = fixture;
installDom();
const { attachPads, attachZoomBar } = await import('../src/kit/controls/pads.js');
const { createToolPanel, TOOL_ICONS } = await import('../src/kit/controls/tool-panel.js');
const { AREAS, toolOf, equip, equippedOf, stickModeOf, setStickMode, opacityOf, stepOpacity } = await import('../src/kit/controls/areas.js');

function world() {
  const listeners = {}, ui = document.createElement('div'), log = [];
  const target = { clientWidth: 1000, clientHeight: 800, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 800 }),
    addEventListener: (t, fn) => { (listeners[t] ??= []).push(fn); }, removeEventListener: (t, fn) => { listeners[t] = listeners[t].filter(f => f !== fn); } };
  const win = { addEventListener: (t, fn) => { (listeners['win-' + t] ??= []).push(fn); }, removeEventListener() {} };
  let lit = false;
  const pads = [{ name: 'jet', icon: 'J', area: () => AREAS.jet, down: () => { lit = true; log.push('down'); }, up: () => { lit = false; log.push('up'); },
    lit: () => lit }];
  const fire = (type, x, y, id = 1) => {
    let stopped = false;
    for (const fn of listeners[type] ?? []) fn({ pointerId: id, clientX: x, clientY: y, stopImmediatePropagation: () => { stopped = true; } });
    return stopped;
  };
  const key = (type, code) => (listeners['win-' + type] ?? []).forEach(fn => fn({ code, repeat: false, preventDefault() {} }));
  return { ui, log, fire, key, pads: attachPads(target, ui, pads, { win }) };
}
const inJet = [(AREAS.jet.l + AREAS.jet.r) / 2 * 1000, (AREAS.jet.t + AREAS.jet.b) / 2 * 800];

run({
  'a long press on a pad opens the panel of tools to its left; a tap on an emblem equips the pad with it and shuts it (S708, S709)': () => {
    const listeners = {}, ui = document.createElement('div'), save = {}, log = [];
    const target = { clientWidth: 1000, clientHeight: 800, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 800 }),
      addEventListener: (t, fn) => (listeners[t] ??= []).push(fn), removeEventListener() {} };
    let clock = 0;
    const tool = () => equippedOf(save, 'gun');
    const panel = createToolPanel(target, ui, { area: pad => AREAS[pad], current: pad => equippedOf(save, pad),
      pick: (pad, t) => { equip(save, pad, t); log.push(`${pad} ${t}`); } });
    const pads = attachPads(target, ui, [{ name: 'gun', area: () => AREAS.gun, down: () => log.push('down'), long: () => panel.open('gun'),
      face: () => ({ icon: TOOL_ICONS[tool()], look: `tool-${tool()}` }) }], { win: null, now: () => clock });
    const fire = type => (listeners[type] ?? []).forEach(fn => fn({ pointerId: 1, clientX: 940, clientY: 320, stopImmediatePropagation() {} }));
    const icon = () => ui.children.find(c => c.className.startsWith('pad pad-gun')).children[0];
    fire('pointerdown'); clock = 200; pads.update(); fire('pointerup'); clock = 900; pads.update();
    assert.equal(panel.isOpen, false, 'a short press only chooses the pad');
    fire('pointerdown'); clock = 1500; pads.update();
    assert.equal(panel.isOpen, true);
    fire('pointerup');
    const node = ui.children.find(c => c.className.startsWith('tool-panel'));
    assert.ok(parseFloat(node.style.right) > (1 - AREAS.gun.l) * 100, 'left of the pad');
    assert.deepEqual(panel.buttons.map(b => b.name), ['scanner', 'blaster', 'dig', 'fence']);
    press(panel.buttons[3].node, 'click', { stopPropagation() {} });
    pads.update();
    assert.equal(tool(), 'fence');
    assert.ok(!panel.isOpen && icon().className.includes('tool-fence'), 'the pad shows it');
    panel.open('probe');
    assert.equal(node.style.top, `${AREAS.probe.t * 100}%`, 'beside the pad it was opened from');
    fire('pointerdown');
    assert.ok(!panel.isOpen && tool() === 'fence', 'a finger anywhere else shuts it and changes nothing');
    assert.deepEqual(log, ['down', 'down', 'gun fence', 'down']);
  },
  'each pad is equipped with a tool: the scanner and the blaster at first; one already on the other pad swaps, so no tool is on both (S709)': () => {
    const save = {}, both = () => ['probe', 'gun'].map(pad => equippedOf(save, pad));
    assert.deepEqual([both(), toolOf(save)], [['scanner', 'blaster'], 'scanner']);
    equip(save, 'probe', 'dig');
    assert.deepEqual([both(), toolOf(save)], [['dig', 'blaster'], 'dig'], 'the pad in use says what is in his hand');
    equip(save, 'gun', 'dig');
    assert.deepEqual(both(), ['blaster', 'dig'], 'swapped');
    setStickMode(save, 'gun');
    assert.equal(toolOf(save), 'dig');
    equip(save, 'gun', 'banana');
    equip(save, 'jet', 'fence');
    assert.deepEqual(both(), ['blaster', 'dig'], 'only tools, and only on those two');
    save.controls.equipped = { probe: 'fence', gun: 'fence' };
    assert.deepEqual(both(), ['scanner', 'blaster'], 'a broken save starts over');
  },
  'a finger in a pad is its own: down when it lands, up when it lifts, and the game never sees it (S468)': () => {
    const w = world();
    assert.equal(w.fire('pointerdown', ...inJet), true, 'claimed');
    assert.deepEqual(w.log, ['down']);
    assert.equal(w.fire('pointermove', ...inJet), true);
    assert.equal(w.fire('pointerup', ...inJet), true);
    assert.deepEqual(w.log, ['down', 'up']);
    assert.equal(w.fire('pointerdown', 500, 400, 2), false, 'a finger elsewhere is the game’s');
  },
  'each pad sits in its box and glows while lit; Space holds the jetpack pad': () => {
    const w = world();
    w.pads.update();
    const node = w.ui.children.find(c => c.className.startsWith('pad pad-jet'));
    assert.equal(node.style.left, `${AREAS.jet.l * 100}%`);
    assert.ok(!node.className.includes('lit'));
    w.key('keydown', 'Space');
    w.pads.update();
    assert.ok(node.className.includes('lit'), 'held by Space');
    w.key('keyup', 'Space');
    assert.deepEqual(w.log, ['down', 'up']);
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
  'the zoom strip starts at the left edge and the pads at the right; the right thumbstick probes until changed (S466, S469)': () => {
    assert.ok(AREAS.zoom.r <= 0.15, 'left edge');
    for (const n of ['probe', 'gun', 'jet']) assert.ok(AREAS[n].l > 0.8, n);
    const { holo: big, holoSmall: small } = AREAS; // (S470: the hologram's small square starts inside its big one)
    assert.ok(small.l >= big.l && small.r <= big.r && small.t >= big.t && small.b <= big.b, 'small inside big');
    const save = {};
    assert.equal(stickModeOf(save), 'probe');
    setStickMode(save, 'gun');
    assert.equal(stickModeOf(save), 'gun');
    setStickMode(save, 'banana');
    assert.equal(stickModeOf(save), 'gun', 'only the known modes');
  },
  'each box has a see-through level, stepped by the controls door: solid, two thirds, a third, hidden; sticks start hidden until used (S480, S481)': () => {
    const save = {};
    assert.equal(opacityOf(save, 'jet'), 1, 'a pad starts solid');
    assert.equal(opacityOf(save, 'left'), 0, 'a stick starts hidden until a finger is on it');
    const seen = [];
    for (let i = 0; i < 4; i++) { stepOpacity(save, 'jet'); seen.push(opacityOf(save, 'jet')); }
    assert.deepEqual(seen.map(v => Math.round(v * 100)), [67, 33, 0, 100], 'steps round');
    stepOpacity(save, 'left');
    assert.equal(opacityOf(save, 'left'), 1, 'a stick shown solid');
    const w = world();
    w.pads.update();
    assert.ok(true);
  },
});
