// Tests sound (src/core/sound.js) and file loading (src/core/assets.js) with a fake audio context: nothing plays before
// the first press, a press wakes audio up once with a silent sound, every made sound builds and starts its nodes, files
// load through assets.js from the shared assets folder, a file that fails to load leaves the game silent but working,
// and a page with no audio at all never throws.
import fixture from './helpers/fixture.cjs';
import { createSound, FILES } from '../src/core/sound.js';
import { loadBytes, loadBlob, oldGameBeside } from '../src/core/assets.js';

const { run, assert } = fixture;

// A fake AudioContext that counts what is started.
function fakeWindow() {
  const made = { contexts: 0, started: 0, resumed: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = extra => ({ connect: n => n, disconnect() {}, start: () => made.started++, stop() {}, ...extra });
  class AudioContext {
    constructor() { made.contexts++; Object.assign(this, { state: 'suspended', currentTime: 0, sampleRate: 1000, destination: node() }); }
    resume() { made.resumed++; this.state = 'running'; }
    createBuffer(ch, n) { return { getChannelData: () => new Float32Array(n), duration: n / 1000 }; }
    createBufferSource() { return node({ buffer: null }); }
    createGain() { return node({ gain: param() }); }
    createOscillator() { return node({ type: 'sine', frequency: param() }); }
    createBiquadFilter() { return node({ type: '', frequency: param(), Q: param() }); }
    async decodeAudioData(bytes) { if (!bytes) throw Error('bad file'); return { duration: 2.5 }; }
  }
  return { win: { AudioContext }, made };
}

run({
  'nothing plays before the first press; a press wakes audio up with a silent sound': () => {
    const { win, made } = fakeWindow(), sound = createSound({ win });
    sound.drum();
    sound.bawk();
    assert.equal(made.started, 0, 'silent before the first press');
    sound.unlock();
    assert.equal(made.resumed, 1);
    assert.equal(made.started, 1, 'the silent sound');
    sound.unlock();
    assert.equal(made.contexts, 1, 'one audio context for the whole game');
  },
  'every made sound builds and starts its parts once audio is awake': () => {
    const { win, made } = fakeWindow(), sound = createSound({ win, rand: () => 0.5 });
    sound.unlock();
    for (const name of ['drum', 'clap', 'boom', 'cluck', 'bawk', 'flap']) {
      const before = made.started;
      sound[name]();
      assert.ok(made.started > before, `${name} played`);
    }
  },
  'sound files load from the shared assets folder and play; a broken one stays silent': async () => {
    const { win } = fakeWindow(), asked = [];
    const load = async f => { asked.push(f); return f.endsWith('none.m4a') ? null : 'bytes'; };
    const sound = createSound({ win, files: { ...FILES, broken: 'assets/audio/none.m4a' }, load });
    await sound.loadAll();
    assert.deepEqual(asked.sort(), ['assets/audio/none.m4a', 'assets/audio/wave.m4a']);
    assert.equal(sound.duration('wave'), 2.5);
    assert.equal(sound.duration('broken'), 0);
    sound.unlock();
    assert.equal(typeof sound.play('wave').stop, 'function');
    sound.play('broken').stop();
  },
  'assets: files are fetched by their whole assets/ path, and nothing else is fetched': async () => {
    const urls = [], fetcher = async url => { urls.push(url); return { arrayBuffer: async () => 'b', blob: async () => 'blob' }; };
    assert.equal(await loadBytes('assets/audio/wave.m4a', fetcher), 'b');
    assert.equal(await loadBlob('assets/audio/music.mp3', fetcher), 'blob');
    await assert.rejects(loadBytes('audio/wave.m4a', fetcher), /not under/);
    assert.deepEqual(urls, ['assets/audio/wave.m4a', 'assets/audio/music.mp3']);
  },
  'the offline copy holds every sound file': async () => {
    const { readFileSync } = await import('node:fs');
    const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
    for (const url of Object.values(FILES)) assert.ok(sw.includes(`'${url}'`), `${url} is in sw.js`);
  },
  'a page with no audio never throws': async () => {
    const sound = createSound({ win: {} });
    sound.unlock();
    await sound.loadAll();
    sound.boom();
    sound.play('wave').stop();
    const m = sound.music('assets/audio/music.mp3');
    m.volume(0.1);
    m.stop();
  },
  'assets: the old game is found beside the rebuild by its page title, and a missing, broken or slow one is not there (S330)': async () => {
    const page = (status, text, wait = 0) => async url => {
      page.asked = url;
      await new Promise(r => setTimeout(r, wait));
      return { ok: status === 200, text: async () => text };
    };
    assert.equal(await oldGameBeside(page(200, "<title>Donovan's Games</title>")), true);
    assert.equal(page.asked, '../index.html', 'it looks one folder up');
    assert.equal(await oldGameBeside(page(200, '<title>Something else</title>')), false, 'another page up there');
    assert.equal(await oldGameBeside(page(404, '')), false, 'nothing there (the rebuild moved on its own)');
    assert.equal(await oldGameBeside(async () => { throw Error('offline'); }), false, 'no internet');
    assert.equal(await oldGameBeside(page(200, "<title>Donovan's Games</title>", 200), 20), false, 'too slow: the game starts anyway');
  },
});