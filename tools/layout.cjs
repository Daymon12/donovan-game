'use strict';
// Finds the Git worktree that owns the rebuild: the rebuild folder itself, or the repository it sits in, one folder up.
const fs = require('node:fs');
const path = require('node:path');

// repo: the worktree's folder; prefix: what Git puts before the rebuild's paths ('' in its own repository); scope: the rebuild as a
// Git path. null: not in a repository (the game and the checks run all the same; only ship.cjs and the hooks need one).
function repoLayout(root) {
  if (fs.existsSync(path.join(root, '.git'))) return { repo: root, prefix: '', scope: '.' };
  const repo = path.dirname(root), name = path.basename(root);
  return fs.existsSync(path.join(repo, '.git')) ? { repo, prefix: `${name}/`, scope: name } : null;
}

module.exports = { repoLayout };
