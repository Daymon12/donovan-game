'use strict';
// Per-file rules of the rebuild gate: size (file, function, line), the purpose comment, syntax, and code that must never ship
// (debug output, unfinished markers, empty catch blocks, HTML built from strings). Every rule is hard: there is no baseline.
// Used by gate.cjs. Each check returns [{rule, line, detail}].
const { spawnSync } = require('node:child_process');
const { lexJs, lineOf, jsFunctions } = require('./gate-lex.cjs');

const LIMITS = { fileLines: 800, functionLines: 60, lineLength: 160 };
const UNFINISHED = /\b(TODO|FIXME|XXX|HACK)\b|not (yet )?implemented|for now\b|temporary (code|hack|fix)/i;
const JS = /\.(js|cjs|mjs)$/;

function sizeIssues(file, src) {
  const out = [], lines = src.split('\n');
  if (lines.length > LIMITS.fileLines) {
    out.push({ rule: 'file-size', line: 1, detail: `${lines.length} lines (limit ${LIMITS.fileLines}): split it along an area seam` });
  }
  lines.forEach((l, i) => {
    if (l.length > LIMITS.lineLength) out.push({ rule: 'line-length', line: i + 1, detail: `${l.length} characters (limit ${LIMITS.lineLength})` });
  });
  if (JS.test(file)) {
    for (const fn of jsFunctions(src)) {
      if (fn.lines > LIMITS.functionLines) {
        out.push({ rule: 'function-size', line: fn.start, detail: `${fn.name}() is ${fn.lines} lines (limit ${LIMITS.functionLines})` });
      }
    }
  }
  return out;
}

// JS opens with a comment of at least 20 characters (after an optional 'use strict'); CSS with a /* */ comment.
function purposeIssues(file, src) {
  const head = src.replace(/^﻿/, '').replace(/^\s*['"]use strict['"];?\s*/, '').trimStart();
  const comment = head.match(/^(\/\/[^\n]*(\n\s*\/\/[^\n]*)*|\/\*[\s\S]*?\*\/)/);
  if (comment && comment[0].replace(/[/*\s]/g, '').length >= 20) return [];
  if (!JS.test(file) && !file.endsWith('.css')) return [];
  return [{ rule: 'purpose', line: 1, detail: 'File must open with a comment saying what it is for (at least a sentence)' }];
}

function syntaxIssues(file, abs) {
  if (!JS.test(file)) return [];
  const r = spawnSync(process.execPath, ['--check', abs], { encoding: 'utf8' });
  if (r.status === 0) return [];
  const msg = (r.stderr || '').split('\n').find(l => /Error/.test(l)) || 'does not parse';
  return [{ rule: 'syntax', line: 1, detail: msg.trim() }];
}

// Code rules. Debug output is allowed in tools/, harness/ and tests/ (they print on purpose), never in the game.
function codeIssues(file, src) {
  if (!JS.test(file)) return [];
  const { code, comments, strings } = lexJs(src), out = [];
  const add = (rule, at, detail) => out.push({ rule, line: lineOf(src, at), detail });
  for (const c of comments) {
    const m = c.text.match(UNFINISHED);
    if (m) add('unfinished', c.at, `Unfinished-work marker "${m[0]}": finish it or take it out`);
  }
  for (const s of [...comments, ...strings]) if (/lorem ipsum/i.test(s.text)) add('unfinished', s.at, 'Placeholder text');
  if (file.startsWith('src/')) {
    for (const m of code.matchAll(/\bconsole\s*\.\s*(log|debug|trace|dir|table)\s*\(|\bdebugger\b/g)) add('debug', m.index, `Debug output: ${m[0]}`);
    for (const m of code.matchAll(/\.\s*(innerHTML|outerHTML)\s*\+?=(?!=)|\binsertAdjacentHTML\s*\(|\bdocument\s*\.\s*write/g)) {
      add('html-string', m.index, `${m[1] || m[0]}: build the screen with the ui helpers (src/core/ui.js), not HTML strings`);
    }
  }
  for (const m of code.matchAll(/\bcatch\s*(\([^)]*\))?\s*\{\s*\}/g)) add('empty-catch', m.index, 'Empty catch block: handle the error or say why not');
  return out;
}

function fileIssues(file, src, abs) {
  return [...syntaxIssues(file, abs), ...sizeIssues(file, src), ...purposeIssues(file, src), ...codeIssues(file, src)];
}

module.exports = { LIMITS, fileIssues, sizeIssues, purposeIssues, codeIssues };
