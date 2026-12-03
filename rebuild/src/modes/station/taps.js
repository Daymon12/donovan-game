// What each gesture does in the station (guardrail G25): tap a thing to walk over and act on it, and every move goes
// through core/home.js and is saved at once. Tap the ship with empty hands to climb in, tap anywhere to climb out
// (S51). Hold a crate or a chicken and the force lifts it, to drag, tap somewhere or delete (S111, the kit's force). A move that
// cannot happen shakes the thing that refused it (feel.js). Press and hold the floor and the jetpack follows the finger
// (S101, the kit's one way, the same in every place).
import { addTouch } from '../../kit/controls/touch.js';
import { createActions, scenePicker, addJetpack } from '../../kit/controls/actions.js';
import { fromShip, intoShip, ontoSpot, fromSpot, fromPen, intoPen, fromFloor, nextSkin } from '../../core/home.js';
import { penRoute, padRoute, standBy } from './solids.js';
import { stationSignals } from './touch.js';
import { createForce, addForce } from '../../kit/controls/force.js';
import { createChoices } from '../../kit/controls/choices.js';
import { stationLifting } from './lift.js';
import { deckLadders } from './deck.js';
import { TUNING } from './tuning.js';

const jacketOf = (lists, save) => (lists.has('skins', save.skin) ? lists.get('skins', save.skin) : lists.all('skins')[0]).jacket;
export const jacketColor = jacketOf;

function helpers(game, s, walker) {
  const { save } = game, here = s.station, feel = s.feel;
  const done = (ok, refused) => {
    if (ok) { game.keep(); s.cargo.refresh(); s.pen.sync(here.pen, s.player.position); } else feel.shake(refused);
    return ok;
  };
  const go = (where, then, refused) => {
    const to = where.position || where; // (the pen has one way in, so a trip in or out goes through its gap)
    walker.goTo(to, () => done(then(), refused), penRoute(s.player.position, to, s.layout));
  };
  const climb = into => {
    s.aboard = into;
    s.player.setEnabled(!into);
    if (!into) s.player.position.set(s.layout.shipFront().x, 0, s.layout.shipFront().z);
  };
  return { done, go, climb };
}

