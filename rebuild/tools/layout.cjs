'use strict';
// Finds the old game in the original layout and the Git worktree that owns the rebuild in either layout.
const fs = require('node:fs');
const path = require('node:path');

function legacyRoot(root) {
  const parent = path.dirname(root);
  return path.basename(root) === 'rebuild' && fs.existsSync(path.join(parent, 'src/chickenfarm.js')) ? parent : null;
}

function repoLayout(root) {
  if (fs.existsSync(path.join(root, '.git'))) return { repo: root, prefix: '', scope: '.' };
  const repo = legacyRoot(root);
  return repo && fs.existsSync(path.join(repo, '.git')) ? { repo, prefix: 'rebuild/', scope: 'rebuild' } : null;
}

module.exports = { legacyRoot, repoLayout };
