// Co-op lobby (lan.html): like a game lobby where you stand in the middle.
//
// Everyone who opens Co-op on the same Wi-Fi shows up as their own player.
// Press Ready to host: other players can then tap you to join your party,
// and stand next to you (a little behind, at the side). Not ready stops
// hosting. Start goes straight out into Space Rocks: by yourself if no one
// joined, or together. Together, both ships have to be on top of a planet
// to land on it.
//
// The host's device runs the game and sends its picture to the other device
// (WebRTC); the other device sends its taps and buttons back.
// The lobby runs on the pairing worker (pairing/) or on the home Wi-Fi
// server (tools/local-coop.mjs), both with pairing/lobby.js.
import { PAIRING_URL } from './coop-config.js';
import { connectPairing, connectLan } from './online-pairing.js';
import { setUpTouch, pressBackButton } from './touch.js';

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
const stage = byId('stage');
const canvas = byId('view');
const ui = byId('ui');
const video = byId('local-video');
const picture = byId('local-picture');
const jeepHud = byId('local-hud');
const spaceHud = byId('space-hud');
const seat = byId('local-seat');
const jet = byId('local-jet');
// The game's size: the shape of the screen of the device that's watching
// (the other player's), short side 834 - like the game on its own (main.js).
// So the picture fills that screen with no bars.
let W = 1280;
let H = 834;
const myAspect = () => innerWidth / innerHeight;
function sizeFor(aspect) {
  const a = Number(aspect) > 0 ? Number(aspect) : 1.5;
  const long = Math.round(834 * Math.min(2.2, Math.max(1.3, a >= 1 ? a : 1 / a)));
  return a >= 1 ? { w: long, h: 834 } : { w: 834, h: long };
}
function setSize({ w, h }) {
  W = w;
  H = h;
  Object.assign(stage.style, { width: `${W}px`, height: `${H}px` });
  fit();
}
const HOST_COLOR = '#2ec4ff';  // (the blue ship)
const GUEST_COLOR = '#ff7a45'; // (the orange ship)
const CROWD_COLORS = ['#7dffb0', '#c77dff', '#ffd84d', '#ff6fae', '#5bd1c9', '#b0b8ff'];
const NAME_KEY = 'donovan-lobby-name';

let pairing;
let lan = false;        // the home Wi-Fi server (it can also send a slower picture if WebRTC can't connect)
let me = null;          // my id in the lobby
let players = [];
let mine = { role: 'idle' };
let notice = '';        // a message that stays until the next thing you press
let myName = load(NAME_KEY) || (device === 'tablet' ? 'Tablet' : 'Computer');

let hostBoot;
let world;
let createWorld;
let Game;
let ZombieGame;
let travel;
let game;
let mode = null;        // 'space' | 'zombie' while the host's game is running
let hosting = false;    // this device runs the game
let playing = false;
let timer;
let state;

let peer;
let channel;
let stream;
let stopCapture;
let heartbeat;
let connectionTimer;
let peerCloseTimer;
let pendingCandidates = [];
let fallback = false;
let disconnectFrameFeed;
let pictureUrl;
let dispatch = Promise.resolve();
const pressed = new Set();

function fit() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
}
setSize({ w: W, h: H });
window.addEventListener('resize', fit);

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

// Who you are in the lobby (and your screen's shape, for the host).
const sayHello = () => pairing?.send('hello', { name: myName, device, aspect: Math.round(myAspect() * 1000) / 1000 });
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
  if (mine.role === 'idle') {
    if (!pairing?.send('ready')) return;
    // Get the game ready now, so Start is quick.
    hostBoot ||= loadHost();
    hostBoot.catch((error) => showNotice(error.message));
  } else if (mine.role === 'ready') {
    pairing?.send('unready');
  }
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

// ---------- The host's game ----------

function script(source) {
  return new Promise((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = new URL(source, document.baseURI);
    tag.onload = resolve;
    tag.onerror = () => reject(new Error('Could not load the 3D game.'));
    document.head.append(tag);
  });
}

