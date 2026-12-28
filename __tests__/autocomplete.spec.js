var LocaleActions = require('../src/js/actions/LocaleActions');
var intl = require('../src/js/intl');
var base = require('./base');
var Commands = require('../src/js/commands');
var autocomplete = require('../src/js/commands/autocomplete');

describe('autocomplete helper', function() {
  beforeAll(function() {
    LocaleActions.changeLocale('es_ES');
    return intl.loadLocale('es_ES');
  });

  afterAll(function() {
    LocaleActions.changeLocale('en_US');
  });

  var allCommandsSorted = [
    'git commit',
    'git cherry-pick',
    'git switch',
    'git checkout',
    'git branch',
    'git rebase',
    'git merge',
    'git reset',
    'git add',
    'git restore',
    'git tag',
    'git push',
    'help',
    'levels'
  ];

  var optionMap = Commands.commands.getOptionMap();
  var context = {
    branches: ['main', 'feature', 'bugFix', 'o/main'],
    tags: ['v1.0', 'v2.0'],
    commits: ['C0', 'C1', 'C2', 'C3'],
    unstaged: ['app.js', 'styles.css'],
    staged: ['index.js']
  };

  function complete(input, disabledMap) {
    return autocomplete.getCompletionData(input, {
      allCommandsSorted: allCommandsSorted,
      optionMap: optionMap,
      disabledMap: disabledMap || null,
      context: context
    });
  }

  it('completes base commands and filters disabled ones', function() {
    var normal = complete('git r');
    expect(normal.kind).toBe('command');
    expect(normal.matches).toContain('git rebase');

    var filtered = complete('git r', { 'git rebase': true });
    expect(filtered.matches).not.toContain('git rebase');
    expect(filtered.matches).toContain('git reset');
  });

  it('shows syntax hints after a trailing space without spoiling solutions', function() {
    var cherry = complete('git cherry-pick ');
    expect(cherry.shadowRemainder).toBe('<commit>...');
    expect(cherry.matches).toContain('C3');
    expect(cherry.replacePrefix).toBe('git cherry-pick ');

    var commit = complete('git commit ');
    expect(commit.shadowRemainder).toBe('[-a] [-m "mensaje"] [--amend]');

    var newBranch = complete('git switch -c ');
    expect(newBranch.shadowRemainder).toBe('<nueva-rama>');
    expect(newBranch.matches).toEqual([]);
  });

  it('hides syntax hints for disabled commands', function() {
    var result = complete('git rebase ', { 'git rebase': true });
    expect(result.shadowRemainder).toBe('');
    expect(result.matches).toEqual([]);
  });

  it('completes flags from optionMap and excludes internal flags', function() {
    var commitFlags = complete('git commit --');
    expect(commitFlags.matches).toEqual(['--all', '--amend', '--message']);
    expect(commitFlags.shadowRemainder).toBe('all');

    var rebaseFlags = complete('git rebase --');
    expect(rebaseFlags.matches).toContain('--onto');
    expect(rebaseFlags.matches).not.toContain('--interactive-test');
    expect(rebaseFlags.matches).not.toContain('--solution-ordering');
    expect(rebaseFlags.matches).not.toContain('--aboveAll');
  });

  it('completes live branches, commits, tags, and workingChanges paths', function() {
    var switchBranch = complete('git switch f');
    expect(switchBranch.matches).toEqual(['feature']);
    expect(switchBranch.shadowRemainder).toBe('eature');

    var deleteTag = complete('git tag -d v2');
    expect(deleteTag.matches).toEqual(['v2.0']);
    expect(deleteTag.shadowRemainder).toBe('.0');

    var addFile = complete('git add a');
    expect(addFile.matches).toEqual(['app.js']);

    var unstageFile = complete('git restore --staged i');
    expect(unstageFile.matches).toEqual(['index.js']);
  });

  it('does not interfere with relative refs using ~ or ^', function() {
    expect(complete('git reset main~').matches).toEqual([]);
    expect(complete('git show HEAD^2').shadowRemainder).toBe('');
  });

  it('builds syntax bar metadata and appends flags safely', function() {
    var optionSpecs = Commands.commands.getOptionSpecs();
    var commitInfo = autocomplete.getCommandForSyntaxBar('git commit --amend', optionMap, optionSpecs);
    expect(commitInfo.fullName).toBe('git commit');
    expect(commitInfo.displayFlags).toEqual(['--all', '--amend', '--message']);
    expect(commitInfo.usedFlags).toEqual(['--amend']);

    var messageInfo = autocomplete.getCommandForSyntaxBar('git commit -m ', optionMap);
    expect(messageInfo.activeFlagHint).toBe('"mensaje"');

    expect(autocomplete.appendFlagToCommand('git commit', 'commit', '--amend'))
      .toBe('git commit --amend');
    expect(autocomplete.appendFlagToCommand('git commit ', 'commit', '--message'))
      .toBe('git commit --message ');
    expect(autocomplete.appendFlagToCommand('git commit --amend', 'commit', '--amend'))
      .toBe('git commit --amend');
    expect(autocomplete.appendFlagToCommand('git switch main; git commit', 'commit', '-a'))
      .toBe('git switch main; git commit -a');
  });

  it('excludes unsupported flags, fixes hints, handles aliases, and spaces positional commands', function() {
    var optionSpecs = Commands.commands.getOptionSpecs();
    var resetFlags = complete('git reset --');
    expect(resetFlags.matches).not.toContain('--soft');
    expect(resetFlags.matches).toContain('--hard');

    var resetInfo = autocomplete.getCommandForSyntaxBar('git reset ', optionMap, optionSpecs);
    expect(resetInfo.displayFlags).not.toContain('--soft');
    expect(resetInfo.syntax).toBe('[--hard] <commit | ref>');

    expect(autocomplete.getCommandForSyntaxBar('git rebase ', optionMap, optionSpecs).syntax).toBe('[-i] [--onto <nueva-base>] <base> [<rama>]');
    expect(autocomplete.getCommandForSyntaxBar('git mergeMR ', optionMap, optionSpecs).syntax).toBe('[--delete-after-merge] <origen> <destino>');

    var commitMsgInfo = autocomplete.getCommandForSyntaxBar('git commit -m "hola"', optionMap, optionSpecs);
    expect(commitMsgInfo.usedFlags).toContain('--message');

    expect(autocomplete.appendFlagToCommand('git commit -m "hola"', 'commit', '--message', optionSpecs))
      .toBe('git commit -m "hola"');
    expect(autocomplete.appendFlagToCommand('git merge ', 'merge', '--no-ff', optionSpecs))
      .toBe('git merge --no-ff ');
  });
});
