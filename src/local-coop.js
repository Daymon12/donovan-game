// Co-op lobby (lan.html): like a game lobby where you stand in the middle.
//
// Everyone who opens Co-op on the same Wi-Fi shows up as their own player.
// Press Ready to host: other players can then tap you to join your party,
// and stand next to you (a little behind, at the side). Not ready stops
// hosting. Start goes straight out into Space Rocks: by yourself if no one
// joined, or together.
//
// Together: the host's device (the PC) runs a whole copy of the game for
// each player, in its own frame - the host's own on the screen, the other
// player's hidden behind it, the size and shape of their screen, with their
// own saves (profile.js). The other device gets that copy's 3D picture as
// video (WebRTC), its buttons and words copied over on top (so they're sharp
// and every game works as it is), and its sound; its touches go back to its
// copy. So the tablet does very little: show the picture, send the touches.
//
// The lobby runs on the pairing worker (pairing/) or on the home Wi-Fi
// server (tools/local-coop.mjs), both with pairing/lobby.js.
import { PAIRING_URL } from './coop-config.js';
import { connectPairing, connectLan } from './online-pairing.js';
import { setUpTouch } from './touch.js';

const byId = (id) => document.getElementById(id);
const options = new URLSearchParams(location.search);
const loopback = ['localhost', '127.0.0.1'].includes(location.hostname);
const coarse = matchMedia('(pointer: coarse)').matches;
const device = coarse ? 'tablet' : 'computer';
const lobbyEl = byId('local-lobby');
const status = byId('local-status');
const crowdEl = byId('lobby-crowd');
const mainSlot = byId('slot-main');
const sideSlot = byId('slot-side');
const readyButton = byId('lobby-ready');
const startButton = byId('lobby-start');
const leaveButton = byId('lobby-leave');
const nameButton = byId('lobby-name');
const view = byId('coop-view');
const video = byId('coop-video');
const mirrorFrame = byId('mirror-frame');
const mirrorStage = byId('stage');
const mirrorUi = byId('ui');
const mirrorEdge = byId('mirror-edge');
const touchLayer = byId('touch-layer');
const HOST_COLOR = '#2ec4ff';  // (the blue ship)
const GUEST_COLOR = '#ff7a45'; // (the orange ship)
const CROWD_COLORS = ['#7dffb0', '#c77dff', '#ffd84d', '#ff6fae', '#5bd1c9', '#b0b8ff'];
const NAME_KEY = 'donovan-lobby-name';
const PROFILE_KEY = 'donovan-profile';
const PICTURE_WIDTH = 1920; // (the other player's copy is drawn at most this wide)

let pairing;
let lan = false;        // the home Wi-Fi server
let me = null;          // my id in the lobby
let players = [];
let mine = { role: 'idle' };
let notice = '';        // a message that stays until the next thing you press
let myName = load(NAME_KEY) || (device === 'tablet' ? 'Tablet' : 'Computer');
// This device's own saves on the host (its stars, ship, levels...): a name
// for it that stays the same.
let myProfile = load(PROFILE_KEY);
if (!/^[a-z0-9]{6,40}$/.test(myProfile || '')) {
  myProfile = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');
  try { localStorage.setItem(PROFILE_KEY, myProfile); } catch { /* a new one next time */ }
}

let hosting = false;    // this device runs the games
let playing = false;
let frames = null;      // the host's two copies of the game: { mine, theirs }
let theirSize = null;   // the other player's screen { w, h }
let mirrorTimer;
let stopCapture;

let peer;
let channel;
let stream;
let heartbeat;
let connectionTimer;
let peerCloseTimer;
let pendingCandidates = [];
let dispatch = Promise.resolve();
let audio;

