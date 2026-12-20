var HeadlessGit = require('../src/js/git/headless').HeadlessGit;
var VisBranch = require('../src/js/visuals/visBranch').VisBranch;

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

describe('Segunda ronda — apartado 1 (bloqueantes)', function() {
  it('getBranchStackArray no entra en recursión infinita si solo hay ramas ocultas', function() {
    var fakeBranch = Object.create(VisBranch.prototype);
    fakeBranch.getCommitID = function() { return 'C1'; };
    fakeBranch.gitVisuals = {
      branchStackMap: {},
      calcBranchStacks: function() {
        // Simula sinRamas / sinSeguimiento donde no se inserta entrada para C1.
        this.branchStackMap = {};
      },
    };
    expect(fakeBranch.getBranchStackArray()).toEqual([]);
  });

  it('git rebase crea copias C2\' aunque revertPrefijo esté activo', function() {
    var h = new HeadlessGit();
    h.gitEngine.levelBlob = { revertPrefijo: '-' };
    return run(h, 'git checkout -b side; git commit; git checkout main; git commit; git checkout side; git rebase main').then(function() {
      expect(h.gitEngine.getCommitFromRef('side').get('id')).toBe("C2'");
    });
  });
});
