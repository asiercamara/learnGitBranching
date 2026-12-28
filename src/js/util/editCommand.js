// `edit <file>` opens the file editor in practices with file contents. It is
// ours, not git's, so it has a Spanish name too. Both always work, whatever
// the locale; this only picks the one we write for the user.
//
// Not an intl string on purpose: a translated word would not be a command.
var LocaleStore = require('../stores/LocaleStore');

var EDIT_WORDS = ['edit', 'editar'];

function getEditWord() {
  return /^es(_|$)/.test(LocaleStore.getLocale()) ? 'editar' : 'edit';
}

// the command list without the edit word of the other languages
function withoutOtherEditWords(commands) {
  var word = getEditWord();
  return commands.filter(function(command) {
    return command === word || EDIT_WORDS.indexOf(command) === -1;
  });
}

exports.getEditWord = getEditWord;
exports.withoutOtherEditWords = withoutOtherEditWords;
