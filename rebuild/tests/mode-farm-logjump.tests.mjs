// Tests chicken planet's log to jump (src/modes/farm/logjump.js, the cleared strip in land.js, S333): a strip cleared of trees from
// the yard to the zombie area, one log across it with a ramp; the jeep driven fast up the ramp jumps the log and lands past it, and
// driven at the log off the ramp it stops.
import { run, assert, visit, steps } from './helpers/farm-world.mjs';

const { landPlan } = await import('../src/modes/farm/land.js');
const { logPlan } = await import('../src/modes/farm/logjump.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');

const S = TUNING.tile, GROUND = (await import('../src/kit/site/tuning.js')).TUNING.ground.layers.green; // (the strip's grass, S373)
// He gets in the jeep on the strip short of the log, at z, and drives along it to x.
function driveAt(z, x) {
  const world = visit(), { s } = world, { log } = s.logJump.plan;
  s.jeepKit.board();
  s.jeepKit.drive.place(log.x - 500, z, Math.PI / 2);
  steps(world.place, 5);
  let high = 0;
  for (let i = 0; i < 400; i++) {
    if (i % 10 === 0) s.jeepKit.steer({ x, z });
    world.place.update(16);
    const p = s.jeepKit.jeep.position;
    high = Math.max(high, p.y - s.ground.heightAt(p.x, p.z)); // (above the grass it stands on, S373)
  }
  const at = s.jeepKit.jeep.position;
  return { log, high, at, ground: s.ground.heightAt(at.x, at.z) };
}

run({
  'a strip is cleared of trees from the yard to the zombie area (S333)': () => {
    const plan = landPlan(), { strip, yard } = plan, [zone] = plan.clearings;
    assert.equal(strip.left, yard.right);
    assert.equal(strip.right, zone.left);
    assert.equal(strip.back - strip.front, TUNING.strip.squares * S);
    // (the map's trees close its two ends, S406: the way between, past the log, is open)
    const on = p => p.x > strip.left + 800 && p.x < strip.right - 300 && p.z > strip.front - 20 && p.z < strip.back + 20;
    assert.ok(!plan.trees.some(on), 'no tree grows along the strip');
  },
  'one log lies across the strip with a ramp on its yard side (S333)': () => {
    const { strip } = landPlan(), { log, groundAt } = logPlan(strip);
    assert.ok(log.x > strip.left && log.x < strip.right && log.z < strip.back && log.z > strip.front);
    assert.equal(groundAt(log.x, log.z), log.d);
    assert.ok(groundAt(log.x - log.d / 2 - TUNING.ramp.long / 2, log.z) > 0, 'the ramp');
    assert.equal(groundAt(log.x + log.d, log.z), 0, 'nothing past it');
  },
  'driven fast up the ramp, the jeep jumps the log and lands past it (S333)': () => {
    const { log } = logPlan(landPlan().strip), { high, at, ground } = driveAt(log.z, log.x + 600);
    assert.ok(high > log.d + 20, `it flew up to ${high.toFixed(0)}`);
    assert.ok(at.x > log.x + 300, `it got past the log (${at.x.toFixed(0)})`);
    assert.ok(Math.abs(at.y - ground) < 0.5, 'down on the map\'s grass again');
  },
  'driven at the log off the ramp, the jeep stops at it (S333)': () => {
    const { log } = logPlan(landPlan().strip), { high, at } = driveAt(log.z + TUNING.ramp.width / 2 + 10, log.x + 600);
    assert.equal(high, 0);
    assert.ok(at.x < log.x, `it stopped short of the log (${at.x.toFixed(0)})`);
  },
});
