// Touch signals (S108, guardrail G26): a thing shows it was touched. When a finger goes down on a thing it brightens,
// and a moment after the finger lifts it settles back. How it shows is per kind of thing: each mode keeps one table
// { kind: (node, level) => ... } (level 0 at rest, 1 touched), and a test fails when a kind in the action map has no
// entry. lightPad and lightModel are the two ways kit gives: a ring pad that rests dim and goes bright, and a model
// whose own materials glow. addTouch wires a table to an action map; its update(dtMs) settles things back.

export const REST = 0.45; // (a ring pad's brightness at rest, from 0 to 1)

// A ring pad (kit/pad.js): the ring rests dim and goes to full white when touched.
export function lightPad(pad, level) {
  const m = pad.ring?.material;
  const v = REST + (1 - REST) * level;
  if (m && (m.emissiveColor?.r !== v || m.emissiveColor?.g !== v || m.emissiveColor?.b !== v)) m.emissiveColor = new BABYLON.Color3(v, v, v);
}

// A model: every plain material under node glows a little when touched, and goes back to what it was. skip: a mesh
// whose material something else lights (the pen's floor, lit as a place to go). A mesh that
// shares its material with other things lights itself (mesh.light: a chicken, kit/hen.js).
export function lightModel(scene, node, level, { amount = 0.35, skip = null } = {}) {
  const inside = mesh => { for (let n = mesh; n; n = n.parent) if (n === node) return true; return false; };
  for (const mesh of scene.meshes) {
    if (mesh.light && inside(mesh)) { mesh.light(level); continue; }
    const m = mesh.material;
    if (!m || m.isGlow || m === skip?.material || !inside(mesh)) continue;
    m.touchBase ??= m.emissiveColor ? [m.emissiveColor.r, m.emissiveColor.g, m.emissiveColor.b] : [0, 0, 0];
    const [r, g, b] = m.touchBase;
    m.emissiveColor = new BABYLON.Color3(r + amount * level, g + amount * level, b + amount * level);
  }
}

// Wire a table of signals to an action map: press lights the thing under the finger, release lets it settle back
// after holdMs. Wraps actions.handle; call the returned update(dtMs) every frame.
export function addTouch(actions, signals, { holdMs = 220 } = {}) {
  let lit = null, left = 0;
  const show = (thing, level) => thing && signals[thing.kind]?.(thing, level);
  const off = () => { show(lit, 0); lit = null; };
  const handle = actions.handle;
  actions.handle = gesture => {
    if (gesture.type === 'press') {
      off();
      lit = actions.find(gesture);
      left = Infinity;
      show(lit, 1);
      return null;
    }
    if (gesture.type === 'release') {
      left = holdMs;
      return null;
    }
    return handle(gesture);
  };
  return {
    update(dtMs) {
      if (lit && left !== Infinity && (left -= dtMs) <= 0) off();
    },
    get lit() {
      return lit;
    },
  };
}