function load(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

// ---------- The lobby ----------

const nameOf = (id) => players.find((p) => p.id === id)?.name || 'Someone';
const canJoin = (p) => mine.role === 'idle' && p.role === 'ready' && !p.partner && p.id !== me;

function colorOf(p, inParty) {
  if (inParty) return p.role === 'guest' || (p.role === 'playing' && !p.host) ? GUEST_COLOR : HOST_COLOR;
  if (p.id === me) return HOST_COLOR;
  let n = 0;
  for (const c of p.id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return CROWD_COLORS[n % CROWD_COLORS.length];
}

// A little astronaut, with their name over their head.
function figure(p, { inParty = false } = {}) {
  const f = document.createElement('div');
  f.className = 'figure';
  f.classList.toggle('you', p.id === me);
  f.classList.toggle('ready', p.role === 'ready' || p.role === 'playing' || (inParty && p.host));
  f.classList.toggle('joinable', !inParty && canJoin(p));
  f.style.setProperty('--suit', colorOf(p, inParty));
  const tag = document.createElement('div');
  tag.className = 'tag';
  const name = document.createElement('span');
  name.className = 'tag-name';
  name.textContent = p.id === me ? `${p.name} (you)` : p.name;
  const badge = document.createElement('span');
  badge.className = 'tag-badge';
  badge.textContent = {
    ready: p.partner && !inParty ? '✓ Ready · full' : '✓ Ready',
    playing: '🚀 Playing',
    guest: inParty ? '✓ In party' : `In ${nameOf(p.partner)}’s party`,
    idle: inParty ? '' : 'Not ready',
  }[p.role] ?? '';
  tag.append(name, badge);
  f.append(tag);
  f.insertAdjacentHTML('beforeend', `
    <svg viewBox="0 0 100 170" aria-hidden="true">
      <ellipse cx="50" cy="163" rx="32" ry="6" fill="rgba(0,0,0,.35)"/>
      <rect x="22" y="62" width="56" height="54" rx="10" fill="#36405f"/>
      <rect x="32" y="110" width="15" height="44" rx="6" fill="currentColor"/>
      <rect x="53" y="110" width="15" height="44" rx="6" fill="currentColor"/>
      <rect x="29" y="148" width="20" height="11" rx="4" fill="#e9eefc"/>
      <rect x="51" y="148" width="20" height="11" rx="4" fill="#e9eefc"/>
      <rect x="13" y="70" width="14" height="40" rx="7" fill="currentColor"/>
      <rect x="73" y="70" width="14" height="40" rx="7" fill="currentColor"/>
      <circle cx="20" cy="112" r="7" fill="#e9eefc"/>
      <circle cx="80" cy="112" r="7" fill="#e9eefc"/>
      <rect x="25" y="64" width="50" height="56" rx="16" fill="currentColor"/>
      <rect x="25" y="102" width="50" height="7" fill="rgba(0,0,0,.22)"/>
      <circle cx="50" cy="83" r="7" fill="#fff" opacity=".9"/>
      <circle cx="50" cy="38" r="30" fill="#eef3ff" stroke="currentColor" stroke-width="5"/>
      <ellipse cx="50" cy="41" rx="21" ry="16" fill="#152049"/>
      <ellipse cx="42" cy="35" rx="8" ry="4.5" fill="#fff" opacity=".55"/>
    </svg>`);
  if (!inParty && canJoin(p)) {
    const pill = document.createElement('div');
    pill.className = 'join-pill';
    pill.textContent = 'Tap to join';
    f.append(pill);
    f.onpointerup = () => {
      notice = '';
      if (pairing?.send('join', { host: p.id })) status.textContent = `Joining ${p.name}…`;
    };
  }
  return f;
}

function drawLobby() {
  const self = players.find((p) => p.id === me) || { id: me, name: myName, role: 'idle' };
  const partner = players.find((p) => p.id === mine.partner);
  // In someone's party: they're in the middle, you're beside them.
  const [main, side] = mine.role === 'guest' || (mine.role === 'playing' && !mine.host && partner)
    ? [partner, self] : [self, partner];
  mainSlot.replaceChildren(figure(main, { inParty: true }));
  sideSlot.replaceChildren(...(side ? [figure(side, { inParty: true })] : []));
  const crowd = players.filter((p) => p.id !== main?.id && p.id !== side?.id);
  crowdEl.replaceChildren(...crowd.map((p) => figure(p)));
  if (!crowd.length) {
    const empty = document.createElement('p');
    empty.className = 'crowd-empty';
    empty.textContent = 'No one else is here yet. Open Co-op on the other device, on the same Wi-Fi.';
    crowdEl.append(empty);
  }

  const guest = mine.role === 'guest';
  readyButton.hidden = guest;
  startButton.hidden = guest;
  leaveButton.hidden = !guest;
  readyButton.disabled = !pairing || mine.role === 'playing';
  readyButton.classList.toggle('on', mine.role === 'ready');
  readyButton.textContent = mine.role === 'ready' ? '✋ Not ready' : '✓ Ready';
  startButton.disabled = playing;
  startButton.textContent = partner && mine.host ? '▶ Start together' : '▶ Start';
  const hint = {
    idle: crowd.some(canJoin)
      ? 'Tap a player who’s ready to join them. Or press Ready so they can join you.'
      : 'Press Ready so someone can join you. Or press Start to play by yourself.',
    ready: partner ? `${partner.name} is in your party. Press Start!` : 'You’re ready! Waiting for someone to join… (or press Start to go by yourself)',
    guest: `You’re in ${partner?.name || 'their'}’s party. Waiting for them to press Start…`,
    playing: 'Starting…',
  };
  status.textContent = notice || hint[mine.role] || '';
}

function showNotice(message) {
  notice = message;
  drawLobby();
}

// Who you are in the lobby: your name, and your screen (the host makes your
// copy of the game that size) and your saves' name.
function myScreen() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2, PICTURE_WIDTH / Math.max(innerWidth, 1));
  return { w: innerWidth, h: innerHeight, dpr: Math.round(dpr * 100) / 100 };
}
const sayHello = () => pairing?.send('hello', { name: myName, device, screen: myScreen(), profile: myProfile });
window.addEventListener('resize', () => {
  clearTimeout(sayHello.timer);
  sayHello.timer = setTimeout(() => { if (!playing) sayHello(); }, 400);
});

