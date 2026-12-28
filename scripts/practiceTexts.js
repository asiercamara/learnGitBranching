/**
 * Catalog of the texts a learner can see in an embedded practice. Whoever
 * embeds LGB can replace any of them from the practice JSON (`textos`), so
 * these keys are a public contract: do not rename them without notice.
 *
 * Written to build/textos.json by postbuild.js. To print it:
 *   node scripts/practiceTexts.js
 */
const { strings } = require('../src/js/intl/strings');
const { getPlaceholders } = require('../src/js/intl/placeholders');

const INCLUDED = new RegExp('^(' + [
  'embed-', 'mesa-', 'file-editor-', 'syntax-', 'irebase-', 'interactive-rebase-title$',
  'command-(history-label|input-label|unavailable-practice|unterminated-quote|disabled|description-)',
  'git-', 'bad-', 'branch-name-short$', 'option-', 'error-command-currently-not-supported$',
  'undo-stack-empty$', 'sandbox-no-documentation$', '(close-window|confirm-button|cancel-button)$',
].join('|') + ')');
const EXCLUDED = /^git-demo/;

function getPracticeTexts() {
  const catalog = {};
  Object.keys(strings).filter(key => INCLUDED.test(key) && !EXCLUDED.test(key)).forEach(key => {
    const entry = strings[key];
    catalog[key] = {
      nota: entry.__desc__,
      es: entry.es_ES,
      en: entry.en_US,
      huecos: getPlaceholders(entry.en_US),
    };
  });
  return catalog;
}

module.exports = { getPracticeTexts };

if (require.main === module) {
  console.log(JSON.stringify(getPracticeTexts(), null, 2));
}
