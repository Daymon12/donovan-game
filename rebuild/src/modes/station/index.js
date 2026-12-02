// The space station (R6): the place the game opens into, with no title screen (S2, S49). The player runs around it
// with the same taps as everywhere: their ship is parked here with its slots in view in front of it (tap a slot to
// take out a crate, S52; where it can go glows while you carry it, S94), crates go on the floor spots, the pen keeps
// up to five chickens (pick one up, put it down and it walks home, S6, S35), the changing room changes their look
// (S55), the co-op dock waits empty with its gate sliding open as you come up (S50, S95) and Launch stays dark
// until space exists (S9, R7). Every move goes through core/home.js and is saved at once (home saves by itself,
// S21). Replaces the old game's title and lobby screens (src/screens.js); each planet's route there comes back as
// its place. What each tap does is in taps.js.
import { makePerson } from '../../kit/person.js';
import { buildShip } from '../../kit/ship/model.js';
import { starterShip, usable } from '../../kit/ship/parts.js';
import { createWalker } from '../../kit/walker.js';
import { makeFollowCamera, TUNING as CAMERA } from '../../kit/camera.js';
import { attachGestures } from '../../kit/controls/gestures.js';
import { homeOf, looseOf } from '../../core/home.js';
import { buildRoom } from './room.js';
import { createPen } from './pen.js';
import { createCargo } from './cargo.js';
import { createFeel } from './feel.js';
import { stationTaps, jacketColor } from './taps.js';
import { addLaunch } from './launch.js';
import { createDockGate } from './dock.js';
import { stationBlockers } from './solids.js';
import { TUNING } from './tuning.js';

// Where the thing in your hands can go glows (S94, no words needed, pillar P1): free white squares for a crate, the pen
// for a chicken. Each target node gets .glowing; it stays lit, steady (S109).
export function showWhereToGo(s, save) {
  const color = BABYLON.Color3.FromHexString(TUNING.glow.color);
  const lit = (node, on) => {
    node.glowing = on;
    if (node.pad) node.pad.material.emissiveColor = on ? color.scale(TUNING.glow.strength) : new BABYLON.Color3(0, 0, 0);
  };
  const crate = !!save.hands && !save.hands.who, hen = !!save.hands?.who;
  for (const spot of s.rooms.floor || []) lit(spot, crate && !s.station.floor.slots[spot.spot]);
  if (s.rooms.pen) lit(s.rooms.pen, hen);
}

function buildStation(scene, game) {
  const { lists, save } = game, station = homeOf(save);
  const room = buildRoom(scene, lists, station);
  const ship = buildShip(scene, usable(save.shipParts || []) ? save.shipParts : starterShip(), { cell: TUNING.ship.cell });
  ship.position.set(TUNING.ship.x, TUNING.ship.y, TUNING.ship.z);
  const player = makePerson(scene, { jacket: jacketColor(lists, save) });
  player.position.set(TUNING.start.x, 0, TUNING.start.z);
  const pen = createPen(scene, save.chickens);
  pen.sync(station.pen, { x: TUNING.ship.x, z: TUNING.ship.z + TUNING.slots.z }); // they walk home from the ship (S6)
  const cargo = createCargo(scene, { lists, save, station, player, spots: room.rooms.floor || [] });
  return { ...room, station, ship, player, pen, cargo, save, feel: createFeel(), aboard: false, dockGate: createDockGate(room.rooms.dock) };
}

export default {
  make() {
    let s = null, walker = null, follow = null;
    return {
      enter({ scene, canvas, ui, game, cleanup }) {
        s = buildStation(scene, game);
        s.blockers = stationBlockers(() => s?.dockGate, () => s.station.floor.slots, () => looseOf(s.station));
        walker = createWalker(s.player, { blockers: s.blockers });
        follow = makeFollowCamera(scene, s.player, { tuning: { ...CAMERA, ...TUNING.camera } });
        const actions = stationTaps(scene, game, s, walker);
        if (canvas?.getBoundingClientRect) cleanup(attachGestures(canvas, g => actions.handle(g)));
        if (ui) addLaunch(ui);
        s.actions = actions;
        actions.pinch(g => follow.zoom(g.scale)); // (pinch or wheel zooms the view, S113)
        s.sound = game.sound;
      },
      update(dtMs) {
        if (s) showWhereToGo(s, s.save);
        s?.actions?.touch.update(dtMs);
        walker?.update(dtMs);
        s?.pen.update(dtMs);
        s?.dockGate.update(dtMs, s.player, s.sound);
        s?.feel.update(dtMs);
        s?.force?.update(dtMs);
        follow?.update(dtMs);
      },
      exit() {
        s = walker = follow = null;
      },
      // For tests and the smoke page: the station's parts.
      get camera() {
        return follow;
      },
      get parts() {
        return s;
      },
    };
  },
};
