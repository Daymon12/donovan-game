// Right-stick scanner: aim while moving, dwell on one target, then the same finger holds it remotely: it follows the finger's slide
// anywhere on the screen, 1:1 and at once, as if the finger were on it (anchor(): where the held thing stands on the screen).
// A kind not known yet is scanned instead (S444, S446): scanTime (RULES.scanMs) of aiming fills the ring (looking away pauses it, and it carries on
// where it was), then learn() makes the whole kind known and the hologram shows it; a kind that can never be scanned (S443) flashes
// the ring red (player.scanRefused). Only a known kind is locked and lifted.
import { RIGHT } from './stick.js';
import { RULES } from '../../core/rules.js';

// edge: board pixels from the screen's edge where a held finger starts pushing the held thing on that way, like a thumbstick.
export const SCAN = Object.freeze({ range: 650, lockMs: 750, cone: 0.985, edge: 80 });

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

export function createScannerStick({ player, force, forceStick, view, ready, target, point,
  anchor, screen = () => null, inspect = () => {}, source = node => ({ node, kind: node.kind }), tuning = SCAN, now = () => performance.now(),
  known = () => true, scannable = () => true, learn = () => {}, scanTime = RULES.scanMs }) {
  let origin = null, cursor = null, mode = null, candidate = null, elapsed = 0, attempted = false;
  const scanned = new WeakMap(); // (how far each thing's scan has got: looking away keeps it)
  let direction = null, since = 0, slid = 0;
  // The finger takes the floating thing from afar, where it stands now, so it never jumps.
  const grip = (x, y) => {
    const a = anchor();
    mode = 'force';
    if (a) force.reach(x, y, a.x, a.y);
  };
  const clear = () => {
    player.scanPoint = null; player.scanTarget = null; player.scanProgress = 0; player.scanning = false; player.scanRefused = false;
    if (!force.active) player.pointing = false;
    candidate = null; elapsed = 0; attempted = false;
  };
  return {
    ready: () => force.active || ready(),
    down(x, y) {
      origin = cursor = { x, y }; since = now(); slid = 0; mode = force.active ? 'force' : 'scan';
      if (mode === 'force') return grip(x, y);
      clear(); direction = { x: Math.sin(player.rotation.y), z: Math.cos(player.rotation.y) };
      player.pointing = true; player.scanPoint = point(direction, null);
    },
    move(x, y) {
      if (!origin) return { x: 0, y: 0 };
      cursor = { x, y };
      if (mode === 'force') {
        slid = Math.max(slid, Math.hypot(x - origin.x, y - origin.y));
        force.reachMove(x, y);
        return { x: 0, y: 0 };
      }
      const sx = x - origin.x, sy = y - origin.y, d = Math.hypot(sx, sy);
      if (d >= RIGHT.dead) {
        const { forward, right } = view();
        direction = { x: (right.x * sx - forward.x * sy) / d, z: (right.z * sx - forward.z * sy) / d };
      }
      const k = Math.min(1, RIGHT.radius / (d || 1));
      return { x: sx * k, y: sy * k };
    },
    update(dtMs = 16) {
      if (mode === 'force') return this.edge();
      if (!origin || mode !== 'scan') return;
      if (!ready() || force.active) { this.up(); return; }
      const next = target(direction);
      if (next !== candidate) { candidate = next; elapsed = 0; attempted = false; }
      elapsed = candidate ? elapsed + dtMs : 0;
      player.pointing = true; player.rotation.y = Math.atan2(direction.x, direction.z);
      player.scanTarget = candidate; player.scanPoint = point(direction, candidate);
      player.scanning = !!candidate && !known(candidate); player.scanRefused = player.scanning && !scannable(candidate);
      if (player.scanning) return void this.scan(dtMs);
      player.scanProgress = Math.min(1, elapsed / tuning.lockMs);
      if (!candidate || elapsed < tuning.lockMs || attempted) return;
      attempted = true;
      inspect(candidate); // (the hologram panel, S430: before the lift, so a thing that cannot be lifted is still looked at)
      if (!force.begin(source(candidate))) return;
      clear(); origin = cursor;
      grip(cursor.x, cursor.y);
    },
    // Scanning the candidate, a kind not known yet: the ring fills over scanTime; full, the whole kind is known and the panel shows it.
    scan(dtMs) {
      if (player.scanRefused) { player.scanProgress = 0; return; }
      const done = Math.min(scanTime, (scanned.get(candidate) ?? 0) + dtMs);
      scanned.set(candidate, done);
      player.scanProgress = done / scanTime;
      if (done < scanTime) return;
      scanned.delete(candidate);
      learn(candidate);
      inspect(candidate);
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
      if (mode === 'force') {
        force.steer(null); // (a quick still tap turns it, as on the Force stick; otherwise it lands where it was dragged)
        if (slid < RIGHT.slop && now() - since <= RIGHT.tap) forceStick.tap(); else force.drop();
      }
      clear(); origin = cursor = mode = null;
    },
    tap() { if (force.active) forceStick.tap(); },
    get active() { return !!origin; },
  };
}
