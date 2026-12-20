var HeadlessGit = require('../src/js/git/headless').HeadlessGit;
var fileState = require('../src/js/git/fileState');
var TreeCompare = require('../src/js/graph/treeCompare');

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

function makeFileEngine(extraTree) {
  var h = new HeadlessGit();
  var base = {
    branches: {
      main: { target: 'C1', id: 'main', remoteTrackingBranchID: null },
    },
    commits: {
      C0: { parents: [], id: 'C0', rootCommit: true },
      C1: { parents: ['C0'], id: 'C1' },
    },
    HEAD: { target: 'main', id: 'HEAD' },
    archivos: { 'fecha.txt': '12 de julio', 'cabeza.txt': 'Marea Alta' },
  };
  h.gitEngine.loadTreeFromString(JSON.stringify(Object.assign(base, extraTree || {})));
  return h;
}

describe('Bloque 3 — archivos reales, conflictos, stash y comparar', function() {
  it('computeThreeWayMerge fusiona cambios distintos y genera marcas de conflicto si chocan', function() {
    var base = { 'a.txt': 'v0', 'b.txt': 'v0', 'c.txt': 'v0' };
    var ours = { 'a.txt': 'v1-ours', 'b.txt': 'v0', 'c.txt': 'same' };
    var theirs = { 'a.txt': 'v1-theirs', 'b.txt': 'v1-theirs', 'c.txt': 'same' };
    var res = fileState.computeThreeWayMerge(base, ours, theirs, 'bruno');
    expect(res.hasConflicts).toBe(true);
    expect(res.files['b.txt']).toBe('v1-theirs');
    expect(res.files['c.txt']).toBe('same');
    expect(res.conflicts['a.txt'].marker).toBe(
      '<<<<<<< HEAD\nv1-ours\n=======\nv1-theirs\n>>>>>>> bruno'
    );
  });

  it('editFile + git add + git diff + git commit guardan cambios en el commit', function() {
    var h = makeFileEngine();
    h.gitEngine.editFile('cabeza.txt', 'Nadia');
    return run(h, 'git diff').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toContain('-Marea Alta');
      expect(lastErrorMsg(cmds)).toContain('+Nadia');
      // Commit sin preparar nada debe fallar
      return run(h, 'git commit');
    }).then(function(cmds2) {
      expect(lastErrorMsg(cmds2)).toBeTruthy();
      return run(h, 'git add cabeza.txt; git diff --staged');
    }).then(function(cmds3) {
      expect(lastErrorMsg(cmds3)).toContain('+Nadia');
      return run(h, 'git commit -m "Cambio titular"');
    }).then(function(cmds4) {
      expect(lastErrorMsg(cmds4)).toBeNull();
      var tip = h.gitEngine.getCommitFromRef('main');
      expect(tip.get('cambios')).toEqual({ 'cabeza.txt': 'Nadia' });
      expect(h.gitEngine.getFilesAtCommit(tip)['cabeza.txt']).toBe('Nadia');
      expect(Object.keys(h.gitEngine.workingChanges).length).toBe(0);
    });
  });

  it('git switch lleva cambios sin guardar y se niega si el archivo difiere en la otra rama', function() {
    var h = makeFileEngine();
    h.gitEngine.editFile('fecha.txt', '13 de julio');
    return run(h, 'git switch -c otra').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(h.gitEngine.getWorkingFileValue('fecha.txt')).toBe('13 de julio');
      return run(h, 'git add fecha.txt; git commit; git switch main');
    }).then(function() {
      h.gitEngine.editFile('fecha.txt', '20 de julio');
      return run(h, 'git switch otra');
    }).then(function(cmds2) {
      expect(lastErrorMsg(cmds2)).toContain('would be overwritten');
      expect(h.gitEngine.resolveNameNoPrefix('HEAD')).toBe('main');
    });
  });

  it('conflicto en merge: marca, bloquea otras órdenes, permite resolver y terminar con git commit', function() {
    var h = makeFileEngine();
    return run(h, 'git switch -c bruno').then(function() {
      h.gitEngine.editFile('cabeza.txt', 'Bruno Vega');
      return run(h, 'git add cabeza.txt; git commit; git switch main');
    }).then(function() {
      h.gitEngine.editFile('cabeza.txt', 'Nadia');
      return run(h, 'git add cabeza.txt; git commit; git merge bruno');
    }).then(function(cmds) {
      expect(lastErrorMsg(cmds)).toContain('CONFLICT');
      expect(h.gitEngine.getWorkingFileStatus('cabeza.txt')).toBe('conflicto');
      expect(h.gitEngine.getPromptState()).toBe('main|MERGING');
      expect(h.gitEngine.getWorkingFileValue('cabeza.txt')).toContain('<<<<<<< HEAD\nNadia\n=======\nBruno Vega\n>>>>>>> bruno');
      return run(h, 'git status');
    }).then(function(cmdsStatus) {
      expect(lastErrorMsg(cmdsStatus)).toContain('both modified');
      // Resolver conflicto
      h.gitEngine.editFile('cabeza.txt', 'Nadia y Bruno');
      return run(h, 'git add cabeza.txt; git commit');
    }).then(function(cmdsDone) {
      expect(lastErrorMsg(cmdsDone)).toBeNull();
      expect(h.gitEngine.pendingOperation).toBeNull();
      var tip = h.gitEngine.getCommitFromRef('main');
      expect(tip.get('parents').length).toBe(2);
      expect(h.gitEngine.getFilesAtCommit(tip)['cabeza.txt']).toBe('Nadia y Bruno');
    });
  });

  it('git merge --abort y git reset --merge dejan el repo como estaba', function() {
    var h = makeFileEngine();
    return run(h, 'git switch -c bruno').then(function() {
      h.gitEngine.editFile('cabeza.txt', 'Bruno');
      return run(h, 'git add cabeza.txt; git commit; git switch main');
    }).then(function() {
      h.gitEngine.editFile('cabeza.txt', 'Nadia');
      return run(h, 'git add cabeza.txt; git commit; git merge bruno');
    }).then(function() {
      return run(h, 'git merge --abort');
    }).then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(h.gitEngine.pendingOperation).toBeNull();
      expect(Object.keys(h.gitEngine.workingChanges).length).toBe(0);
      return run(h, 'git merge bruno; git reset --merge');
    }).then(function(cmds2) {
      expect(lastErrorMsg(cmds2)).toBeNull();
      expect(h.gitEngine.pendingOperation).toBeNull();
      expect(Object.keys(h.gitEngine.workingChanges).length).toBe(0);
    });
  });

  it('git rebase con conflicto soporta --continue y --abort', function() {
    var h = makeFileEngine();
    return run(h, 'git switch -c bruno').then(function() {
      h.gitEngine.editFile('cabeza.txt', 'Bruno');
      return run(h, 'git add cabeza.txt; git commit; git switch main');
    }).then(function() {
      h.gitEngine.editFile('cabeza.txt', 'Nadia');
      return run(h, 'git add cabeza.txt; git commit; git rebase bruno');
    }).then(function(cmds) {
      expect(lastErrorMsg(cmds)).toContain('CONFLICT');
      expect(h.gitEngine.getPromptState()).toContain('REBASING');
      h.gitEngine.editFile('cabeza.txt', 'Nadia+Bruno');
      return run(h, 'git add cabeza.txt; git rebase --continue');
    }).then(function(cmds2) {
      expect(lastErrorMsg(cmds2)).toBeNull();
      expect(h.gitEngine.pendingOperation).toBeNull();
      expect(h.gitEngine.getFilesAtCommit(h.gitEngine.getCommitFromRef('main'))['cabeza.txt']).toBe('Nadia+Bruno');
    });
  });

  it('git cherry-pick y git revert detectan conflictos y permiten resolver', function() {
    var h = makeFileEngine();
    return run(h, 'git switch -c bruno').then(function() {
      h.gitEngine.editFile('cabeza.txt', 'Bruno');
      return run(h, 'git add cabeza.txt; git commit; git switch main');
    }).then(function() {
      h.gitEngine.editFile('cabeza.txt', 'Nadia');
      return run(h, 'git add cabeza.txt; git commit; git cherry-pick C2');
    }).then(function(cmds) {
      expect(lastErrorMsg(cmds)).toContain('CONFLICT');
      h.gitEngine.editFile('cabeza.txt', 'Combinado');
      return run(h, 'git add cabeza.txt; git cherry-pick --continue');
    }).then(function(cmds2) {
      expect(lastErrorMsg(cmds2)).toBeNull();
      expect(h.gitEngine.pendingOperation).toBeNull();
      expect(h.gitEngine.getFilesAtCommit(h.gitEngine.getCommitFromRef('main'))['cabeza.txt']).toBe('Combinado');
    });
  });

  it('git stash push/list/pop/apply/drop y conflicto en pop no borra el stash', function() {
    var h = makeFileEngine();
    h.gitEngine.editFile('fecha.txt', 'borrador');
    return run(h, 'git stash push -m "Mi borrador"').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(Object.keys(h.gitEngine.workingChanges).length).toBe(0);
      expect(h.gitEngine.stashStack.length).toBe(1);
      return run(h, 'git stash list');
    }).then(function(cmdsList) {
      expect(lastErrorMsg(cmdsList)).toContain('stash@{0}: Mi borrador');
      // Generar conflicto antes de pop
      h.gitEngine.editFile('fecha.txt', 'cambio en main');
      return run(h, 'git add fecha.txt; git commit; git stash pop');
    }).then(function(cmdsPop) {
      expect(lastErrorMsg(cmdsPop)).toContain('CONFLICT');
      expect(h.gitEngine.stashStack.length).toBe(1); // NO se borra en conflicto
      return run(h, 'git stash drop');
    }).then(function(cmdsDrop) {
      expect(lastErrorMsg(cmdsDrop)).toBeNull();
      expect(h.gitEngine.stashStack.length).toBe(0);
    });
  });

  it('TreeCompare.compareDeclarative valida ramas, archivos (lista), head, mesaLimpia y stashVacio', function() {
    var h = makeFileEngine();
    h.gitEngine.editFile('cabeza.txt', 'Nadia');
    return run(h, 'git add cabeza.txt; git commit').then(function() {
      var treeStr = JSON.stringify(h.gitEngine.exportTree());
      var levelBlob = {
        archivos: { 'fecha.txt': '12 de julio', 'cabeza.txt': 'Marea Alta' },
        comparar: {
          ramas: {
            main: {
              archivos: { 'cabeza.txt': ['Nadia', 'Bruno Vega'] },
              contiene: ['C1', 'C2'],
            },
          },
          head: 'main',
          mesaLimpia: true,
          stashVacio: true,
        },
      };
      expect(TreeCompare.dispatchFromLevel(levelBlob, treeStr)).toBe(true);

      // Si la mesa tiene cambios, falla mesaLimpia
      h.gitEngine.editFile('fecha.txt', 'sucio');
      var dirtyTreeStr = JSON.stringify(h.gitEngine.exportTree());
      expect(TreeCompare.dispatchFromLevel(levelBlob, dirtyTreeStr)).toBe(false);
    });
  });
});
