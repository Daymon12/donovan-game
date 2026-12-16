'use strict';
// Shared parts of the Claude Code hooks for the rebuild (prompt.cjs, stop.cjs): reading the hook's JSON input, the small
// per-session record in memory/log/sessions.json (local, out of git), and git facts about the game's folder.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { repoLayout } = require('../tools/layout.cjs');

const ROOT = path.resolve(__dirname, '..');
const layout = repoLayout(ROOT);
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
  if (!layout) return '';
  const r = spawnSync('git', ['-C', layout.repo, ...args], { encoding: 'utf8' });
  return r.status === 0 ? r.stdout : '';
}

// Paths of the game that are changed, staged or new but not committed.
const uncommitted = () => layout
  ? git(['status', '--porcelain', '--untracked-files=all', '--', layout.scope]).split('\n').filter(Boolean).map(l => l.slice(3))
  : [];

// Step ids named by rebuild commits ("Rebuild R3: ..."), and those in memory/shipped.json: steps finished in an earlier repository,
// whose commits a fresh one does not have.
function committedSteps() {
  const ids = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'memory', 'shipped.json'), 'utf8')).steps);
  if (!layout) return ids;
  for (const s of git(['log', '--format=%s', '--', layout.scope]).split('\n')) {
    const m = s.match(/^Rebuild (R\d+):/);
    if (m) ids.add(m[1]);
  }
  return ids;
}

module.exports = { ROOT, readInput, touchSession, sessionRecord, uncommitted, committedSteps };
