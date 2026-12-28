var HeadlessGit = require('../src/js/git/headless').HeadlessGit;
var LocaleActions = require('../src/js/actions/LocaleActions');
var Commands = require('../src/js/commands');
var Errors = require('../src/js/util/errors');
var autocomplete = require('../src/js/commands/autocomplete');
var editCommand = require('../src/js/util/editCommand');
var embed = require('../src/js/util/embed');
var embeddedStatus = require('../src/js/util/embeddedStatus');
var intl = require('../src/js/intl');
var strings = require('../src/js/intl/strings').strings;
var getMesaLabels = require('../src/js/visuals/visStagingArea').getMesaLabels;

function useLocale(locale) {
  LocaleActions.changeLocale(locale);
  return intl.loadLocale(locale);
}

function run(headless, cmdStr) {
  var results = [];
  return headless.sendCommand(cmdStr, {
    resolve: function(cmds) { results = cmds; }
  }).then(function() { return results; });
}

function codeOf(cmds) {
  return embeddedStatus.classifyOrder(cmds[cmds.length - 1], Errors).codigo;
}

function commit(id, parents, cambios) {
  var out = { id: id, parents: parents };
  if (cambios) {
    out.cambios = cambios;
    out.changedFiles = Object.keys(cambios);
  }
  return out;
}

function makeEngine(commits, branches, head, extra) {
  var h = new HeadlessGit();
  var tree = {
    branches: {},
    commits: { C0: { parents: [], id: 'C0', rootCommit: true }, C1: commit('C1', ['C0']) },
    HEAD: { target: head, id: 'HEAD' },
    archivos: { 'a.txt': '0', 'b.txt': '0' },
  };
  commits.forEach(function(c) { tree.commits[c.id] = c; });
  Object.keys(branches).forEach(function(id) {
    tree.branches[id] = { target: branches[id], id: id, remoteTrackingBranchID: null };
  });
  h.gitEngine.levelBlob = { revertPrefijo: '-' };
  h.gitEngine.loadTreeFromString(JSON.stringify(Object.assign(tree, extra)));
  return h;
}

function headFiles(h) {
  return h.gitEngine.getFilesAtCommit(h.gitEngine.getCommitFromRef('HEAD'));
}

var DIVERGED = [commit('C2', ['C1'], { 'a.txt': 'main' }), commit('C3', ['C1'], { 'a.txt': 'otra' })];
var LINEAR = [
  commit('C2', ['C1'], { 'a.txt': '1' }),
  commit('C3', ['C2'], { 'b.txt': '1' }),
  commit('C4', ['C3'], { 'a.txt': '2' }),
];

