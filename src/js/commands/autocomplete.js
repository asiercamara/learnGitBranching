const intl = require('../intl');

// Pure autocomplete and syntax-hint helper for CommandPromptView.
// Keeps ref/flag/syntax logic decoupled from the DOM so it is easy to test.

const INTERNAL_FLAGS = new Set([
  '--interactive-test',
  '--solution-ordering',
  '--aboveAll',
]);

// Flags recognized by the parser that always throw unsupported errors in LGB.
const UNSUPPORTED_CMD_FLAGS = {
  reset: new Set(['--soft']),
};

function isFlagExcluded(cmd, flag) {
  if (INTERNAL_FLAGS.has(flag)) return true;
  const unsupported = UNSUPPORTED_CMD_FLAGS[cmd];
  return Boolean(unsupported && unsupported.has(flag));
}

const BRANCH_COMMANDS = new Set([
  'branch',
  'switch',
  'checkout',
  'merge',
  'rebase',
]);

function isCommandHiddenByLevel(fullCmd, level) {
  if (!level || !level.sinRamas) {
    return false;
  }
  const match = /^git\s+([\w-]+)/.exec(String(fullCmd || '').trim());
  return Boolean(match && BRANCH_COMMANDS.has(match[1]));
}

// Shown in #shadow after `git <cmd> ` (never inserted on Tab or Enter).
const SYNTAX_HINTS = {
  commit: '[-a] [-m "{message}"] [--amend]',
  'cherry-pick': '<commit>...',
  branch: '<{name}> | -d <{branch}> | -m <{current}> <{new}>',
  switch: '[-c <{new-branch}>] [--no-track] [-d] <{branch} | commit>',
  checkout: '[-b <{new-branch}>] <{branch} | commit>',
  merge: '[--ff-only | --no-ff | --squash] <{branch}>',
  rebase: '[-i] [--onto <{new-base}>] <base> [<{branch}>]',
  reset: '[--hard] <commit | ref>',
  revert: '[-m 1] <commit>...',
  tag: '[-a] [-m "{message}"] <{name}> [<commit>] | -d <tag>',
  describe: '<commit | ref>',
  show: '<commit | ref>',
  log: '[--oneline] [--graph] [--all] [<commit | ref>]',
  'rev-list': '<commit | ref>',
  add: '<{file}> | -A | -u',
  restore: '[--staged] <{file} | .>',
  fetch: '[-p] [origin] [<{source}>:<{destination}>]',
  pull: '[--ff-only | --no-rebase | --rebase] [origin] [<{source}>:<{destination}>]',
  push: '[-u] [--force-with-lease | --force] [--tags] [origin] [<{source}>:<{destination}>]',
  clone: '[<url>]',
  mergeMR: '[--delete-after-merge] <{source}> <{destination}>',
  fakeTeamwork: '[{branch}] [{count}]',
  remote: '[-v]',
};

// More specific syntax hints when the user just typed a flag expecting a value.
const FLAG_VALUE_HINTS = {
  commit: {
    '-m': '"{message}"',
    '--message': '"{message}"',
  },
  switch: {
    '-c': '<{new-branch}>',
    '--create': '<{new-branch}>',
    '-C': '<{new-branch}>',
    '--force-create': '<{new-branch}>',
    '-d': '<commit | tag>',
    '--detach': '<commit | tag>',
  },
  checkout: {
    '-b': '<{new-branch}>',
    '-B': '<{new-branch}>',
  },
  branch: {
    '-d': '<{branch}>',
    '-D': '<{branch}>',
    '--delete': '<{branch}>',
    '-f': '<{branch}> <commit>',
    '--force': '<{branch}> <commit>',
    '-m': '<{current}> <{new}>',
    '-M': '<{current}> <{new}>',
    '--move': '<{current}> <{new}>',
    '-u': 'o/<{branch}> [<{local-branch}>]',
    '--set-upstream-to': 'o/<{branch}> [<{local-branch}>]',
    '--contains': '<commit>',
  },
  tag: {
    '-d': '<tag>',
    '--delete': '<tag>',
    '-a': '<tag>',
    '--annotate': '<tag>',
    '-m': '"{message}"',
    '--message': '"{message}"',
  },
  revert: {
    '-m': '1 <commit>',
    '--mainline': '1 <commit>',
  },
  rebase: {
    '--onto': '<{new-base}> <{from}> [<{branch}>]',
  },
  restore: {
    '--staged': '<{file} | .>',
    '-S': '<{file} | .>',
  },
  push: {
    '-d': 'origin <{branch}>',
    '--delete': 'origin <{branch}>',
    '-u': 'origin <{branch}>',
    '--set-upstream': 'origin <{branch}>',
  },
};