nameButton.textContent = `✎ ${myName}`;
nameButton.onclick = () => {
  const name = prompt('Your name in the lobby', myName)?.trim().slice(0, 16);
  if (!name) return;
  myName = name;
  try { localStorage.setItem(NAME_KEY, name); } catch { /* fine */ }
  nameButton.textContent = `✎ ${myName}`;
  sayHello();
};

readyButton.onclick = () => {
  notice = '';
  if (mine.role === 'idle') pairing?.send('ready');
  else if (mine.role === 'ready') pairing?.send('unready');
};

leaveButton.onclick = () => {
  notice = '';
  pairing?.send('leave');
};

startButton.onclick = async () => {
  notice = '';
  if (mine.host && mine.partner) {
    await startTogether();
    return;
  }
  // No one in your party: straight into Space Rocks, by yourself.
  pairing?.send('leave');
  location.assign(new URL('index.html?rocks', location.href));
};

// ---------- The host: a copy of the game for each player ----------

function gameFrame(params, size) {
  const frame = document.createElement('iframe');
  const url = new URL('index.html', location.href);
  url.search = new URLSearchParams({ rocks: '', coop: '', ...params }).toString();
  frame.src = url.href;
  frame.className = 'game-frame';
  frame.allow = 'autoplay';
  if (size) Object.assign(frame.style, { width: `${size.w}px`, height: `${size.h}px` });
  view.append(frame);
  return frame;
}

