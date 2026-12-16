// The station's touch signals (S108, guardrail G26): one table from every kind of thing that can be touched to how it
// shows it was touched. Pads (the ship's slots) are rings that rest dim and go bright; the other
// things glow a little. The ground has nothing to light. A kind added to the action map must be added here: a test
// fails when one is missing.
import { lightPad, lightModel } from '../controls/touch.js';
import { membersOf } from '../../core/groups.js';

export function stationSignals(scene) {
  const model = (node, level) => lightModel(scene, node, level);
  return {
    ...Object.fromEntries(membersOf('enemy').map(kind => [kind, model])), // (every enemy: tapped from the ship, S295)
    'ship-ring': lightPad,
    'ship-weapon': lightPad,
    'ship-blueprint': lightPad,
    'ship-thruster': lightPad,
    'ship-empty-slot': lightPad,
    'ship-socket': model, // (S302: the weapon sockets; S304: a jet's socket)
    'ship-jet': model,
    ground: () => {},
    ship: model,
    ramp: model,
    person: model,
    held: model,
    chicken: model,
    door: model,
    crate: model,
    'loose-item': model,
    'crate-item': lightPad,
    'changing-room': model,
    dock: model,
    jeep: model,
    trailer: model,
    tractor: model,
    cruiser: model,
    tree: () => {}, // (the forest is one mesh: nothing to light)
    rock: () => {}, // (and so are the rocks)
    storage: model,
    workbench: model,
    blueprint: lightPad,
    'bench-tool': model,
    'backpack-ring': lightPad,
    'trailer-box': model,
    'parking-pad': model,
    target: model,
    scaffold: model,
    cockpit: model,
    ladder: model,
    pen: (node, level) => lightModel(scene, node, level, { skip: node.pad }), // (the pen's floor keeps its own colour)
    slot: lightPad,
  };
}
