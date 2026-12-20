// Pure file-content, 3-way merge, conflict marker, diff, and stash helpers
// for levels that declare `archivos` (Bloque 3).
// Each file holds a single short string, so no hunk/line diffing is needed.

function normalizeChangeEntry(entry) {
  if (!entry) {
    return null;
  }
  if (typeof entry === 'string') {
    var estado = entry === 'modificado' ? 'modified'
      : entry === 'preparado' ? 'staged'
      : entry;
    return { estado: estado, valor: undefined, untracked: false };
  }
  if (typeof entry === 'object') {
    var rawStatus = entry.estado || entry.status || 'modified';
    var normalized = rawStatus === 'modificado' ? 'modified'
      : rawStatus === 'preparado' ? 'staged'
      : rawStatus;
    return {
      estado: normalized,
      valor: entry.valor !== undefined ? String(entry.valor) : undefined,
      untracked: Boolean(entry.untracked),
    };
  }
  return null;
}

function getCommitCambios(commit) {
  if (!commit) {
    return null;
  }
  var raw = typeof commit.get === 'function' ? commit.get('cambios') : commit.cambios;
  return (raw && typeof raw === 'object') ? raw : null;
}

function getCommitParents(commit) {
  if (!commit) {
    return [];
  }
  var parents = typeof commit.get === 'function' ? commit.get('parents') : commit.parents;
  return Array.isArray(parents) ? parents : [];
}

function getCommitId(commit) {
  if (!commit) {
    return null;
  }
  return typeof commit.get === 'function' ? commit.get('id') : commit.id;
}

// Reconstruct file contents at `commit` by walking first-parent chain from
// root commit (seeded with `baseFiles`) and applying each commit's `cambios`.
function getFilesAtCommit(commit, baseFiles) {
  var result = Object.assign({}, baseFiles || {});
  if (!commit) {
    return result;
  }
  var chain = [];
  var visited = {};
  var cursor = commit;
  while (cursor) {
    var id = getCommitId(cursor);
    if (id && visited[id]) {
      break;
    }
    if (id) {
      visited[id] = true;
    }
    chain.push(cursor);
    var parents = getCommitParents(cursor);
    cursor = parents.length ? parents[0] : null;
  }
  chain.reverse();
  chain.forEach(function(c) {
    var cambios = getCommitCambios(c);
    if (cambios) {
      Object.keys(cambios).forEach(function(path) {
        if (cambios[path] === null) {
          delete result[path];
        } else {
          result[path] = String(cambios[path]);
        }
      });
    }
  });
  return result;
}

function getFilesAtCommitFromTree(tree, commitId, baseFiles) {
  var result = Object.assign({}, baseFiles || {});
  if (!tree || !tree.commits || !commitId || !tree.commits[commitId]) {
    return result;
  }
  var chain = [];
  var visited = {};
  var curId = commitId;
  while (curId && tree.commits[curId] && !visited[curId]) {
    visited[curId] = true;
    var c = tree.commits[curId];
    chain.push(c);
    curId = (c.parents && c.parents.length) ? c.parents[0] : null;
  }
  chain.reverse();
  chain.forEach(function(c) {
    if (c.cambios && typeof c.cambios === 'object') {
      Object.keys(c.cambios).forEach(function(path) {
        if (c.cambios[path] === null) {
          delete result[path];
        } else {
          result[path] = String(c.cambios[path]);
        }
      });
    }
  });
  return result;
}

function formatConflictMarker(oursVal, theirsVal, theirLabel) {
  var oursStr = oursVal === undefined ? '' : String(oursVal);
  var theirsStr = theirsVal === undefined ? '' : String(theirsVal);
  return '<<<<<<< HEAD\n' + oursStr + '\n=======\n' + theirsStr + '\n>>>>>>> ' + String(theirLabel || 'incoming');
}

function computeThreeWayMerge(baseMap, oursMap, theirsMap, theirLabel) {
  baseMap = baseMap || {};
  oursMap = oursMap || {};
  theirsMap = theirsMap || {};

  var allKeys = {};
  [baseMap, oursMap, theirsMap].forEach(function(m) {
    Object.keys(m).forEach(function(k) {
      allKeys[k] = true;
    });
  });

  var merged = {};
  var changes = {};
  var conflicts = {};

  Object.keys(allKeys).sort().forEach(function(file) {
    var base = baseMap[file];
    var ours = oursMap[file];
    var theirs = theirsMap[file];

    if (ours === theirs) {
      if (ours !== undefined) {
        merged[file] = ours;
      }
      return;
    }
    if (ours === base) {
      // Only theirs changed.
      if (theirs !== undefined) {
        merged[file] = theirs;
        changes[file] = theirs;
      } else {
        changes[file] = null;
      }
      return;
    }
    if (theirs === base) {
      // Only ours changed.
      if (ours !== undefined) {
        merged[file] = ours;
      }
      return;
    }
    // Both changed to different values -> conflict!
    var marker = formatConflictMarker(ours, theirs, theirLabel);
    merged[file] = marker;
    conflicts[file] = {
      base: base,
      ours: ours,
      theirs: theirs,
      marker: marker,
    };
  });

  return {
    files: merged,
    changes: changes,
    conflicts: conflicts,
    hasConflicts: Object.keys(conflicts).length > 0,
  };
}

function formatDiff(file, oldVal, newVal) {
  var lines = [
    'diff --git a/' + file + ' b/' + file,
    '--- a/' + file,
    '+++ b/' + file,
  ];
  if (oldVal !== undefined) {
    lines.push('-' + String(oldVal));
  }
  if (newVal !== undefined) {
    lines.push('+' + String(newVal));
  }
  return lines.join('\n');
}

function hasConflictMarkers(value) {
  return typeof value === 'string' &&
    value.indexOf('<<<<<<<') !== -1 &&
    value.indexOf('=======') !== -1 &&
    value.indexOf('>>>>>>>') !== -1;
}

module.exports = {
  normalizeChangeEntry,
  getFilesAtCommit,
  getFilesAtCommitFromTree,
  formatConflictMarker,
  computeThreeWayMerge,
  formatDiff,
  hasConflictMarkers,
};
