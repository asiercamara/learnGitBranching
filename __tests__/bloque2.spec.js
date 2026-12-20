var HeadlessGit = require('../src/js/git/headless').HeadlessGit;
var autocomplete = require('../src/js/commands/autocomplete');
var Commands = require('../src/js/commands');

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

describe('Bloque 2 — comandos y campos de git-curso', function() {
  it('git push -u y --set-upstream suben y enlazan la rama', function() {
    var h = new HeadlessGit();
    return run(h, 'git fakeCreateRemote; git checkout -b feat; git commit; git push -u origin feat').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(h.gitEngine.refs.feat.getRemoteTrackingBranchID()).toBe('o/feat');
      expect(h.gitEngine.origin.refs.feat).toBeTruthy();

      return run(h, 'git checkout -b feat2; git commit; git push --set-upstream origin feat2');
    }).then(function(cmds2) {
      expect(lastErrorMsg(cmds2)).toBeNull();
      expect(h.gitEngine.refs.feat2.getRemoteTrackingBranchID()).toBe('o/feat2');
    });
  });

  it('git push en rama sin enlazar falla en modo estricto proponiendo --set-upstream', function() {
    var h = new HeadlessGit();
    h.gitEngine.levelBlob = { estricto: true };
    return run(h, 'git fakeCreateRemote; git checkout -b nueva; git commit; git push').then(function(cmds) {
      var err = lastErrorMsg(cmds);
      expect(err).toContain('no upstream branch');
      expect(err).toContain('git push --set-upstream origin nueva');
      expect(h.gitEngine.origin.refs.nueva).toBeUndefined();
    });
  });

  it('git push --force-with-lease permite forzar si nadie ha subido y rechaza si origin avanzó', function() {
    var h = new HeadlessGit();
    return run(h, 'git commit; git fakeCreateRemote; git reset --hard HEAD~1; git push --force-with-lease').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(h.gitEngine.origin.getCommitFromRef('main').get('id')).toBe('C1');
    }).then(function() {
      var h2 = new HeadlessGit();
      return run(h2, 'git commit; git fakeCreateRemote; git fakeTeamwork; git reset --hard HEAD~1; git push --force-with-lease').then(function(cmds) {
        var err = lastErrorMsg(cmds);
        expect(err).toContain('stale info');
        expect(h2.gitEngine.origin.getCommitFromRef('main').get('id')).toBe('C3');
      });
    });
  });

  it('git push origin <etiqueta> y git push --tags suben etiquetas al remoto', function() {
    var h = new HeadlessGit();
    return run(h, 'git fakeCreateRemote; git commit; git tag v1.0; git push origin v1.0').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(h.gitEngine.origin.refs['v1.0']).toBeTruthy();
      expect(h.gitEngine.origin.getCommitFromRef('v1.0').get('id')).toBe('C2');
      return run(h, 'git commit; git tag v2.0; git push --tags');
    }).then(function(cmds2) {
      expect(lastErrorMsg(cmds2)).toBeNull();
      expect(h.gitEngine.origin.refs['v2.0']).toBeTruthy();
      expect(h.gitEngine.origin.getCommitFromRef('v2.0').get('id')).toBe('C3');
    });
  });

  it('git pull --ff-only avanza si es lineal y falla sin tocar HEAD si hay divergencia', function() {
    var h1 = new HeadlessGit();
    return run(h1, 'git fakeCreateRemote; git fakeTeamwork; git pull --ff-only').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(h1.gitEngine.getCommitFromRef('main').get('id')).toBe('C2');
    }).then(function() {
      var h2 = new HeadlessGit();
      return run(h2, 'git fakeCreateRemote; git commit; git fakeTeamwork; git pull --ff-only').then(function(cmds) {
        expect(lastErrorMsg(cmds)).toContain('Not possible to fast-forward');
        expect(h2.gitEngine.getCommitFromRef('main').get('id')).toBe('C2');
      });
    });
  });

  it('git pull --no-rebase junta con un commit de merge', function() {
    var h = new HeadlessGit();
    return run(h, 'git fakeCreateRemote; git commit; git fakeTeamwork; git pull --no-rebase').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      var headCommit = h.gitEngine.getCommitFromRef('main');
      expect(headCommit.get('parents').length).toBe(2);
    });
  });

  it('git fetch --prune y -p borran referencias o/… eliminadas en origin', function() {
    var h = new HeadlessGit();
    return run(h, 'git fakeCreateRemote; git checkout -b vieja; git commit; git push -u origin vieja').then(function() {
      expect(h.gitEngine.refs['o/vieja']).toBeTruthy();
      // Simular borrado en el remoto directamente
      h.gitEngine.origin.deleteBranch(h.gitEngine.origin.refs.vieja);
      return run(h, 'git fetch --prune');
    }).then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(h.gitEngine.refs['o/vieja']).toBeUndefined();
      expect(h.gitEngine.refs.vieja.getRemoteTrackingBranchID()).toBeNull();
    });
  });

  it('git merge --ff-only avanza o falla sin tocar nada si hay divergencia', function() {
    var h1 = new HeadlessGit();
    return run(h1, 'git checkout -b side; git commit; git checkout main; git merge --ff-only side').then(function(cmds) {
      expect(h1.gitEngine.getCommitFromRef('main').get('id')).toBe('C2');
      expect(h1.gitEngine.getCommitFromRef('main').get('parents').length).toBe(1);
      expect(lastErrorMsg(cmds)).toBeNull();
    }).then(function() {
      var h2 = new HeadlessGit();
      return run(h2, 'git checkout -b side; git commit; git checkout main; git commit; git merge --ff-only side').then(function(cmds) {
        expect(lastErrorMsg(cmds)).toContain('Not possible to fast-forward');
        expect(h2.gitEngine.getCommitFromRef('main').get('id')).toBe('C3');
      });
    });
  });

  it('git branch -d rechaza ramas sin fusionar y -D las borra igual', function() {
    var h = new HeadlessGit();
    return run(h, 'git checkout -b tarea; git commit; git checkout main; git branch -d tarea').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toContain('not fully merged');
      expect(h.gitEngine.refs.tarea).toBeTruthy();
      return run(h, 'git branch -D tarea');
    }).then(function(cmds2) {
      expect(lastErrorMsg(cmds2)).toBeNull();
      expect(h.gitEngine.refs.tarea).toBeUndefined();
    });
  });

  it('git tag -a <nombre> -m "..." crea etiqueta con mensaje', function() {
    var h = new HeadlessGit();
    return run(h, 'git tag -a v1.0 -m "Primera version"').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(h.gitEngine.refs['v1.0']).toBeTruthy();
      expect(h.gitEngine.refs['v1.0'].get('message')).toBe('Primera version');
    });
  });

  it('git log --oneline --graph --all muestra una línea por commit de todas las ramas', function() {
    var h = new HeadlessGit();
    return run(h, 'git checkout -b side; git commit; git checkout main; git log --oneline --graph --all').then(function(cmds) {
      var msg = lastErrorMsg(cmds);
      expect(msg).toContain('* C2');
      expect(msg).toContain('* C1');
      expect(msg).toContain('* C0');
    });
  });

  it('git clone <url> acepta la dirección y la ignora', function() {
    var h = new HeadlessGit();
    h.gitEngine.loadTreeFromString(JSON.stringify({
      branches: { main: { target: 'C0', id: 'main' } },
      commits: { C0: { parents: [], id: 'C0', rootCommit: true } },
      HEAD: { target: 'main', id: 'HEAD' },
      clonePending: true,
      originTree: {
        branches: { main: { target: 'C1', id: 'main' } },
        commits: {
          C0: { parents: [], id: 'C0', rootCommit: true },
          C1: { parents: ['C0'], id: 'C1' },
        },
        HEAD: { target: 'main', id: 'HEAD' },
      },
    }));
    return run(h, 'git clone https://github.com/equipo/repo.git').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(h.gitEngine.clonePending).toBe(false);
      expect(h.gitEngine.getCommitFromRef('main').get('id')).toBe('C1');
    });
  });

  it('git restore . restaura todos los archivos y git add inexistente lanza pathspec error', function() {
    var h = new HeadlessGit();
    h.gitEngine.loadTreeFromString(JSON.stringify({
      branches: { main: { target: 'C1', id: 'main' } },
      commits: {
        C0: { parents: [], id: 'C0', rootCommit: true },
        C1: { parents: ['C0'], id: 'C1' },
      },
      HEAD: { target: 'main', id: 'HEAD' },
      changesModelEngaged: true,
      workingChanges: {
        'a.txt': 'modified',
        'b.txt': 'modified',
      },
    }));
    return run(h, 'git add a.txt noexiste.txt').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toContain("pathspec 'noexiste.txt' did not match any files");
      expect(h.gitEngine.workingChanges['a.txt']).toBe('modified');
      return run(h, 'git restore .');
    }).then(function(cmds2) {
      expect(lastErrorMsg(cmds2)).toBeNull();
      expect(Object.keys(h.gitEngine.workingChanges).length).toBe(0);
    });
  });

  it('git revert -m 1 revierte un merge y exige -m si no se indica', function() {
    var h = new HeadlessGit();
    return run(h, 'git checkout -b side; git commit; git checkout main; git commit; git merge side; git revert C4').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toContain('is a merge but no -m option was given');
      return run(h, 'git revert -m 1 C4');
    }).then(function(cmds2) {
      expect(lastErrorMsg(cmds2)).toBeNull();
      var head = h.gitEngine.getCommitFromRef('main');
      expect(head.get('parents')[0].get('id')).toBe('C4');
      expect(head.get('revertedMerge')).toEqual({ commit: 'C4', mainline: 1 });
    });
  });

  it('git switch -c <rama> --no-track origin/<otra> crea la rama sin enlazar', function() {
    var h = new HeadlessGit();
    return run(h, 'git fakeCreateRemote; git switch -c local --no-track origin/main').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(h.gitEngine.refs.local).toBeTruthy();
      expect(h.gitEngine.refs.local.getRemoteTrackingBranchID()).toBeNull();
    });
  });

  it('acepta origin/main como sinónimo de o/main y nombres de rama de hasta 30 caracteres', function() {
    var h = new HeadlessGit();
    return run(h, 'git fakeCreateRemote; git checkout -b feature/ABC-123_descripcion origin/main').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBeNull();
      expect(h.gitEngine.refs['feature/ABC-123_descripcion']).toBeTruthy();
      expect(h.gitEngine.refs['feature/ABC-123_descripcion'].getRemoteTrackingBranchID()).toBe('o/main');
      expect(h.gitEngine.getCommitFromRef('origin/main~1').get('id')).toBe('C0');
      expect(h.gitEngine.getCommitFromRef('feature/ABC-123_descripcion~1').get('id')).toBe('C0');
      return run(h, 'git branch origin/prohibida');
    }).then(function(cmds2) {
      expect(lastErrorMsg(cmds2)).toBeTruthy();
    });
  });

  it('protegidas bloquea push con el mensaje de GitLab', function() {
    var h = new HeadlessGit();
    h.gitEngine.levelBlob = { protegidas: ['main', 'develop', 'release/*'] };
    return run(h, 'git fakeCreateRemote; git commit; git push origin main').then(function(cmds) {
      expect(lastErrorMsg(cmds)).toBe(
        'remote: GitLab: You are not allowed to push code to protected branches on this project.'
      );
      return run(h, 'git checkout -b release/1.0; git push -u origin release/1.0');
    }).then(function(cmds2) {
      expect(lastErrorMsg(cmds2)).toBe(
        'remote: GitLab: You are not allowed to push code to protected branches on this project.'
      );
    });
  });

  it('sinRamas oculta órdenes de ramas en autocompletado', function() {
    expect(autocomplete.isCommandHiddenByLevel('git branch', { sinRamas: true })).toBe(true);
    expect(autocomplete.isCommandHiddenByLevel('git switch', { sinRamas: true })).toBe(true);
    expect(autocomplete.isCommandHiddenByLevel('git commit', { sinRamas: true })).toBe(false);
    var res = autocomplete.getCompletionData('git br', {
      allCommandsSorted: ['git branch', 'git commit'],
      optionMap: Commands.commands.getOptionMap(),
      disabledMap: null,
      level: { sinRamas: true },
      context: {},
    });
    expect(res.matches).toEqual([]);
  });
});