const WORD_KEY_PREFIX = 'syntax-word-';

// Fills in the placeholder words of a hint in the active language.
function localizeHint(hint) {
  return (hint || '').replace(/\{([a-z-]+)\}/g, function(_, word) {
    return intl.str(WORD_KEY_PREFIX + word);
  });
}

const CREATE_BRANCH_FLAGS = new Set([
  '-c',
  '--create',
  '-C',
  '--force-create',
  '-b',
  '-B',
]);

// Flags whose value follows immediately, so clicking their pill appends a space.
const FLAGS_TAKING_VALUE = new Set([
  '-m',
  '--message',
  '-c',
  '--create',
  '-C',
  '--force-create',
  '-b',
  '-B',
  '-d',
  '-D',
  '--delete',
  '-u',
  '--set-upstream-to',
  '--onto',
  '--contains',
  '--staged',
  '-S',
]);

const COMMANDS_REQUIRING_ARG = new Set([
  'merge',
  'mergeMR',
  'rebase',
  'reset',
  'restore',
  'switch',
  'checkout',
]);

function flagTakesValue(cmd, flag) {
  if (cmd === 'switch' && (flag === '-d' || flag === '--detach' || flag === '-t' || flag === '--track')) {
    return true;
  }
  if (cmd === 'branch' && (flag === '-m' || flag === '-M' || flag === '--move' || flag === '-f' || flag === '--force')) {
    return true;
  }
  if (cmd === 'push' && (flag === '-d' || flag === '--delete')) return true;
  if (cmd === 'tag' && (flag === '-d' || flag === '--delete')) return true;
  return FLAGS_TAKING_VALUE.has(flag);
}

function getFlagAliases(cmd, flag, optionSpecs) {
  const gitSpecs = optionSpecs && optionSpecs.git && optionSpecs.git[cmd];
  if (Array.isArray(gitSpecs)) {
    const found = gitSpecs.find(spec => Array.isArray(spec.names) && spec.names.includes(flag));
    if (found) {
      return found.names.filter(n => !isFlagExcluded(cmd, n));
    }
  }
  return [flag];
}

function getDisplayFlags(cmd, optionMap, optionSpecs) {
  const gitSpecs = optionSpecs && optionSpecs.git && optionSpecs.git[cmd];
  if (Array.isArray(gitSpecs) && gitSpecs.length) {
    return gitSpecs
      .map(spec => {
        const names = (spec.names || []).filter(n => !isFlagExcluded(cmd, n));
        if (!names.length) return null;
        // Prefer the longest (most readable) alias, e.g. `--amend` or `--message`.
        return names.reduce((best, curr) => (curr.length > best.length ? curr : best), names[0]);
      })
      .filter(Boolean)
      .sort((a, b) => {
        const aLong = a.startsWith('--') ? 0 : 1;
        const bLong = b.startsWith('--') ? 0 : 1;
        if (aLong !== bLong) return aLong - bLong;
        return a.localeCompare(b);
      });
  }
  return getFlagCandidates(cmd, optionMap);
}

function getCommandForSyntaxBar(lastCommand, optionMap, optionSpecs) {
  if (!lastCommand || !lastCommand.trim()) return null;
  const trimmed = lastCommand.trim();
  const match = /^git +([a-zA-Z0-9-]+)(?:\s|$)/.exec(trimmed);
  if (!match) return null;

  const cmd = match[1];
  const gitOptions = optionMap && optionMap.git ? optionMap.git : {};
  const isKnown = Object.prototype.hasOwnProperty.call(gitOptions, cmd) ||
    Object.prototype.hasOwnProperty.call(SYNTAX_HINTS, cmd);
  if (!isKnown) return null;

  const parsed = parseGitSubcommand(lastCommand, optionMap);
  const tokens = parsed ? parsed.tokens : [];
  const rawUsedFlags = tokens.filter(t => t.startsWith('-'));
  const allFlags = getFlagCandidates(cmd, optionMap);
  const displayFlags = getDisplayFlags(cmd, optionMap, optionSpecs);
  const usedFlags = unique(rawUsedFlags.slice());
  if (optionSpecs && optionSpecs.git && Array.isArray(optionSpecs.git[cmd])) {
    for (const displayFlag of displayFlags) {
      const aliases = getFlagAliases(cmd, displayFlag, optionSpecs);
      if (aliases.some(alias => rawUsedFlags.includes(alias)) && !usedFlags.includes(displayFlag)) {
        usedFlags.push(displayFlag);
      }
    }
  }

  return {
    cmd,
    fullName: 'git ' + cmd,
    syntax: localizeHint(SYNTAX_HINTS[cmd]),
    flags: allFlags,
    displayFlags,
    usedFlags,
    prevToken: parsed ? parsed.prevToken : '',
    activeFlagHint: parsed && FLAG_VALUE_HINTS[cmd] && FLAG_VALUE_HINTS[cmd][parsed.prevToken]
      ? localizeHint(FLAG_VALUE_HINTS[cmd][parsed.prevToken])
      : '',
  };
}