// The copy's 3D world is up and running.
async function worldOf(frame) {
  for (let i = 0; i < 300; i++) {
    const w = frame.contentWindow?.world;
    if (w?.scene) return w;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('The game didn’t start.');
}

async function startTogether() {
  const guest = players.find((p) => p.id === mine.partner);
  if (!guest || !pairing?.send('start')) {
    showNotice('The other player left.');
    return;
  }
  startButton.disabled = true;
  hosting = true;
  playing = true;
  status.textContent = 'Starting…';
  const s = guest.screen || { w: 1194, h: 834, dpr: 1.6 };
  theirSize = { w: s.w, h: s.h };
  // Both copies are the shape of their screen (so either can be shared when
  // one of you joins the other); yours is shown on your screen, theirs is behind it.
  frames = {
    theirs: gameFrame({ profile: guest.profile || 'guest', dpr: String(s.dpr || 1) }, theirSize),
    mine: gameFrame({}, theirSize),
  };
  showGame();
  showFrames();
  try {
    await worldOf(frames.theirs);
    await openPeer();
  } catch (error) {
    endGame(error.message);
  }
}

// The picture the other player sees: the 3D view of the copy they're in
// (their own, or yours when they've joined you), plus any other drawing it
// does (like Bird Words' pictures). Its buttons and words go separately (mirror).
let capture = null;
function startCapture() {
  const frame = document.createElement('canvas');
  const context = frame.getContext('2d', { alpha: false });
  let lastFrame = -Infinity;
  capture = { frame, source: null, observer: null, world: null };
  capture.draw = () => {
    const doc = capture.source?.contentDocument;
    const canvas = doc?.getElementById('view');
    const now = performance.now();
    if (!canvas || now - lastFrame < 32) return;
    lastFrame = now;
    const scale = Math.min(1, PICTURE_WIDTH / Math.max(1, canvas.width));
    const w = Math.round(canvas.width * scale);
    const h = Math.round(canvas.height * scale);
    if (frame.width !== w || frame.height !== h) Object.assign(frame, { width: w, height: h });
    context.drawImage(canvas, 0, 0, w, h);
    const box = canvas.getBoundingClientRect();
    for (const extra of doc.querySelectorAll('#ui canvas')) {
      const r = extra.getBoundingClientRect();
      if (!r.width || !box.width) continue;
      context.drawImage(extra, (r.left - box.left) * w / box.width, (r.top - box.top) * h / box.height, r.width * w / box.width, r.height * h / box.height);
    }
  };
  stopCapture = () => {
    capture?.world?.scene.onAfterRenderObservable.remove(capture.observer);
    capture = null;
  };
  setSource(frames.theirs);
  const picture = frame.captureStream(30);
  for (const track of picture.getVideoTracks()) track.contentHint = 'detail';
  // Their sound (profile.js sends it here instead of the PC's speakers).
  for (const track of frames.theirs.contentWindow.remoteAudio?.getAudioTracks() || []) picture.addTrack(track);
  return picture;
}

// Draw the picture from this copy of the game now.
function setSource(frame) {
  const world = frame?.contentWindow?.world;
  if (!capture || !world || capture.source === frame) return;
  capture.world?.scene.onAfterRenderObservable.remove(capture.observer);
  capture.source = frame;
  capture.world = world;
  capture.observer = world.scene.onAfterRenderObservable.add(capture.draw);
}

// Their copy's buttons and words, sent over when they change (about 25
// times a second at most), so they show sharp on their screen.
function startMirror() {
  let last = '';
  mirrorTimer = setInterval(() => {
    if (channel?.readyState !== 'open' || channel.bufferedAmount > 1_000_000) return;
    const frame = guestFrame();
    const doc = frame?.contentDocument;
    const stage = doc?.getElementById('stage');
    const ui = doc?.getElementById('ui');
    if (!stage || !ui) return;
    const message = JSON.stringify({
      t: 'ui', fw: frame.clientWidth, fh: frame.clientHeight, joined: join?.joiner === 'theirs',
      stage: stage.getAttribute('style') || '', edge: doc.querySelector('.edge-back')?.getAttribute('style') || '',
      html: ui.innerHTML,
    });
    if (message === last) return;
    last = message;
    sendBig(message);
  }, 40);
}

// Data channel messages have a size limit: big ones go in pieces.
let bigId = 0;
function sendBig(text) {
  const PIECE = 60_000;
  if (text.length <= PIECE) {
    channel.send(text);
    return;
  }
  const id = ++bigId;
  const count = Math.ceil(text.length / PIECE);
  for (let i = 0; i < count; i++) {
    channel.send(JSON.stringify({ t: 'piece', id, i, count, s: text.slice(i * PIECE, (i + 1) * PIECE) }));
  }
}

// Their touch (or click, key, scroll) happens in their copy, like a finger
// on it. Points come as 0..1 across their screen.
function inject(m) {
  if (m?.t === 'back') {
    if (join?.joiner === 'theirs') endJoin();
    return;
  }
  const frame = guestFrame();
  const win = frame?.contentWindow;
  const doc = frame?.contentDocument;
  if (!doc?.body || !m || typeof m !== 'object') return;
  if (m.t === 'key' && (m.e === 'keydown' || m.e === 'keyup')) {
    doc.body.dispatchEvent(new win.KeyboardEvent(m.e, { key: String(m.key).slice(0, 20), code: String(m.code).slice(0, 20), bubbles: true, cancelable: true }));
    return;
  }
  const x = Math.max(0, Math.min(1, Number(m.x) || 0)) * frame.clientWidth;
  const y = Math.max(0, Math.min(1, Number(m.y) || 0)) * frame.clientHeight;
  const target = doc.elementFromPoint(x, y) || doc.body;
  if (m.t === 'wheel') {
    target.dispatchEvent(new win.WheelEvent('wheel', { deltaY: Number(m.dy) || 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    return;
  }
  if (m.t !== 'ptr' || !['down', 'move', 'up', 'cancel'].includes(m.e)) return;
  const held = m.e === 'down' || m.e === 'move';
  const mouse = m.pt === 'mouse';
  const event = new win.PointerEvent(`pointer${m.e}`, {
    bubbles: true, cancelable: true, composed: true,
    pointerId: 100 + (Number(m.id) % 50 || 0), pointerType: mouse ? 'mouse' : 'touch', isPrimary: !!m.primary,
    clientX: x, clientY: y, screenX: x, screenY: y,
    button: m.e === 'move' ? -1 : (Number(m.b) || 0), buttons: held ? (Number(m.bs) || 1) : 0,
    width: mouse ? 1 : 22, height: mouse ? 1 : 22, pressure: held ? 0.5 : 0,
  });
  event.coopRemote = true; // (from the other device: which player it's for, in a shared game - screens.js)
  target.dispatchEvent(event);
}

// ---------- Joining each other's world ----------
// Each copy says which world it's in (screens.js). Landing on the planet
// the other player is on, you join their game (as Orange) instead of
// starting your own; both of you then see that copy. Leaving (the 🚀
// button, or when its owner leaves that world), you're back in your own space.

const place = { mine: null, theirs: null }; // which world each copy is in: { key, api }
let join = null;                             // { owner, joiner, key, api }
const JOINABLE = ['zombie', 'mountain', 'chicken'];
const nameOfFrame = (win) => (frames?.mine.contentWindow === win ? 'mine' : frames?.theirs.contentWindow === win ? 'theirs' : null);
const otherOf = (f) => (f === 'mine' ? 'theirs' : 'mine');
// The copy each person sees: their own, or the shared one while joined.
const shownTo = (who) => (join ? join.owner : who);
const guestFrame = () => frames?.[shownTo('theirs')];

window.coopBridge = {
  here(win, key, api) {
    const f = nameOfFrame(win);
    if (!f) return;
    place[f] = key ? { key, api } : null;
    if (join?.owner === f) endJoin(); // (the owner went somewhere else: the friend goes home)
  },
  land(win, key) {
    const f = nameOfFrame(win);
    if (!f || join || !JOINABLE.includes(key)) return false;
    const owner = otherOf(f);
    const there = place[owner];
    if (there?.key !== key || !there.api) return false;
    join = { owner, joiner: f, key, api: there.api };
    there.api.addFriend(f === 'theirs'); // (their touches come from the other device)
    showFrames();
    return true;
  },
};

function endJoin() {
  if (!join) return;
  const { owner, joiner, key, api } = join;
  join = null;
  if (place[owner]?.api === api) api.removeFriend();
  frames?.[joiner].contentWindow.coopReturn?.(key);
  showFrames();
}

// The host's screen shows the copy the host is in, as big as fits; the
// other player's picture comes from the copy they're in.
function showFrames() {
  if (!frames) return;
  const front = frames[shownTo('mine')];
  const back = frames[otherOf(shownTo('mine'))];
  const k = Math.min(innerWidth / theirSize.w, innerHeight / theirSize.h);
  Object.assign(front.style, {
    zIndex: 1, transform: `translate(${(innerWidth - theirSize.w * k) / 2}px, ${(innerHeight - theirSize.h * k) / 2}px) scale(${k})`,
  });
  Object.assign(back.style, { zIndex: 0, transform: 'none' });
  setSource(guestFrame());
  byId('coop-back').hidden = !(join && join.joiner === 'mine');
}
window.addEventListener('resize', () => showFrames());
byId('coop-back').onclick = () => {
  if (hosting) endJoin();
  else send({ t: 'back' });
};

// ---------- The other player: the picture, the buttons, the touches ----------

// Make `into`'s children match `from`'s, changing only what's different (so
// animations on the buttons keep going instead of starting over).
function morph(into, from) {
  const have = [...into.childNodes];
  const want = [...from.childNodes];
  want.forEach((w, i) => {
    const h = have[i];
    if (!h) into.append(document.importNode(w, true));
    else if (h.nodeType !== w.nodeType || h.nodeName !== w.nodeName) into.replaceChild(document.importNode(w, true), h);
    else if (w.nodeType !== 1) {
      if (h.nodeValue !== w.nodeValue) h.nodeValue = w.nodeValue;
    } else {
      for (const a of [...h.attributes]) if (!w.hasAttribute(a.name)) h.removeAttribute(a.name);
      for (const a of w.attributes) if (h.getAttribute(a.name) !== a.value) h.setAttribute(a.name, a.value);
      morph(h, w);
    }
  });
  for (let i = have.length - 1; i >= want.length; i--) have[i].remove();
}

let mirrorSize = { w: innerWidth, h: innerHeight };
function placeMirror() {
  Object.assign(mirrorFrame.style, {
    width: `${mirrorSize.w}px`, height: `${mirrorSize.h}px`,
    transform: `scale(${innerWidth / mirrorSize.w}, ${innerHeight / mirrorSize.h})`,
  });
}
window.addEventListener('resize', placeMirror);

const pieces = new Map();
function guestMessage(text) {
  let m;
  try { m = JSON.parse(text); } catch { return; }
  if (m.t === 'piece') {
    const list = pieces.get(m.id) || [];
    list[m.i] = m.s;
    pieces.set(m.id, list);
    if (list.filter((p) => p !== undefined).length === m.count) {
      pieces.delete(m.id);
      guestMessage(list.join(''));
    }
    return;
  }
  if (m.t !== 'ui') return;
  if (m.fw !== mirrorSize.w || m.fh !== mirrorSize.h) {
    mirrorSize = { w: m.fw, h: m.fh };
    placeMirror();
  }
  byId('coop-back').hidden = !m.joined;
  if (mirrorStage.getAttribute('style') !== m.stage) mirrorStage.setAttribute('style', m.stage);
  if (mirrorEdge.getAttribute('style') !== m.edge) mirrorEdge.setAttribute('style', m.edge);
  const template = document.createElement('template');
  template.innerHTML = m.html;
  morph(mirrorUi, template.content);
}

function send(m) {
  if (channel?.readyState === 'open' && channel.bufferedAmount < 65536) channel.send(JSON.stringify(m));
}

// Every touch on their screen goes to their copy of the game.
function where(e) {
  return { x: e.clientX / innerWidth, y: e.clientY / innerHeight };
}
let lastMove = 0;
touchLayer.addEventListener('pointerdown', (e) => {
  if (audio?.paused) void audio.play().catch(() => {});
  if (video.paused) void video.play().catch(() => {});
  try { touchLayer.setPointerCapture(e.pointerId); } catch { /* fine */ }
  send({ t: 'ptr', e: 'down', id: e.pointerId, pt: e.pointerType, primary: e.isPrimary, b: e.button, bs: e.buttons, ...where(e) });
});
touchLayer.addEventListener('pointermove', (e) => {
  const now = performance.now();
  if (now - lastMove < 16 && e.pointerType === 'mouse' && !e.buttons) return;
  lastMove = now;
  send({ t: 'ptr', e: 'move', id: e.pointerId, pt: e.pointerType, primary: e.isPrimary, bs: e.buttons, ...where(e) });
});
for (const type of ['up', 'cancel']) {
  touchLayer.addEventListener(`pointer${type}`, (e) => {
    send({ t: 'ptr', e: type, id: e.pointerId, pt: e.pointerType, primary: e.isPrimary, b: e.button, ...where(e) });
  });
}
touchLayer.addEventListener('wheel', (e) => {
  e.preventDefault();
  send({ t: 'wheel', dy: e.deltaY, ...where(e) });
}, { passive: false });
touchLayer.addEventListener('contextmenu', (e) => e.preventDefault());
for (const type of ['keydown', 'keyup']) {
  window.addEventListener(type, (e) => {
    if (!playing || hosting) return;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    send({ t: 'key', e: type, key: e.key, code: e.code });
  });
}

// ---------- Both ----------

function showGame() {
  lobbyEl.hidden = true;
  view.hidden = false;
  view.classList.toggle('hosting', hosting);
  placeMirror();
}

// Back to the lobby (for both: the server tells the other player).
function endGame(message = '') {
  pairing?.send('leave');
  closePeer();
  clearInterval(mirrorTimer);
  frames?.mine.remove();
  frames?.theirs.remove();
  frames = null;
  join = null;
  place.mine = null;
  place.theirs = null;
  byId('coop-back').hidden = true;
  mirrorUi.replaceChildren();
  hosting = false;
  playing = false;
  view.hidden = true;
  lobbyEl.hidden = false;
  showNotice(message);
}
byId('coop-leave').onclick = () => endGame();

function attachChannel(data) {
  channel = data;
  channel.onopen = () => {
    clearTimeout(connectionTimer);
    if (hosting) {
      startMirror();
    } else {
      showGame();
      heartbeat = setInterval(() => send({ t: 'beat' }), 1000);
    }
  };
  data.onmessage = ({ data: message }) => {
    if (typeof message !== 'string') return;
    if (hosting) {
      if (message.length > 512) return;
      try { inject(JSON.parse(message)); } catch { /* Ignore messages the game doesn't recognize. */ }
    } else guestMessage(message);
  };
  data.onclose = () => {
    if (channel !== data || hosting) return;
    peerCloseTimer = setTimeout(() => {
      if (channel === data) endGame('The connection to the host closed.');
    }, 1500);
  };
}

const sendSignal = (signal) => pairing?.send('signal', { signal });

// Video calls start blurry and low: the two devices are on the same Wi-Fi,
// so let the picture use lots of it and keep its full size.
async function sharpenVideo(connection) {
  for (const sender of connection.getSenders()) {
    if (sender.track?.kind !== 'video') continue;
    try {
      const p = sender.getParameters();
      if (!p.encodings?.length) p.encodings = [{}];
      p.encodings[0].maxBitrate = 15_000_000;
      p.encodings[0].maxFramerate = 30;
      p.encodings[0].scaleResolutionDownBy = 1;
      p.degradationPreference = 'maintain-resolution';
      await sender.setParameters(p);
    } catch { /* Older browsers: the normal picture. */ }
  }
}

async function openPeer() {
  const connection = new RTCPeerConnection({ iceServers: [] });
  peer = connection;
  pendingCandidates = [];
  connection.onicecandidate = ({ candidate }) => {
    if (candidate && peer === connection) sendSignal({ kind: 'candidate', data: candidate.toJSON() });
  };
  connection.onconnectionstatechange = () => {
    if (peer === connection && connection.connectionState === 'failed') {
      endGame('Could not connect directly. Make sure both devices are on the same Wi-Fi.');
    }
  };
  if (hosting) {
    stream = startCapture();
    for (const track of stream.getTracks()) connection.addTrack(track, stream);
    attachChannel(connection.createDataChannel('game'));
    const offer = await connection.createOffer();
    await connection.setLocalDescription(offer);
    sendSignal({ kind: 'description', data: connection.localDescription });
    await sharpenVideo(connection);
  } else {
    connectionTimer = setTimeout(() => endGame('Could not connect directly. Make sure both devices are on the same Wi-Fi.'), 20_000);
    connection.ondatachannel = ({ channel: data }) => attachChannel(data);
    connection.ontrack = ({ track, streams }) => {
      if (track.kind === 'audio') {
        audio ||= new Audio();
        audio.srcObject = new MediaStream([track]);
        void audio.play().catch(() => { /* starts on the first touch */ });
        return;
      }
      video.srcObject = streams[0] || new MediaStream([track]);
      void video.play().catch(() => {});
    };
  }
}

async function signal({ kind, data }) {
  if (!peer) return;
  if (kind === 'candidate') {
    if (peer.remoteDescription) await peer.addIceCandidate(data);
    else pendingCandidates.push(data);
    return;
  }
  await peer.setRemoteDescription(data);
  for (const candidate of pendingCandidates.splice(0)) await peer.addIceCandidate(candidate);
  if (data.type === 'offer') {
    await peer.setLocalDescription(await peer.createAnswer());
    sendSignal({ kind: 'description', data: peer.localDescription });
  }
}

function closePeer() {
  clearTimeout(connectionTimer);
  clearTimeout(peerCloseTimer);
  clearInterval(heartbeat);
  stopCapture?.();
  stopCapture = null;
  const old = peer;
  peer = null;
  channel = null;
  old?.close();
  stream?.getVideoTracks().forEach((track) => track.stop());
  stream = null;
  video.srcObject = null;
  if (audio) audio.srcObject = null;
}

// The host pressed Start: join their game.
async function startGuest() {
  playing = true;
  hosting = false;
  notice = '';
  status.textContent = 'Joining the game…';
  try {
    await openPeer();
  } catch (error) {
    endGame(error.message);
  }
}

async function receive(message) {
  switch (message.type) {
    case 'lobby': {
      me = message.you;
      players = Array.isArray(message.players) ? message.players : [];
      mine = players.find((p) => p.id === me) || { role: 'idle' };
      if (!playing) drawLobby();
      break;
    }
    case 'joined':
      if (message.guest) notice = `${nameOf(message.guest)} joined your party!`;
      else notice = '';
      if (!playing) drawLobby();
      break;
    case 'guest-left':
      if (playing && hosting) endGame('The other player left the game.');
      else {
        notice = 'The other player left your party.';
        drawLobby();
      }
      break;
    case 'ended':
      if (playing) endGame('The host ended the game.');
      else showNotice('They stopped hosting.');
      break;
    case 'start':
      if (!hosting) await startGuest();
      break;
    case 'signal':
      await signal(message.signal);
      break;
    case 'error':
      if (!playing) showNotice(message.message);
      break;
  }
}

async function pickLobby() {
  if (PAIRING_URL && !options.has('lan') && (loopback || location.protocol === 'https:')) return { ws: PAIRING_URL };
  try {
    const response = await fetch(new URL('/api/hello', location.origin), { cache: 'no-store' });
    if (response.ok && (await response.json()).lobby) return { lan: location.origin };
  } catch { /* Not the home Wi-Fi server. */ }
  if (loopback) return { ws: 'ws://localhost:8787/lobby' };
  return null;
}

// Small, in the corner: which network's lobby this is (the same code on
// both devices = they can see each other).
async function showNetwork(address) {
  try {
    const url = new URL('/network', address.replace(/^ws/, 'http'));
    const { code, ipv6 } = await (await fetch(url, { cache: 'no-store' })).json();
    if (code) byId('lobby-network').textContent = `Wi-Fi code ${code}${ipv6 ? ' · v6' : ''}`;
  } catch { /* Just a hint. */ }
}

async function connectLobby() {
  drawLobby();
  status.textContent = 'Looking for players…';
  const where = await pickLobby();
  if (!where) {
    status.textContent = 'The co-op lobby isn’t set up yet.';
    return;
  }
  lan = !!where.lan;
  if (where.ws) void showNetwork(where.ws);
  const handlers = {
    onMessage(message) {
      dispatch = dispatch.then(() => receive(message)).catch((error) => {
        if (playing) endGame(error.message);
        else showNotice(error.message);
      });
    },
    onStatus(connected) {
      if (connected) {
        sayHello();
        return;
      }
      if (playing) endGame('Lost the lobby connection. Reconnecting…');
      players = [];
      mine = { role: 'idle' };
      showNotice('Lost the lobby connection. Reconnecting…');
    },
  };
  pairing = where.lan ? connectLan(where.lan, handlers) : connectPairing(where.ws, { invite: options.get('invite'), ...handlers });
}

void connectLobby();

// No magnifier; swipe from the left edge leaves the lobby. (In a game the
// swipe belongs to the game: it goes to its copy like any other touch.)
setUpTouch({ findBack: () => (lobbyEl.hidden ? null : () => byId('local-back').click()) });
window.addEventListener('pagehide', () => pairing?.close());

// For testing from the browser console.
window.coop = {
  async video() {
    const out = [];
    for (const r of (await peer?.getStats())?.values() || []) {
      if ((r.type === 'outbound-rtp' || r.type === 'inbound-rtp') && r.kind === 'video') {
        out.push({ type: r.type, width: r.frameWidth, height: r.frameHeight, fps: r.framesPerSecond, bytes: r.bytesSent ?? r.bytesReceived, limit: r.qualityLimitationReason });
      }
    }
    return out;
  },
  status: () => ({ channel: channel?.readyState, peer: peer?.connectionState, hosting, playing, role: mine.role }),
  frames: () => frames,
};