// The 3D game's code (when you press Ready, so Start is quick).
async function loadHost() {
  if (Game) return;
  await script('lib/babylon.js');
  await script('lib/babylonjs.loaders.min.js');
  const [worlds, sound, zombie, space, trips] = await Promise.all([
    import('./world.js'), import('./sound.js'), import('./zombie.js'), import('./game.js'), import('./travel.js'),
  ]);
  await sound.loadAll();
  createWorld = worlds.createWorld;
  ZombieGame = zombie.default;
  Game = space.default;
  travel = trips;
}

// The 3D world, the size of the other player's screen.
async function makeWorld(size) {
  if (world && world.W === size.w && world.H === size.h) return;
  world?.engine.dispose();
  world = null;
  setSize(size);
  canvas.hidden = false;
  world = await createWorld(canvas, W, H);
}

async function startTogether() {
  startButton.disabled = true;
  status.textContent = 'Starting…';
  hostBoot ||= loadHost();
  try {
    await hostBoot;
    const guest = players.find((p) => p.id === mine.partner);
    await makeWorld(sizeFor(guest?.aspect));
  } catch (error) {
    showNotice(error.message);
    return;
  }
  if (!mine.partner || !pairing?.send('start')) {
    showNotice('The other player left.');
    return;
  }
  hosting = true;
  playing = true;
  showGame();
  openSpace({ kind: 'middle' }); // (between the planets: zoom out to see them both)
  timer = setInterval(tick, 100);
  try {
    await openPeer();
  } catch (error) {
    endGame(error.message);
  }
}

function clearGame() {
  game?.destroy();
  game = null;
  ui.innerHTML = '';
}

// Out in space, two ships. Only Zombie Planet works with two players so far.
function openSpace(spawn) {
  clearGame();
  mode = 'space';
  game = new Game(world, ui, {
    players: 2,
    spawn,
    net: { planets: ['zombie'] },
    onBack: () => endGame(),
    onRestart: () => openSpace({ kind: 'station' }),
    onPlanet: (key) => { if (key === 'zombie') openZombie(); },
  });
  showHuds();
}

function openZombie() {
  clearGame();
  travel.clear();
  mode = 'zombie';
  game = new ZombieGame(world, ui, {
    localCoop: true,
    resume: travel.level('zombie'),
    dropOff: true,
    onBack: () => endGame(),
    onRestart: openZombie,
    onSpace: ({ chickens, ...progress }) => {
      travel.saveLevel('zombie', progress);
      openSpace({ kind: 'planet', key: 'zombie' });
    },
  });
  if (guestConnected()) game.coop.connect(1);
  showHuds();
}

const guestConnected = () => fallback || channel?.readyState === 'open';

function jeepInfo(slot) {
  return { mode: 'zombie', wave: game.clock.textContent, points: game.points, health: game.jeeps[0].hp, role: game.coop.role(slot) };
}

// Ten times a second: the host's own buttons, and what the other player's buttons show.
function tick() {
  if (!game || !hosting) return;
  if (mode === 'zombie') drawJeepHud(jeepInfo(0));
  const theirs = mode === 'zombie' ? jeepInfo(1) : game.remoteState(1);
  if (!theirs) return;
  if (channel?.readyState === 'open' && channel.bufferedAmount < 32768) channel.send(JSON.stringify(theirs));
  else if (fallback) pairing?.send('relay', { kind: 'state', data: theirs });
}

// The other player's taps and buttons.
function guestInput(action) {
  if (!game || !action || typeof action !== 'object') return;
  if (mode === 'zombie') game.coop.input(1, action);
  else game.remoteInput(1, action);
}

// ---------- The game view (both devices) ----------

function showGame() {
  stage.hidden = false;
  lobbyEl.hidden = true;
  canvas.hidden = !hosting;
  video.hidden = hosting || fallback;
  picture.hidden = hosting || !fallback;
  if (hosting) world.engine.resize();
  showHuds();
}

function showHuds(info = state) {
  const what = hosting ? mode : info?.mode;
  jeepHud.hidden = what !== 'zombie';
  spaceHud.hidden = hosting || what !== 'space';
}