// ui and canvas: where the choices beside the player are drawn (S117).
export function stationTaps(scene, game, s, walker, { ui = null, canvas = null } = {}) {
  const { lists, save } = game, here = s.station, sound = game.sound || {};
  const { go, climb } = helpers(game, s, walker);
  // A floor tap close to any of these reaches it (small fingers, B17; the gaps between white squares, B20).
  const nearby = () => [...s.pen.nodes(), ...s.cargo.nodes().filter(n => n.kind), ...(s.rooms.floor || []), ...s.rooms.deck.ladders];
  const actions = createActions(scenePicker(scene), { nearby });
  actions.touch = addTouch(actions, stationSignals(scene)); // (S108: a finger on a thing lights it)
  const pickFloor = (x, y) => { const r = scene.pick(x, y, m => m.name === 'floor'); return r?.hit ? r.pickedPoint : null; };
  const force = createForce({ player: s.player, walker, find: g => actions.find(g), pickFloor, rules: stationLifting({ game, s }), tuning: TUNING.force,
    choices: ui ? createChoices({ ui, scene, canvas, target: s.player }) : null });
  s.force = force;
  const heard = (ok, play) => { if (ok) play?.(); return ok; };
  const on = (kind, { tap, ...rest }) => actions.on(kind, {
    ...rest,
    tap: target => {
      if (s.aboard && kind !== 'ship') climb(false);
      return tap?.(target);
    },
  });
  const toPen = point => go(point, () => heard(intoPen(save, here), () => sound.cluck?.()), s.rooms.pen);
  const walk = point => walker.goTo(point, null, [...penRoute(s.player.position, point, s.layout), ...padRoute(s.player.position, point, s.layout)]);
  // A long press on a building or the ship lifts it (S122): id is its place in the layout, node what floats.
  const lifting = (id, node = s.rooms[id]) => ({ gesture }) => force.begin({ kind: 'building', id, node }, gesture);
  on('ground', { tap: ({ point }) => (save.hands?.who ? toPen(point) : walk(point)) });
  on('pen', {
    tap: ({ point }) => (save.hands?.who ? toPen(point) : walk(point)),
    hold: ({ gesture }) => lifting('pen')({ gesture }), // (a long press on the pen's fence or floor lifts the pen, S122)
  });
  on('ship', {
    tap: () => {
      if (s.aboard) return climb(false);
      if (save.hands) return go(s.layout.shipFront(), () => intoShip(save, lists, here), s.ship); // (to its tail: the pad is raised)
      return walker.goTo(s.layout.shipFront(), () => climb(true));
    },
    hold: ({ gesture }) => !s.aboard && lifting('ship', s.ship)({ gesture }),
  });
  on('slot', {
    // (in front of the slot, not on it, S110)
    tap: ({ node }) => go(s.layout.slotStand(node.slot, save.ship.slots.length, TUNING.slots.stand),
      () => (save.hands ? intoShip(save, lists, here) : fromShip(save, node.slot, here)), save.hands ? s.ship : node),
    hold: ({ node, gesture }) => save.ship.slots[node.slot] && force.begin({ kind: 'slot', node }, gesture),
  });
  // In front of the spot or the crate, never inside it (S110). A crate is on a spot or loose on the open floor.
  const spot = ({ node }) => go(standBy(s.rooms.floor[node.spot].position, TUNING.spots.stand),
    () => heard(save.hands ? ontoSpot(save, node.spot, here) : fromSpot(save, node.spot, here), () => sound.drum?.(true, 0.2)), s.rooms.floor[node.spot]);
  const crate = ({ node }) => (node.spot !== undefined ? spot({ node })
    : go(standBy(node.position, TUNING.spots.stand), () => heard(!save.hands && fromFloor(save, node.loose, here), () => sound.drum?.(true, 0.2)), node));
  on('spot', { tap: spot });
  on('crate', { tap: crate, hold: ({ node, gesture }) => force.begin({ kind: 'crate', node }, gesture) });
  on('chicken', {
    tap: ({ node }) => go(node, () => heard(fromPen(save, node.who, here), () => sound.bawk?.(0.25, 1.2)), node),
    hold: ({ node, gesture }) => force.begin({ kind: 'chicken', node }, gesture),
  });
  // The pad and its stairs are the ship's: walk onto them, or a long press lifts the whole ship (S125).
  on('pad', { tap: ({ point }) => walk(point), hold: ({ gesture }) => lifting('ship', s.ship)({ gesture }) });
  // A ladder: walk to its foot (or its top edge from the deck) and climb, as running into it does (S125). The deck sends
  // him to the nearer ladder when he is below it, and walks him about when he is up there.
  const ladders = deckLadders();
  const above = point => point.y >= s.player.position.y + 30; // (a tap above his middle, on the ladder)
  const toLadder = (l, point) => {
    if (walker.climbing) return point ? walker.climbTo(point.y) : walker.climbWay(1); // (to where he tapped on the ladder, and stop)
    return toFoot(l, point);
  };
  const toFoot = (l, point) => walker.goTo(s.player.position.y >= l.height - 5 ? l.edge : l.base, () => walker.climb(l, point?.y ?? null));
  on('ladder', { tap: ({ node, point }) => toLadder(node.ladder, point) });
  // Tapping him or the deck's edge while he climbs is a tap on the ladder.
  actions.on('person', { tap: ({ point }) => (walker.climbing ? walker.climbWay(above(point) ? 1 : -1) : walk(point)) });
  on('deck', {
    tap: ({ point }) => {
      if (walker.climbing) return walker.climbWay(above(point) ? 1 : -1);
      if (s.player.position.y >= TUNING.deck.y - 5) return walk(point);
      const here = s.player.position;
      return toLadder(ladders.sort((a, b) => Math.hypot(a.x - here.x, a.at.z - here.z) - Math.hypot(b.x - here.x, b.at.z - here.z))[0]);
    },
  });
  on('dock', { hold: ({ gesture }) => lifting('dock')({ gesture }) });
  on('changing-room', {
    hold: ({ gesture }) => lifting('changing-room')({ gesture }),
    tap: () => go(s.rooms['changing-room'], () => {
      nextSkin(save, lists);
      s.player.jacket.diffuseColor = BABYLON.Color3.FromHexString(jacketOf(lists, save));
      return true;
    }),
  });
  return addForce(addJetpack(actions, walker, { canFly: () => !s.aboard }), force);
}
