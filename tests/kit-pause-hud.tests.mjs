// Tests the top-right stats + pause HUD and pause menu modal (src/kit/controls/pause-hud.js).
import fixture from './helpers/fixture.cjs';
import { install, fire } from './helpers/fake-dom.mjs';

const { run, assert } = fixture;
install();
const { createPauseHud } = await import('../src/kit/controls/pause-hud.js');

run({
  'renders top-right stats pill and pause button, opens modal menu, and launches Controller overlay': () => {
    const ui = document.createElement('div');
    let stars = 12, openedController = 0;
    const hud = createPauseHud(ui, { stat: () => stars, onController: () => { openedController++; } });
    const [bar, modal] = ui.children;
    assert.equal(bar.className, 'top-hud');
    assert.equal(modal.tagName, 'DIALOG');
    assert.equal(modal.getAttribute('closedby'), 'any');
    const statVal = bar.children[0].children.find(c => c.className === 'top-stat-val');
    assert.equal(statVal.textContent, '12');
    stars = 25;
    hud.update();
    assert.equal(statVal.textContent, '25');
    const pauseBtn = bar.children.find(c => c.className === 'pause-btn');
    assert.equal(hud.isOpen, false);
    fire(pauseBtn, 'click');
    assert.equal(hud.isOpen, true);
    assert.equal(modal.getAttribute('open'), '');
    const menuItems = modal.children.find(c => c.className === 'pause-menu').children;
    assert.equal(menuItems.length, 1, 'menu has one option: Controller');
    fire(menuItems[0], 'click');
    assert.equal(hud.isOpen, false, 'selecting Controller closes pause modal');
    assert.equal(openedController, 1, 'triggers onController callback');
    fire(pauseBtn, 'click');
    assert.equal(hud.isOpen, true);
    const closeBtn = modal.children.find(c => c.className === 'pause-head').children.find(c => c.className === 'pause-close');
    fire(closeBtn, 'click');
    assert.equal(hud.isOpen, false, 'close button dismisses modal');
    hud.dispose();
    assert.equal(ui.children.length, 0);
  },
});
