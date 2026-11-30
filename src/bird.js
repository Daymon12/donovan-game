// Bird Words: a 2D reading game. "Help Momma Bird feed her babies!"
//
// Momma Bird starts on a branch with a worm in her beak. Her babies are in a
// nest in a tree further on. Tap = flap up, no tap = she drops.
// Bubbles float in, one word each, in order (The -> cat -> goes -> meow).
// Fly into a bubble to pop it: the word is said out loud and lights up in
// the sentence along the bottom.
//   - Touch the ground: back to the nest, start again.
// The teacher's voice leads the way:
//   "Help Momma Bird feed her babies!" -> (she reads the sentence) ->
//   "Tap the screen to fly!" -> pop the sentence ->
//   loop-the-loop -> "Let's do it again!" -> pop it again -> loop-the-loop ->
//   "Yay! Good job!" -> she lands at the babies' nest and feeds them ->
//   "Great job! The duck goes quack." (each word card pops out as she says
//   it) -> "Tap each word to continue!"
// Tapping a word says it (that card grows, the others go grey). Once every
// word has been tapped, it's on to the next sentence by itself.
//
// Drawn on its own flat 2D canvas on top of the 3D view.
import { button, el } from './hud.js';
import * as settings from './settings.js';

const SENTENCES = [
  'The cat goes meow.',
  'The dog goes woof.',
  'The cow goes moo.',
  'The duck goes quack.',
  'The pig goes oink.',
  'The frog can hop.',
  'The bird can fly.',
  'I see the sun.',
  'I like my mom.',
  'We can run fast.',
];

const BAR = 130;           // height of the sentence bar at the bottom
const BIRD_R = 34;         // bird size
const SPEED = 230;         // how fast the bird flies forward (pixels a second)
// How she falls and flaps comes from the Flying setting (Very easy ... Hard).
// (If an old copy of settings.js is still cached without it, use Easy.)
const EASY = { name: 'Easy', value: { gravity: 950, flap: -440, maxFall: 420 } };
const flyingChoice = () => (settings.OPTIONS.birdFlying ? settings.get('birdFlying') : EASY);
const flying = () => flyingChoice().value;
const BIRD_AT = 0.3;       // the bird stays this far across the screen
const NEST_EDGE = 64;      // Momma lands this far right of the nest's middle (the babies are to the left)
const CHAIN_GAP = 200;    // word bubbles this far apart (under a second of flying)
const CHAIN_WAVE = 70;    // each bubble up to this much higher or lower than the last
const LOOP_R = 85;        // size of the hooray loop-the-loop
const LOOP_TIME = 1.3;    // seconds it takes
const LOOP_PAUSE = 0.6;   // after the last word: the bird glides this long, then loops by itself
const ZOOM = { from: 1.15, out: 3.6 }; // opening shot: a gentle zoom out from the bird (while she talks and reads the sentence)

// Which sentence you're on is remembered on the device.
let level = Number(localStorage.getItem('birdLevel')) || 0;

export default class BirdGame {
  constructor(world, ui, { onBack, onRestart }) {
    this.world = world;
    this.ui = ui;
    this.onBack = onBack;
    this.onRestart = onRestart;
    const { W, H } = world;
    this.W = W;
    this.H = H;
    this.GROUND = H - BAR - 40; // top of the grass: touching it sends you home

    // The sentence: what's shown ("meow.") and what's said and put in bubbles ("meow").
    this.level = level % SENTENCES.length;
    this.round = 1; // each sentence is done twice in one flight: round 1, "Let's do it again!", round 2
    this.sentence = SENTENCES[this.level];
    this.shown = this.sentence.split(' ');
    this.words = this.shown.map((w) => w.replace(/[.,!?]/g, ''));

    // Flat 2D canvas, sharp on retina screens.
    this.canvas = el('canvas', 'tap bird-canvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = W * dpr;
    this.canvas.height = H * dpr;
    Object.assign(this.canvas.style, { left: '0px', top: '0px', width: `${W}px`, height: `${H}px` });
    this.ctx = this.canvas.getContext('2d');
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ui.append(this.canvas);

    // Scenery: the start tree, and clouds/hills that scroll slowly behind.
    this.startTree = { x: 0, nestY: this.GROUND - 290, nest: false }; // Momma sits on a branch
    this.fed = false; // the babies have had the worm
    this.endTree = null;
    this.clouds = Array.from({ length: 7 }, (_, i) => ({
      x: i * 330 + Math.random() * 120, y: 50 + Math.random() * 200, s: 0.7 + Math.random() * 0.6,
    }));

    this.makeHud();
    // Before the bubbles come, the teacher says "Tap the bird to fly!"
    unlockSpeech();
    // Opening: a gentle zoom out from the bird while the teacher reads the
    // sentence (each word on the bar grows as she says it). Then the bird
    // says "Tweet tweet!" (in a cloud that goes when the tweets are done),
    // then she says "Tap the screen to fly!"
    this.time = 0;
    this.tweets = []; // the "Tweet!" words that pop up over the bird
    this.zoomStart = Infinity; // stays close until her voice has loaded
    this.goHome((done) => {
      const wait = (ms) => new Promise((ok) => { this.introTimer = setTimeout(ok, ms); });
      loadVoice().then(() => {
        if (this.gone) return;
        this.zoomStart = this.time;
        return new Promise((ok) => teacher('momma', ok));
      }).then(() => wait(150)).then(() => new Promise((ok) => {
        if (this.gone) return;
        sayAll(this.sentence, this.words, (i) => this.lightBar(i), ok);
      })).then(() => {
        if (this.gone) return;
        // Two black "Tweet!" words pop up, one with each tweet.
        const now = this.time;
        this.tweets = [
          { text: 'Tweet!', dx: -30, dy: -82, born: now, until: now + 1.15 },
          { text: 'Tweet!', dx: 60, dy: -128, born: now + 0.42, until: now + 1.15 },
        ];
        tweetTweet();
        return wait(1150);
      }).then(() => { if (!this.gone) teacher('tapfly', done); });
    });

    this.onTap = (e) => { e.preventDefault(); this.tap(); };
    this.canvas.addEventListener('pointerdown', this.onTap);
    this.onKey = (e) => { if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); this.tap(); } };
    window.addEventListener('keydown', this.onKey);

