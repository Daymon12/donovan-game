'use strict';
// Reads JavaScript for the gate without running it: blanks strings, regexes and comments (keeping every offset and line),
// finds function bodies and their own line counts, and lists the import paths a module uses.
// Used by gate-files.cjs and gate-areas.cjs. Adapted from the Checkpoint Hunts gate (tools/code-quality.cjs).

const REGEX_AFTER = /[(,=:[!&|?{};+\-*%<>~^]$/;
const REGEX_AFTER_WORD = /\b(return|typeof|case|in|of|delete|void|throw|new)$/;

// Skips a quoted string from i; returns the index after its closing quote.
function endOfQuote(src, i) {
  const q = src[i];
  let j = i + 1;
  while (j < src.length && src[j] !== q && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
  return j;
}

// Skips a template literal from i; returns [end, parts] where parts are the literal text spans (not the ${} code).
function endOfTemplate(src, i) {
  let j = i + 1, depth = 0, start = j;
  const parts = [];
  while (j < src.length) {
    if (src[j] === '\\') { j += 2; continue; }
    if (!depth && src[j] === '`') break;
    if (!depth && src[j] === '$' && src[j + 1] === '{') { parts.push([start, j]); depth = 1; j += 2; continue; }
    if (depth && src[j] === '{') depth++;
    else if (depth && src[j] === '}' && !--depth) start = j + 1;
    j++;
  }
  parts.push([start, j]);
  return [j, parts];
}

function endOfRegex(src, i) {
  let j = i + 1, inClass = false;
  while (j < src.length && src[j] !== '\n') {
    if (src[j] === '\\') { j += 2; continue; }
    if (src[j] === '[') inClass = true;
    else if (src[j] === ']') inClass = false;
    else if (src[j] === '/' && !inClass) break;
    j++;
  }
  return j;
}

// {code, comments, strings}: code has every string, regex and comment blanked to spaces (newlines kept).
function lexJs(src) {
  const code = src.split(''), comments = [], strings = [];
  const blank = (a, b) => { for (let k = a; k < b; k++) if (code[k] !== '\n') code[k] = ' '; };
  let i = 0, prev = '';
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (c === '/' && n === '/') {
      const e = src.indexOf('\n', i), end = e < 0 ? src.length : e;
      comments.push({ at: i, text: src.slice(i, end) }); blank(i, end); i = end; continue;
    }
    if (c === '/' && n === '*') {
      const e = src.indexOf('*/', i + 2), end = e < 0 ? src.length : e + 2;
      comments.push({ at: i, text: src.slice(i, end) }); blank(i, end); i = end; continue;
    }
    if (c === '"' || c === "'") {
      const j = endOfQuote(src, i);
      strings.push({ at: i + 1, text: src.slice(i + 1, j) }); blank(i + 1, j); i = j + 1; prev = c; continue;
    }
    if (c === '`') {
      const [j, parts] = endOfTemplate(src, i);
      for (const [a, b] of parts) { strings.push({ at: a, text: src.slice(a, b) }); blank(a, b); }
      i = j + 1; prev = '`'; continue;
    }
    if (c === '/' && (!prev || REGEX_AFTER.test(prev) || REGEX_AFTER_WORD.test(prev))) {
      const j = endOfRegex(src, i);
      blank(i + 1, j); i = j + 1; prev = '/re/'; continue;
    }
    if (!/\s/.test(c)) prev = /[\w$]/.test(c) && /[\w$]$/.test(prev) ? prev + c : c;
    i++;
  }
  return { code: code.join(''), comments, strings };
}

const lineOf = (src, at) => src.slice(0, at).split('\n').length;

// The name of the function whose body opens at code[j+1], or '' when the '{' is a block, object or class body.
function bodyName(code, j) {
  while (j >= 0 && /\s/.test(code[j])) j--;
  if (code[j] === '>' && code[j - 1] === '=') return '(arrow)';
  if (code[j] !== ')') return '';
  for (let d = 0; j >= 0; j--) { if (code[j] === ')') d++; else if (code[j] === '(' && !--d) break; }
  let w = j - 1;
  while (w >= 0 && /\s/.test(code[w])) w--;
  const end = w + 1;
  while (w >= 0 && /[\w$]/.test(code[w])) w--;
  const word = code.slice(w + 1, end);
  if (/^(if|for|while|switch|catch|with)$/.test(word)) return '';
  if (word && word !== 'function') return word;
  const before = code.slice(Math.max(0, w - 60), w + 1).match(/([\w$]+)\s*[:=]\s*(?:async\s*)?(?:function\s*)?$/);
  return before ? before[1] : '(anonymous)';
}

// [{name, start, lines}]: each function's own lines (nested functions are not counted in their parent).
function jsFunctions(src) {
  const { code } = lexJs(src), fns = [], stack = [];
  let line = 1;
  for (let i = 0; i < code.length; i++) {
    if (code[i] === '\n') line++;
    else if (code[i] === '{') stack.push({ name: bodyName(code, i - 1), start: line, nested: 0 });
    else if (code[i] === '}') {
      const top = stack.pop();
      if (!top || !top.name) continue;
      const lines = line - top.start + 1;
      const parent = [...stack].reverse().find(s => s.name);
      if (parent) parent.nested += lines;
      fns.push({ name: top.name, start: top.start, lines: lines - top.nested });
    }
  }
  return fns;
}

// [{spec, line, dynamic}]: every static import/export-from path, and dynamic import() calls (spec '' when not a literal).
function importsOf(src) {
  const { code } = lexJs(src), out = [];
  const isModuleWord = at => /(^|[^\w$.])$/.test(code.slice(Math.max(0, at - 1), at));
  for (const m of code.matchAll(/\b(import|export)\b/g)) {
    if (!isModuleWord(m.index)) continue;
    const rest = code.slice(m.index);
    const dyn = m[1] === 'import' && /^import\s*\(/.test(rest);
    const stat = !dyn && rest.match(/^(?:import\s*(?=['"])|(?:import|export)\b[^;'"]*?\bfrom\s*)(?=['"])/);
    if (!dyn && !stat) continue;
    const quoteAt = dyn ? m.index + rest.indexOf('(') + 1 : m.index + stat[0].length;
    const q = src.slice(quoteAt).match(/^\s*(['"])([^'"\n]*)\1/);
    out.push({ spec: q ? q[2] : '', line: lineOf(src, m.index), dynamic: dyn });
  }
  return out;
}

module.exports = { lexJs, lineOf, jsFunctions, importsOf };
