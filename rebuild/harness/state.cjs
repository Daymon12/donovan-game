'use strict';
// Shared parts of the Claude Code hooks for the rebuild (prompt.cjs, stop.cjs): reading the hook's JSON input, the small
// per-session record in memory/log/sessions.json (local, out of git), and git facts about rebuild/.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const REPO = path.resolve(ROOT, '..');
const SESSIONS = path.join(ROOT, 'memory', 'log', 'sessions.json');
const KEEP = 60;

function readInput() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8').replace(/^﻿/, '').trim() || '{}');
  } catch (error) {
    return { error: error.message };
  }
}

function loadSessions() {
  try {
    return JSON.parse(fs.readFileSync(SESSIONS, 'utf8'));
  } catch {
    return {}; // no file yet, or a broken one: start a fresh record
  }
}

// Updates one session's record and keeps only the newest KEEP sessions.
function touchSession(id, change) {
  const all = loadSessions(), rec = { ...(all[id] || {}), ...change, seen: new Date().toISOString() };
  delete all[id];
  all[id] = rec;
  const ids = Object.keys(all);
  for (const old of ids.slice(0, Math.max(0, ids.length - KEEP))) delete all[old];
  fs.mkdirSync(path.dirname(SESSIONS), { recursive: true });
  fs.writeFileSync(SESSIONS, JSON.stringify(all, null, 1));
  return rec;
}

const sessionRecord = id => loadSessions()[id] || null;

function git(args) {
  const r = spawnSync('git', ['-C', REPO, ...args], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout : '';
}

// Paths under rebuild/ that are changed, staged or new but not committed.
const uncommitted = () => git(['status', '--porcelain', '--untracked-files=all', '--', 'rebuild']).split('\n').filter(Boolean).map(l => l.slice(3));

// Step ids named by rebuild commits ("Rebuild R3: ...").
function committedSteps() {
  const ids = new Set();
  for (const s of git(['log', '--format=%s', '--', 'rebuild']).split('\n')) {
    const m = s.match(/^Rebuild (R\d+):/);
    if (m) ids.add(m[1]);
  }
  return ids;
}

module.exports = { ROOT, REPO, readInput, touchSession, sessionRecord, uncommitted, committedSteps };
