// The co-op dock's sliding gate (S95): like the chicken farm's Ship Dock (old src/chickenfarm.js, updateDocks), the two
// gate panels slide apart when the player comes up to the gateway and shut again when they walk off, with a thump as
// they start to move. createDockGate(dock, layout) gives update(dtMs, player, sound). The gateway is wherever the dock stands
// and faces (layout.js, S122).
import { TUNING } from './tuning.js';
import { createLayout } from './layout.js';

export const GATE = { half: 90, width: 50 }; // (the dock's half-size and the gateway's half-width, in the farm's units)

// Where the middle of the gateway is on the station floor.
export function gatewayAt(layout = createLayout()) {
  return layout.local('dock', [0, -GATE.half * (TUNING.dock.size / (GATE.half * 2))]);
}

export function createDockGate(dock, layout = createLayout()) {
  let open = 0;
  const { near, speed } = TUNING.dock.gate;
  return {
    get open() {
      return open;
    },
    update(dtMs, player, sound = {}) {
      const at = gatewayAt(layout);
      const want = player && Math.hypot(player.position.x - at.x, player.position.z - at.z) < near ? 1 : 0;
      const was = open;
      open = Math.min(1, Math.max(0, open + Math.sign(want - open) * speed * dtMs / 1000));
      if (was === 1 - want && open !== was) sound.drum?.(true, 0.12); // (it starts to slide)
      const [left, right] = dock?.gate || [];
      if (left) left.position.x = -GATE.width / 2 - GATE.width * open;
      if (right) right.position.x = GATE.width / 2 + GATE.width * open;
    },
  };
}
