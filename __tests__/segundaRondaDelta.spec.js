var HeadlessGit = require('../src/js/git/headless').HeadlessGit;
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

function makeRemoteFileEngine() {
  var h = new HeadlessGit();
  h.gitEngine.loadTreeFromString(JSON.stringify({
    branches: {
      main: { target: 'C1', id: 'main', remoteTrackingBranchID: 'o/main' },
      'o/main': { target: 'C1', id: 'o/main', remoteTrackingBranchID: null },
      otra: { target: 'C1', id: 'otra', remoteTrackingBranchID: 'o/otra' },
      'o/otra': { target: 'C1', id: 'o/otra', remoteTrackingBranchID: null },
    },
    commits: {
      C0: { parents: [], id: 'C0', rootCommit: true },
      C1: { parents: ['C0'], id: 'C1' },
    },
    HEAD: { target: 'main', id: 'HEAD' },
    archivos: { 'cabeza.txt': 'Marea Alta', 'fecha.txt': '12 de julio' },
    originTree: {
      branches: {
        main: { target: 'C1', id: 'main', remoteTrackingBranchID: null },
        otra: { target: 'C1', id: 'otra', remoteTrackingBranchID: null },
      },
      commits: {
        C0: { parents: [], id: 'C0', rootCommit: true },
        C1: { parents: ['C0'], id: 'C1' },
      },
      HEAD: { target: 'main', id: 'HEAD' },
      archivos: { 'cabeza.txt': 'Marea Alta', 'fecha.txt': '12 de julio' },
    },
  }));
  return h;
}

