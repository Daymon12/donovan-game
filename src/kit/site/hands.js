// What his hands do on a landing site (S465, S466, S468): the jetpack pad lights the jetpack while held (the left thumbstick only
// walks now); the probe and gun pads choose what the right thumbstick does (kept in the save): probe, the scanner and the Force; gun,
// it aims and fires his blaster at the practice targets and the enemies (the jeep's gun, kit/jeep-gun.js, with him as the turret: he
// turns to aim). The zoom bar shows how far in the view is. The zoom is kept apart on foot, in a vehicle and in the ship (S471), the
// bar's emblem saying which; in the ship the zoom strip sets the height it flies at, until a tap on the emblem makes it zoom (and
// another makes it the height again, S472): stripZooms() says which. createHands(scene, s, game, { canvas, ui, follow }) gives
// { gun, gunStick, update(dtMs), dispose() }; without a canvas the pads are not drawn (tests drive gun and gunStick).
import { attachPads, attachZoomBar } from '../controls/pads.js';
import { areaOf, stickModeOf, setStickMode, opacityOf } from '../controls/areas.js';
import { attachStick, attachKeys, createGunStick, cameraAxes, RIGHT, ARROWS } from '../controls/stick.js';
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
  const gun = createJeepGun(scene, rig, { gun: BLASTER, targets: () => [...(s.targets?.list?.() ?? []), ...(s.enemies?.() ?? [])],
    muzzle: () => player.explorer?.muzzle?.(), onFire: () => player.explorer?.shot?.() }); // (from his wrist, once his arm is up)
  const gunStick = createGunStick(gun, { view: () => cameraAxes(scene.activeCamera), from: () => player.position,
    ready: () => stickModeOf(save) === 'gun' && onFoot() && !s.force?.active });
  const choose = mode => () => { if (stickModeOf(save) !== mode) { setStickMode(save, mode); game.keep(); } };
  const jet = on => () => (on ? onFoot() && s.walker.jetpack(true) : s.walker.jetpack(false));
  const area = name => () => areaOf(save, name);
  const pads = [
    { name: 'probe', icon: '📡', area: area('probe'), alpha: () => opacityOf(save, 'probe'), down: choose('probe'), lit: () => stickModeOf(save) === 'probe' },
    { name: 'gun', icon: '🎯', area: area('gun'), alpha: () => opacityOf(save, 'gun'), down: choose('gun'), lit: () => stickModeOf(save) === 'gun' },
    { name: 'jet', icon: '🔥', area: area('jet'), alpha: () => opacityOf(save, 'jet'), down: jet(true), up: jet(false),
      lit: () => !!s.walker.jetting, shown: onFoot },
  ];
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
    parts.push(attachPads(canvas, ui, pads));
    if (follow) parts.push(attachZoomBar(ui, { area: area('zoom'), inness: () => (stripZooms() ? follow.inness : s.flight.height),
      emblem: () => ({ icon: GROUPS[group()], lit: group() === 'ship' && zoomInShip }),
      onEmblem: () => { if (group() === 'ship') zoomInShip = !zoomInShip; }, alpha: () => opacityOf(save, 'zoom') }));
    const off = [attachStick(canvas, ui, gunStick, RIGHT, { area: area('right'), rest: () => opacityOf(save, 'right') }),
      attachKeys(globalThis.window, gunStick, RIGHT, { keys: ARROWS, boost: null })];
    parts.push({ update: () => off[0].refresh(), dispose: () => off.forEach(f => f()) });
  }
  return {
    gun,
    gunStick,
    pads,
    stripZooms,
    flipShipStrip: () => { if (group() === 'ship') zoomInShip = !zoomInShip; },
    update(dtMs) {
      keepZoom();
      player.gunMode = stickModeOf(save) === 'gun' && onFoot(); // (the gun is chosen, S473)
      gunStick.update();
      player.gunAiming = player.gunMode && gunStick.active && gun.firing; // (his arm comes up, the blaster grows out of the device, S490)
      gun.update(dtMs);
      parts.forEach(p => p.update?.());
    },
    dispose() {
      parts.forEach(p => p.dispose());
      gun.dispose();
    },
  };
}
