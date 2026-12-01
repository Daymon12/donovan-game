// Planet guard: run on every pull request (.github/workflows/planet-guard.yml).
//
// Someone who isn't the game's owner may only change ONE planet folder,
// planets/<name>/, and only one they own (its owner.txt says their GitHub
// name), or a new one they're adding. They may also add that one name to
// planets/list.js. Anything else fails the check, so the pull request can't
// be merged by mistake.
//
// Usage: node tools/planet-guard.mjs <author> <base-sha> <head-sha>
import { execFileSync } from 'node:child_process';

const OWNER = 'Daymon12';         // the game's owner: may change anything
const MAX_FILE = 5 * 1024 * 1024; // 5 MB per file
const NAME = /^[a-z0-9][a-z0-9-]{1,29}$/;
const RESERVED = new Set(['zombie', 'mountain', 'chicken', 'station', 'list.js', 'readme.md']);
const FILE_TYPES = /\.(js|json|txt|md|glb|gltf|bin|png|jpe?g|webp|mp3|m4a|ogg|wav)$/i;

const [author, base, head] = process.argv.slice(2);
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
const show = (sha, path) => { try { return git('show', `${sha}:${path}`); } catch { return null; } };
const problems = [];
const warnings = [];

if (author.toLowerCase() === OWNER.toLowerCase()) {
  console.log(`✅ ${author} owns the game: anything goes.`);
  process.exit(0);
}

const changed = git('diff', '--name-status', '--no-renames', `${base}...${head}`).trim().split('\n').filter(Boolean)
  .map((line) => { const [status, path] = line.split('\t'); return { status, path }; });

// Which planet folders does this touch?
const planets = new Set();
let listChanged = false;
for (const { path } of changed) {
  const m = path.match(/^planets\/([^/]+)\/.+/);
  if (m) planets.add(m[1]);
  else if (path === 'planets/list.js') listChanged = true;
  else problems.push(`${path}: only files inside your planet folder (planets/<name>/) can be changed.`);
}

if (planets.size > 1) problems.push(`Changes ${planets.size} planets (${[...planets].join(', ')}): one planet per pull request.`);
if (planets.size === 0 && listChanged) problems.push('Changes planets/list.js without a planet folder.');

for (const name of planets) {
  if (!NAME.test(name) || RESERVED.has(name)) {
    problems.push(`"${name}" can't be a planet name: use 2-30 lower-case letters, numbers and dashes.`);
    continue;
  }
  const oldOwner = show(base, `planets/${name}/owner.txt`)?.trim();
  const newOwner = show(head, `planets/${name}/owner.txt`)?.trim();
  if (oldOwner && oldOwner.toLowerCase() !== author.toLowerCase()) {
    problems.push(`planets/${name}/ belongs to ${oldOwner}, not ${author}.`);
  } else if (!oldOwner && newOwner?.toLowerCase() !== author.toLowerCase()) {
    problems.push(`New planet: planets/${name}/owner.txt must contain just your GitHub name (${author}).`);
  }
  if (oldOwner && newOwner !== oldOwner) problems.push(`planets/${name}/owner.txt can't be changed.`);
  if (!show(head, `planets/${name}/planet.js`)) problems.push(`planets/${name}/planet.js is missing.`);

  // planets/list.js: just this planet's line added, nothing else.
  const was = (show(base, 'planets/list.js') || '').split('\n');
  const now = (show(head, 'planets/list.js') || '').split('\n');
  const removed = was.filter((l) => !now.includes(l));
  const added = now.filter((l) => !was.includes(l));
  if (listChanged && (removed.length || added.length !== 1 || added[0].trim() !== `'${name}',`)) {
    problems.push(`planets/list.js: the only change allowed is adding one line:   '${name}',`);
  }
  if (!oldOwner && !now.some((l) => l.trim() === `'${name}',`)) {
    problems.push(`Add your planet to planets/list.js (one line:   '${name}',)`);
  }
}

for (const { status, path } of changed) {
  if (!path.startsWith('planets/') || path === 'planets/list.js' || status === 'D') continue;
  if (!FILE_TYPES.test(path)) problems.push(`${path}: that kind of file isn't allowed.`);
  const size = Number(git('cat-file', '-s', `${head}:${path}`).trim());
  if (size > MAX_FILE) problems.push(`${path} is ${(size / 1048576).toFixed(1)} MB (5 MB at most).`);
  if (/\.js$/.test(path)) {
    const code = show(head, path) || '';
    // Not blocked, but the owner should look closely at these before merging.
    const risky = [
      [/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/, 'talks to the internet'],
      [/\beval\s*\(|new\s+Function\b/, 'runs code from text (eval)'],
      [/document\.cookie|indexedDB|serviceWorker/, 'touches cookies / storage / the service worker'],
      [/localStorage|sessionStorage/, 'uses localStorage directly (use kit.save / kit.load)'],
      [/import\s*\(|^\s*import\s/m, 'imports other code'],
      [/https?:\/\//, 'has a web address in it'],
      [/location\s*\.|window\.open|top\.|parent\./, 'changes the page / opens windows'],
    ];
    for (const [re, what] of risky) if (re.test(code)) warnings.push(`${path} ${what}: check it before merging.`);
  }
}

for (const w of warnings) console.log(`::warning::${w}`);
if (problems.length) {
  for (const p of problems) console.log(`::error::${p}`);
  console.log(`\n❌ ${problems.length} problem(s). See planets/README.md.`);
  process.exit(1);
}
console.log(`✅ Only changes ${[...planets].map((p) => `planets/${p}/`).join(', ')}, owned by ${author}.`);
