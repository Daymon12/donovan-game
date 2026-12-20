// What his hands do on a landing site (S465, S468, S710): the round controls at the bottom right (controls/main-button.js). The main button
// is the right thumbstick with the tool in his hand: the scanner and the Force (scanner.js), digging or fences (hand-tools.js), or his
// blaster, which is the jeep's gun (kit/jeep-gun.js) with him as the turret: he turns to aim. A tap on one of the two favourites puts its
// tool there instead; held, a panel changes the favourite. The small button is always the jetpack, lit while held, or boosts what he drives.
// The zoom bar shows how far in the view is. The zoom is kept apart on foot, in a vehicle and in the ship (S471), the
// bar's emblem saying which; in the ship the zoom strip sets the height it flies at, until a tap on the emblem makes it zoom (and
// another makes it the height again, S472): stripZooms() says which. createHands(scene, s, game, { canvas, ui, follow }) gives
// { gun, gunStick, jet, swap(slot), pick(slot, tool), wire(stick), update(dtMs), dispose() }; wire(stick()) draws the round controls, told
// which right stick is the one to use now; without a canvas nothing is drawn (tests drive the rest).
import { attachZoomBar } from '../controls/pads.js';
import { attachMainButton } from '../controls/main-button.js';
import { areaOf, opacityOf, toolOf, equip, equippedOf } from '../controls/areas.js';
import { createToolPanel } from '../controls/tool-panel.js';
import { boostOf } from './flight.js';
import { createHandTools } from './hand-tools.js';
import { attachKeys, createGunStick, cameraAxes, RIGHT, ARROWS } from '../controls/stick.js';
import { createJeepGun, GUN } from '../jeep-gun.js';
import { ridden } from './ridden.js';

const GROUPS = Object.freeze({ foot: '🧑‍🚀', vehicle: '🚙', ship: '🚀' }); // (the emblem for each way he goes, S471)
// Where each starts before it was ever zoomed (on foot the place's own start; a vehicle and the ship a little and far farther out).
const START = Object.freeze({ vehicle: 1.25, ship: 2.2 });

// The blaster's turret is him: it turns him to aim, from about his chest (the jeep gun's muzzle, made his size). Its rounds fly
// faster than the jeep gun's and are a little bigger (S474).
const SIZE = 0.6;
export const BLASTER = Object.freeze({ ...GUN, speed: 1300, size: 9, color: '#7df9ff' });

export function createHands(scene, s, game, { canvas = null, ui = null, follow = null } = {}) {
  const save = game.save, player = s.player;
  // (not sat in a chair, nor gone inside another ship: the big ship's, S592)
  const onFoot = () => !s.aboard && !s.seated && s.player.isEnabled?.() !== false && !s.jeepKit?.driving && !ridden(s) && !s.walker.climbing;
  const rig = { position: player.position, rotation: { y: 0 }, scaling: { x: SIZE }, turret: { position: { z: 0 }, rotation: player.rotation } };
  const gun = createJeepGun(scene, rig, { gun: BLASTER, targets: () => s.enemies?.() ?? [],
    muzzle: () => player.explorer?.muzzle?.(), onFire: () => { tools.worked(); player.explorer?.shot?.(); } }); // (from his wrist, once his arm is up)
  const tools = createHandTools(scene, s, game, gun); // (S708: the blaster, digging or fences)
  const gunStick = createGunStick(tools, { view: () => cameraAxes(scene.activeCamera), from: () => player.position,
    ready: () => toolOf(save) !== 'scanner' && onFoot() && !s.force?.active,
    facing: () => ({ x: Math.sin(player.rotation.y), z: Math.cos(player.rotation.y) }) });
  const area = name => () => areaOf(save, name);
  // The small button: the jetpack on foot; driving or flying, a boost.
  const jet = { shown: () => onFoot() || !!boostOf(s), lit: () => !!s.walker.jetting,
    down: () => (onFoot() ? s.walker.jetpack(true) : boostOf(s)?.()), up: () => s.walker.jetpack(false) };
  const pick = (slot, tool) => { equip(save, slot, tool); game.keep(); };
  const swap = slot => pick('main', equippedOf(save, slot));
  const group = () => (s.aboard ? 'ship' : s.jeepKit?.driving || ridden(s) ? 'vehicle' : 'foot');
  let zoomInShip = false; // (S472: false, the strip sets the ship's height; true, it zooms)
  const stripZooms = () => group() !== 'ship' || zoomInShip;
  const zooms = () => ((save.controls ??= {}).zooms ??= {});
  const keepZoom = () => {
    if (!follow?.use) return;
    follow.reach(s.aboard ? s.camera.flying : s.camera.farthest); // (the site's own distances: the big ship's, S592)
    const g = group();
    follow.use(g, zooms(), s.camera.distance * (START[g] ?? 1));
  };
  const parts = [];
  if (canvas?.getBoundingClientRect && ui) {
    if (follow) parts.push(attachZoomBar(ui, { area: area('zoom'), inness: () => (stripZooms() ? follow.inness : s.flight.height),
      emblem: () => ({ icon: GROUPS[group()], lit: group() === 'ship' && zoomInShip }),
      onEmblem: () => { if (group() === 'ship') zoomInShip = !zoomInShip; }, alpha: () => opacityOf(save, 'zoom') }));
    parts.push({ dispose: attachKeys(globalThis.window, gunStick, RIGHT, { keys: ARROWS, boost: null }) });
  }
  function wire(stick) {
    const wheel = attachMainButton(canvas, ui, { area: area('right'), alpha: () => opacityOf(save, 'right'), stick, grabs: () => !!s.force?.active,
      tool: slot => equippedOf(save, slot), swap, open: slot => panel.open(slot), jet });
    const panel = createToolPanel(canvas, ui, { place: wheel.layout, current: slot => equippedOf(save, slot), pick });
    parts.push(wheel, panel);
  }
  return {
    gun,
    tools,
    pick,
    gunStick,
    jet,
    swap,
    wire,
    stripZooms,
    flipShipStrip: () => { if (group() === 'ship') zoomInShip = !zoomInShip; },
    update(dtMs) {
      keepZoom();
      player.gunMode = toolOf(save) === 'blaster' && onFoot(); // (the gun is chosen, S473)
      gunStick.update();
      player.gunAiming = player.gunMode && gun.firing; // (his arm comes up, the blaster grows out of the device, S490)
      gun.update(dtMs);
      tools.update(dtMs);
      parts.forEach(p => p.update?.());
    },
    dispose() {
      parts.forEach(p => p.dispose());
      gun.dispose();
      tools.dispose();
    },
  };
}
