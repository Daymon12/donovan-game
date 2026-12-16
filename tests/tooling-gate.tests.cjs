'use strict';
// Proves every rebuild gate rule bites: each case writes known-bad code into a throwaway rebuild folder and expects the gate
// (tools/gate.cjs, gate-files.cjs, gate-areas.cjs, gate-lex.cjs) to name the rule. A clean folder must pass with nothing.
const { PURPOSE, run, gateFindings, expectRule, assert } = require('./helpers/fixture.cjs');

const OK = PURPOSE + 'export const ok = 1;\n';
// A clean core file and the test that names it; most cases add one bad file to this.
const BASE = { 'src/core/scene.js': OK, 'tests/core-scene.tests.mjs': PURPOSE + "// covers core/scene.js core/save.js kit/hen.js shell/map.js\n" };
const modeFiles = (name, index) => ({
  [`src/modes/${name}/index.js`]: index,
  [`src/modes/${name}/tuning.js`]: OK,
  [`tests/mode-${name}.tests.mjs`]: PURPOSE + `// covers modes/${name}/index.js modes/${name}/tuning.js modes/${name}/inner.js\n`,
});
const MODE = PURPOSE + 'export default { enter() {}, update() {}, exit() {} };\n';
const lines = (n, text) => Array.from({ length: n }, () => text).join('\n');

