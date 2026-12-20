var HeadlessGit = require('../src/js/git/headless').HeadlessGit;

function run(headless, cmdStr) {
  var results = [];
  return headless.sendCommand(cmdStr, {
    resolve: function(cmds) {
      results = cmds;
    }
  }).then(function() {
    return results;
  });
}

function lastErrorMsg(cmds) {
  var last = cmds[cmds.length - 1];
  var err = last && last.get('error');
  return err ? (typeof err.get === 'function' ? err.get('msg') : String(err)) : null;
}

function makeFileEngine() {
  var h = new HeadlessGit();
  h.gitEngine.loadTreeFromString(JSON.stringify({
    branches: { main: { target: 'C1', id: 'main', remoteTrackingBranchID: null } },
    commits: {
      C0: { parents: [], id: 'C0', rootCommit: true },
      C1: { parents: ['C0'], id: 'C1' },
    },
    HEAD: { target: 'main', id: 'HEAD' },
    archivos: { 'a.txt': 'inicial', 'b.txt': 'otro' },
  }));
  return h;
}

describe('Segunda ronda — apartado 3 (paridad con Git real)', function() {
  it('git stash pop y apply rechazan si el mismo archivo está cambiado en la mesa', function() {
    var h = makeFileEngine();
    h.gitEngine.editFile('a.txt', 'en-stash');
    return run(h, 'git stash').then(function() {
      h.gitEngine.editFile('a.txt', 'en-mesa');
      return run(h, 'git stash pop');
    }).then(function(cmdsPop) {
      expect(lastErrorMsg(cmdsPop)).toContain('Your local changes to the following files would be overwritten by merge');
      expect(h.gitEngine.getWorkingFileValue('a.txt')).toBe('en-mesa');
      expect(h.gitEngine.stashStack.length).toBe(1);
      return run(h, 'git stash apply');
    }).then(function(cmdsApply) {
      expect(lastErrorMsg(cmdsApply)).toContain('Your local changes to the following files would be overwritten by merge');
      expect(h.gitEngine.getWorkingFileValue('a.txt')).toBe('en-mesa');
      expect(h.gitEngine.stashStack.length).toBe(1);
    });
  });

  it('git merge, cherry-pick y revert se niegan si tocan un archivo cambiado en la mesa', function() {
    var h = makeFileEngine();
    return run(h, 'git switch -c otra').then(function() {
      h.gitEngine.editFile('a.txt', 'rama-otra');
      return run(h, 'git add a.txt; git commit; git switch main');
    }).then(function() {
      h.gitEngine.editFile('a.txt', 'sucio');
      return run(h, 'git merge otra');
    }).then(function(cmdsMerge) {
      expect(lastErrorMsg(cmdsMerge)).toContain('Your local changes to the following files would be overwritten by merge');
      return run(h, 'git cherry-pick C2');
    }).then(function(cmdsCP) {
      expect(lastErrorMsg(cmdsCP)).toContain('Your local changes to the following files would be overwritten by merge');
      return run(h, 'git switch otra; git revert C2');
    }).then(function(cmdsRev) {
      // switch was blocked by dirty file, so test revert directly after restoring
      h.gitEngine.restoreFiles(['a.txt']);
      return run(h, 'git switch otra').then(function() {
        h.gitEngine.editFile('a.txt', 'sucio-revert');
        return run(h, 'git revert C2');
      }).then(function(r) {
        expect(lastErrorMsg(r)).toContain('Your local changes to the following files would be overwritten by merge');
      });
    });
  });

  it('git rebase se niega con cambios sin guardar', function() {
    var h = makeFileEngine();
    return run(h, 'git switch -c otra').then(function() {
      h.gitEngine.editFile('b.txt', 'en-otra');
      return run(h, 'git add b.txt; git commit; git switch main');
    }).then(function() {
      h.gitEngine.editFile('a.txt', 'sin-guardar');
      return run(h, 'git rebase otra');
    }).then(function(cmds) {
      expect(lastErrorMsg(cmds)).toContain('cannot rebase: You have unstaged changes');
      expect(h.gitEngine.resolveNameNoPrefix('HEAD')).toBe('main');
    });
  });

  it('git cherry-pick permite reaplicar un commit ya existente si fue revertido', function() {
    var h = makeFileEngine();
    h.gitEngine.editFile('a.txt', 'v2');
    return run(h, 'git add a.txt; git commit; git revert C2; git cherry-pick C2').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(h.gitEngine.getFilesAtCommit(h.gitEngine.getCommitFromRef('main'))['a.txt']).toBe('v2');
    });
  });

  it('git stash pop deja la mesa limpia si HEAD ya tiene exactamente el mismo valor', function() {
    var h = makeFileEngine();
    h.gitEngine.editFile('a.txt', 'mismo');
    return run(h, 'git stash').then(function() {
      h.gitEngine.editFile('a.txt', 'mismo');
      return run(h, 'git add a.txt; git commit; git stash pop');
    }).then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(Object.keys(h.gitEngine.workingChanges).length).toBe(0);
      expect(h.gitEngine.stashStack.length).toBe(0);
    });
  });
});