describe('Segunda ronda — delta (1.3, 1.4, pull, líneas vacías, comparar.mesa, untracked)', function() {
  it('1.3: push, push origin <tag>, fetch y pull preservan cambios, changedFiles y commitMessage', function() {
    var h = makeRemoteFileEngine();
    // Local commit pushed to origin
    h.gitEngine.editFile('cabeza.txt', 'Nadia');
    return run(h, 'git add cabeza.txt; git commit -m "Cambio local"; git push').then(function(cmdsPush) {
      expect(lastErrorMsg(cmdsPush)).toBeNull();
      var pushed = h.gitEngine.origin.refs.C2;
      expect(pushed).toBeDefined();
      expect(pushed.get('cambios')).toEqual({ 'cabeza.txt': 'Nadia' });
      expect(pushed.get('changedFiles')).toContain('cabeza.txt');
      expect(pushed.get('commitMessage')).toBe('Cambio local');

      // Tag push creates commit on origin with metadata
      h.gitEngine.editFile('fecha.txt', '13 de julio');
      return run(h, 'git add fecha.txt; git commit -m "Etiquetado"; git tag v1; git push origin v1');
    }).then(function(cmdsTag) {
      expect(lastErrorMsg(cmdsTag)).toBeNull();
      var tagged = h.gitEngine.origin.refs.C3;
      expect(tagged).toBeDefined();
      expect(tagged.get('cambios')).toEqual({ 'fecha.txt': '13 de julio' });
      expect(tagged.get('changedFiles')).toContain('fecha.txt');
      expect(tagged.get('commitMessage')).toBe('Etiquetado');

      // Remote commit fetched keeps metadata
      var originMain = h.gitEngine.origin.getCommitFromRef('main');
      var cRemote = h.gitEngine.origin.makeCommit([originMain], 'C4', {
        cambios: { 'cabeza.txt': 'Bruno' },
        changedFiles: ['cabeza.txt'],
        commitMessage: 'Cambio remoto',
      });
      h.gitEngine.origin.refs.main.set('target', cRemote);
      return run(h, 'git fetch');
    }).then(function(cmdsFetch) {
      expect(lastErrorMsg(cmdsFetch)).toBeNull();
      var fetched = h.gitEngine.refs.C4;
      expect(fetched).toBeDefined();
      expect(fetched.get('cambios')).toEqual({ 'cabeza.txt': 'Bruno' });
      expect(fetched.get('changedFiles')).toContain('cabeza.txt');
      expect(fetched.get('commitMessage')).toBe('Cambio remoto');
    });
  });

  it('1.3: un conflicto que llega vía git pull dispara CONFLICT real (merge y rebase)', function() {
    var h = makeRemoteFileEngine();
    // Remote main changes cabeza.txt to Bruno
    var originMain = h.gitEngine.origin.getCommitFromRef('main');
    var cRemote = h.gitEngine.origin.makeCommit([originMain], 'C2', {
      cambios: { 'cabeza.txt': 'Bruno' },
      changedFiles: ['cabeza.txt'],
      commitMessage: 'Equipo cambia cabeza',
    });
    h.gitEngine.origin.refs.main.set('target', cRemote);

    // Local main changes cabeza.txt to Nadia
    h.gitEngine.editFile('cabeza.txt', 'Nadia');
    return run(h, 'git add cabeza.txt; git commit -m "Alumno cambia cabeza"; git pull --no-rebase').then(function(cmds) {
      var lastCmd = cmds[cmds.length - 1];
      expect(lastErrorMsg(cmds)).toContain('CONFLICT');
      expect(lastCmd.get('status')).toBe('error');
      expect(typeof h.gitEngine.pendingOperation.target).toBe('string');
      expect(function() { h.gitEngine.exportTreeString(); }).not.toThrow();
      expect(h.gitEngine.workingChanges['cabeza.txt'].estado).toBe('conflicto');
      expect(h.gitEngine.workingChanges['cabeza.txt'].valor).toContain('Nadia');
      expect(h.gitEngine.workingChanges['cabeza.txt'].valor).toContain('Bruno');
      return run(h, 'git merge --abort; git pull --rebase');
    }).then(function(cmdsRebase) {
      expect(lastErrorMsg(cmdsRebase)).toContain('CONFLICT');
      expect(cmdsRebase[cmdsRebase.length - 1].get('status')).toBe('error');
      expect(h.gitEngine.workingChanges['cabeza.txt'].estado).toBe('conflicto');
    });
  });

  it('3: git pull actualiza todas las referencias origin/*, no solo la de la rama actual', function() {
    var h = makeRemoteFileEngine();
    // Teammate commits on both origin/main and origin/otra
    var originMain = h.gitEngine.origin.getCommitFromRef('main');
    var cMainRemote = h.gitEngine.origin.makeCommit([originMain], 'C2', {
      cambios: { 'cabeza.txt': 'Main remoto' },
      changedFiles: ['cabeza.txt'],
    });
    h.gitEngine.origin.refs.main.set('target', cMainRemote);

    var originOtra = h.gitEngine.origin.getCommitFromRef('otra');
    var cOtraRemote = h.gitEngine.origin.makeCommit([originOtra], 'C3', {
      cambios: { 'fecha.txt': 'Otra remoto' },
      changedFiles: ['fecha.txt'],
    });
    h.gitEngine.origin.refs.otra.set('target', cOtraRemote);

    return run(h, 'git switch otra; git pull').then(function(cmdsPull) {
      expect(lastErrorMsg(cmdsPull)).toBeNull();
      expect(h.gitEngine.getCommitFromRef('o/otra').get('id')).toBe('C3');
      expect(h.gitEngine.getCommitFromRef('o/main').get('id')).toBe('C2');
      return run(h, 'git merge origin/main');
    }).then(function(cmdsMerge) {
      expect(lastErrorMsg(cmdsMerge)).toBeNull();
      var files = h.gitEngine.getFilesAtCommit(h.gitEngine.getCommitFromRef('otra'));
      expect(files['cabeza.txt']).toBe('Main remoto');
      expect(files['fecha.txt']).toBe('Otra remoto');
    });
  });

  it('3: comparar.archivos ignora líneas vacías al principio y al final', function() {
    var h = makeRemoteFileEngine();
    h.gitEngine.editFile('cabeza.txt', '\n\n  \nNadia\n\n');
    return run(h, 'git add cabeza.txt; git commit -m "Con saltos"').then(function() {
      var treeStr = h.gitEngine.exportTreeString();
      var levelBlob = {
        archivos: { 'cabeza.txt': 'Marea Alta' },
        comparar: {
          ramas: { main: { archivos: { 'cabeza.txt': 'Nadia' } } }
        }
      };
      expect(TreeCompare.dispatchFromLevel(levelBlob, treeStr)).toBe(true);

      // Array variant also trims blank lines on both sides
      var levelArr = {
        archivos: { 'cabeza.txt': 'Marea Alta' },
        comparar: {
          ramas: { main: { archivos: { 'cabeza.txt': ['\nBruno\n', 'Nadia\n'] } } }
        }
      };
      expect(TreeCompare.dispatchFromLevel(levelArr, treeStr)).toBe(true);
    });
  });

  it('4: comparar.mesa exige coincidencia exacta, estado modified e ignora líneas vacías', function() {
    var h = makeRemoteFileEngine();
    h.gitEngine.editFile('cabeza.txt', '\nNadia Sol + Bru\n\n');
    var treeStr = h.gitEngine.exportTreeString();
    var okBlob = {
      archivos: { 'cabeza.txt': 'Marea Alta' },
      comparar: {
        mesa: { 'cabeza.txt': 'Nadia Sol + Bru' }
      }
    };
    expect(TreeCompare.dispatchFromLevel(okBlob, treeStr)).toBe(true);

    // Array of allowed values
    var arrBlob = {
      archivos: { 'cabeza.txt': 'Marea Alta' },
      comparar: {
        mesa: { 'cabeza.txt': ['Otro', 'Nadia Sol + Bru'] }
      }
    };
    expect(TreeCompare.dispatchFromLevel(arrBlob, treeStr)).toBe(true);

    // Extra file on mesa fails
    h.gitEngine.editFile('fecha.txt', '15 de julio');
    expect(TreeCompare.dispatchFromLevel(okBlob, h.gitEngine.exportTreeString())).toBe(false);

    // Missing file on mesa fails
    h.gitEngine.restoreFiles(['fecha.txt']);
    h.gitEngine.restoreFiles(['cabeza.txt']);
    expect(TreeCompare.dispatchFromLevel(okBlob, h.gitEngine.exportTreeString())).toBe(false);

    // Staged file fails (must be modified / sin guardar)
    h.gitEngine.editFile('cabeza.txt', 'Nadia Sol + Bru');
    return run(h, 'git add cabeza.txt').then(function() {
      expect(TreeCompare.dispatchFromLevel(okBlob, h.gitEngine.exportTreeString())).toBe(false);
    });
  });

  it('4: git stash push -u y git stash pop preservan el flag untracked', function() {
    var h = makeRemoteFileEngine();
    h.gitEngine.workingChanges['nota.txt'] = {
      estado: 'modified',
      valor: 'borrador',
      untracked: true,
    };
    return run(h, 'git stash push -u -m "con untracked"').then(function(cmdsPush) {
      expect(lastErrorMsg(cmdsPush)).toBeNull();
      expect(h.gitEngine.workingChanges['nota.txt']).toBeUndefined();
      expect(h.gitEngine.stashStack.length).toBe(1);
      expect(h.gitEngine.stashStack[0].untracked).toEqual(['nota.txt']);
      return run(h, 'git stash pop');
    }).then(function(cmdsPop) {
      expect(lastErrorMsg(cmdsPop)).toBeNull();
      expect(h.gitEngine.workingChanges['nota.txt']).toEqual({
        estado: 'modified',
        valor: 'borrador',
        untracked: true,
      });
    });
  });

  it('1.4: Level.afterCommandDefer usa exportTreeString() cuando level.comparar está presente', function() {
    var h = makeRemoteFileEngine();
    h.gitEngine.editFile('cabeza.txt', 'Nadia');
    return run(h, 'git add cabeza.txt; git commit -m "Cambio"').then(function() {
      var printTreeVal = h.gitEngine.printTree();
      var exportTreeVal = h.gitEngine.exportTreeString();
      var levelBlob = {
        archivos: { 'cabeza.txt': 'Marea Alta' },
        comparar: {
          ramas: { main: { archivos: { 'cabeza.txt': 'Nadia' } } }
        }
      };
      // printTree strips cambios, whereas exportTreeString keeps them
      expect(TreeCompare.dispatchFromLevel(levelBlob, printTreeVal)).toBe(false);
      expect(TreeCompare.dispatchFromLevel(levelBlob, exportTreeVal)).toBe(true);
    });
  });
});
