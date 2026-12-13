// What his hands do on a landing site (S465, S466, S468): the jetpack pad lights the jetpack while held (the left thumbstick only
// walks now); the probe and gun pads choose what the right thumbstick does (kept in the save): probe, the scanner and the Force; gun,
// it aims and fires his blaster at the practice targets and the enemies (the jeep's gun, kit/jeep-gun.js, with him as the turret: he
// turns to aim). The zoom bar shows how far in the view is. createHands(scene, s, game, { canvas, ui, follow }) gives
// { gun, gunStick, update(dtMs), dispose() }; without a canvas the pads are not drawn (tests drive gun and gunStick).
import { attachPads, attachZoomBar } from '../controls/pads.js';
import { areaOf, stickModeOf, setStickMode } from '../controls/areas.js';
import { attachStick, attachKeys, createGunStick, cameraAxes, RIGHT, ARROWS } from '../controls/stick.js';
import { createJeepGun } from '../jeep-gun.js';

// The blaster's turret is him: it turns him to aim, from about his chest (the jeep gun's muzzle, made his size).
const SIZE = 0.6;

export function createHands(scene, s, game, { canvas = null, ui = null, follow = null } = {}) {
  const save = game.save, player = s.player;
  const onFoot = () => !s.aboard && !s.jeepKit?.driving && !s.tractor?.driving && !s.walker.climbing;
  const rig = { position: player.position, rotation: { y: 0 }, scaling: { x: SIZE }, turret: { position: { z: 0 }, rotation: player.rotation } };
  const gun = createJeepGun(scene, rig, { targets: () => [...(s.targets?.list?.() ?? []), ...(s.enemies?.() ?? [])] });
  const gunStick = createGunStick(gun, { view: () => cameraAxes(scene.activeCamera), from: () => player.position,
    ready: () => stickModeOf(save) === 'gun' && onFoot() && !s.force?.active });
  const choose = mode => () => { if (stickModeOf(save) !== mode) { setStickMode(save, mode); game.keep(); } };
  const jet = on => () => (on ? onFoot() && s.walker.jetpack(true) : s.walker.jetpack(false));
  const area = name => () => areaOf(save, name);
  const pads = [
    { name: 'probe', icon: '📡', area: area('probe'), down: choose('probe'), lit: () => stickModeOf(save) === 'probe' },
    { name: 'gun', icon: '🎯', area: area('gun'), down: choose('gun'), lit: () => stickModeOf(save) === 'gun' },
    { name: 'jet', icon: '🔥', area: area('jet'), down: jet(true), up: jet(false), lit: () => !!s.walker.jetting, shown: onFoot },
  ];
  const parts = [];
  if (canvas?.getBoundingClientRect && ui) {
    parts.push(attachPads(canvas, ui, pads));
    if (follow) parts.push(attachZoomBar(ui, { area: area('zoom'), inness: () => follow.inness }));
    const off = [attachStick(canvas, ui, gunStick, RIGHT, { area: area('right') }),
      attachKeys(globalThis.window, gunStick, RIGHT, { keys: ARROWS, boost: null })];
    parts.push({ update() {}, dispose: () => off.forEach(f => f()) });
  }
  return {
    gun,
    gunStick,
    pads,
    update(dtMs) {
      gunStick.update();
      gun.update(dtMs);
      parts.forEach(p => p.update?.());
    },
    dispose() {
      parts.forEach(p => p.dispose());
      gun.dispose();
    },
  };
}
