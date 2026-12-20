// The flying ship's circles (S293, S302-S304): only while it flies, a long press on the ship opens them. The thrusters circle (or the
// socket on either jet) opens into the thruster colours, blue flying faster. A tap on one of the three weapon sockets (nose, wing
// tips) opens the ship weapons; the one picked goes in that socket and shows on it (the same again takes it out). A tap on the ship
// takes a layer back to the first circle; another long press shuts them.
// The small blue ship unfolds a six-slot selection deck with the overhead view. Custom hulls use floating circles.
import { modelRoot, place, glow } from '../paint.js';
import { makePad } from '../pad.js';
import { makeTurret } from '../ship-turret.js';
import { chooseWeapon, chooseThruster, weaponsOf, thrusterOf, SHIP_WEAPONS, THRUSTERS } from '../../core/docks.js';
import { TUNING } from './tuning.js';

const R = TUNING.shipRings;
// Each choice's small model on its circle.
const models = {
  weapons: scene => makeTurret(scene),
  turret: scene => makeTurret(scene),
  thrusters: scene => flameModel(scene, THRUSTERS.blue.flame),
};
// A thruster colour's model: its flame, pointing back.
function flameModel(scene, [outer, inner]) {
  const node = modelRoot('ship-flame', scene), M = BABYLON.MeshBuilder;
  for (const [color, d, h] of [[outer, 30, 60], [inner, 18, 40]]) {
    const cone = place(M.CreateCylinder('ship-flame-cone', { diameterTop: 0, diameterBottom: d, height: h, tessellation: 12 }, scene),
      glow(scene, color), node, 0, 6, 0);
    cone.rotation.x = -Math.PI / 2;
  }
  return node;
}
const modelOf = (scene, choice) => (THRUSTERS[choice] ? flameModel(scene, THRUSTERS[choice].flame) : models[choice](scene));

export function createShipRings(scene, s, game) {
  const { save } = s;
  const deck = s.ship.flightDeck;
  let rings = [], layer = null, deployment = 0, socket = 0, worn = [];
  // The thrusters' colour and the weapons in the sockets, as the save has them.
  const dress = () => {
    s.ship.jets?.paint?.(THRUSTERS[thrusterOf(save)].flame);
    if (!deck) return;
    worn.forEach(n => n.dispose());
    worn = weaponsOf(save).flatMap((id, i) => {
      if (!id) return [];
      const model = Object.assign(models[id](scene), { parent: deck.mounts[i], kind: null });
      model.scaling.setAll(R.weapon * 0.36);
      model.position.set(0, 3 * deck.scale, 0);
      model.rotation.z = Math.PI; // (upright on the socket: the turret hangs under the ship, here it stands on top)
      return [model];
    });
  };
  const close = () => { rings.forEach(r => r.dispose()); rings = []; };
  const ring = (kind, choice) => {
    const node = modelRoot('ship-ring', scene);
    const diameter = deck ? 19 * deck.scale : R.pad;
    makePad(scene, node, diameter);
    // (up in the air nothing lies under a finger inside the ring: an unseen disc fills it, so a tap anywhere in it is on it)
    place(BABYLON.MeshBuilder.CreateCylinder('ship-ring-disc', { diameter, height: 2 }, scene), node.material('#ffffff'), node, 0, 1, 0)
      .visibility = 0;
    Object.assign(node, { kind, choice });
    if (choice) {
      const model = Object.assign(modelOf(scene, choice), { parent: node, kind: null });
      const scale = choice === 'turret' || choice === 'weapons' ? R.weapon : R.flame;
      model.scaling.setAll(deck ? scale * 0.36 : scale);
    }
    return node;
  };
  function open() {
    close();
    if (layer === 'weapons') rings = SHIP_WEAPONS.map(id => ring('ship-weapon', id));
    else if (layer === 'thrusters') rings = Object.keys(THRUSTERS).map(id => ring('ship-thruster', id));
    else rings = [ring('ship-ring', 'thrusters')];
    if (!deck) return follow();
    while (rings.length < 6) rings.push(ring('ship-empty-slot', null));
    rings.forEach((node, i) => {
      node.parent = deck.deck;
      node.position.set(((i % 3) - 1) * 25 * deck.scale, 4 * deck.scale, (i < 3 ? -13 : 13) * deck.scale);
    });
  }
  // Keep the circles on the near side of the ship, even when the overhead camera is catching up with it.
  const follow = () => {
    const p = s.ship.position, alpha = scene.activeCamera?.alpha;
    const facing = alpha === undefined ? s.ship.rotation.y + Math.PI : Math.PI / 2 - alpha;
    rings.forEach((node, i) => {
      const a = facing + (i - (rings.length - 1) / 2) * R.spread;
      node.position.set(p.x + Math.sin(a) * R.r, Math.max(0, p.y - R.below), p.z + Math.cos(a) * R.r);
    });
  };
  const flying = () => s.aboard && s.flight.state === 'flying';
  const api = {
    get open() { return rings.length > 0; },
    get layer() { return layer; },
    nodes: () => rings,
    worn: () => worn, // (the weapons shown on their sockets)
    retract() {
      layer = null;
      close();
    },
    // A long press on the flying ship: open (the first circle) or shut. Not flying, nothing.
    toggle() {
      if (!flying()) return false;
      layer = null;
      if (rings.length) close();
      else open();
      s.feel.shake(s.ship);
      return true;
    },
    // A tap on a circle: thrusters opens into its choices, a weapon socket into the weapons, a jet's socket into the
    // thrusters; a weapon goes in the socket, a colour onto the thrusters.
    tap(node) {
      if (node.kind === 'ship-socket' || node.kind === 'ship-jet') {
        if (!rings.length) return false;
        socket = node.kind === 'ship-socket' ? node.index : socket;
        layer = node.kind === 'ship-socket' ? 'weapons' : 'thrusters';
        open();
        return true;
      }
      if (node.kind === 'ship-thruster' && chooseThruster(save, node.choice)) {
        dress();
        layer = null;
        open();
        game.keep();
        return true;
      }
      if (!node.choice) return false;
      if (node.kind === 'ship-ring') {
        layer = node.choice;
        open();
        return true;
      }
      if (node.kind === 'ship-weapon' && chooseWeapon(save, node.choice, socket)) {
        dress();
        layer = null;
        open();
        game.keep();
        return true;
      }
      s.feel.shake(node);
      return false;
    },
    // A tap on the ship while a layer shows: back to the first circle.
    back() {
      if (!layer || !rings.length) return false;
      layer = null;
      open();
      return true;
    },
    update(dtMs) {
      if (rings.length && !flying()) close(); // (shut once it lands, S293: only while flying)
      if (!deck) return follow();
      const target = rings.length ? 1 : 0;
      if (deployment === target) return;
      deployment = target ? Math.min(1, deployment + dtMs / 320) : Math.max(0, deployment - dtMs / 320);
      deck.pose(deployment * deployment * (3 - 2 * deployment));
    },
  };
  dress();
  return api;
}
