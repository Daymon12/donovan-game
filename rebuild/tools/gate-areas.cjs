'use strict';
// Architecture rules of the rebuild gate, read from tools/areas.json. Every file sits in exactly one area. Game areas are
// layered: core (0) < kit (1) < mode (2) < shell (3). A file imports only from its own area or a lower layer, never sideways
// (one mode never imports another) and never up. Shell reaches a mode only through the mode's index.js. Each folder in
// src/modes/ is its own area (mode-<name>) and must export enter/update/exit plus a tuning.js. Capabilities with one owner
// (the render loop, the scene, saving, screen size, audio) may be touched only by their owner file. Every game file is named by
// a test. Used by gate.cjs; each issue is {file, rule, line, detail}.
const fs = require('node:fs');
const path = require('node:path');
const { lexJs, lineOf, importsOf } = require('./gate-lex.cjs');

const MAP = 'tools/areas.json';

function globRe(glob) {
  const src = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\0').replace(/\*/g, '[^/]*').replace(/\0/g, '.*');
  return new RegExp('^' + src + '$');
}

function loadMap(root) {
  return JSON.parse(fs.readFileSync(path.join(root, MAP), 'utf8'));
}

// Each src/modes/<name>/ folder becomes area mode-<name>, so modes never need hand-written entries.
function allAreas(map, files) {
  const areas = { ...map.areas };
  const dir = map.modesDir || 'src/modes';
  const names = new Set(files.filter(f => f.startsWith(dir + '/')).map(f => f.slice(dir.length + 1).split('/')[0]));
  for (const name of names) {
    areas['mode-' + name] = { type: 'mode', files: [`${dir}/${name}/**`], tests: [`tests/mode-${name}*.tests.*`], entry: `${dir}/${name}/index.js` };
  }
  return areas;
}

// {areaOf: {file: area}, issues}: every file in exactly one area, every area with files has a test.
function placeFiles(areas, files) {
  const owners = {}, issues = [];
  for (const [name, area] of Object.entries(areas)) {
    for (const glob of [...(area.files || []), ...(area.tests || [])]) {
      const re = globRe(glob);
      for (const f of files) if (re.test(f)) (owners[f] ??= new Set()).add(name);
    }
  }
  const areaOf = {};
  for (const f of files) {
    const list = [...(owners[f] || [])];
    if (!list.length) issues.push({ file: f, rule: 'area', line: 1, detail: `Not in any area: add it to ${MAP} (or put it in an area's folder)` });
    else if (list.length > 1) issues.push({ file: f, rule: 'area', line: 1, detail: `In more than one area (${list.join(', ')})` });
    else areaOf[f] = list[0];
  }
  for (const [name, area] of Object.entries(areas)) {
    const own = files.filter(f => areaOf[f] === name);
    const tests = own.filter(f => (area.tests || []).some(g => globRe(g).test(f)));
    if (own.length > tests.length && !tests.length) {
      issues.push({ file: MAP, rule: 'area', line: 1, detail: `Area ${name} has files but no tests (${(area.tests || []).join(', ') || 'none named'})` });
    }
  }
  return { areaOf, issues };
}

function importIssue(map, areas, areaOf, file, target) {
  const from = areas[areaOf[file]], to = areas[areaOf[target]];
  if (!from || !to || areaOf[file] === areaOf[target] || file.startsWith('tests/')) return '';
  const layers = map.layers || {};
  if (!(from.type in layers) || !(to.type in layers)) return `${areaOf[file]} may not import ${areaOf[target]} (only game layers import each other)`;
  if (from.type === 'mode' && to.type === 'mode') return `one mode never imports another (${areaOf[target]}); move the shared part to kit`;
  if (layers[to.type] >= layers[from.type]) return `${from.type} may not import ${to.type} (${areaOf[target]}): imports only go down core < kit < mode < shell`;
  if (to.type === 'mode' && target !== to.entry) return `reach a mode only through its index.js (${to.entry})`;
  return '';
}