function drawJeepHud(info) {
  byId('local-wave').textContent = [info.wave, `★ ${info.points}`, `Jeep ${info.health}`].filter(Boolean).join(' · ');
  const hint = {
    foot: coarse ? 'Hold where you want to walk' : 'WASD or hold to move · E to board',
    driver: coarse ? 'Hold where you want to drive' : 'Drive with WASD or the mouse',
    gunner: 'Tap a zombie to aim the turret',
    ended: 'The jeep was wrecked. The host can restart.',
  };
  byId('local-role').textContent = info.role === 'ended' ? hint.ended : `${hosting ? 'Blue' : 'Orange'} · ${hint[info.role] || ''}`;
  seat.hidden = info.role === 'ended';
  seat.textContent = info.role === 'foot' ? 'Get in' : 'Get out';
  jet.hidden = info.role !== 'foot';
}

const healthEl = byId('space-health');
const fuelEl = byId('space-fuel').firstElementChild;
const fireEl = byId('space-fire');
function drawSpaceHud(info) {
  const icons = { electric: '⚡', freeze: '❄️' };
  fireEl.firstChild.textContent = icons[info.power] || '⚡';
  for (const b of spaceHud.querySelectorAll('.space-power')) b.classList.toggle('on', b.dataset.power === info.power);
  const left = info.health / Math.max(1, info.maxHealth);
  healthEl.style.setProperty('--left', `${Math.round(left * 100)}%`);
  healthEl.style.setProperty('--color', left > 0.6 ? '#2ecc71' : left > 0.3 ? '#ffd84d' : '#ff4d4d');
  fuelEl.style.height = `${Math.round((info.reserve ? 0.04 : info.fuel) * 100)}%`;
  fuelEl.parentElement.classList.toggle('low', info.reserve || info.fuel < 0.3);
}

// The other device: the host says what to show.
let bannerShown = 0;
function guestState(info) {
  if (!info || typeof info !== 'object' || JSON.stringify(info) === JSON.stringify(state)) return;
  state = info;
  // The game's messages are on the host's screen, not in its picture: show them here too.
  const b = info.banner;
  if (b && b.n !== bannerShown && typeof b.text === 'string') {
    if (b.age < 1500) showBanner(b.text.slice(0, 80), b.color);
    bannerShown = b.n;
  }
  showHuds(info);
  if (info.mode === 'space') drawSpaceHud(info);
  else if (info.mode === 'zombie') drawJeepHud(info);
}

