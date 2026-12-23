// Right-stick scanner: aim while moving, dwell on one target, then the same finger holds it remotely: it follows the finger's
// slide anywhere on the screen, 1:1 and at once, as if the finger were on it (anchor(): where the held thing stands on the
// screen). A kind not known yet is scanned instead (S444, S446): scanTime(node) of aiming (by its group, S453) fills the ring
// (looking away pauses it, and it carries on where it was), then learn() makes the whole kind known and the hologram shows it.
// Only a known kind is locked and lifted. A tap (S710) looks at what is in front of him, not lifting it: a known thing's panel opens at once, an
// unknown one is scanned by itself to the end, unless he turns from it or presses again.
import { RIGHT } from './stick.js';
import { RULES } from '../../core/rules.js';

// edge: board pixels from the screen's edge where a held finger starts pushing the held thing on that way, like a thumbstick.
export const SCAN = Object.freeze({ range: 650, lockMs: 0, cone: 0.985, tapCone: 0.9, edge: 80, // (instant lock, no dwell timer)
  snapRange: 2000, snapCone: 0.7, flashMs: 450, // (build mode: how far and how wide a press snaps, how long a miss shows)
  samePush: 0.82 }); // (two pushes within about 35° of each other are the same way)

// The push a finger at (x, y) gives at the edges of a w x h screen: each way 0 away from the edge up to 1 at it, or null.
export function edgePush(x, y, { w, h }, edge = SCAN.edge) {
  const k = d => Math.max(0, Math.min(1, (edge - d) / edge));
  const sx = k(w - x) - k(x), sy = k(h - y) - k(y);
  return sx || sy ? { x: sx, y: sy } : null;
}

// Pure target selection: nearest object inside a narrow aim cone, with optional line-of-sight rejection.
export function scanTarget(nodes, from, direction, visible = () => true, tuning = SCAN) {
  let best = null, nearest = tuning.range;
  for (const node of nodes) {
    if (node.isDisposed?.() || node.isEnabled?.() === false) continue;
    const p = node.getAbsolutePosition?.() ?? node.position;
    const x = p.x - from.x, z = p.z - from.z, distance = Math.hypot(x, z);
    if (distance < 1 || distance > nearest || (x * direction.x + z * direction.z) / distance < tuning.cone) continue;
    if (!visible(node)) continue;
    best = node; nearest = distance;
  }
  return best;
}

// How far along the laser runs into a box (seen from above, a little wider than it is), or null: it misses it, or starts inside it.
export function enters(from, way, { min, max }, pad = 6) {
  let near = 0, end = Infinity;
  for (const axis of ['x', 'z']) {
    const lo = min[axis] - pad - from[axis], hi = max[axis] + pad - from[axis];
    if (Math.abs(way[axis]) < 1e-6) { if (lo > 0 || hi < 0) return null; continue; }
    const [a, b] = [lo / way[axis], hi / way[axis]].sort((p, q) => p - q);
    near = Math.max(near, a); end = Math.min(end, b);
  }
  return near > 0 && near <= end ? near : null;
}