run({
  'a clean rebuild passes with no findings': () => {
    assert.deepEqual(gateFindings({ ...BASE, ...modeFiles('bird', MODE) }), []);
  },
  'file over 800 lines': () => expectRule({ ...BASE, 'src/core/scene.js': OK + lines(800, 'export const x' + 1 + ' = 1;') }, 'src/core/scene.js', 'file-size'),
  'function over 60 lines': () => {
    const fn = PURPOSE + 'export function big() {\n  let a = 0;\n' + lines(60, '  a += 1;') + '\n  return a;\n}\n';
    expectRule({ ...BASE, 'src/core/scene.js': fn }, 'src/core/scene.js', 'function-size', true);
  },
  'line over 160 characters': () => expectRule({ ...BASE, 'src/core/scene.js': OK + `export const s = '${'x'.repeat(170)}';\n` },
    'src/core/scene.js', 'line-length', true),
  'no purpose comment': () => expectRule({ ...BASE, 'src/core/scene.js': 'export const ok = 1;\n' }, 'src/core/scene.js', 'purpose', true),
  'syntax error': () => expectRule({ ...BASE, 'src/core/scene.js': OK + 'export const = ;\n' }, 'src/core/scene.js', 'syntax'),
  'debug output in the game': () => expectRule({ ...BASE, 'src/core/scene.js': OK + 'console.log(ok);\n' }, 'src/core/scene.js', 'debug', true),
  'tools may print': () => {
    const found = gateFindings({ ...BASE, 'tools/x.cjs': PURPOSE + 'console.log(1);\n', 'tests/tooling-x.tests.cjs': PURPOSE });
    assert.ok(!found.some(f => f.includes('[debug]')), found.join('\n'));
  },
  'unfinished marker': () => expectRule({ ...BASE, 'src/core/scene.js': OK + '// TODO make it work\n' }, 'src/core/scene.js', 'unfinished', true),
  'empty catch block': () => expectRule({ ...BASE, 'src/core/scene.js': OK + 'try { ok(); } catch (e) {}\n' }, 'src/core/scene.js', 'empty-catch', true),
  'HTML built from a string': () => expectRule({ ...BASE, 'src/core/scene.js': OK + 'document.body.innerHTML = `<b>${ok}</b>`;\n' },
    'src/core/scene.js', 'html-string', true),
  'import from outside the rebuild': () =>
    expectRule({ ...BASE, 'src/core/scene.js': OK + "import '../../../src/hud.js';\n" }, 'src/core/scene.js', 'import', true),
  'bare package import': () => expectRule({ ...BASE, 'src/core/scene.js': OK + "import * as T from 'three';\n" }, 'src/core/scene.js', 'import', true),
  'tests may import node built-ins, the game may not': () => {
    const found = gateFindings({ ...BASE, 'tests/core-scene.tests.mjs': PURPOSE + "import fs from 'node:fs';\n// core/scene.js\n" });
    assert.deepEqual(found, []);
    expectRule({ ...BASE, 'src/core/scene.js': OK + "import fs from 'node:fs';\n" }, 'src/core/scene.js', 'import', true);
  },
  'import of a missing file': () => expectRule({ ...BASE, 'src/core/scene.js': OK + "import './nope.js';\n" }, 'src/core/scene.js', 'import', true),
  'kit importing a mode (upward)': () => expectRule({ ...BASE, ...modeFiles('bird', MODE),
    'src/kit/hen.js': OK + "import bird from '../modes/bird/index.js';\n", 'tests/kit-hen.tests.mjs': PURPOSE }, 'src/kit/hen.js', 'import', true),
  'one mode importing another (sideways)': () => {
    const space = PURPOSE + "import bird from '../bird/index.js';\nexport default { enter() {}, update() {}, exit() {} };\n";
    expectRule({ ...BASE, ...modeFiles('bird', MODE), ...modeFiles('space', space) }, 'src/modes/space/index.js', 'import', true);
  },
  'shell reaching inside a mode': () => {
    const map = OK + "import { ok as inner } from '../modes/bird/inner.js';\n";
    const files = { ...BASE, ...modeFiles('bird', MODE), 'src/modes/bird/inner.js': OK, 'src/shell/map.js': map, 'tests/shell-map.tests.mjs': PURPOSE };
    expectRule(files, 'src/shell/map.js', 'import', true);
  },
  'shell may use a mode through index.js': () => {
    const map = OK + "import bird from '../modes/bird/index.js';\n";
    assert.deepEqual(gateFindings({ ...BASE, ...modeFiles('bird', MODE), 'src/shell/map.js': map, 'tests/shell-map.tests.mjs': PURPOSE }), []);
  },
  'saving outside core/save.js': () => expectRule({ ...BASE, 'src/kit/hen.js': OK + "localStorage.setItem('a', '1');\n", 'tests/kit-hen.tests.mjs': PURPOSE },
    'src/kit/hen.js', 'owner', true),
  'touch input outside kit controls': () => expectRule({ ...BASE, ...modeFiles('bird', MODE + "addEventListener('touchstart', () => 1);\n") },
    'src/modes/bird/index.js', 'owner', true),
  'a scene made outside core/scene.js': () => {
    const hen = OK + 'const s = new BABYLON.Scene(e);\n';
    expectRule({ ...BASE, 'src/kit/hen.js': hen, 'tests/kit-hen.tests.mjs': PURPOSE }, 'src/kit/hen.js', 'owner', true);
  },
  'a place adding to the lists (G8: only core/lists.js writes them)': () => {
    expectRule({ ...BASE, ...modeFiles('bird', MODE + "lists.add('rooms', 'attic', { icon: 'x' });\n") }, 'src/modes/bird/index.js', 'owner', true);
    const own = { ...BASE, 'src/core/lists.js': OK + "lists.add('rooms', 'attic', { icon: 'x' });\n",
      'tests/core-scene.tests.mjs': PURPOSE + '// covers core/scene.js core/lists.js\n' };
    assert.deepEqual(gateFindings(own), []);
  },
  'a mode without exit() and tuning.js': () => {
    const index = PURPOSE + 'export default { enter() {}, update() {} };\n';
    const files = { ...BASE, 'src/modes/bird/index.js': index, 'tests/mode-bird.tests.mjs': PURPOSE + '// modes/bird/index.js\n' };
    expectRule(files, 'src/modes/bird/index.js', 'mode', true);
  },
  'a game file no test names': () => expectRule({ ...BASE, 'src/core/stage.js': OK }, 'src/core/stage.js', 'untested', true),
  'a file in no area': () => expectRule({ ...BASE, 'src/other/x.js': OK }, 'src/other/x.js', 'area'),
  'an area with files and no tests': () => expectRule({ 'src/core/scene.js': OK }, 'tools/areas.json', 'area'),
});
