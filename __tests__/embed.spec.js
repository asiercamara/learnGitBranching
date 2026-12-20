var base = require('./base');
var embed = require('../src/js/util/embed');

describe('embed helper', function() {
  afterEach(function() {
    embed.setEmbeddedForTest(null);
    embed.setPracticaId(null);
  });

  it('supports test override for embedded mode and tracks practica id', function() {
    expect(embed.isEmbedded()).toBe(false);
    embed.setEmbeddedForTest(true);
    expect(embed.isEmbedded()).toBe(true);
    embed.setPracticaId('cherry-pick');
    expect(embed.getPracticaId()).toBe('cherry-pick');
  });

  it('blocks navigation and builder commands in embedded mode', function() {
    var blocked = [
      'levels',
      'level intro1',
      'sandbox',
      'build level',
      'import level',
      'import tree',
      'importLevelNow {}',
      'importTreeNow {}',
      'export tree',
      'exit level'
    ];
    blocked.forEach(function(cmd) {
      expect(embed.isBlockedEmbeddedCommand(cmd)).toBe(true);
    });

    var allowed = [
      'git commit',
      'git cherry-pick C3',
      'git switch -c feat',
      'git fakeTeamwork',
      'reset',
      'undo',
      'help git rebase'
    ];
    allowed.forEach(function(cmd) {
      expect(embed.isBlockedEmbeddedCommand(cmd)).toBe(false);
    });
  });

  it('detects originTree in object or serialized tree strings', function() {
    expect(embed.treeHasOrigin({ branches: {} })).toBe(false);
    expect(embed.treeHasOrigin({ originTree: { branches: {} } })).toBe(true);
    expect(embed.treeHasOrigin(JSON.stringify({ originTree: { branches: {} } }))).toBe(true);
    expect(embed.treeHasOrigin(JSON.stringify({ branches: {} }))).toBe(false);
    expect(embed.treeHasOrigin('invalid-json')).toBe(false);
  });
});