export function createScannerStick({ player, force, forceStick, view, ready, target, point, struck = way => target(way),
  around = way => [struck(way)].filter(Boolean),
  anchor, screen = () => null, inspect = () => {}, onSelect = null, source = node => ({ node, kind: node.kind }), tuning = SCAN,
  now = () => performance.now(), instant = () => false, known = () => true, learn = () => {}, scanTime = () => RULES.scanMs.any }) {
  let origin = null, cursor = null, mode = null, candidate = null, elapsed = 0, attempted = false;
  const scanned = new WeakMap(); // (how far each thing's scan has got: looking away keeps it)
  let direction = null, since = 0, slid = 0, alone = false, heldAtPress = false; // (alone: scanning on after a tap, with no finger)
  let list = [], locked = null, flash = 0; // (build mode: what a press may snap to, nearest first, and what it took)
  let cand = null, last = null, flick = null; // (while held: what the laser is on, the stick's push now and the last one)
  // The finger takes the floating thing from afar, where it stands now, so it never jumps.
  const grip = (x, y) => {
    const a = anchor();
    mode = 'force';
    if (a) force.reach(x, y, a.x, a.y);
  };
  const clear = () => {
    player.scanPoint = null; player.scanTarget = null; player.scanProgress = 0; player.scanning = false;
    if (!force.active) player.pointing = false;
    candidate = null; elapsed = 0; attempted = false; alone = false; flash = 0;
  };
  // A tap: gives true when it goes on scanning by itself.
  const glance = () => {
    const seen = target(direction, tuning.tapCone);
    if (!seen) return false;
    const p = seen.getAbsolutePosition?.() ?? seen.position, dx = p.x - player.position.x, dz = p.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    direction = { x: dx / d, z: dz / d };
    player.rotation.y = Math.atan2(direction.x, direction.z);
    if (!known(seen)) return (alone = true);
    inspect(seen);
    return false;
  };
  const facing = () => ({ x: Math.sin(player.rotation.y), z: Math.cos(player.rotation.y) });
  // Build mode: the laser rests on a thing (or on nothing) while the button is held; letting go takes it.
  const show = node => {
    cand = node ?? null;
    if (node) {
      const p = node.getAbsolutePosition?.() ?? node.position;
      player.rotation.y = Math.atan2(p.x - player.position.x, p.z - player.position.z);
    }
    direction = facing();
    player.pointing = true; player.scanTarget = cand; player.scanPoint = point(direction, cand);
  };
  const aimAt = () => { clear(); mode = 'choose'; flick = last = null; direction = facing(); list = around(direction); show(list[0]); };
  const take = node => {
    mode = 'snap';
    if (!node) { // (nothing there: the laser shows a moment more)
      player.pointing = true; player.scanPoint = point(direction, null); flash = tuning.flashMs;
      return;
    }
    locked = node;
    if (onSelect?.(node)) return clear();
    inspect(node);
    force.begin(source(node));
    clear();
  };
  // The thumbstick while the button is held: a new push picks the nearest thing that way, the same way again the next one farther.
  const choose = way => {
    if (!way) { last = null; return; }
    const alike = other => !!other && way.x * other.x + way.z * other.z > tuning.samePush;
    if (alike(last)) return;
    if (mode === 'force') { if (!force.cancel()) return; aimAt(); }
    last = way;
    const found = around(way), at = found.indexOf(cand), node = found[alike(flick) && at >= 0 ? (at + 1) % found.length : 0];
    flick = way;
    if (node) show(node);
  };
  // A tap on a thing not yet moved: it goes back and the next one that way is taken. False when there is no other.
  const next = () => {
    const held = player.forceSource ?? locked;
    if (!list.includes(held)) list = around(direction = facing());
    const node = list[(list.indexOf(held) + 1) % list.length];
    if (!node || node === held) return false;
    if (force.cancel()) { direction = facing(); take(node); }
    return true;
  };
  return {
    ready: () => force.active || ready(),
    // What the laser is on the way he faces, and where its spot is.
    aim() {
      const way = facing(), node = struck(way);
      return { node, point: point(way, node) };
    },
    down(x, y) {
      origin = cursor = { x, y }; since = now(); slid = 0; heldAtPress = force.active; mode = force.active ? 'force' : 'scan';
      if (mode === 'force') return grip(x, y);
      if (instant()) return aimAt();
      clear(); direction = { x: Math.sin(player.rotation.y), z: Math.cos(player.rotation.y) };
      player.pointing = true; player.scanPoint = point(direction, null);
    },
    move(x, y) {
      if (!origin) return { x: 0, y: 0 };
      cursor = { x, y };
      if (mode === 'choose') return { x: 0, y: 0 };
      if (mode === 'force') {
        slid = Math.max(slid, Math.hypot(x - origin.x, y - origin.y));
        force.reachMove(x, y);
        return { x: 0, y: 0 };
      }
      const sx = x - origin.x, sy = y - origin.y, d = Math.hypot(sx, sy);
      slid = Math.max(slid, d);
      if (d >= RIGHT.dead) {
        const { forward, right } = view();
        direction = { x: (right.x * sx - forward.x * sy) / d, z: (right.z * sx - forward.z * sy) / d };
      }
      const k = Math.min(1, RIGHT.radius / (d || 1));
      return { x: sx * k, y: sy * k };
    },
    update(dtMs = 16) {
      if (flash && !origin) { if ((flash -= dtMs) <= 0) clear(); return undefined; }
      if (mode === 'choose') {
        if (!ready() || force.active) { clear(); origin = cursor = mode = null; return undefined; }
        return show(cand);
      }
      if (mode === 'force') return slid >= RIGHT.slop ? this.edge() : undefined; // (only a finger that moved pushes at the edge)
      if (!origin || mode !== 'scan') return;
      if (!ready() || force.active) { this.up(); return; }
      if (!alone && slid < RIGHT.dead) direction = { x: Math.sin(player.rotation.y), z: Math.cos(player.rotation.y) };
      const next = target(direction);
      if (alone && (!next || attempted)) { clear(); origin = cursor = mode = null; return; }
      if (next !== candidate) { candidate = next; elapsed = 0; attempted = false; }
      elapsed = candidate ? elapsed + dtMs : 0;
      player.pointing = true; player.rotation.y = Math.atan2(direction.x, direction.z);
      player.scanTarget = candidate; player.scanPoint = point(direction, candidate);
      player.scanning = !!candidate && !known(candidate);
      if (player.scanning) return void this.scan(dtMs);
      player.scanProgress = tuning.lockMs ? Math.min(1, elapsed / tuning.lockMs) : 0;
      if (!candidate || elapsed < tuning.lockMs || attempted) return;
      attempted = true;
      if (onSelect?.(candidate)) return;
      inspect(candidate); // (the hologram panel, S430: before the lift, so a thing that cannot be lifted is still looked at)
      if (!force.begin(source(candidate))) return;
      clear(); origin = cursor;
      grip(cursor.x, cursor.y);
    },
    // Scanning the candidate, a kind not known yet: the ring fills over scanTime(node); full, the whole kind is known and the panel shows it.
    scan(dtMs) {
      const needs = scanTime(candidate), done = Math.min(needs, (scanned.get(candidate) ?? 0) + dtMs);
      scanned.set(candidate, done);
      player.scanProgress = done / needs;
      if (done < needs) return;
      scanned.delete(candidate);
      learn(candidate);
      inspect(candidate, { scanned: true });
      attempted = true; elapsed = 0; // (the scan lifts nothing: the next lock does)
      player.scanning = false;
    },
    // In a remote grip, a finger at the screen's edge pushes the held thing on that way (it cannot slide further there).
    edge() {
      const size = screen(), p = size && edgePush(cursor.x, cursor.y, size, tuning.edge);
      if (!p) return force.steer(null);
      const { forward, right } = view(), n = Math.min(1, Math.hypot(p.x, p.y)) / Math.hypot(p.x, p.y);
      force.steer({ x: (right.x * p.x - forward.x * p.y) * n, z: (right.z * p.x - forward.z * p.y) * n });
    },
    up() {
      const still = slid < RIGHT.slop, held = mode === 'force' && heldAtPress;
      if (mode === 'choose') take(cand);
      if (mode === 'scan' && still && now() - since <= RIGHT.tap && ready() && !alone && glance()) return;
      if (mode === 'force') {
        force.steer(null); // (a tap while it is held sets it down, or puts it back where it cannot go; a lock let go leaves it floating)
        if (!still) force.drop();
        else if (held && !(instant() && force.untouched && next()) && !force.setDown()) force.cancel();
      }
      if (flash) { origin = cursor = mode = null; return; } // (a miss: the laser shows a moment more)
      clear(); origin = cursor = mode = null;
    },
    tap() { if (force.active) forceStick.tap(); },
    get active() { return !!origin; },
    // Held in build mode: the thumbstick picks (on a thing already held, only while it is as it was lifted).
    get choosing() { return mode === 'choose' || (mode === 'force' && heldAtPress && instant() && !!force.untouched); },
    choose,
  };
}
