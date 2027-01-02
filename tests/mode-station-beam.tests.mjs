// Tests the beam between the new station's decks (src/modes/station/beam.js, src/modes/station/forming.js): he forms out of light, walks out of the
// tower's door to the view by himself, and the walking stick takes over at once; the view neither turns nor jumps meanwhile.
import { assert } from './helpers/site-world.mjs';
import { near, ready, TOP } from './helpers/station-world.mjs';

const LOW = 11.76 - 10.87, OUT = -3.3;
// Beamed down, from the upper pad.
async function down({ close = false } = {}) {
  const t = await ready(), { s, put, frames } = t;
  if (close) Object.assign(s.site, { zoomMode: 2 });
  if (close) s.follow.setZoom(1);
  put(-9.44, -3.6, 'upper');
  frames(200);
  put(-9.44, 0.5, 'upper');
  for (let i = 0; i < 60 && s.level === 'upper'; i++) t.place.update(16);
  assert.equal(s.level, 'lower');
  return t;
}
const view = ({ camera: c }) => [c.alpha, c.target.x, c.target.z];

const cases = {
  async 'he forms out of light facing the view, and walks out of the door to it in about a second; he stays on that deck'() {
    for (const close of [false, true]) {
      const { s, at, place, frames } = await down({ close });
      assert.ok(!s.beam.forming.done() && s.player.scaling.y < 1);
      assert.ok(Math.abs(Math.abs(s.player.rotation.y) - Math.PI) < 0.01, 'his face to the view');
      let ms = 0;
      for (; ms < 3000 && s.beam.walking; ms += 16) place.update(16);
      assert.ok(ms < 1400, `${ms} ms`);
      near(at(), -0.15, OUT, LOW);
      assert.ok(s.beam.forming.done() && Math.abs(s.player.scaling.y - 1) < 1e-6);
      frames(200);
      near(at(), -0.15, OUT, LOW);
    }
  },
  async 'the view waits outside the door: it does not move or turn while he walks to it, nor after'() {
    for (const close of [false, true]) {
      const { s, place } = await down({ close }), first = view(s.follow);
      for (let i = 0; i < 200; i++) {
        place.update(16);
        view(s.follow).forEach((v, n) => assert.ok(Math.abs(v - first[n]) < (n ? 3 : 1e-6), `${close} frame ${i}: ${v}, ${first[n]}`));
      }
    }
  },
  async 'a new push takes over at once, without a jump of the view; one still held from before does not, till it is let go'() {
    const { s, at, place, frames } = await down({ close: true }), { stick } = s.site, was = view(s.follow);
    stick.down(0, 0);
    stick.move(40, 0);
    place.update(16);
    assert.ok(!s.beam.walking);
    view(s.follow).forEach((v, n) => assert.ok(Math.abs(v - was[n]) < (n ? 25 : 0.05), `${v}, ${was[n]}`));
    frames(10);
    const now = at();
    stick.up();
    assert.ok(Math.abs(now.x + 0.15) > 0.1, JSON.stringify(now));
    const t = await ready();
    t.put(-9.44, -2.5, 'upper');
    t.frames(5);
    t.s.site.stick.down(0, 0);
    t.s.site.stick.move(0, -40); // (up: into the tower)
    t.put(-9.44, 0.3, 'upper');
    for (let i = 0; i < 60 && t.s.level === 'upper'; i++) { t.put(-9.44, 0.3, 'upper'); t.place.update(16); }
    t.frames(150);
    near(t.at(), -0.15, OUT, LOW);
    t.s.site.stick.up();
    t.s.site.stick.down(0, 0);
    t.s.site.stick.move(40, 0);
    t.frames(20);
    assert.ok(Math.hypot(t.at().x + 0.15, t.at().y - OUT) > 0.5, 'let go and pushed again, he goes');
  },
  async 'something before the door: he takes the other one; up again he comes out on the top deck'() {
    const t = await ready(), { s, put, place, frames, at } = t, to = t.to(-0.15, -2.6);
    put(-9.44, -3.6, 'upper');
    frames(5);
    s.floors.blockers.add({ ...to, r: 40, h: 100 });
    put(-9.44, 0.5, 'upper');
    frames(200);
    near(at(), -0.15, 4.3, LOW);
    put(-0.15, 0.5, 'lower');
    for (let i = 0; i < 200; i++) place.update(16);
    near(at(), -9.44, OUT, TOP);
    assert.equal(s.level, 'upper');
  },
};
let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