    this.time = 0;
    this.stopFrames = world.onFrame((now, dt) => this.frame(dt / 1000));
    window.birdGame = this; // for testing from the browser console
  }

  destroy() {
    this.gone = true;
    this.stopFrames();
    this.canvas.removeEventListener('pointerdown', this.onTap);
    window.removeEventListener('keydown', this.onKey);
    clearTimeout(this.finishTimer);
    clearTimeout(this.waitTimer);
    clearTimeout(this.introTimer);
    stopTalking();
  }

  // ---------- Starting, and starting over ----------

  // Back in the nest at the start tree, the whole sentence to do again.
  // talk(done) is what the teacher says first: the bird waits in the nest
  // (and the bubbles don't come) until she's finished.
  goHome(talk) {
    const t = this.startTree;
    this.bird = { x: t.x, y: t.nestY - BIRD_R * 0.85, vy: 0, wing: 0, flapping: 0 };
    this.state = 'listen';    // listen -> nest -> fly -> landing -> done
    this.camX = this.bird.x - this.W * BIRD_AT;
    this.endTree = null;
    this.bubbles = [];        // little empty bubbles, just for fun
    this.bits = [];           // bits of popped bubble flying out
    this.texts = [];          // words floating up after a pop
    this.flyTime = 0;
    this.nextBubble = 1;
    this.got = 0;
    this.chain = [];
    this.chainWait = false;
    this.loopNext = null;
    this.updateBar();
    this.hint.style.display = 'none';
    this.afterTalk(talk, () => {
      this.state = 'nest';
      this.spawnChain(this.bird.x + this.W * 0.45);
      this.hint.style.display = '';
    });
  }

  // Runs talk(done), then then() once she's finished (or after a while,
  // in case the talking never says it's done).
  afterTalk(talk, then) {
    const token = {};
    this.talkToken = token;
    let finished = false;
    const done = () => {
      if (finished || this.gone || this.talkToken !== token) return;
      finished = true;
      clearTimeout(this.waitTimer);
      then();
    };
    clearTimeout(this.waitTimer);
    this.waitTimer = setTimeout(done, 20000);
    talk(done);
  }

  tap() {
    unlockSpeech();
    if (this.state === 'listen') {
      chirp(); // still listening to the teacher: just a chirp, no flying yet
    } else if (this.state === 'nest') {
      this.state = 'fly';
      this.bird.vy = flying().flap;
      this.bird.flapping = 0.3;
      this.hint.style.display = 'none';
      this.banner.classList.add('gone');
      chirp();
    } else if (this.state === 'fly') {
      this.bird.vy = flying().flap;
      this.bird.flapping = 0.3;
      chirp();
    }
  }

  // ---------- Every frame ----------

  frame(dt) {
    this.time += dt;
    if (this.state === 'fly') this.fly(dt);
    else if (this.state === 'loop') this.loop(dt);
    else if (this.state === 'landing') this.land(dt);
    else this.bird.vy = 0;

    for (const b of this.bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 500 * dt;
      b.life -= dt;
    }
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const t of this.texts) {
      t.y -= 70 * dt;
      t.life -= dt;
    }
    this.texts = this.texts.filter((t) => t.life > 0);

    // Wings: fast flaps after a tap, slow ones while gliding, tucked in the nest.
    const b = this.bird;
    b.flapping = Math.max(0, b.flapping - dt);
    const looping = this.state === 'loop';
    if (this.state === 'fly' || this.state === 'landing' || looping) b.wing += dt * (b.flapping > 0 || looping ? 28 : 9);
    b.pop = Math.max(0, (b.pop || 0) - dt * 3);
    this.tweets = this.tweets.filter((w) => this.time < w.until);
    this.draw();
  }

  fly(dt) {
    const { bird: b, W } = this;
    this.flyTime += dt;
    b.x += SPEED * dt;
    if (this.loopNext) {
      // Gliding before the loop-the-loop.
      b.vy *= Math.max(0, 1 - dt * 5);
      this.loopNext.t -= dt;
      if (this.loopNext.t <= 0) {
        const then = this.loopNext.then;
        this.loopNext = null;
        this.startLoop(then);
        return;
      }
    } else {
      const f = flying();
      b.vy = Math.min(f.maxFall, b.vy + f.gravity * dt);
    }
    b.y += b.vy * dt;
    if (b.y - BIRD_R < 0) { b.y = BIRD_R; b.vy = Math.max(0, b.vy); }
    this.camX = b.x - W * BIRD_AT;

    // Touched the ground: back to the nest.
    if (b.y + BIRD_R * 0.8 >= this.GROUND) {
      bonk();
      this.flash('Back to the nest!');
      this.goHome((done) => teacher('ground', done));
      return;
    }

    // The word bubbles: a chain, close together, gently waving.
    for (const w of this.chain) w.y = w.baseY + Math.sin(this.time * 1.6 - w.x * 0.006) * 18;
    const t = this.chain[0];
    if (t) {
      if (Math.hypot(b.x - t.x, b.y - t.y) < t.r + BIRD_R * 0.8) this.popWord();
      else if (t.x + t.r < b.x - 80) this.spawnChain(); // missed one: the rest of the chain comes round again
    } else if (!this.chainWait && this.got < this.words.length) {
      // After "Let's do it again!": here come the words again,
      // starting just inside the screen so there's no long wait.
      this.spawnChain(b.x + W * 0.42);
    }

    // Little empty bubbles drifting up, just for fun to pop.
    this.nextBubble -= dt;
    if (this.nextBubble <= 0 && !this.endTree) {
      this.nextBubble = 0.9 + Math.random() * 1.2;
      this.bubbles.push({ x: this.camX + W + 40, y: 80 + Math.random() * (this.GROUND - 160), r: 16 + Math.random() * 16, phase: Math.random() * 6 });
    }
    for (const p of this.bubbles) {
      p.y -= 25 * dt;
      if (Math.hypot(b.x - p.x, b.y - p.y) < p.r + BIRD_R * 0.8) {
        p.popped = true;
        popSound(false);
        this.burst(p.x, p.y, p.r, 8);
      }
    }
    this.bubbles = this.bubbles.filter((p) => !p.popped && p.x > this.camX - 60 && p.y > -60);

    // All the words done and the end tree is close: fly down into its nest.
    const e = this.endTree;
    if (e && b.x >= e.x - W * 0.35) {
      this.state = 'landing';
      this.landFrom = { x: b.x, y: b.y };
      this.landT = 0;
    }
  }

  // A loop-the-loop after a little pause (the bird glides, so it doesn't fall).
  loopSoon(then) {
    this.loopNext = { t: LOOP_PAUSE, then };
  }

  // The bird does a loop-the-loop (forward, up, over the top and round).
  startLoop(then) {
    const b = this.bird;
    this.state = 'loop';
    const R = LOOP_R;
    // Keep the whole loop on screen.
    const cy = Math.max(R + BIRD_R + 20, Math.min(this.GROUND - R - BIRD_R - 30, b.y - R));
    this.looping = { t: 0, x0: b.x, y0: b.y, cy, then };
    excitedTweets();
  }

  loop(dt) {
    const b = this.bird;
    const L = this.looping;
    L.t = Math.min(1, L.t + dt / LOOP_TIME);
    const a = L.t * Math.PI * 2;
    const ease = Math.min(1, L.t / 0.15); // slide from where the bird was onto the circle
    const x = L.x0 + SPEED * LOOP_TIME * L.t + LOOP_R * Math.sin(a);
    const y = L.cy + LOOP_R * Math.cos(a);
    const dx = SPEED * LOOP_TIME + LOOP_R * Math.PI * 2 * Math.cos(a);
    const dy = -LOOP_R * Math.PI * 2 * Math.sin(a);
    b.x = x;
    b.y = L.y0 + (y - L.y0) * ease;
    b.rot = Math.atan2(dy, dx);
    this.camX = b.x - this.W * BIRD_AT;
    // Sparkles along the way.
    if (Math.random() < 0.6) {
      const colors = ['#ffd84d', '#ff7ab6', '#7ee8fa', '#ffffff', '#b8f27c'];
      this.bits.push({ x: b.x - 20, y: b.y + (Math.random() - 0.5) * 30, vx: -60 + Math.random() * 40, vy: -80 + Math.random() * 60, life: 0.7, color: colors[Math.floor(Math.random() * colors.length)] });
    }
    if (L.t >= 1) {
      b.rot = null;
      b.vy = -150;
      this.state = 'fly';
      this.looping = null;
      L.then();
    }
  }

  land(dt) {
    const b = this.bird;
    const e = this.endTree;
    this.landT = Math.min(1, this.landT + dt / 1.4);
    const t = this.landT;
    const ease = t * t * (3 - 2 * t);
    const toX = e.x + NEST_EDGE;
    const toY = e.nestY - BIRD_R * 0.75;
    b.x = this.landFrom.x + (toX - this.landFrom.x) * ease;
    b.y = this.landFrom.y + (toY - this.landFrom.y) * ease - Math.sin(Math.PI * t) * 70;
    b.vy = t < 0.6 ? -200 : 300;
    if (t >= 1) {
      this.state = 'done';
      b.vy = 0;
      // The babies get the worm!
      this.fed = true;
      this.fedAt = this.time;
      this.burst(e.x, e.nestY - 20, 40, 14);
      peeps();
      cheer();
      this.finishTimer = setTimeout(() => this.showFinish(), 900);
    }
  }

  // ---------- Words and bubbles ----------

  // The rest of the sentence as a chain of bubbles, close together so
  // popping them one after another sounds like the sentence. It floats in
  // from the right (or starts at x).
  spawnChain(x = null) {
    const ctx = this.ctx;
    ctx.font = 'bold 42px Arial Rounded MT Bold, Arial, sans-serif';
    this.chain = [];
    let y = this.GROUND * (0.3 + Math.random() * 0.35);
    let at = x;
    for (const word of this.words.slice(this.got)) {
      const r = Math.max(64, ctx.measureText(word).width / 2 + 30);
      const prev = this.chain[this.chain.length - 1];
      if (prev) {
        at = prev.x + Math.max(CHAIN_GAP, prev.r + r + 24);
        y += (Math.random() - 0.5) * 2 * CHAIN_WAVE; // a gentle climb or dip from the last one
      } else {
        at ??= this.camX + this.W + r + 60;
      }
      y = Math.max(r + 30, Math.min(this.GROUND - r - 50, y));
      this.chain.push({ word, x: at, r, baseY: y, y, born: this.time });
    }
  }

  popWord() {
    const t = this.chain.shift();
    popSound(true);
    this.burst(t.x, t.y, t.r, 18);
    this.texts.push({ x: t.x, y: t.y, text: t.word, life: 1.2 });
    this.got++;
    this.updateBar(this.got - 1);
    if (this.got < this.words.length) {
      say(t.word);
    } else if (this.round === 1) {
      // Sentence done once. Still flying: "Let's do it again!", then the bubbles come again.
      // Hooray! A loop-the-loop with excited tweets, then "Let's do it again!"
      this.round = 2;
      this.chainWait = true;
      say(t.word);
      this.loopSoon(() => this.afterTalk((done) => teacher('again', done), () => {
        this.got = 0;
        this.updateBar();
        this.chainWait = false;
      }));
    } else {
      // Done twice: another loop-the-loop, "Yay! Good job!", and the end tree comes into view.
      this.chainWait = true;
      say(t.word);
      this.loopSoon(() => {
        teacher('yay');
        this.endTree = { x: this.bird.x + this.W * 0.95, nestY: this.GROUND - 290, nest: true };
      });
    }
  }

  burst(x, y, r, n) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const sp = 120 + Math.random() * 160;
      this.bits.push({ x: x + Math.cos(a) * r * 0.8, y: y + Math.sin(a) * r * 0.8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5 + Math.random() * 0.3 });
    }
  }

  // ---------- The buttons and the sentence bar (HTML) ----------

  makeHud() {
    const { ui, W, H } = this;
    this.bar = el('div', 'bird-bar');
    Object.assign(this.bar.style, { left: '0px', top: `${H - BAR}px`, width: `${W}px`, height: `${BAR}px` });
    this.barWords = this.shown.map((w) => {
      const s = el('span', 'bird-word');
      s.textContent = w;
      this.bar.append(s);
      return s;
    });
    ui.append(this.bar);

    // The story, at the top until Momma takes off.
    this.banner = el('div', 'bird-banner');
    this.banner.textContent = 'Help Momma Bird feed her babies!';
    Object.assign(this.banner.style, { left: `${W / 2}px`, top: `${H * 0.17}px` });
    ui.append(this.banner);

    this.hint = el('div', 'bird-hint');
    this.hint.textContent = 'Tap to fly!';
    Object.assign(this.hint.style, { left: `${W * BIRD_AT}px`, top: `${this.startTree.nestY - 190}px` });
    ui.append(this.hint);

    this.message = el('div', 'bird-message');
    Object.assign(this.message.style, { left: `${W / 2}px`, top: `${H * 0.16}px` });
    ui.append(this.message);

    const lvl = el('div', 'bird-level');
    lvl.textContent = `Sentence ${this.level + 1}`;
    Object.assign(lvl.style, { left: '24px', top: '24px' });
    ui.append(lvl);

    button(ui, W - 80, 52, '◀ Back', () => this.onBack(), { width: 130, height: 60, fontSize: 24 });
    // Flying: how easy the bird is to control. Tap to change (it's remembered).
    const fly = button(ui, W - 270, 52, '', () => {
      if (settings.OPTIONS.birdFlying) settings.cycle('birdFlying');
      fly.textContent = `🐦 ${flyingChoice().name}`;
    }, { width: 220, height: 60, fontSize: 24, color: '#2e86de' });
    fly.textContent = `🐦 ${flyingChoice().name}`;
  }

  // Words got so far light up; the next one waits. `popped` gets a little bounce.
  updateBar(popped = -1) {
    this.barWords.forEach((s, i) => {
      s.classList.toggle('hit', i < this.got);
      s.classList.toggle('next', i === this.got);
      if (i === popped) {
        s.classList.remove('bounce');
        void s.offsetWidth; // restart the bounce
        s.classList.add('bounce');
      }
    });
  }

  // While the teacher reads the sentence, each word in the bar lights up as she says it.
  lightBar(i) {
    this.barWords.forEach((s, j) => s.classList.toggle('reading', j === i));
  }

  flash(text) {
    this.message.textContent = text;
    this.message.classList.remove('show');
    void this.message.offsetWidth;
    this.message.classList.add('show');
  }

  // ---------- The end: the sentence across the screen ----------

  showFinish() {
    const { ui, W, H } = this;
    this.bar.style.display = 'none';
    const done = el('div', 'bird-finish');
    Object.assign(done.style, { left: '0px', top: '0px', width: `${W}px`, height: `${H}px` });

    const title = el('div', 'bird-finish-title');
    title.textContent = 'Great job!';
    done.append(title);

    // The word cards start hidden and pop out one by one as she says them.
    // Then they're tapped in order, left to right: the one to tap now is big,
    // the ones still to come are grey (and can't be tapped), done ones get a ✓.
    let ready = false;
    let leaving = false;
    let busy = false; // she's saying the word just tapped
    let cur = 0;      // the word to tap next
    const focus = () => cards.forEach((c, j) => {
      c.classList.toggle('big', j === cur);
      c.classList.toggle('grey', j > cur);
      c.classList.toggle('tap', j === cur);
    });
    const row = el('div', 'bird-cards');
    const cards = this.shown.map((w, i) => {
      const c = el('div', 'bird-card waiting');
      c.textContent = w;
      c.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (!ready || leaving || busy || i !== cur) return;
        unlockSpeech();
        busy = true;
        c.classList.add('said');
        say(this.words[i], {
          calm: true,
          onEnd: () => {
            if (this.gone || leaving) return;
            busy = false;
            c.classList.remove('said');
            c.classList.add('tapped');
            cur++;
            focus();
            if (cur === cards.length) {
              // Every word tapped: on to the next sentence.
              leaving = true;
              cheer();
              this.finishTimer = setTimeout(() => this.nextSentence(), 900);
            }
          },
        });
      });
      row.append(c);
      return c;
    });
    done.append(row);
    const light = (i) => cards.forEach((c, j) => {
      c.classList.toggle('lit', j === i);
      if (j === i) c.classList.remove('waiting');
    });

    const hint = el('div', 'bird-finish-hint');
    hint.textContent = 'Tap the big word!';
    hint.style.display = 'none';
    done.append(hint);
    ui.append(done);
    // Long sentences: shrink the cards until they fit on one row.
    for (let size = 84; size > 36 && row.offsetHeight > cards[0].offsetHeight * 1.5; size -= 6) {
      for (const c of cards) Object.assign(c.style, { fontSize: `${size}px`, padding: `${Math.round(size / 6)}px ${Math.round(size / 2.6)}px` });
    }

    // "Great job! The duck goes quack." ... "Tap each word to continue!"
    teacher('greatjob', () => {
      if (this.gone) return;
      sayAll(this.sentence, this.words, light, () => {
        if (this.gone) return;
        for (const c of cards) c.classList.remove('waiting');
        ready = true;
        focus();
        hint.style.display = '';
        teacher('continue');
      });
    });
  }

  nextSentence() {
    level = (this.level + 1) % SENTENCES.length;
    localStorage.setItem('birdLevel', String(level));
    this.onRestart();
  }

  // ---------- Drawing ----------

  draw() {
    const { ctx, W, H, GROUND, camX } = this;
    ctx.save();
    this.applyZoom();

    // Sky
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#6ec6ff');
    sky.addColorStop(1, '#c9ecff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Sun
    ctx.fillStyle = '#fff3a0';
    circle(ctx, W - 170, 110, 52);
    ctx.fillStyle = 'rgba(255, 243, 160, 0.3)';
    circle(ctx, W - 170, 110, 75);

    // Fluffy clouds (slow, far away)
    for (const c of this.clouds) {
      const span = 7 * 330;
      let x = ((c.x - camX * 0.25) % span + span) % span - 200;
      drawCloud(ctx, x, c.y, c.s, '#ffffff');
    }

    // Hills (two layers, the near one moves faster)
    hills(ctx, W, GROUND, camX * 0.35, 120, 0.004, '#9fd88a', 40);
    hills(ctx, W, GROUND, camX * 0.6, 70, 0.007, '#7cc36a', 10);

    // Grass
    ctx.fillStyle = '#5fb14f';
    ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = '#4a9a3d';
    for (let i = -1; i < W / 40 + 1; i++) {
      const x = i * 40 - ((camX % 40) + 40) % 40;
      ctx.beginPath();
      ctx.moveTo(x, GROUND + 6);
      ctx.lineTo(x + 10, GROUND - 10);
      ctx.lineTo(x + 20, GROUND + 6);
      ctx.fill();
    }

    const sx = (x) => x - camX;
    const trees = [this.startTree, this.endTree].filter(Boolean);
    for (const t of trees) {
      drawTreeBack(ctx, sx(t.x), t.nestY, GROUND, t.nest);
      if (t.nest) drawBabies(ctx, sx(t.x), t.nestY, this.time, this.fed ? this.time - this.fedAt : -1);
    }

    // Little bubbles and the word bubbles
    for (const p of this.bubbles) drawBubble(ctx, sx(p.x) + Math.sin(this.time * 2 + p.phase) * 6, p.y, p.r);
    for (const t of this.chain) {
      // New bubbles grow in with a little bounce.
      const k = Math.min(1, (this.time - (t.born ?? -9)) / 0.35);
      const grow = 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
      ctx.save();
      ctx.translate(sx(t.x), t.y);
      ctx.scale(grow, grow);
      ctx.translate(-sx(t.x), -t.y);
      drawBubble(ctx, sx(t.x), t.y, t.r);
      ctx.font = 'bold 42px Arial Rounded MT Bold, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText(t.word, sx(t.x), t.y + 2);
      ctx.fillStyle = '#1d3557';
      ctx.fillText(t.word, sx(t.x), t.y + 2);
      ctx.restore();
    }

    // The bird
    const b = this.bird;
    drawBird(ctx, sx(b.x), b.y, b.vy, b.wing, this.state === 'fly' || this.state === 'landing' || this.state === 'loop', ROBIN, b.rot, 1 + 0.25 * Math.sin(Math.PI * (b.pop || 0)), !this.fed);
    for (const w of this.tweets) drawTweet(ctx, sx(b.x) + w.dx, b.y + w.dy, w.text, this.time - w.born, w.dx < 0 ? -0.12 : 0.1);
    for (const tr of trees) if (tr.nest) drawNestFront(ctx, sx(tr.x), tr.nestY);

    // Pop bits and floating words
    for (const p of this.bits) {
      ctx.fillStyle = p.color || 'rgba(255, 255, 255, 0.9)';
      circle(ctx, sx(p.x), p.y, (p.color ? 7 : 5) * Math.min(1, p.life * 2));
    }
    for (const w of this.texts) {
      ctx.globalAlpha = Math.min(1, w.life);
      ctx.font = 'bold 54px Arial Rounded MT Bold, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#1d3557';
      ctx.strokeText(w.text, sx(w.x), w.y);
      ctx.fillStyle = '#ffd84d';
      ctx.fillText(w.text, sx(w.x), w.y);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // Opening shot: starts a little closer on the bird and gently zooms out.
  applyZoom() {
    const k = Math.max(0, Math.min(1, (this.time - this.zoomStart) / ZOOM.out));
    if (k >= 1) return;
    const e = k * k * (3 - 2 * k);
    const z = ZOOM.from + (1 - ZOOM.from) * e;
    const bx = this.bird.x - this.camX;
    const by = this.bird.y;
    this.ctx.translate(bx, by);
    this.ctx.scale(z, z);
    this.ctx.translate(-bx, -by);
  }
}

// ---------- Drawing helpers ----------

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawCloud(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  circle(ctx, x, y, 34 * s);
  circle(ctx, x + 38 * s, y - 16 * s, 40 * s);
  circle(ctx, x + 80 * s, y, 32 * s);
  circle(ctx, x + 40 * s, y + 12 * s, 30 * s);
}

function hills(ctx, W, ground, offset, height, freq, color, lift) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, ground);
  for (let x = 0; x <= W; x += 10) {
    const u = x + offset;
    const y = ground - lift - height * (0.5 + 0.3 * Math.sin(u * freq) + 0.2 * Math.sin(u * freq * 2.3 + 1));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, ground);
  ctx.closePath();
  ctx.fill();
}