function appendFlagToCommand(value, cmd, flag, optionSpecs) {
  const parts = (value || '').split(';');
  const lastRaw = parts[parts.length - 1];
  const prefix = parts.length > 1 ? parts.slice(0, -1).join(';') + ';' : '';
  const leadingSpace = /^\s/.exec(lastRaw);
  const lead = leadingSpace ? leadingSpace[0] : '';
  const last = lastRaw.replace(/^\s+/, '').replace(/\s\s+/g, ' ');
  const tokens = last.trim() ? last.trim().split(/\s+/) : [];
  const aliases = getFlagAliases(cmd, flag, optionSpecs);
  if (aliases.some(alias => tokens.includes(alias))) {
    return value;
  }
  const hasPositionalArg = tokens.slice(2).some(t => !t.startsWith('-'));
  const needsSpace = flagTakesValue(cmd, flag) ||
    (COMMANDS_REQUIRING_ARG.has(cmd) && !hasPositionalArg);
  const suffix = needsSpace ? ' ' : '';
  const separator = /\s$/.test(last) ? '' : ' ';
  return prefix + lead + last + separator + flag + suffix;
}

function unique(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (item && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function isCommandDisabled(command, disabledMap) {
  if (!disabledMap) return false;
  return Boolean(disabledMap[command]);
}

function parseGitSubcommand(lastCommand, optionMap) {
  const match = /^git +([a-zA-Z0-9-]+)(\s+)([\s\S]*)$/.exec(lastCommand);
  if (!match) return null;

  const cmd = match[1];
  const rest = match[3];
  const gitOptions = optionMap && optionMap.git ? optionMap.git : {};
  const isKnown = Object.prototype.hasOwnProperty.call(gitOptions, cmd) ||
    Object.prototype.hasOwnProperty.call(SYNTAX_HINTS, cmd);
  if (!isKnown) return null;

  const trailingSpace = rest.length === 0 || /\s$/.test(rest);
  const tokens = rest.trim() ? rest.trim().split(/\s+/) : [];
  const currentToken = trailingSpace ? '' : (tokens[tokens.length - 1] || '');
  const prevToken = trailingSpace
    ? (tokens[tokens.length - 1] || '')
    : (tokens[tokens.length - 2] || '');
  const replacePrefix = lastCommand.slice(0, lastCommand.length - currentToken.length);
  const nonFlagArgs = (trailingSpace ? tokens : tokens.slice(0, -1))
    .filter(t => !t.startsWith('-'));

  return {
    cmd,
    tokens,
    currentToken,
    prevToken,
    trailingSpace,
    replacePrefix,
    nonFlagArgs,
  };
}

function getFlagCandidates(cmd, optionMap) {
  const gitOptions = optionMap && optionMap.git && optionMap.git[cmd];
  if (!gitOptions) return [];

  const flags = Object.keys(gitOptions).filter(flag => !isFlagExcluded(cmd, flag));
  // Prefer long flags first (more self-explanatory in shadow hints), then short flags.
  return flags.sort((a, b) => {
    const aLong = a.startsWith('--') ? 0 : 1;
    const bLong = b.startsWith('--') ? 0 : 1;
    if (aLong !== bLong) return aLong - bLong;
    return a.localeCompare(b);
  });
}

function getArgCandidates(parsed, context) {
  const ctx = context || {};
  const branches = ctx.branches || [];
  const localBranches = branches.filter(b => !b.startsWith('o/'));
  const remoteBranches = branches.filter(b => b.startsWith('o/'));
  const tags = ctx.tags || [];
  const commits = ctx.commits || [];
  const unstaged = ctx.unstaged || [];
  const staged = ctx.staged || [];
  const hasStagedFlag = parsed.tokens.some(t => t === '--staged' || t === '-S');

  switch (parsed.cmd) {
    case 'add':
      return unique(unstaged);

    case 'restore':
      return unique(hasStagedFlag ? staged : unstaged);

    case 'switch':
    case 'checkout':
      if (CREATE_BRANCH_FLAGS.has(parsed.prevToken)) {
        return [];
      }
      if (parsed.prevToken === '-d' || parsed.prevToken === '--detach') {
        return unique(commits.concat(tags, localBranches));
      }
      return unique(localBranches.concat(remoteBranches, tags));

    case 'branch':
      if (parsed.prevToken === '--contains') {
        return unique(commits.concat(tags, localBranches));
      }
      if (parsed.prevToken === '-u' || parsed.prevToken === '--set-upstream-to') {
        return unique(remoteBranches);
      }
      if (['-d', '-D', '--delete', '-m', '-M', '--move', '-f', '--force'].includes(parsed.prevToken)) {
        return unique(localBranches);
      }
      if (parsed.nonFlagArgs.length === 0) {
        return [];
      }
      return unique(localBranches.concat(commits, tags));

    case 'merge':
    case 'rebase':
    case 'mergeMR':
      return unique(localBranches.concat(remoteBranches, tags, commits));

    case 'cherry-pick':
    case 'revert':
    case 'reset':
    case 'show':
    case 'describe':
    case 'log':
    case 'rev-list':
      return unique(commits.concat(tags, localBranches, remoteBranches));

    case 'tag':
      if (parsed.prevToken === '-d' || parsed.prevToken === '--delete') {
        return unique(tags);
      }
      if (parsed.nonFlagArgs.length >= 1) {
        return unique(commits.concat(tags, localBranches));
      }
      return [];

    case 'push':
    case 'pull':
    case 'fetch':
      if (parsed.nonFlagArgs.length === 0) {
        return unique(['origin'].concat(localBranches));
      }
      return unique(localBranches.concat(remoteBranches));

    case 'fakeTeamwork':
      if (parsed.nonFlagArgs.length === 0) {
        return unique(localBranches);
      }
      return [];

    default:
      return [];
  }
}

function getSyntaxHint(parsed) {
  const flagHints = FLAG_VALUE_HINTS[parsed.cmd];
  if (flagHints && parsed.prevToken && flagHints[parsed.prevToken]) {
    return localizeHint(flagHints[parsed.prevToken]);
  }
  if (parsed.nonFlagArgs.length === 0 && SYNTAX_HINTS[parsed.cmd]) {
    return localizeHint(SYNTAX_HINTS[parsed.cmd]);
  }
  return '';
}

function getCompletionData(lastCommand, deps) {
  const { allCommandsSorted, optionMap, disabledMap, context, level } = deps;
  if (!lastCommand || !lastCommand.length) {
    return { kind: 'none', matches: [], replacePrefix: '', shadowRemainder: '' };
  }

  const parsed = parseGitSubcommand(lastCommand, optionMap);
  if (parsed && !isCommandDisabled('git ' + parsed.cmd, disabledMap) &&
      !isCommandHiddenByLevel('git ' + parsed.cmd, level)) {
    const { currentToken, trailingSpace, replacePrefix } = parsed;

    // Relative refs (main~, HEAD^2) should not be fought by autocomplete.
    if (/[~^]/.test(currentToken)) {
      return { kind: 'none', matches: [], replacePrefix, shadowRemainder: '' };
    }

    // Typing a flag (`-` or `--`): suggest matching flags from optionMap.
    if (currentToken.startsWith('-')) {
      const flagMatches = getFlagCandidates(parsed.cmd, optionMap)
        .filter(flag => flag.startsWith(currentToken));
      return {
        kind: 'arg',
        matches: flagMatches,
        replacePrefix,
        shadowRemainder: flagMatches.length
          ? flagMatches[0].slice(currentToken.length)
          : '',
      };
    }

    const argCandidates = getArgCandidates(parsed, context);
    const argMatches = currentToken.length
      ? argCandidates.filter(item => item.startsWith(currentToken))
      : argCandidates;

    // Right after a space, show the syntax hint in #shadow (no spoilers),
    // while keeping real refs/files ready when the user presses Tab.
    if (trailingSpace && !currentToken) {
      return {
        kind: 'arg',
        matches: argMatches,
        replacePrefix,
        shadowRemainder: getSyntaxHint(parsed),
      };
    }

    return {
      kind: 'arg',
      matches: argMatches,
      replacePrefix,
      shadowRemainder: argMatches.length
        ? argMatches[0].slice(currentToken.length)
        : '',
    };
  }

  const matches = allCommandsSorted
    .filter(c => !isCommandDisabled(c, disabledMap))
    .filter(c => !isCommandHiddenByLevel(c, level))
    .filter(c => c.startsWith(lastCommand));

  return {
    kind: 'command',
    matches,
    replacePrefix: '',
    shadowRemainder: matches.length ? matches[0].slice(lastCommand.length) : '',
  };
}

module.exports = {
  BRANCH_COMMANDS,
  SYNTAX_HINTS,
  FLAG_VALUE_HINTS,
  getCompletionData,
  parseGitSubcommand,
  getFlagCandidates,
  isCommandDisabled,
  isCommandHiddenByLevel,
  getCommandForSyntaxBar,
  appendFlagToCommand,
  flagTakesValue,
};
