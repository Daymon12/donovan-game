// Service worker: saves the game's files on the device so it plays offline.
// Strategy: try the internet first (so updates show up right away),
// and fall back to the saved copy when offline.
// Bump CACHE when you want to force-refresh everything.
const CACHE = 'donovan-v40';

const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'lib/babylon.js',
  'lib/babylonjs.loaders.min.js',
  'src/style.css',
  'src/main.js',
  'src/version.js',
  'src/update.js',
  'src/settings.js',
  'src/world.js',
  'src/screens.js',
  'src/game.js',
  'src/hud.js',
  'src/ship.js',
  'src/rock.js',
  'src/bullets.js',
  'src/zombie.js',
  'src/sound.js',
  'src/wiimote.js',
  'src/shipparts.js',
  'src/shipbuilder.js',
  'src/explore.js',
  'src/stars.js',
  'src/mountain.js',
  'src/bird.js',
  // VOICE START
  'assets/voice/voice.json',
  'assets/voice/words/bird.mp3',
  'assets/voice/say/bird.mp3',
  'assets/voice/words/can.mp3',
  'assets/voice/say/can.mp3',
  'assets/voice/words/cat.mp3',
  'assets/voice/say/cat.mp3',
  'assets/voice/words/cow.mp3',
  'assets/voice/say/cow.mp3',
  'assets/voice/words/dog.mp3',
  'assets/voice/say/dog.mp3',
  'assets/voice/words/duck.mp3',
  'assets/voice/say/duck.mp3',
  'assets/voice/words/fast.mp3',
  'assets/voice/say/fast.mp3',
  'assets/voice/words/fly.mp3',
  'assets/voice/say/fly.mp3',
  'assets/voice/words/frog.mp3',
  'assets/voice/say/frog.mp3',
  'assets/voice/words/goes.mp3',
  'assets/voice/say/goes.mp3',
  'assets/voice/words/hop.mp3',
  'assets/voice/say/hop.mp3',
  'assets/voice/words/i.mp3',
  'assets/voice/say/i.mp3',
  'assets/voice/words/like.mp3',
  'assets/voice/say/like.mp3',
  'assets/voice/words/meow.mp3',
  'assets/voice/say/meow.mp3',
  'assets/voice/words/mom.mp3',
  'assets/voice/say/mom.mp3',
  'assets/voice/words/moo.mp3',
  'assets/voice/say/moo.mp3',
  'assets/voice/words/my.mp3',
  'assets/voice/say/my.mp3',
  'assets/voice/words/oink.mp3',
  'assets/voice/say/oink.mp3',
  'assets/voice/words/pig.mp3',
  'assets/voice/say/pig.mp3',
  'assets/voice/words/quack.mp3',
  'assets/voice/say/quack.mp3',
  'assets/voice/words/run.mp3',
  'assets/voice/say/run.mp3',
  'assets/voice/words/see.mp3',
  'assets/voice/say/see.mp3',
  'assets/voice/words/sun.mp3',
  'assets/voice/say/sun.mp3',
  'assets/voice/words/the.mp3',
  'assets/voice/say/the.mp3',
  'assets/voice/words/we.mp3',
  'assets/voice/say/we.mp3',
  'assets/voice/words/woof.mp3',
  'assets/voice/say/woof.mp3',
  'assets/voice/sentences/01.mp3',
  'assets/voice/sentences/02.mp3',
  'assets/voice/sentences/03.mp3',
  'assets/voice/sentences/04.mp3',
  'assets/voice/sentences/05.mp3',
  'assets/voice/sentences/06.mp3',
  'assets/voice/sentences/07.mp3',
  'assets/voice/sentences/08.mp3',
  'assets/voice/sentences/09.mp3',
  'assets/voice/sentences/10.mp3',
  'assets/voice/phrases/momma1.mp3',
  'assets/voice/phrases/tapfly1.mp3',
  'assets/voice/phrases/again1.mp3',
  'assets/voice/phrases/yay1.mp3',
  'assets/voice/phrases/greatjob1.mp3',
  'assets/voice/phrases/continue1.mp3',
  'assets/voice/phrases/ground1.mp3',
  'assets/voice/phrases/ground2.mp3',
  // VOICE END
  'assets/audio/wave.m4a',
  'assets/audio/music.mp3',
  'assets/kenney/craft_speederA.glb',
  'assets/kenney/meteor_detailed.glb',
  'assets/kenney/meteor.glb',
  'assets/kenney/cars/suv.glb',
  'assets/kenney/cars/Textures/colormap.png',
  'assets/kenney/zombies/zombie-a.glb',
  'assets/kenney/zombies/zombie-c.glb',
  'assets/kenney/graveyard/character-zombie.glb',
  'assets/kenney/graveyard/pine.glb',
  'assets/kenney/graveyard/pine-crooked.glb',
  'assets/kenney/graveyard/Textures/colormap.png',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  // 'no-cache' = always ask GitHub if the file changed (skips the browser's
  // 10-minute reuse window), so new versions show up on the next launch.
  event.respondWith(
    fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }))
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