function showBanner(text, color) {
  ui.querySelector('.space-banner')?.remove();
  const b = document.createElement('div');
  b.className = 'wave-banner space-banner';
  b.textContent = text;
  Object.assign(b.style, { left: `${W / 2}px`, top: `${H / 2}px`, color: /^#[0-9a-f]{3,8}$/i.test(color) ? color : '#ffd84d' });
  ui.append(b);
  setTimeout(() => b.remove(), 1800);
}

// Back to the lobby (for both: the server tells the other player).
function endGame(message = '') {
  pairing?.send('leave');
  closePeer();
  clearInterval(timer);
  timer = null;
  clearGame();
  mode = null;
  state = null;
  bannerShown = 0;
  hosting = false;
  playing = false;
  stage.hidden = true;
  lobbyEl.hidden = false;
  showNotice(message);
}

// ---------- Connecting the two devices ----------

function attachChannel(data) {
  channel = data;
  channel.onopen = () => {
    clearTimeout(connectionTimer);
    if (hosting) {
      if (mode === 'zombie') game?.coop.connect(1);
      tick();
    } else {
      showGame();
      heartbeat = setInterval(() => {
        if (data.readyState === 'open' && data.bufferedAmount < 32768) data.send('{"type":"heartbeat"}');
      }, 500);
    }
  };
  data.onmessage = ({ data: message }) => {
    if (typeof message !== 'string' || message.length > 1024) return;
    try {
      const parsed = JSON.parse(message);
      if (hosting) guestInput(parsed);
      else guestState(parsed);
    } catch { /* Ignore messages the game doesn't recognize. */ }
  };
  data.onclose = () => {
    if (channel !== data) return;
    if (hosting) {
      if (mode === 'zombie') game?.coop.disconnect(1);
      else game?.remoteInput(1, { type: 'stop' });
    } else {
      peerCloseTimer = setTimeout(() => {
        if (channel === data && !fallback) endGame('The connection to the host closed.');
      }, 1500);
    }
  };
}

// Can't connect directly: the home Wi-Fi server can pass a slower picture along instead.
function requestFallback() {
  clearTimeout(connectionTimer);
  if (!playing || hosting || fallback) return;
  if (!lan) {
    endGame('Could not connect directly. Make sure both devices are on the same Wi-Fi.');
    return;
  }
  closePeer();
  fallback = true;
  status.textContent = 'Connecting in compatibility mode…';
  pairing.send('relay', { kind: 'fallback' });
  void playFrames();
  heartbeat = setInterval(() => sendInput({ type: 'heartbeat' }), 500);
}

function publishFrames() {
  const frame = document.createElement('canvas');
  frame.width = 960;
  frame.height = Math.round(frame.width * H / W);
  const context = frame.getContext('2d', { alpha: false });
  let lastFrame = 0;
  let sending = false;
  const observer = world.scene.onAfterRenderObservable.add(() => {
    const now = performance.now();
    if (sending || now - lastFrame < 70) return;
    lastFrame = now;
    sending = true;
    context.drawImage(canvas, 0, 0, frame.width, frame.height);
    frame.toBlob(async (image) => {
      try {
        if (image && fallback && pairing?.key) {
          await fetch(new URL('/api/frame', location.origin), { method: 'POST', headers: { 'X-Session': pairing.key }, body: image });
        }
      } catch { /* The next frame can retry. */ }
      finally { sending = false; }
    }, 'image/jpeg', 0.7);
  });
  return () => world.scene.onAfterRenderObservable.remove(observer);
}

async function playFrames() {
  let frame = '';
  picture.onload = showGame;
  while (fallback && playing) {
    try {
      const url = new URL('/api/frame', location.origin);
      url.searchParams.set('key', pairing.key);
      url.searchParams.set('after', frame);
      const response = await fetch(url);
      if (response.status === 200) {
        const image = await response.blob();
        if (!fallback || !playing) return;
        frame = response.headers.get('X-Frame');
        if (pictureUrl) URL.revokeObjectURL(pictureUrl);
        pictureUrl = URL.createObjectURL(image);
        picture.src = pictureUrl;
      }
    } catch { /* Keep trying while the game is on. */ }
    await new Promise((resolve) => setTimeout(resolve, 45));
  }
}

// The host's game picture for the other device, as sharp as the host draws
// it (up to 1920 wide - an iPad screen is 2388).
const PICTURE_WIDTH = 1920;
function captureGame() {
  const frame = document.createElement('canvas');
  const scale = Math.min(1, PICTURE_WIDTH / canvas.width);
  frame.width = Math.round(canvas.width * scale);
  frame.height = Math.round(canvas.height * scale);
  const context = frame.getContext('2d', { alpha: false });
  let lastFrame = -Infinity;
  const observer = world.scene.onAfterRenderObservable.add(() => {
    const now = performance.now();
    if (now - lastFrame >= 32) {
      context.drawImage(canvas, 0, 0, frame.width, frame.height);
      lastFrame = now;
    }
  });
  stopCapture = () => world.scene.onAfterRenderObservable.remove(observer);
  const picture = frame.captureStream(30);
  for (const track of picture.getVideoTracks()) track.contentHint = 'detail'; // (keep it sharp)
  return picture;
}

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

const sendSignal = (signal) => pairing?.send('signal', { signal });

async function openPeer() {
  const connection = new RTCPeerConnection({ iceServers: [] });
  peer = connection;
  pendingCandidates = [];
  connection.onicecandidate = ({ candidate }) => {
    if (candidate && peer === connection) sendSignal({ kind: 'candidate', data: candidate.toJSON() });
  };
  connection.onconnectionstatechange = () => {
    if (peer === connection && connection.connectionState === 'failed' && !hosting) requestFallback();
  };
  if (hosting) {
    stream = captureGame();
    for (const track of stream.getTracks()) connection.addTrack(track, stream);
    attachChannel(connection.createDataChannel('game'));
    const offer = await connection.createOffer();
    await connection.setLocalDescription(offer);
    sendSignal({ kind: 'description', data: connection.localDescription });
    await sharpenVideo(connection);
  } else {
    connectionTimer = setTimeout(requestFallback, lan ? 6500 : 18_000);
    connection.ondatachannel = ({ channel: data }) => attachChannel(data);
    connection.ontrack = ({ streams }) => {
      video.srcObject = streams[0];
      video.onplaying = () => { clearTimeout(connectionTimer); showGame(); };
      void video.play().catch(() => {
        status.textContent = 'Tap the screen to watch the game.';
        lobbyEl.onpointerup = () => { lobbyEl.onpointerup = null; void video.play().catch(() => {}); };
      });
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
  disconnectFrameFeed?.();
  disconnectFrameFeed = null;
  fallback = false;
  picture.onload = null;
  picture.removeAttribute('src');
  if (pictureUrl) URL.revokeObjectURL(pictureUrl);
  pictureUrl = null;
  const old = peer;
  peer = null;
  channel = null;
  old?.close();
  stopCapture?.();
  stopCapture = null;
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  video.srcObject = null;
}

// The host pressed Start: join their game.
async function startGuest() {
  setSize(sizeFor(myAspect())); // (the host makes the game this shape too)
  playing = true;
  hosting = false;
  notice = '';
  status.textContent = 'Joining the game…';
  if (lan && (!window.RTCPeerConnection || options.has('compatible'))) {
    requestFallback();
    return;
  }
  try {
    await openPeer();
  } catch {
    requestFallback();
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
      if (playing && hosting) {
        // (Landing needs both ships, so the game can't go on without them.)
        endGame('The other player left the game.');
      } else {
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
      if (!fallback) await signal(message.signal);
      break;
    case 'relay':
      if (message.kind === 'fallback' && hosting && playing) {
        closePeer();
        fallback = true;
        disconnectFrameFeed = publishFrames();
        if (mode === 'zombie') game?.coop.connect(1);
      } else if (message.kind === 'input' && hosting) guestInput(message.data);
      else if (message.kind === 'state' && !hosting) guestState(message.data);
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
  status.textContent = 'Looking for players…';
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

// No magnifier; swipe from the left edge: leave the game (or the lobby).
setUpTouch({
  findBack() {
    if (!lobbyEl.hidden) return () => byId('local-back').click();
    const visible = [byId('local-exit'), byId('space-exit')].find((b) => b.offsetParent !== null);
    return pressBackButton(ui) || (visible ? () => visible.click() : null);
  },
});

// ---------- Controls (the other device, and the host on the jeep planet) ----------

function input(action) {
  if (stage.hidden || !lobbyEl.hidden || !playing) return;
  if (hosting) {
    if (mode === 'zombie') game?.coop.input(0, action);
  } else sendInput(action);
}

function sendInput(action) {
  if (fallback) pairing?.send('relay', { kind: 'input', data: action });
  else if (channel?.readyState === 'open' && channel.bufferedAmount < 32768) channel.send(JSON.stringify(action));
}

const spaceMode = () => !hosting && state?.mode === 'space';

byId('local-exit').onclick = () => endGame();
byId('space-exit').onclick = () => endGame();
seat.onclick = () => input({ type: 'seat' });
jet.onpointerdown = (event) => {
  jet.setPointerCapture(event.pointerId);
  input({ type: 'jet', held: true });
};
jet.onlostpointercapture = () => input({ type: 'jet', held: false });

// Hold-down buttons (shoot, boost) and tap buttons (powers, zoom) for the space ship.
function holdButton(button, type) {
  button.onpointerdown = (event) => {
    event.stopPropagation();
    button.setPointerCapture(event.pointerId);
    button.classList.add('pressed');
    input({ type, held: true });
  };
  button.onlostpointercapture = () => {
    button.classList.remove('pressed');
    input({ type, held: false });
  };
}
holdButton(fireEl, 'fire');
holdButton(byId('space-boost'), 'boost');
for (const b of spaceHud.querySelectorAll('.space-power')) {
  b.onpointerdown = (event) => {
    event.stopPropagation();
    input({ type: 'power', key: b.dataset.power });
  };
}
byId('space-zoom').onpointerdown = (event) => {
  event.stopPropagation();
  input({ type: 'zoom' });
};

let pointer = null;
let jetFinger = null;
const touches = new Map(); // fingers on the screen (for pinching)
let pinch = null;
const spread = () => {
  const [a, b] = [...touches.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};
const fingerUp = (event) => {
  touches.delete(event.pointerId);
  if (touches.size < 2) pinch = null;
};
window.addEventListener('pointerup', fingerUp);
window.addEventListener('pointercancel', fingerUp);
let lastMove = 0;
const jetUp = (event) => {
  if (event.pointerId !== jetFinger) return;
  jetFinger = null;
  input({ type: 'jet', held: false });
};
window.addEventListener('pointerup', jetUp);
window.addEventListener('pointercancel', jetUp);
function point(event, tap) {
  const r = stage.getBoundingClientRect();
  const normalized = (v) => Math.max(0, Math.min(1, v));
  input({ type: 'point', tap, x: normalized((event.clientX - r.left) / r.width), y: normalized((event.clientY - r.top) / r.height) });
}
// (The host in space uses the game's own touch controls.)
const ownControls = () => hosting && mode !== 'zombie';
stage.onpointerdown = (event) => {
  if (ownControls()) return;
  if (!hosting && video.paused && video.srcObject) void video.play().catch(() => {});
  if (event.button !== 0 || event.target.closest('button, .tap')) return;
  touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointer !== null && spaceMode() && touches.size === 2) {
    // Two fingers in space: pinch to zoom (and stop steering while pinching).
    pinch = { last: spread(), at: 0 };
    input({ type: 'release-point' });
    return;
  }
  if (pointer !== null) {
    // A second finger while walking about: the jetpack, while it's down.
    if (jetFinger === null && event.pointerType !== 'mouse' && !spaceMode()) {
      jetFinger = event.pointerId;
      input({ type: 'jet', held: true });
    }
    return;
  }
  pointer = event.pointerId;
  stage.setPointerCapture(pointer);
  point(event, true);
};
stage.onpointermove = (event) => {
  if (touches.has(event.pointerId)) touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pinch) {
    const now = performance.now();
    const d = spread();
    if (touches.size === 2 && now - pinch.at > 50 && d > 10 && pinch.last > 10) {
      input({ type: 'zoom-by', k: d / pinch.last });
      pinch.last = d;
      pinch.at = now;
    }
    return;
  }
  if (event.pointerId !== pointer || performance.now() - lastMove < 32) return;
  lastMove = performance.now();
  point(event, false);
};
stage.onlostpointercapture = (event) => {
  if (event.pointerId !== pointer) return;
  pointer = null;
  input({ type: 'release-point' });
};

function updateAxes() {
  const held = (...keys) => Number(keys.some((key) => pressed.has(key)));
  input({ type: 'axes', x: held('d', 'arrowright') - held('a', 'arrowleft'), y: held('s', 'arrowdown') - held('w', 'arrowup') });
}
const directions = ['a', 'd', 'w', 's', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'];
window.addEventListener('keydown', (event) => {
  if (stage.hidden || event.repeat || ownControls()) return;
  const key = event.key.toLowerCase();
  if (directions.includes(key)) {
    event.preventDefault();
    pressed.add(key);
    updateAxes();
  } else if (key === 'e' && !spaceMode()) input({ type: 'seat' });
  else if (key === 'shift' && spaceMode()) input({ type: 'boost', held: true });
  else if (key === ' ') {
    event.preventDefault();
    input(spaceMode() ? { type: 'fire', held: true } : { type: 'jet', held: true });
  }
});
window.addEventListener('keyup', (event) => {
  if (ownControls()) return;
  const key = event.key.toLowerCase();
  if (pressed.delete(key)) updateAxes();
  if (key === 'shift' && spaceMode()) input({ type: 'boost', held: false });
  if (key === ' ') input(spaceMode() ? { type: 'fire', held: false } : { type: 'jet', held: false });
});
window.addEventListener('blur', () => {
  pressed.clear();
  if (!ownControls()) input({ type: 'stop' });
});
window.addEventListener('pagehide', () => pairing?.close());

// For testing from the browser console.
window.coop = {
  // The picture being sent / shown: its size, frames per second and bitrate.
  async video() {
    const out = [];
    for (const r of (await peer?.getStats())?.values() || []) {
      if ((r.type === 'outbound-rtp' || r.type === 'inbound-rtp') && r.kind === 'video') {
        out.push({ type: r.type, width: r.frameWidth, height: r.frameHeight, fps: r.framesPerSecond, bytes: r.bytesSent ?? r.bytesReceived, limit: r.qualityLimitationReason });
      }
    }
    return out;
  },
  status: () => ({ channel: channel?.readyState, peer: peer?.connectionState, fallback, mode, hosting, playing, role: mine.role }) };
