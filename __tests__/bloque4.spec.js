var HeadlessGit = require('../src/js/git/headless').HeadlessGit;
var GitVisuals = require('../src/js/visuals').GitVisuals;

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

describe('Bloque 4 — mejoras visuales y de ergonomía', function() {
  it('getRevertID usa -C1 cuando revertPrefijo está activo y C1\' en modo normal', function() {
    var h = new HeadlessGit();
    expect(h.gitEngine.getRevertID('C1')).toBe("C1'");

    h.gitEngine.levelBlob = { revertPrefijo: '-' };
    return run(h, 'git revert HEAD').then(function() {
      expect(h.gitEngine.getCommitFromRef('main').get('id')).toBe('-C1');
    });
  });

  it('sinClonar: true arranca con clonePending y git clone lo desactiva', function() {
    var h = new HeadlessGit();
    h.gitEngine.levelBlob = { sinClonar: true };
    h.gitEngine.loadTreeFromString(JSON.stringify({
      branches: { main: { target: 'C0', id: 'main' } },
      commits: { C0: { parents: [], id: 'C0', rootCommit: true } },
      HEAD: { target: 'main', id: 'HEAD' },
      originTree: {
        branches: { main: { target: 'C1', id: 'main' } },
        commits: {
          C0: { parents: [], id: 'C0', rootCommit: true },
          C1: { parents: ['C0'], id: 'C1' },
        },
        HEAD: { target: 'main', id: 'HEAD' },
      },
    }));
    expect(h.gitEngine.clonePending).toBe(true);
    return run(h, 'git clone').then(function() {
      expect(h.gitEngine.clonePending).toBe(false);
      expect(h.gitEngine.getCommitFromRef('main').get('id')).toBe('C1');
    });
  });

  it('direccion: "horizontal" proyecta el eje temporal de izquierda a derecha', function() {
    var fake = Object.create(GitVisuals.prototype);
    fake.paper = { width: 600, height: 400 };
    fake.options = {};
    fake.getLevelBlob = function() { return { direccion: 'horizontal' }; };
    fake.getScreenPadding = function() {
      return { widthPadding: 50, topHeightPadding: 50, bottomHeightPadding: 50 };
    };
    var p0 = fake.toScreenCoords({ x: 0.5, y: 0.1 });
    var p1 = fake.toScreenCoords({ x: 0.5, y: 0.9 });
    expect(p1.x).toBeGreaterThan(p0.x);
    expect(p1.y).toBe(p0.y);
  });
});
