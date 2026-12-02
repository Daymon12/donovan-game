// What each gesture does in the station (guardrail G25): tap a thing to walk over and act on it, and every move goes
// through core/home.js and is saved at once. Tap the ship with empty hands to climb in, tap anywhere to climb out
// (S51). Hold a slot or a floor crate and it wiggles; tap it again to throw it away, or tap anything else to stop
// (S79). A move that cannot happen shakes the thing that refused it (feel.js). Tap where to go, then press and hold on the
// floor to jetpack there (S97, the kit's one way, the same in every place).
import { addTouch } from '../../kit/controls/touch.js';
import { createActions, scenePicker, addJetpack } from '../../kit/controls/actions.js';
import { fromShip, intoShip, ontoSpot, fromSpot, fromPen, intoPen, nextSkin, throwAway } from '../../core/home.js';
import { slotX } from './cargo.js';
import { penRoute, standBy } from './solids.js';
import { stationSignals } from './touch.js';
import { TUNING } from './tuning.js';

export const shipFront = () => ({ x: TUNING.ship.x, z: TUNING.ship.z + TUNING.slots.z - TUNING.slots.pad });
const jacketOf = (lists, save) => (lists.has('skins', save.skin) ? lists.get('skins', save.skin) : lists.all('skins')[0]).jacket;
export const jacketColor = jacketOf;

// The node a wiggle target is drawn as right now: a ship slot's pad, or the crate on a floor spot.
export function wiggleNode(s, { where, i }) {
  const nodes = s.cargo.nodes();
  return where === 'ship' ? nodes.find(n => n.kind === 'slot' && n.slot === i) : nodes.find(n => n.kind === 'crate' && n.spot === i);
}

function helpers(game, s, walker) {
  const { save } = game, here = s.station, feel = s.feel;
  const done = (ok, refused) => {
    if (ok) { game.keep(); s.cargo.refresh(); s.pen.sync(here.pen, s.player.position); } else feel.shake(refused);
    return ok;
  };
  const go = (where, then, refused) => {
    const to = where.position || where; // (the pen has one way in, so a trip in or out goes through its gap)
    walker.goTo(to, () => done(then(), refused), penRoute(s.player.position, to));
  };
  const climb = into => {
    s.aboard = into;
    s.player.setEnabled(!into);
    if (!into) s.player.position.set(shipFront().x, 0, shipFront().z);
  };
  // The tap after a hold: the wiggling thing again throws it away; anything else just stops the wiggle.
  const wiggleTap = (kind, node) => {
    const w = feel.wiggling, i = kind === 'slot' ? node?.slot : node?.spot;
    feel.wiggle(null);
    if (w.where !== (kind === 'slot' ? 'ship' : 'spot') || w.i !== i) return;
    if (done(throwAway(save, game.lists, w.where, i, here), node)) game.sound?.boom?.(0.25);
  };
  return { done, go, climb, wiggleTap };
}

export function stationTaps(scene, game, s, walker) {
  const { lists, save } = game, here = s.station, feel = s.feel, sound = game.sound || {};
  const { go, climb, wiggleTap } = helpers(game, s, walker);
  // A floor tap close to any of these reaches it (small fingers, B17; the gaps between white squares, B20).
  const nearby = () => [...s.pen.nodes(), ...s.cargo.nodes().filter(n => n.kind), ...(s.rooms.floor || [])];
  const actions = createActions(scenePicker(scene), { nearby });
  actions.touch = addTouch(actions, stationSignals(scene)); // (S108: a finger on a thing lights it)
  const heard = (ok, play) => { if (ok) play?.(); return ok; };
  const on = (kind, { tap, ...rest }) => actions.on(kind, {
    ...rest,
    tap: target => {
      if (feel.wiggling) return wiggleTap(kind, target.node);
      if (s.aboard && kind !== 'ship') climb(false);
      return tap?.(target);
    },
  });
  const toPen = point => go(point, () => heard(intoPen(save, here), () => sound.cluck?.()), s.rooms.pen);
  const walk = point => walker.goTo(point, null, penRoute(s.player.position, point));
  on('ground', { tap: ({ point }) => (save.hands?.who ? toPen(point) : walk(point)) });
  on('pen', { tap: ({ point }) => (save.hands?.who ? toPen(point) : walk(point)) });
  on('ship', {
    tap: () => {
      if (s.aboard) return climb(false);
      if (save.hands) return go(s.ship.position, () => intoShip(save, lists, here), s.ship);
      return walker.goTo(shipFront(), () => climb(true));
    },
  });
  on('slot', {
    // (in front of the slot, not on it, S110)
    tap: ({ node }) => go(standBy({ x: slotX(node.slot, save.ship.slots.length), z: TUNING.ship.z + TUNING.slots.z }, TUNING.slots.stand),
      () => (save.hands ? intoShip(save, lists, here) : fromShip(save, node.slot, here)), save.hands ? s.ship : node),
    hold: ({ node }) => (save.ship.slots[node.slot]?.who ? feel.shake(node) : save.ship.slots[node.slot] && feel.wiggle({ where: 'ship', i: node.slot })),
  });
  // In front of the spot, never inside the crate (S110).
  const spot = ({ node }) => go(standBy(s.rooms.floor[node.spot].position, TUNING.spots.stand),
    () => heard(save.hands ? ontoSpot(save, node.spot, here) : fromSpot(save, node.spot, here), () => sound.drum?.(true, 0.2)), s.rooms.floor[node.spot]);
  on('spot', { tap: spot });
  on('crate', { tap: spot, hold: ({ node }) => feel.wiggle({ where: 'spot', i: node.spot }) });
  on('chicken', { tap: ({ node }) => go(node, () => heard(fromPen(save, node.who, here), () => sound.bawk?.(0.25, 1.2)), node) });
  on('changing-room', {
    tap: () => go(s.rooms['changing-room'], () => {
      nextSkin(save, lists);
      s.player.jacket.diffuseColor = BABYLON.Color3.FromHexString(jacketOf(lists, save));
      return true;
    }),
  });
  return addJetpack(actions, walker, { canFly: () => !s.aboard });
}