// Import paths must be relative, resolve to a file inside the rebuild, and follow the layers.
function importIssues(map, areas, areaOf, files, sources) {
  const issues = [], known = new Set(files);
  for (const f of files.filter(f => /\.(js|mjs)$/.test(f))) {
    for (const imp of importsOf(sources[f])) {
      const add = detail => issues.push({ file: f, rule: 'import', line: imp.line, detail });
      if (!imp.spec) { add('import() needs a plain string path'); continue; }
      if (f.startsWith('tests/') && imp.spec.startsWith('node:')) continue; // tests may use node's own modules
      if (!imp.spec.startsWith('.')) { add(`"${imp.spec}": only relative imports of rebuild files (Babylon is the global BABYLON)`); continue; }
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(f), imp.spec));
      if (target.startsWith('..')) { add(`"${imp.spec}" leaves the rebuild: port the code in, do not import the old game`); continue; }
      if (!known.has(target)) { add(`"${imp.spec}" is not a file in the rebuild`); continue; }
      const why = importIssue(map, areas, areaOf, f, target);
      if (why) add(why);
    }
  }
  return issues;
}

// The source with comments blanked but strings kept (owner patterns look at event names like 'touchstart').
function withoutComments(src) {
  const out = src.split('');
  for (const c of lexJs(src).comments) for (let k = c.at; k < c.at + c.text.length; k++) if (out[k] !== '\n') out[k] = ' ';
  return out.join('');
}

// map.owners: {name: {pattern, files: [globs]}}. The pattern may appear in game code only inside the owner files.
function ownerIssues(map, files, sources) {
  const issues = [];
  for (const [name, owner] of Object.entries(map.owners || {})) {
    const re = new RegExp(owner.pattern, 'g'), allowed = owner.files.map(globRe);
    for (const f of files.filter(f => f.startsWith('src/') && /\.(js|mjs)$/.test(f) && !allowed.some(r => r.test(f)))) {
      const code = withoutComments(sources[f]);
      for (const m of code.matchAll(re)) {
        const detail = `${name} belongs to ${owner.files.join(', ')}: ask it, do not do it here`;
        issues.push({ file: f, rule: 'owner', line: lineOf(sources[f], m.index), detail });
      }
    }
  }
  return issues;
}

function modeIssues(areas, files, sources) {
  const issues = [];
  for (const [name, area] of Object.entries(areas).filter(([, a]) => a.type === 'mode' && a.entry)) {
    const add = detail => issues.push({ file: area.entry, rule: 'mode', line: 1, detail: `${name}: ${detail}` });
    if (!sources[area.entry]) { add('every mode has an index.js that exports the mode'); continue; }
    const { code } = lexJs(sources[area.entry]);
    if (!/\bexport\s+default\b/.test(code)) add('index.js must `export default` the mode');
    for (const hook of ['enter', 'update', 'exit']) if (!new RegExp(`\\b${hook}\\s*\\(`).test(code)) add(`the mode needs ${hook}()`);
    const tuning = path.posix.join(path.posix.dirname(area.entry), 'tuning.js');
    if (!files.includes(tuning)) add('every mode keeps its numbers in tuning.js');
  }
  return issues;
}

// Every game file is named (path from src/, or file name) by some test file.
function untestedIssues(files, sources) {
  const tests = files.filter(f => f.startsWith('tests/')).map(f => sources[f]).join('\n');
  return files.filter(f => f.startsWith('src/') && /\.(js|mjs)$/.test(f))
    .filter(f => !tests.includes(f.slice(4)) && !tests.includes(f))
    .map(f => ({ file: f, rule: 'untested', line: 1, detail: 'No tests/*.tests.* file names this file' }));
}

function areaIssues(root, files, sources) {
  const map = loadMap(root), areas = allAreas(map, files);
  const { areaOf, issues } = placeFiles(areas, files);
  return [...issues, ...importIssues(map, areas, areaOf, files, sources), ...ownerIssues(map, files, sources),
    ...modeIssues(areas, files, sources), ...untestedIssues(files, sources)];
}

function areaReport(root, files, sources) {
  const map = loadMap(root), areas = allAreas(map, files), { areaOf } = placeFiles(areas, files);
  return Object.entries(areas).map(([name, area]) => {
    const own = files.filter(f => areaOf[f] === name);
    const lines = own.reduce((n, f) => n + sources[f].split('\n').length, 0);
    const big = own.filter(f => sources[f].split('\n').length > 600).map(f => `\n    plan a split: ${f}`).join('');
    return `${name} (${area.type}): ${own.length} files, ${lines} lines. ${area.purpose || ''}${big}`;
  }).join('\n');
}

module.exports = { MAP, globRe, allAreas, areaIssues, areaReport };
