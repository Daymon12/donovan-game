// He blinks (his eyelids are made by tools/blender/kid_eyelids.py): every few seconds, never evenly, now and then twice, whatever he is
// doing; and he narrows his eyes a little as he aims. A lid goes down over the ball through its shapes in turn
// (Blink_1, Blink_2 ... shut), so it keeps to the ball's curve.
// createBlink(meshes) gives { shut (0 open to 1), update(dtMs, squint) }, or null without his eyelids.

// downMs, heldMs, upMs: one blink; every: the shortest and longest wait for the next (ms); twice: how often a second follows at once.
export const BLINK = Object.freeze({ downMs: 70, heldMs: 45, upMs: 130, every: [1800, 5200], twice: 0.18, againMs: 110, squint: 0.25 });

// How far shut (0 to 1) a blink is, t ms after it starts.
export function shutAt(t) {
  const { downMs, heldMs, upMs } = BLINK;
  if (t <= 0 || t >= downMs + heldMs + upMs) return 0;
  const k = t < downMs ? t / downMs : t < downMs + heldMs ? 1 : 1 - (t - downMs - heldMs) / upMs;
  return k * k * (3 - 2 * k);
}

export function createBlink(meshes, random = Math.random) {
  const lids = meshes.filter(mesh => mesh.morphTargetManager).map(({ morphTargetManager: all }) => {
    return Array.from({ length: all.numTargets }, (_, i) => all.getTarget(i)).filter(t => /^Blink_\d$/.test(t.name))
      .sort((a, b) => a.name < b.name ? -1 : 1);
  }).filter(shapes => shapes.length);
  if (!lids.length) return null;
  const long = BLINK.downMs + BLINK.heldMs + BLINK.upMs, wait = () => BLINK.every[0] + (BLINK.every[1] - BLINK.every[0]) * random();
  let t = -wait(), shut = 0;
  return {
    get shut() { return shut; },
    // squint (0 to 1): how far into aiming he is.
    update(dtMs, squint = 0) {
      t += dtMs;
      if (t >= long) t = random() < BLINK.twice ? -BLINK.againMs : -wait();
      shut = Math.max(shutAt(t), BLINK.squint * squint);
      for (const shapes of lids) shapes.forEach((shape, i) => { shape.influence = Math.max(0, 1 - Math.abs(shut * shapes.length - i - 1)); });
    },
  };
}
