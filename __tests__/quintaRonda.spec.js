var HeadlessGit = require('../src/js/git/headless').HeadlessGit;
var embed = require('../src/js/util/embed');
var embeddedStatus = require('../src/js/util/embeddedStatus');
var undoBookkeeping = require('../src/js/level/undoBookkeeping');
var Errors = require('../src/js/util/errors');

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
    branches: {
      main: { target: 'C1', id: 'main', remoteTrackingBranchID: 'o/main' },
      'o/main': { target: 'C1', id: 'o/main', remoteTrackingBranchID: null },
      arreglo: { target: 'C1', id: 'arreglo', remoteTrackingBranchID: null },
    },
    commits: {
      C0: { parents: [], id: 'C0', rootCommit: true },
      C1: { parents: ['C0'], id: 'C1' },
    },
    HEAD: { target: 'main', id: 'HEAD' },
    archivos: { 'cabeza.txt': 'Marea Alta', 'fecha.txt': '12 de julio' },
    originTree: {
      branches: { main: { target: 'C1', id: 'main', remoteTrackingBranchID: null } },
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

function makeFakeCmd(opts) {
  var map = Object.assign({ rawStr: '', warnings: [], result: null, error: null, embeddedCode: null }, opts);
  return {
    get: function(k) { return map[k]; }
  };
}

describe('Quinta ronda', function() {
  afterEach(function() {
    embed.setEmbeddedForTest(null);
  });

  describe('Bloque 1: clasificación de lgb:orden (resultado + 22 códigos)', function() {
    it('separa error de CommandResult/Warning en resultado', function() {
      var res = embeddedStatus.classifyOrder(makeFakeCmd({
        rawStr: 'git commit',
        error: new Errors.CommandResult({ msg: 'no hay cambios añadidos para confirmar' })
      }), Errors);
      expect(res.error).toBeNull();
      expect(res.resultado).toBe('no hay cambios añadidos para confirmar');
      expect(res.codigo).toBe('nada-que-guardar');

      var errRes = embeddedStatus.classifyOrder(makeFakeCmd({
        rawStr: 'git merge x',
        error: new Errors.GitError({ msg: 'CONFLICT (content): Merge conflict in cabeza.txt' })
      }), Errors);
      expect(errRes.error).toContain('CONFLICT');
      expect(errRes.resultado).toBeNull();
      expect(errRes.codigo).toBe('conflicto');
    });

    it('reconoce los 22 códigos exactos de la especificación', function() {
      var cases = [
        ['git comit', 'El comando "git comit" no está soportado, ¡disculpa!', 'no-soportado'],
        ['git commit -m "abc', 'Este comando tiene unas comillas sin cerrar: git commit -m "abc', 'comillas'],
        ['git merge', 'Espero al menos 1 parámetros para git merge.', 'parametros'],
        ['git commit -m Fecha nueva', 'Espero al máximo 1 parámetros para git commit.', 'parametros'],
        ['git add cabeza', "fatal: pathspec 'cabeza' did not match any files", 'archivo-no-existe'],
        ['git switch nope', 'La referencia nope no existe o es desconocida', 'rama-no-existe'],
        ['git switch -c main', "fatal: a branch named 'main' already exists", 'rama-ya-existe'],
        ['git commit', 'no hay cambios añadidos para confirmar', 'nada-que-guardar'],
        ['git merge main', 'CONFLICT (content): Merge conflict in cabeza.txt', 'conflicto'],
        ['git commit', 'error: you must edit all merge conflicts and then mark them as resolved using git add', 'conflicto-sin-resolver'],
        ['git switch main', 'error: switch is not possible because you have unmerged files.', 'archivos-sin-juntar'],
        ['git commit', 'fatal: You have not concluded your rebase.', 'operacion-a-medias'],
        ['git rebase --abort', 'fatal: There is no rebase to abort.', 'nada-a-medias'],
        ['git stash pop', 'No stash entries found.', 'cajon-vacio'],
        ['git switch main', 'Your local changes to the following files would be overwritten by checkout', 'pisaria-cambios'],
        ['git push', 'remote: GitLab: You are not allowed to push code to protected branches on this project.', 'rama-protegida'],
        ['git push', 'fatal: The current branch arreglo has no upstream branch.', 'sin-upstream'],
        ['git pull', 'There is no tracking information for the current branch.', 'sin-rastreo'],
        ['git push', 'Subir cambios no es un avance en cámara rápida (por eso fue rechazado tu push).', 'rechazado'],
        ['git pull --ff-only', 'fatal: Not possible to fast-forward, aborting.', 'no-avance-rapido'],
        ['git merge main', 'La rama ya se ha actualizado.', 'ya-al-dia'],
        ['git push', 'Ya actualizado con la versión más reciente.', 'nada-que-subir'],
      ];
      cases.forEach(function(c) {
        var out = embeddedStatus.classifyOrder(makeFakeCmd({
          rawStr: c[0],
          error: new Errors.GitError({ msg: c[1] }),
        }), Errors);
        expect(out.codigo).toBe(c[2]);
      });

      var explicit = embeddedStatus.classifyOrder(makeFakeCmd({
        rawStr: 'git add fecha.txt',
        embeddedCode: 'archivo-sin-cambios',
      }), Errors);
      expect(explicit.codigo).toBe('archivo-sin-cambios');
      expect(Object.keys(embeddedStatus.VALID_CODES).length).toBe(22);
    });
  });

  describe('Bloque 2: undoBookkeeping en modo incrustado', function() {
    it('registra conflictos/errores que cambian el árbol sin desincronizar gitCommandsIssued', function() {
      var gitCommandsIssued = [];
      var undoStack = [];
      var undoCounts = [];

      // Normal counted command
      undoBookkeeping.recordCommand({
        gitCommandsIssued: gitCommandsIssued,
        undoStack: undoStack,
        undoCounts: undoCounts,
        treeBefore: 'T0',
        treeAfter: 'T1',
        rawStr: 'git commit',
        counts: true,
        alwaysOnChange: true,
      });
      // Conflict command (counts: false, but tree changed!)
      undoBookkeeping.recordCommand({
        gitCommandsIssued: gitCommandsIssued,
        undoStack: undoStack,
        undoCounts: undoCounts,
        treeBefore: 'T1',
        treeAfter: 'T2-conflict',
        rawStr: 'git merge main',
        counts: false,
        alwaysOnChange: true,
      });
      // Read-only command (no tree change)
      undoBookkeeping.recordCommand({
        gitCommandsIssued: gitCommandsIssued,
        undoStack: undoStack,
        undoCounts: undoCounts,
        treeBefore: 'T2-conflict',
        treeAfter: 'T2-conflict',
        rawStr: 'git status',
        counts: false,
        alwaysOnChange: true,
      });

      expect(undoStack.length).toBe(2);
      expect(gitCommandsIssued.length).toBe(1);
      // Popping conflict should NOT pop gitCommandsIssued
      expect(undoBookkeeping.shouldPopIssuedCommand(undoStack, undoCounts)).toBe(false);
      undoStack.pop();
      undoCounts.pop();
      // Popping normal commit SHOULD pop gitCommandsIssued
      expect(undoBookkeeping.shouldPopIssuedCommand(undoStack, undoCounts)).toBe(true);
    });
  });

  describe('Bloque 3: las 7 diferencias con Git 2.56.1 (modo incrustado)', function() {
    beforeEach(function() {
      embed.setEmbeddedForTest(true);
    });

    it('git add a secas no mete nada y git add de archivo sin cambios no da error', function() {
      var h = makeFileEngine();
      h.gitEngine.editFile('cabeza.txt', 'Nueva');
      return run(h, 'git add').then(function(cmdsEmpty) {
        var last = cmdsEmpty[cmdsEmpty.length - 1];
        expect(last.get('embeddedCode')).toBe('parametros');
        expect(lastErrorMsg(cmdsEmpty)).toContain('Nothing specified, nothing added.');
        expect(h.gitEngine.getStagedChanges().length).toBe(0);
        return run(h, 'git add fecha.txt');
      }).then(function(cmdsSame) {
        var last = cmdsSame[cmdsSame.length - 1];
        expect(lastErrorMsg(cmdsSame)).toBeNull();
        expect(last.get('embeddedCode')).toBe('archivo-sin-cambios');
        expect(h.gitEngine.getStagedChanges().length).toBe(0);
        return run(h, 'git add noexiste.txt');
      }).then(function(cmdsMissing) {
        expect(lastErrorMsg(cmdsMissing)).toContain("pathspec 'noexiste.txt' did not match any files");
      });
    });

    it('git commit a mitad de un rebase guarda la foto y rebase --continue sigue con el resto', function() {
      var h = makeFileEngine();
      return run(h, 'git switch -c feat').then(function() {
        h.gitEngine.editFile('cabeza.txt', 'feat-1');
        return run(h, 'git add cabeza.txt; git commit -m "f1"');
      }).then(function() {
        h.gitEngine.editFile('fecha.txt', 'feat-2');
        return run(h, 'git add fecha.txt; git commit -m "f2"; git switch main');
      }).then(function() {
        h.gitEngine.editFile('cabeza.txt', 'main-1');
        return run(h, 'git add cabeza.txt; git commit -m "m1"; git switch feat; git rebase main');
      }).then(function(cmdsRb) {
        expect(lastErrorMsg(cmdsRb)).toContain('CONFLICT');
        h.gitEngine.editFile('cabeza.txt', 'resuelto');
        return run(h, 'git add cabeza.txt; git commit -m "resuelto"');
      }).then(function(cmdsCommit) {
        expect(lastErrorMsg(cmdsCommit)).toBeNull();
        expect(h.gitEngine.pendingOperation.currentCommitted).toBe(true);
        return run(h, 'git rebase --continue');
      }).then(function(cmdsCont) {
        expect(lastErrorMsg(cmdsCont)).toBeNull();
        expect(h.gitEngine.pendingOperation).toBeNull();
        var files = h.gitEngine.getFilesAtCommit(h.gitEngine.getCommitFromRef('feat'));
        expect(files['cabeza.txt']).toBe('resuelto');
        expect(files['fecha.txt']).toBe('feat-2');
      });
    });

    it('git switch -c main, git push en detached HEAD, git pull sin tracking y git merge sin args', function() {
      var h = makeFileEngine();
      return run(h, 'git switch -c main').then(function(cmdsExists) {
        expect(lastErrorMsg(cmdsExists)).toBe("fatal: a branch named 'main' already exists");
        expect(cmdsExists[cmdsExists.length - 1].get('embeddedCode')).toBe('rama-ya-existe');
        return run(h, 'git switch arreglo; git pull');
      }).then(function(cmdsPull) {
        expect(lastErrorMsg(cmdsPull)).toBe('There is no tracking information for the current branch.');
        expect(cmdsPull[cmdsPull.length - 1].get('embeddedCode')).toBe('sin-rastreo');
        return run(h, 'git merge');
      }).then(function(cmdsMerge) {
        expect(lastErrorMsg(cmdsMerge)).toContain('git merge');
        expect(lastErrorMsg(cmdsMerge)).not.toContain('with git merge');
        expect(cmdsMerge[cmdsMerge.length - 1].get('embeddedCode')).toBe('parametros');
        return run(h, 'git switch -d C1; git push');
      }).then(function(cmdsPush) {
        expect(lastErrorMsg(cmdsPush)).toBe('fatal: You are not currently on a branch.');
        expect(cmdsPush[cmdsPush.length - 1].get('embeddedCode')).toBe('operacion-a-medias');
      });
    });
  });
});
