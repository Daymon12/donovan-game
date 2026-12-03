// The space station (R6): the place the game opens into, with no title screen (S2, S49). The player runs around it
// with the same taps as everywhere: their ship is parked here with its slots in view in front of it (tap a slot to
// take out a crate, S52; crates go on the floor spots, the pen keeps
// up to five chickens (pick one up, put it down and it walks home, S6, S35), the changing room changes their look
// (S55), the co-op dock waits empty with its gate sliding open as you come up (S50, S95) and Launch stays dark
// until space exists (S9, R7). Three practice targets stand on the floor for the jeep's chicken to shoot
// (S189). Every move goes through core/home.js and is saved at once (home saves by itself,
// S21). Replaces the old game's title and lobby screens (src/screens.js); each planet's route there comes back as
// its place. What each tap does is in taps.js.
import { makePerson } from '../../kit/person.js';
import { buildShip } from '../../kit/ship/model.js';
import { BAY, buildHangarShip } from '../../kit/ship/hangar.js';
import { starterShip, usable } from '../../kit/ship/parts.js';
import { createWalker } from '../../kit/walker.js';
import { makeFollowCamera, TUNING as CAMERA } from '../../kit/camera.js';
import { attachGestures } from '../../kit/controls/gestures.js';
import { homeOf, looseOf } from '../../core/home.js';
import { buildRoom } from './room.js';
import { buildScaffold } from '../../kit/site/scaffold.js';
import { createPen } from '../../kit/site/pen.js';
import { createCargo } from '../../kit/site/cargo.js';
import { createFeel } from '../../kit/site/feel.js';
import { stationTaps, jacketColor } from '../../kit/site/taps.js';
import { addLaunch } from './launch.js';
import { createDockGate } from '../../kit/site/dock.js';
import { stationBlockers } from '../../kit/site/solids.js';
import { addShuttleCollision } from '../../kit/site/ship-physics.js';
import { createLayout } from '../../kit/site/layout.js';
import { createStationJeep } from '../../kit/site/jeep.js';
import { createTargets } from '../../kit/site/targets.js';
import { createDoors } from './doors.js';
import { createFollowers, jeepHen } from '../../kit/site/follower.js';
import { createFlock } from '../../kit/site/flock.js';
import { createJeepFlock } from '../../kit/site/jeep-flock.js';
import { createStationTrailer } from '../../kit/site/trailer.js';
import { createStationParkingPads } from '../../kit/site/parking-pads.js';
import { createParking } from '../../kit/site/jeep-park.js';
import { createLoading } from '../../kit/site/loading.js';
import { createFlight } from '../../kit/site/flight.js';
import { createInspection } from '../../kit/site/inspection.js';
import { snapLoose } from '../../kit/site/snap.js';
import { TUNING } from './tuning.js';

function buildStation(scene, game) {
  const { lists, save } = game, station = homeOf(save);
  let ship = null; // (built below: the layout asks how long it is)
  const layout = createLayout(station, () => save.ship.slots.length, () => ship?.size ?? { w: 286, h: 2 * BAY.d * TUNING.ship.cell / 40 },
    () => ship?.parts.length ? 70 : TUNING.hold.jeepDepth, () => !ship?.parts.length);
  const room = buildRoom(scene, lists, station, layout);
  // The starter ship has the hangar look (S136); a ship the player built keeps its own parts.
  ship = usable(save.shipParts || []) ? buildShip(scene, save.shipParts, { cell: TUNING.ship.cell })
    : buildHangarShip(scene, { cell: TUNING.ship.cell, drop: TUNING.ship.y + BAY.hinge * TUNING.ship.cell / 40 });
  ship.position.y = TUNING.ship.y;
  // A saved spot the ship no longer fits (it grew, S137): it goes back to its own place rather than half out of the room.
  if (station.layout?.ship && !layout.fits('ship', layout.get('ship'))) delete station.layout.ship;
  layout.apply('ship', ship);
  const player = makePerson(scene, { jacket: jacketColor(lists, save) });
  player.position.set(TUNING.start.x, 0, TUNING.start.z);
  const pen = createPen(scene, save.chickens, { layout });
  pen.sync(station.pen, layout.shipFront()); // they walk home from the ship (S6)
  ship.bay.set(true, true); // (the bin starts open: a new player sees the circles)
  const cargo = createCargo(scene, { lists, save, station, player, spots: room.rooms.floor || [], layout, binOpen: () => ship.bay.open });
  return { ...room, station, layout, ship, player, pen, cargo, save, feel: createFeel(), aboard: false, dockGate: createDockGate(room.rooms.dock, layout) };
}