function drawTreeBack(ctx, x, nestY, ground, nest = true) {
  if (x < -300 || x > ctx.canvas.width + 300) return;
  // Trunk
  ctx.fillStyle = '#7a4a24';
  ctx.beginPath();
  ctx.moveTo(x - 36, ground + 12);
  ctx.quadraticCurveTo(x - 18, (ground + nestY) / 2, x - 22, nestY + 14);
  ctx.lineTo(x + 22, nestY + 14);
  ctx.quadraticCurveTo(x + 18, (ground + nestY) / 2, x + 36, ground + 12);
  ctx.fill();
  // A branch
  ctx.strokeStyle = '#7a4a24';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 10, nestY + 110);
  ctx.lineTo(x + 95, nestY + 60);
  ctx.stroke();
  // Leaves
  const blobs = [[-95, -10, 78], [95, -5, 80], [0, -95, 100], [-60, -150, 70], [60, -155, 72], [-120, -80, 60], [125, -85, 60]];
  ctx.fillStyle = '#3e9b3a';
  for (const [dx, dy, r] of blobs) circle(ctx, x + dx, nestY + dy, r);
  ctx.fillStyle = '#56b84d';
  for (const [dx, dy, r] of blobs) circle(ctx, x + dx - r * 0.2, nestY + dy - r * 0.25, r * 0.55);
  circle(ctx, x + 105, nestY + 55, 34);
  if (!nest) {
    // A branch for Momma to sit on, with a couple of leaves at the end.
    ctx.strokeStyle = '#7a4a24';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(x - 60, nestY + 16);
    ctx.quadraticCurveTo(x + 10, nestY + 4, x + 85, nestY + 8);
    ctx.stroke();
    ctx.fillStyle = '#56b84d';
    ctx.beginPath();
    ctx.ellipse(x + 98, nestY + 2, 16, 8, -0.4, 0, Math.PI * 2);
    ctx.ellipse(x + 92, nestY + 18, 14, 7, 0.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // Inside of the nest (behind the bird)
  ctx.fillStyle = '#5a3517';
  ctx.beginPath();
  ctx.ellipse(x, nestY - 2, 52, 14, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Three fluffy baby birds in the nest. Hungry: bobbing with beaks open wide.
// fedFor >= 0: they've had the worm (happy eyes, bouncing).
function drawBabies(ctx, x, nestY, t, fedFor) {
  const fed = fedFor >= 0;
  [-38, -8, 22].forEach((dx, i) => {
    const bob = fed ? -Math.abs(Math.sin(t * 7 + i * 1.1)) * 10 : Math.sin(t * 5 + i * 1.7) * 4;
    const bx = x + dx;
    const by = nestY - 20 + bob;
    const r = 19;
    // fluffy body and a tuft on top
    ctx.fillStyle = '#ffd27a';
    circle(ctx, bx, by, r);
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - 2, by - r + 2); ctx.lineTo(bx - 5, by - r - 7);
    ctx.moveTo(bx + 2, by - r + 2); ctx.lineTo(bx + 4, by - r - 8);
    ctx.stroke();
    // eyes
    ctx.fillStyle = '#1b1b2f';
    if (fed) {
      ctx.strokeStyle = '#1b1b2f';
      ctx.lineWidth = 2.5;
      for (const ex of [-6, 6]) { ctx.beginPath(); ctx.arc(bx + ex, by - 3, 3.5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    } else {
      circle(ctx, bx - 6, by - 4, 2.6);
      circle(ctx, bx + 6, by - 4, 2.6);
    }
    // beak: wide open when hungry (opening and shutting), small and shut when fed
    const open = fed ? 0 : 5 + Math.max(0, Math.sin(t * 9 + i * 2)) * 6;
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath();
    ctx.moveTo(bx - 6, by + 2);
    ctx.lineTo(bx, by + 2 - 6 - open);
    ctx.lineTo(bx + 6, by + 2);
    ctx.fill();
    ctx.fillStyle = '#f26d1c';
    ctx.beginPath();
    ctx.moveTo(bx - 5, by + 3);
    ctx.lineTo(bx, by + 6 + open * 0.4);
    ctx.lineTo(bx + 5, by + 3);
    ctx.fill();
  });
}

function drawNestFront(ctx, x, nestY) {
  ctx.fillStyle = '#9a6633';
  ctx.beginPath();
  ctx.ellipse(x, nestY + 6, 64, 28, 0, 0, Math.PI);
  ctx.ellipse(x, nestY + 2, 64, 10, 0, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#6b4220';
  ctx.lineWidth = 3;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * 16 - 10, nestY + 2 + Math.abs(i) * 2);
    ctx.lineTo(x + i * 16 + 12, nestY + 22 - Math.abs(i) * 3);
    ctx.stroke();
  }
}

function drawBubble(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
  g.addColorStop(0.65, 'rgba(190, 235, 255, 0.3)');
  g.addColorStop(1, 'rgba(140, 200, 255, 0.6)');
  ctx.fillStyle = g;
  circle(ctx, x, y, r);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = Math.max(3, r * 0.08);
  ctx.beginPath();
  ctx.arc(x, y, r * 0.75, Math.PI * 1.1, Math.PI * 1.45);
  ctx.stroke();
}

// Our bird's colours.
const ROBIN = { body: '#ff7a3d', tail: '#d9532a', tummy: '#ffd3a1', wing: '#e0552a', beak: '#ffc928', r: BIRD_R, facing: 1 };

// A "Tweet!" word popping up (age = seconds since it appeared).
function drawTweet(ctx, x, y, text, age, tilt = 0) {
  if (age < 0) return;
  const k = Math.min(1, age / 0.25);
  const pop = 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; // grows in with a little bounce
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pop, pop);
  ctx.rotate(tilt);
  ctx.font = 'bold 44px Arial Rounded MT Bold, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = '#111111';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// A little pink worm held in Momma's beak, wiggling.
function drawWorm(ctx, R) {
  const t = performance.now() / 1000;
  const hx = R * 1.2;
  const hy = R * 0.05;
  const down = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    down.push([hx + u * R * 0.3 + Math.sin(t * 9 + u * 5) * R * 0.12 * u, hy + u * R * 0.45]);
  }
  const up = [];
  for (let i = 0; i <= 4; i++) {
    const u = i / 4;
    up.push([hx + u * R * 0.3, hy - u * R * 0.2 + Math.sin(t * 11 + u * 4) * R * 0.06 * u]);
  }
  const line = (pts) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#c95f7e';
  ctx.lineWidth = R * 0.18;
  line(down);
  line(up);
  ctx.strokeStyle = '#f497b2';
  ctx.lineWidth = R * 0.11;
  line(down);
  line(up);
  ctx.restore();
}

function drawBird(ctx, x, y, vy, wing, flying, look = ROBIN, rot = null, grow = 1, worm = false) {
  const R = look.r;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(look.facing * grow, grow);
  ctx.rotate(rot ?? (flying ? Math.max(-0.45, Math.min(0.6, vy / 1300)) : 0));
  // Tail
  ctx.fillStyle = look.tail;
  ctx.beginPath();
  ctx.moveTo(-R * 0.8, -R * 0.1);
  ctx.lineTo(-R * 1.5, -R * 0.5);
  ctx.lineTo(-R * 1.4, R * 0.1);
  ctx.lineTo(-R * 1.5, R * 0.5);
  ctx.closePath();
  ctx.fill();
  // Body and tummy
  ctx.fillStyle = look.body;
  circle(ctx, 0, 0, R);
  ctx.fillStyle = look.tummy;
  ctx.beginPath();
  ctx.ellipse(R * 0.15, R * 0.35, R * 0.62, R * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  if (worm) drawWorm(ctx, R);
  // Beak
  ctx.fillStyle = look.beak;
  ctx.beginPath();
  ctx.moveTo(R * 0.85, -R * 0.2);
  ctx.lineTo(R * 1.45, R * 0.02);
  ctx.lineTo(R * 0.85, R * 0.25);
  ctx.closePath();
  ctx.fill();
  // Eye
  ctx.fillStyle = '#ffffff';
  circle(ctx, R * 0.45, -R * 0.3, R * 0.27);
  ctx.fillStyle = '#1b1b2f';
  circle(ctx, R * 0.53, -R * 0.3, R * 0.14);
  ctx.fillStyle = '#ffffff';
  circle(ctx, R * 0.57, -R * 0.36, R * 0.05);
  // Wing: flaps while flying, tucked in the nest
  const a = flying ? Math.sin(wing) * 0.8 : 0.2;
  ctx.save();
  ctx.translate(-R * 0.15, R * 0.05);
  ctx.rotate(-a);
  ctx.fillStyle = look.wing;
  ctx.beginPath();
  ctx.ellipse(-R * 0.35, 0, R * 0.6, R * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

// ---------- Talking ----------
//
// The teacher's voice is recorded clips in assets/voice (made by
// tools/make_voice.py). Any word without a clip is said by the iPad's
// built-in voice instead.

let clips = null;          // voice.json: which file is which word / sentence / line
const sounds = {};         // file -> decoded sound, ready to play
let loading = null;
let talking = null;        // the clip playing now (a new one stops it)

function loadVoice() {
  if (loading) return loading;
  loading = fetch('assets/voice/voice.json').then((r) => r.json()).then(async (data) => {
    clips = data;
    const c = audio();
    if (!c) return;
    const files = [...Object.values(data.words), ...Object.values(data.say || {}), ...Object.values(data.sentences).map((s) => s.file), ...Object.values(data.phrases).flat()];
    await Promise.all(files.map(async (f) => {
      try {
        const buf = await (await fetch(`assets/voice/${f}`)).arrayBuffer();
        const snd = await new Promise((ok, fail) => c.decodeAudioData(buf, ok, fail));
        // Where the talking really starts and stops (the clips have quiet at
        // both ends). Leave a little room so soft sounds ("f", "s") aren't cut off.
        const d = snd.getChannelData(0);
        const QUIET = 0.003;
        let first = 0;
        while (first < d.length && Math.abs(d[first]) < QUIET) first++;
        let last = d.length - 1;
        while (last > first && Math.abs(d[last]) < QUIET) last--;
        snd.talkStart = Math.max(0, first / snd.sampleRate - 0.06);
        snd.talkEnd = Math.min(snd.duration, last / snd.sampleRate + 0.3);
        sounds[f] = snd;
      } catch { /* that one will use the iPad voice */ }
    }));
  }).catch(() => { /* no clips yet: the iPad voice says everything */ });
  return loading;
}

// Plays a clip. Returns false if it isn't loaded (so the caller can fall back).
function playClip(file, onEnd) {
  const c = audio();
  const buf = file && sounds[file];
  if (!c || !buf) return false;
  stopTalking();
  const src = c.createBufferSource();
  src.buffer = buf;
  src.connect(c.destination);
  const me = { src, done: false, onEnd };
  src.onended = () => { if (!me.done) { me.done = true; if (talking === me) talking = null; onEnd?.(); } };
  talking = me;
  src.start(0, buf.talkStart, Math.max(0.1, buf.talkEnd - buf.talkStart));
  return true;
}

// The teacher says one of her lines ('tapfly', 'again', 'yay', 'ground'...).
function teacher(key, onEnd) {
  const list = clips?.phrases?.[key];
  const file = list?.[Math.floor(Math.random() * list.length)];
  if (!playClip(file, onEnd)) onEnd?.();
}

let voice = null;
function pickVoice() {
  if (voice || !window.speechSynthesis) return voice;
  const all = speechSynthesis.getVoices().filter((v) => /^en[-_]US/i.test(v.lang));
  // The nicer downloaded iPad voices first.
  voice = all.find((v) => /premium|enhanced/i.test(v.name) || /premium|enhanced/i.test(v.voiceURI))
    || all.find((v) => /samantha|ava/i.test(v.name))
    || all.find((v) => v.localService) || all[0] || null;
  return voice;
}

// iPads only let a page talk after a tap, so the first tap says nothing quietly.
let unlocked = false;
function unlockSpeech() {
  audio();
  if (unlocked || !window.speechSynthesis) return;
  unlocked = true;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  speechSynthesis.speak(u);
}

function stopTalking() {
  if (talking) {
    // Cut off by something new: it still counts as finished, so nothing waits on it forever.
    const old = talking;
    old.done = true;
    talking = null;
    try { old.src.stop(); } catch { /* already finished */ }
    if (old.onEnd) setTimeout(old.onEnd, 0);
  }
  if (window.speechSynthesis) speechSynthesis.cancel();
}

const clean = (w) => w.replace(/[^A-Za-z']/g, '').toLowerCase();

// Say one word.
// calm: the slower, natural-pitch clip (for the word cards at the end).
function say(word, { onEnd, calm = false } = {}) {
  const w = clean(word);
  if (calm && playClip(clips?.say?.[w], onEnd)) return;
  if (playClip(clips?.words?.[w], onEnd)) return;
  speak(word, { onEnd });
}

function speak(text, { onEnd, onBoundary, onStart } = {}) {
  if (!window.speechSynthesis) { onEnd?.(); return; }
  stopTalking();
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice();
  if (v) u.voice = v;
  u.lang = v?.lang || 'en-US';
  u.rate = 0.85;
  u.pitch = 1.2;
  u.onstart = () => onStart?.();
  u.onboundary = (e) => onBoundary?.(e);
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  speechSynthesis.speak(u);
}

// Say the whole sentence, lighting up each word as it's said.
let lightTimers = [];
function sayAll(sentence, words, light, done) {
  lightTimers.forEach(clearTimeout);
  lightTimers = [];
  const rec = clips?.sentences?.[sentence];
  const finish = () => setTimeout(() => { light(-1); done?.(); }, 300);
  if (rec && playClip(rec.file, finish)) {
    // The clip knows when each word starts.
    words.forEach((_, i) => lightTimers.push(setTimeout(() => light(i), Math.max(0, (rec.starts[i] ?? i * 0.45) - (sounds[rec.file]?.talkStart ?? 0) + 0.05) * 1000)));
    return;
  }
  // iPad voice. (If it doesn't say where it's up to, guess from the time.)
  const text = words.join(' ');
  const starts = [];
  let at = 0;
  for (const w of words) { starts.push(at); at += w.length + 1; }
  let heard = false;
  speak(text, {
    onStart: () => {
      light(0);
      lightTimers.push(setTimeout(() => {
        if (heard) return;
        words.forEach((_, i) => { if (i > 0) lightTimers.push(setTimeout(() => light(i), i * 430 - 300)); });
      }, 300));
    },
    onBoundary: (e) => {
      if (e.name && e.name !== 'word') return;
      heard = true;
      let i = 0;
      while (i + 1 < starts.length && starts[i + 1] <= e.charIndex) i++;
      light(i);
    },
    onEnd: () => { lightTimers.forEach(clearTimeout); finish(); },
  });
  if (!window.speechSynthesis) {
    words.forEach((_, i) => lightTimers.push(setTimeout(() => light(i), i * 430)));
    lightTimers.push(setTimeout(finish, words.length * 430));
  }
}

// ---------- Little sounds (made up on the spot, no files) ----------

let actx = null;
function audio() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    actx = new AC();
  }
  if (actx.state !== 'running') actx.resume();
  return actx;
}

function tone(type, from, to, ms, vol, delay = 0) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + ms / 1000);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + ms / 1000 + 0.02);
}

function popSound(big) { tone('sine', big ? 420 : 700, big ? 1300 : 1700, big ? 140 : 90, big ? 0.35 : 0.2); }
// One bird note: a pitch slide (Hz, from -> to) with an optional fast wobble
// (trill = wobbles a second, depth = how far it wobbles in Hz).
function note(from, to, ms, { delay = 0, vol = 0.14, trill = 0, depth = 0 } = {}) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + delay;
  const end = t + ms / 1000;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, end);
  if (trill) {
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = trill;
    lg.gain.value = depth;
    lfo.connect(lg).connect(o.frequency);
    lfo.start(t);
    lfo.stop(end + 0.02);
  }
  // Quick fade in and out, so it sounds like a bird, not a beep.
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(end + 0.02);
}