describe('Sexta ronda', function() {
  afterEach(function() {
    embed.setEmbeddedForTest(null);
    LocaleActions.changeLocale('en_US');
  });

  describe('motor', function() {
    it('reset --hard limpia la mesa y cancela el merge a medias', function() {
      var h = makeEngine(DIVERGED, { main: 'C2', otra: 'C3' }, 'main');
      return run(h, 'git merge otra').then(function() {
        expect(h.gitEngine.pendingOperation.type).toBe('merge');
        return run(h, 'git reset --hard');
      }).then(function() {
        expect(h.gitEngine.pendingOperation).toBeNull();
        expect(h.gitEngine.workingChanges).toEqual({});
      });
    });

    it('reset --hard respeta los archivos sin seguimiento', function() {
      var h = makeEngine(LINEAR, { main: 'C4' }, 'main');
      h.gitEngine.editFile('a.txt', 'x');
      h.gitEngine.editFile('nuevo.txt', 'y');
      return run(h, 'git reset --hard HEAD~1').then(function() {
        expect(Object.keys(h.gitEngine.workingChanges)).toEqual(['nuevo.txt']);
        expect(h.gitEngine.getCommitFromRef('main').get('id')).toBe('C3');
      });
    });

    it('commit --amend conserva lo que ya cambiaba el commit', function() {
      var h = makeEngine(LINEAR, { main: 'C2' }, 'main');
      h.gitEngine.editFile('b.txt', '9');
      return run(h, 'git add b.txt; git commit --amend').then(function() {
        expect(headFiles(h)).toEqual({ 'a.txt': '1', 'b.txt': '9' });
        return run(h, 'git commit --amend -m "otro mensaje"');
      }).then(function() {
        expect(headFiles(h)).toEqual({ 'a.txt': '1', 'b.txt': '9' });
        expect(h.gitEngine.getCommitFromRef('HEAD').get('commitMessage')).toBe('otro mensaje');
      });
    });

    it('rebase -i conserva el contenido y se para en los conflictos', function() {
      var limpio = makeEngine(
        [commit('C2', ['C1'], { 'b.txt': 'm' }), commit('C3', ['C1'], { 'a.txt': 'o' })],
        { main: 'C2', otra: 'C3' }, 'otra'
      );
      var choca = makeEngine(DIVERGED, { main: 'C2', otra: 'C3' }, 'otra');
      return run(limpio, 'git rebase -i main --interactive-test').then(function() {
        expect(headFiles(limpio)).toEqual({ 'a.txt': 'o', 'b.txt': 'm' });
        return run(choca, 'git rebase -i main --interactive-test');
      }).then(function(cmds) {
        expect(codeOf(cmds)).toBe('conflicto');
        expect(choca.gitEngine.pendingOperation.type).toBe('rebase');
      });
    });

    it('rebase rechaza cambios preparados y no copia los merges', function() {
      var h = makeEngine([
        commit('C2', ['C1'], { 'a.txt': 'm' }),
        commit('C3', ['C1'], { 'b.txt': 't' }),
        commit('C4', ['C1'], { 'c.txt': 'u' }),
        commit('C5', ['C3', 'C4'], { 'c.txt': 'u' }),
      ], { main: 'C2', tema: 'C5' }, 'tema');
      h.gitEngine.editFile('a.txt', 'x');
      return run(h, 'git add a.txt; git rebase main').then(function(cmds) {
        expect(cmds[1].get('error').get('msg')).toContain('Your index contains uncommitted changes');
        expect(codeOf(cmds)).toBe('operacion-a-medias');
        return run(h, 'git reset --hard; git rebase main');
      }).then(function() {
        expect(h.gitEngine.refs["C5'"]).toBeUndefined();
        expect(headFiles(h)).toEqual({ 'a.txt': 'm', 'b.txt': 't', 'c.txt': 'u' });
      });
    });

    it('revert --continue sigue llamando -C3 a lo que falta', function() {
      var h = makeEngine(LINEAR, { main: 'C4' }, 'main');
      return run(h, 'git revert C2 C3').then(function() {
        h.gitEngine.editFile('a.txt', 'x');
        return run(h, 'git add a.txt; git revert --continue');
      }).then(function() {
        var head = h.gitEngine.getCommitFromRef('HEAD');
        expect(head.get('id')).toBe('-C3');
        expect(head.get('revertedCommit')).toBe('C3');
        expect(h.gitEngine.refs['-C2'].get('revertedCommit')).toBe('C2');
      });
    });

    it('stash pop devuelve el cambio también sin contenido de archivos', function() {
      var h = makeEngine([], { main: 'C1' }, 'main', {
        archivos: undefined, workingChanges: { 'x.txt': 'modified' }
      });
      return run(h, 'git stash').then(function() {
        expect(h.gitEngine.workingChanges).toEqual({});
        // como al deshacer: el cajón pasa por JSON
        h.gitEngine.loadTreeFromString(h.gitEngine.exportTreeString());
        return run(h, 'git stash pop');
      }).then(function() {
        expect(h.gitEngine.workingChanges).toEqual({ 'x.txt': 'modified' });
      });
    });

    it('rebase admite commits llamados -C2', function() {
      var h = makeEngine([commit('C2', ['C1']), commit('C3', ['C1'])], { main: 'C2', otra: 'C3' }, 'main', {
        archivos: undefined
      });
      return run(h, 'git revert C2; git rebase otra').then(function() {
        expect(h.gitEngine.getCommitFromRef('main').get('id')).toBe("-C2'");
        expect(h.gitEngine.rebaseAltID("-C2'''")).toBe("-C2'^4");
        expect(h.gitEngine.rebaseAltID('-C2-2')).toBe("-C2-2'");
      });
    });
  });

  describe('idiomas', function() {
    var locales = Object.keys(strings['git-error-exist']).filter(function(l) { return l !== '__desc__'; });

    it('los códigos no dependen del idioma', async function() {
      embed.setEmbeddedForTest(true);
      var cases = [
        ['git comit', 'no-soportado'],
        ['git commit --nada', 'no-soportado'],
        ['git commit -m "abc', 'comillas'],
        ['git merge', 'parametros'],
        ['git commit -m Fecha nueva', 'parametros'],
        ['git switch nope', 'rama-no-existe'],
        ['git switch C1', 'rama-no-existe'],
        ['git switch -c main', 'rama-ya-existe'],
        ['git commit', 'nada-que-guardar'],
        ['git merge vieja', 'ya-al-dia'],
        ['git push', 'nada-que-subir'],
        ['git switch vieja; git push origin vieja:main', 'rechazado'],
        ['git cherry-pick C1', null],
        ['git status', null],
        ['git log', null],
      ];
      expect(locales.length).toBeGreaterThan(20);
      for (var locale of locales) {
        await useLocale(locale);
        for (var c of cases) {
          var h = makeEngine([commit('C2', ['C1'], { 'a.txt': '1' })], { main: 'C2', vieja: 'C1' }, 'main', {
            originTree: {
              branches: { main: { target: 'C2', id: 'main' } },
              commits: {
                C0: { parents: [], id: 'C0', rootCommit: true },
                C1: commit('C1', ['C0']), C2: commit('C2', ['C1'], { 'a.txt': '1' }),
              },
              HEAD: { target: 'main', id: 'HEAD' },
            },
          });
          h.gitEngine.refs.main.set('remoteTrackingBranchID', 'o/main');
          expect(codeOf(await run(h, c[0]))).withContext(locale + ': ' + c[0]).toBe(c[1]);
        }
      }
    });

    it('se propone edit o editar según el idioma', async function() {
      expect(editCommand.getEditWord()).toBe('edit');
      expect(editCommand.withoutOtherEditWords(['edit', 'editar', 'git add'])).toEqual(['edit', 'git add']);
      await useLocale('es_ES');
      expect(editCommand.getEditWord()).toBe('editar');
      expect(editCommand.withoutOtherEditWords(['edit', 'editar', 'git add'])).toEqual(['editar', 'git add']);
    });

    it('la mesa y las pistas de sintaxis salen en el idioma activo', async function() {
      embed.setEmbeddedForTest(true);
      var pista = function() {
        return autocomplete.getCommandForSyntaxBar('git switch ', Commands.commands.getOptionMap()).syntax;
      };
      expect(getMesaLabels().working).toBe('Your desk');
      expect(pista()).toBe('[-c <new-branch>] [--no-track] [-d] <branch | commit>');
      await useLocale('es_ES');
      expect(getMesaLabels().working).toBe('Tu mesa');
      expect(pista()).toBe('[-c <nueva-rama>] [--no-track] [-d] <rama | commit>');
    });

    it('todas las palabras de las pistas tienen traducción', function() {
      var hints = JSON.stringify([autocomplete.SYNTAX_HINTS, autocomplete.FLAG_VALUE_HINTS]);
      (hints.match(/<\{[a-z-]+\}|"\{[a-z-]+\}|\[\{[a-z-]+\}/g) || []).forEach(function(m) {
        expect(strings['syntax-word-' + m.slice(2, -1)]).withContext(m).toBeDefined();
      });
    });
  });

  describe('textos de la práctica', function() {
    var getPracticeTexts = require('../scripts/practiceTexts').getPracticeTexts;
    var getPlaceholders = require('../src/js/intl/placeholders').getPlaceholders;

    beforeEach(function() {
      spyOn(console, 'warn');
    });

    afterEach(function() {
      intl.setCustomTexts();
    });

    it('sustituyen a los del idioma, y lo que falta sale como siempre', async function() {
      embed.setEmbeddedForTest(true);
      await useLocale('es_ES');
      intl.setCustomTexts({ 'mesa-working': 'La teva taula', 'file-editor-title': 'Edita {file}' });
      expect(getMesaLabels().working).toBe('La teva taula');
      expect(getMesaLabels().staging).toBe('En la próxima foto');
      expect(intl.str('file-editor-title', { file: 'a.txt' })).toBe('Edita a.txt');
      expect(console.warn).not.toHaveBeenCalled();

      // otra práctica sin `textos` no hereda los de la anterior
      intl.setCustomTexts(undefined);
      expect(getMesaLabels().working).toBe('Tu mesa');
    });

    it('se ignoran los que no se pueden usar', function() {
      intl.setCustomTexts({
        'no-existe': 'x',
        'mesa-working': '  ',
        'mesa-stash': 3,
        'mesa-empty': '<% alert(1) %>',
        'file-editor-title': 'Edita',
        'file-editor-content': '{archivo}',
        'file-editor-save': 'Desa',
      });
      expect(console.warn).toHaveBeenCalledTimes(6);
      expect(intl.str('mesa-working')).toBe('Your desk');
      expect(intl.str('mesa-stash')).toBe('Drawer');
      expect(intl.str('mesa-empty')).toBe('no changes');
      expect(intl.str('file-editor-title', { file: 'a' })).toBe('Edit a');
      expect(intl.str('file-editor-content', { file: 'a' })).toBe('Contents of a');
      expect(intl.str('file-editor-save')).toBe('Desa');
    });

    it('los códigos siguen saliendo con mensajes propios', async function() {
      intl.setCustomTexts({
        'git-error-command-not-supported': 'No conec «{command}»',
        'git-error-exist': '{ref}? No la trobo',
      });
      var h = makeEngine(LINEAR, { main: 'C2' }, 'main');
      var cmds = await run(h, 'git comit');
      expect(cmds[0].get('error').get('msg')).toBe('No conec «git comit»');
      expect(codeOf(cmds)).toBe('no-soportado');
      expect(codeOf(await run(h, 'git switch nope'))).toBe('rama-no-existe');
    });

    it('el catálogo está completo y se puede devolver tal cual', function() {
      var catalog = getPracticeTexts();
      var keys = Object.keys(catalog);
      expect(keys).toContain('mesa-working');
      expect(keys).toContain('git-error-args-few');
      keys.forEach(function(key) {
        var entry = catalog[key];
        expect(entry.nota && entry.es && entry.en).withContext(key).toBeTruthy();
        expect(getPlaceholders(entry.es)).withContext(key).toEqual(entry.huecos);
      });
      ['es', 'en'].forEach(function(lang) {
        intl.setCustomTexts(Object.fromEntries(keys.map(function(k) { return [k, catalog[k][lang]]; })));
      });
      expect(console.warn).not.toHaveBeenCalled();
    });
  });
});