export default {
  make() {
    let s = null, walker = null, follow = null;
    return {
      enter({ scene, canvas, ui, game, cleanup }) {
        s = buildStation(scene, game);
        const starter = s.ship.parts.length === 0;
        s.blockers = stationBlockers(() => s?.dockGate, () => s.station.floor.slots, () => looseOf(s.station), s.layout, starter);
        if (starter) addShuttleCollision(s.blockers, s);
        s.scaffold = starter ? buildScaffold(scene, s) : null;
        walker = createWalker(s.player, { blockers: s.blockers, ladders: s.scaffold ? [s.scaffold.ladder.ladder] : [] });
        s.walker = walker; // (the landing sends him along the scaffold, loading.js)
        s.targets = createTargets(scene, s.blockers); // (for the jeep's chicken to shoot, S189)
        s.doors = createDoors(scene, game); // (to the old game's levels, S208)
        s.followers = createFollowers(scene, s); // (chickens following him on foot, S186)
        s.jeepKit = createStationJeep(scene, s, walker, () => jacketColor(game.lists, game.save));
        s.jeepKit.park = createParking({ scene, s, game, kit: s.jeepKit });
        s.jeepKit.park.restore();
        s.jeepHen = jeepHen({ s, kit: s.jeepKit, followers: s.followers });
        s.flock = createFlock(s, game);
        s.trailer = createStationTrailer(scene, s, game);
        s.jeepFlock = createJeepFlock(scene, s, game);
        s.loading = createLoading({ scene, s, game });
        s.flight = createFlight({ s });
        s.inspection = createInspection(scene, s, game.lists);
        s.parkingPads = createStationParkingPads(scene, s);
        if (snapLoose(game, s)) s.cargo.refresh(); // (crates lying close to a circle are in it)
        // (aboard, the camera rises with the ship as it flies up, S176)
        const height = () => (s.aboard ? s.ship.position.y - TUNING.ship.y : 0);
        follow = makeFollowCamera(scene, s.player, { tuning: { ...CAMERA, ...TUNING.camera }, height });
        const actions = stationTaps(scene, game, s, walker, { ui, canvas });
        if (canvas?.getBoundingClientRect) cleanup(attachGestures(canvas, g => actions.handle(g)));
        if (ui) addLaunch(ui);
        s.actions = actions;
        actions.pinch(g => follow.zoom(g.scale)); // (pinch or wheel zooms the view, S113)
        s.sound = game.sound;
      },
      update(dtMs) {
        s?.actions?.touch.update(dtMs);
        if (!s?.aboard && !s?.exiting) walker?.update(dtMs);
        s?.jeepKit?.update(dtMs);
        s?.jeepKit?.park?.update(dtMs);
        s?.trailer.update();
        s?.parkingPads.update();
        s?.flight?.update(dtMs);
        s?.loading?.update(dtMs);
        s?.pen.update(dtMs);
        s?.targets?.update(dtMs);
        s?.doors?.update(dtMs);
        s?.jeepHen?.update();
        s?.flock.update(dtMs);
        s?.jeepFlock.update(dtMs);
        s?.followers?.update(dtMs);
        s?.ship.hinges.forEach(h => h.update(dtMs));
        s?.dockGate.update(dtMs, s.player, s.sound);
        s?.feel.update(dtMs);
        s?.force?.update(dtMs);
        s?.scaffold?.update();
        follow?.reach(s?.aboard ? TUNING.camera.flying : TUNING.camera.farthest);
        if (s?.ship.pilot) { // (he sits in the cockpit while he is aboard, in his own jacket, S174)
          s.ship.pilot.setEnabled(!!s.aboard);
          s.ship.pilot.jacket.diffuseColor = s.player.jacket.diffuseColor;
        }
        follow?.update(dtMs);
        s?.inspection.update();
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
