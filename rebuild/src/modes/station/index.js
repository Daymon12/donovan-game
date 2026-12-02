// The space station (R6): the place the game opens into, with no title screen (S2, S49). The player runs around it
// with the same taps as everywhere: their ship is parked here with its slots in view in front of it (tap a slot to
// take out a crate, S52; where it can go glows while you carry it, S94), crates go on the floor spots, the pen keeps
// up to five chickens (pick one up, put it down and it walks home, S6, S35), the changing room changes their look
// (S55), the co-op dock waits dark (S50) and Launch stays dark until space exists (S9, R7). Every move goes through
// core/home.js and is saved at once (home saves by itself, S21). Replaces the old game's title and lobby screens
// (src/screens.js); each planet's route there comes back as its place.
import { makePerson } from '../../kit/person.js';
import { buildShip } from '../../kit/ship/model.js';
import { starterShip, usable } from '../../kit/ship/parts.js';
import { createWalker } from '../../kit/walker.js';
import { makeFollowCamera } from '../../kit/camera.js';
import { attachGestures } from '../../kit/controls/gestures.js';
import { createActions, scenePicker } from '../../kit/controls/actions.js';
import { homeOf, fromShip, intoShip, ontoSpot, fromSpot, fromPen, intoPen, nextSkin } from '../../core/home.js';
import { buildRoom } from './room.js';
import { createPen } from './pen.js';
import { createCargo, slotX } from './cargo.js';
import { addLaunch } from './launch.js';
import { TUNING } from './tuning.js';

const shipFront = () => ({ x: TUNING.ship.x, z: TUNING.ship.z + TUNING.slots.z - TUNING.slots.pad });

// Where the thing in your hands can go glows (S94, no words needed, pillar P1): free white squares for a crate, the pen
// for a chicken. Each target node gets .glowing; pulse is 0 to 1.
export function showWhereToGo(s, save, pulse) {
  const color = BABYLON.Color3.FromHexString(TUNING.glow.color);
  const lit = (node, on) => {
    node.glowing = on;
    if (node.pad) node.pad.material.emissiveColor = on ? color.scale(0.25 + 0.35 * pulse) : new BABYLON.Color3(0, 0, 0);
  };
  const crate = !!save.hands && !save.hands.who, hen = !!save.hands?.who;
  for (const spot of s.rooms.floor || []) lit(spot, crate && !s.station.floor.slots[spot.spot]);
  if (s.rooms.pen) lit(s.rooms.pen, hen);
}

const jacketOf = (lists, save) => (lists.has('skins', save.skin) ? lists.get('skins', save.skin) : lists.all('skins')[0]).jacket;

function buildStation(scene, game) {
  const { lists, save } = game, station = homeOf(save);
  const room = buildRoom(scene, lists, station);
  const ship = buildShip(scene, usable(save.shipParts || []) ? save.shipParts : starterShip(), { cell: TUNING.ship.cell });
  ship.position.set(TUNING.ship.x, TUNING.ship.y, TUNING.ship.z);
  const player = makePerson(scene, { jacket: jacketOf(lists, save) });
  player.position.set(TUNING.start.x, 0, TUNING.start.z);
  const pen = createPen(scene, save.chickens);
  pen.sync(station.pen, { x: TUNING.ship.x, z: TUNING.ship.z + TUNING.slots.z }); // they walk home from the ship (S6)
  const cargo = createCargo(scene, { lists, save, station, player, spots: room.rooms.floor || [] });
  return { ...room, station, ship, player, pen, cargo, save };
}

// What each tap does in the station (guardrail G25): walk over, then make the move in the save.
function stationActions(scene, game, s, walker) {
  const { lists, save } = game, here = s.station;
  // A floor tap close to any of these reaches it (small fingers, B17; the gaps between white squares, B20).
  const nearby = () => [...s.pen.nodes(), ...s.cargo.nodes().filter(n => n.kind), ...(s.rooms.floor || [])];
  const actions = createActions(scenePicker(scene), { nearby });
  const done = ok => { if (ok) { game.keep(); s.cargo.refresh(); s.pen.sync(here.pen, s.player.position); } return ok; };
  const go = (where, then) => walker.goTo(where.position || where, () => done(then()));
  const sound = game.sound || {};
  const heard = (ok, play) => { if (ok) play?.(); return ok; };
  actions.on('ground', {
    tap: ({ point }) => (save.hands?.who ? go(point, () => heard(intoPen(save, here), () => sound.flap?.())) : walker.goTo(point)),
  });
  actions.on('ship', {
    tap: () => (save.hands ? go(s.ship.position, () => intoShip(save, lists, here)) : walker.goTo(shipFront())),
  });
  actions.on('slot', {
    tap: ({ node }) => {
      const at = { x: slotX(node.slot, save.ship.slots.length), z: TUNING.ship.z + TUNING.slots.z };
      go(at, () => (save.hands ? intoShip(save, lists, here) : fromShip(save, node.slot, here)));
    },
  });
  const spot = ({ node }) => go(s.rooms.floor[node.spot],
    () => heard(save.hands ? ontoSpot(save, node.spot, here) : fromSpot(save, node.spot, here), () => sound.drum?.(true, 0.2)));
  actions.on('spot', { tap: spot });
  actions.on('crate', { tap: spot });
  actions.on('chicken', { tap: ({ node }) => go(node, () => heard(fromPen(save, node.who, here), () => sound.bawk?.(0.25, 1.2))) });
  actions.on('pen', { tap: ({ point }) => (save.hands?.who ? go(point, () => heard(intoPen(save, here), () => sound.cluck?.())) : walker.goTo(point)) });
  actions.on('changing-room', {
    tap: () => go(s.rooms['changing-room'], () => {
      nextSkin(save, lists);
      s.player.jacket.diffuseColor = BABYLON.Color3.FromHexString(jacketOf(lists, save));
      return true;
    }),
  });
  actions.on('person', { hold: () => walker.jetpack(true), holdEnd: () => walker.jetpack(false) });
  return actions;
}

export default {
  make() {
    let s = null, walker = null, follow = null;
    return {
      enter({ scene, canvas, ui, game, cleanup }) {
        s = buildStation(scene, game);
        walker = createWalker(s.player);
        follow = makeFollowCamera(scene, s.player);
        const actions = stationActions(scene, game, s, walker);
        if (canvas?.getBoundingClientRect) cleanup(attachGestures(canvas, g => actions.handle(g)));
        if (ui) addLaunch(ui);
        s.actions = actions;
      },
      update(dtMs) {
        if (s) showWhereToGo(s, s.save, (Math.sin((s.clock = (s.clock || 0) + dtMs) / TUNING.glow.pulseMs * Math.PI * 2) + 1) / 2);
        walker?.update(dtMs);
        s?.pen.update(dtMs);
        follow?.update(dtMs);
      },
      exit() {
        s = walker = follow = null;
      },
      // For tests and the smoke page: the station's parts.
      get parts() {
        return s;
      },
    };
  },
};