// A different bird noise every tap (never the same one twice in a row).
// Each one is a little higher or lower each time too.
const CHIRPS = [
  (p) => { note(1800 * p, 2700 * p, 80); note(2000 * p, 3000 * p, 80, { delay: 0.11 }); },  // tweet-tweet
  (p) => note(3800 * p, 2300 * p, 70, { vol: 0.16 }),                                       // cheep
  (p) => note(2600 * p, 3000 * p, 260, { trill: 32, depth: 450 * p, vol: 0.1 }),            // trill
  (p) => [0, 0.07, 0.14].forEach((d) => note(3200 * p, 2600 * p, 45, { delay: d })),        // chip-chip-chip
  (p) => { note(1500 * p, 2600 * p, 170, { trill: 9, depth: 120 }); note(2600 * p, 1900 * p, 120, { delay: 0.18 }); }, // whee-oo whistle
  (p) => { note(2200 * p, 3400 * p, 60); note(3400 * p, 2000 * p, 60, { delay: 0.06 }); note(2400 * p, 3000 * p, 90, { delay: 0.13 }); }, // warble
  (p) => note(4200 * p, 4600 * p, 140, { trill: 55, depth: 600 * p, vol: 0.08 }),           // tiny twitter
  (p) => { note(2900 * p, 1600 * p, 110); note(1700 * p, 2400 * p, 80, { delay: 0.12 }); }, // chee-wit
];
// "Tweet tweet!" when it says hello.
function tweetTweet() {
  CHIRPS[0](1);
  setTimeout(() => CHIRPS[0](1.08), 420);
}

// Lots of quick, high, happy chirps (the loop-the-loop).
function excitedTweets() {
  [0, 0.16, 0.3, 0.46, 0.62, 0.8, 1.0].forEach((d, i) => setTimeout(() => {
    CHIRPS[[0, 1, 5, 3, 6, 0, 2][i]](1.15 + Math.random() * 0.2);
  }, d * 1000));
}

// The babies peeping happily (lots of tiny high chirps).
function peeps() {
  [0, 0.1, 0.22, 0.3, 0.45, 0.55, 0.7, 0.85].forEach((d) => setTimeout(() => {
    note(3400 + Math.random() * 900, 4200 + Math.random() * 700, 60, { vol: 0.08 });
  }, d * 1000));
}

let lastChirp = -1;
function chirp() {
  let i;
  do i = Math.floor(Math.random() * CHIRPS.length); while (i === lastChirp);
  lastChirp = i;
  CHIRPS[i](0.85 + Math.random() * 0.3);
}
function bonk() { tone('triangle', 300, 90, 300, 0.35); }
function cheer() { [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f * 1.01, 220, 0.25, i * 0.12)); }
