var LocaleStore = require('../stores/LocaleStore');
var AppConstants = require('../constants/AppConstants');

var _ = require('underscore');
var enStrings = require('./generated/en_US').strings;
var generatedLoaders = require('./generated/loaders').loaders;
var fetchLocale = require('./localeLoader').fetchLocale;
var getPlaceholders = require('./placeholders').getPlaceholders;

var getDefaultLocale = LocaleStore.getDefaultLocale;

// Locale string tables currently in memory; en_US is always present as the
// synchronous fallback, everything else streams in via loadLocale().
var stringsByLocale = { en_US: enStrings };
var pendingLocaleLoads = {};

var fallbackMap = {
  'zh_TW': 'zh_CN',
  'es_MX': 'es_ES',
  'es_AR': 'es_ES'
};

function hasKey(key) {
  return Object.prototype.hasOwnProperty.call(enStrings, key);
}

function stringFor(key, locale) {
  var data = stringsByLocale[locale];
  return data ? data[key] : undefined;
}

/**
 * Dynamically import a locale's string table (resolves immediately if it is
 * already loaded or has no loader).
 * @param {string} locale
 * @returns {Promise<Object|null>}
 */
function loadSingleLocale(locale) {
  if (!locale || stringsByLocale[locale] || !generatedLoaders[locale]) {
    return Promise.resolve(stringsByLocale[locale] || null);
  }
  if (!pendingLocaleLoads[locale]) {
    pendingLocaleLoads[locale] = fetchLocale(generatedLoaders[locale]).then(function(data) {
      delete pendingLocaleLoads[locale];
      if (data) {
        stringsByLocale[locale] = data;
        // re-render so the localized copy replaces the en_US fallback
        LocaleStore.emit(AppConstants.CHANGE_EVENT);
      }
      return data;
    });
  }
  return pendingLocaleLoads[locale];
}

var loadLocale = exports.loadLocale = function(locale) {
  var fallbackLocale = fallbackMap[locale];
  if (!fallbackLocale) {
    return loadSingleLocale(locale);
  }

  // Regional fallbacks are useful only if their tables are in memory when
  // str() performs its synchronous lookup. Load the one intentional fallback
  // alongside the active locale rather than pulling every related locale.
  return Promise.all([
    loadSingleLocale(locale),
    loadSingleLocale(fallbackLocale)
  ]).then(function(results) {
    return results[0];
  });
};


// lets change underscores template settings so it interpolates
// things like "{branchName} does not exist".
var templateSettings = Object.assign({}, _.templateSettings);
templateSettings.interpolate = /\{(.+?)\}/g;
var template = exports.template = function(str, params) {
  return _.template(str, templateSettings)(params);
};

// Texts sent by the page that embeds us; they win over every locale.
var customTexts = {};

/**
 * Replace some of our strings with those of the embedding page (`textos` in
 * the practice JSON). An entry we could not use safely is skipped, so its
 * usual string shows instead.
 * @param {Object} [texts] key -> text
 */
exports.setCustomTexts = function(texts) {
  customTexts = {};
  if (texts && typeof texts === 'object') {
    Object.keys(texts).forEach(function(key) {
      var text = texts[key];
      var problem = !hasKey(key) ? 'unknown key'
        : (typeof text !== 'string' || !text.trim()) ? 'not a text'
        : text.indexOf('<%') !== -1 ? 'template code is not allowed'
        : String(getPlaceholders(text)) !== String(getPlaceholders(enStrings[key]))
          ? 'expected placeholders: ' + (getPlaceholders(enStrings[key]).join(', ') || 'none')
        : null;
      if (problem) {
        console.warn('Ignoring custom text "' + key + '": ' + problem);
        return;
      }
      customTexts[key] = text;
    });
  }
  // repaint what is already on screen
  LocaleStore.emit(AppConstants.CHANGE_EVENT);
};

// the raw string str() would use for this key, before filling in params
var activeValue = function(key) {
  if (Object.prototype.hasOwnProperty.call(customTexts, key)) {
    return customTexts[key];
  }
  var locale = LocaleStore.getLocale();
  return stringFor(key, locale) ||
    stringFor(key, fallbackMap[locale]) ||
    stringFor(key, getDefaultLocale());
};

/**
 * Whether `text` is what str(key, ...) produces in the active locale, with
 * any params. Lets code recognize a message without depending on its language.
 */
exports.isMessage = function(key, text) {
  var value = hasKey(key) && activeValue(key);
  if (!value) {
    return false;
  }
  var pattern = value.split(templateSettings.interpolate).map(function(piece, i) {
    // split() leaves the captured param names in the odd positions
    return i % 2 ? '[\\s\\S]*' : piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('');
  return new RegExp('^' + pattern + '$').test(text);
};

var str = exports.str = function(key, params) {
  params = params || {};
  // this function takes a key like "error-branch-delete"
  // and parameters like {branchName: 'bugFix', num: 3}.
  //
  // it sticks those into a translation string like:
  //   'en': 'You can not delete the branch {branchName} because' +
  //         'you are currently on that branch! This is error number + {num}'
  //
  // to produce:
  //
  // 'You can not delete the branch bugFix because you are currently on that branch!
  //  This is error number 3'

  var locale = LocaleStore.getLocale();
  if (!hasKey(key)) {
    console.warn('NO INTL support for key ' + key);
    return 'NO INTL support for key ' + key + '. this is probably a dev error';
  }

  // make sure the requested locale eventually makes it into memory
  loadLocale(locale);

  var value = activeValue(key);

  if (!value) {
    if (key !== 'error-untranslated') {
      return str('error-untranslated');
    }
    return 'No translation for the key "' + key + '"';
  }

  return template(
    value,
    params
  );
};

var resolveLevelField = function(obj, key, overrideLocale) {
  if (!obj || obj[key] === undefined || obj[key] === null) {
    return { value: null, fallback: false };
  }
  var field = obj[key];
  if (typeof field === 'string') {
    return { value: field, fallback: false };
  }
  if (typeof field !== 'object') {
    return { value: null, fallback: false };
  }

  var locale = overrideLocale || LocaleStore.getLocale();
  if (field[locale] !== undefined && field[locale] !== null) {
    return { value: field[locale], fallback: false };
  }
  var mappedLocale = fallbackMap[locale];
  if (mappedLocale && field[mappedLocale] !== undefined && field[mappedLocale] !== null) {
    return { value: field[mappedLocale], fallback: false };
  }

  var defaultLocale = getDefaultLocale();
  if (field[defaultLocale] !== undefined && field[defaultLocale] !== null) {
    return { value: field[defaultLocale], fallback: true };
  }
  if (field.es_ES !== undefined && field.es_ES !== null) {
    return { value: field.es_ES, fallback: true };
  }
  var keys = Object.keys(field);
  if (keys.length && field[keys[0]] !== undefined && field[keys[0]] !== null) {
    return { value: field[keys[0]], fallback: true };
  }
  return { value: null, fallback: false };
};

var getIntlKey = exports.getIntlKey = function(obj, key, overrideLocale) {
  if (!obj || !obj[key]) {
    throw new Error('that key ' + key + ' doesn\'t exist in this blob ' + obj);
  }
  var locale = overrideLocale || LocaleStore.getLocale();
  var mappedLocale = fallbackMap[locale];
  var hasActiveOrMapped = obj[key][locale] !== undefined ||
    (mappedLocale && obj[key][mappedLocale] !== undefined);
  if (!obj[key][getDefaultLocale()] && !hasActiveOrMapped) {
    console.warn(
      'WARNING!! This blob does not have intl support:',
      obj,
      'for this key',
      key
    );
  }

  if (obj[key][locale] !== undefined) {
    return obj[key][locale];
  }
  if (mappedLocale && obj[key][mappedLocale] !== undefined) {
    return obj[key][mappedLocale];
  }
  return undefined;
};

exports.getDialog = function(obj) {
  return getIntlKey(obj, 'dialog') || obj.dialog[getDefaultLocale()];
};

exports.getHint = function(level) {
  if (!level || !level.hint) {
    return '';
  }
  var resolved = resolveLevelField(level, 'hint');
  if (!resolved.value) {
    return '';
  }
  if (resolved.fallback) {
    return resolved.value + ' -- ' + str('error-untranslated');
  }
  return resolved.value;
};

exports.getName = function(level) {
  if (!level || !level.name) {
    return (level && level.id) || '';
  }
  var resolved = resolveLevelField(level, 'name');
  if (!resolved.value) {
    return (level && level.id) || '';
  }
  if (resolved.fallback) {
    return resolved.value + ' -- ' + str('error-untranslated');
  }
  return resolved.value;
};

exports.getStartDialog = function(level) {
  if (!level || !level.startDialog) {
    return null;
  }
  if (Array.isArray(level.startDialog.childViews)) {
    return level.startDialog;
  }
  var resolved = resolveLevelField(level, 'startDialog');
  if (resolved.value && !resolved.fallback) {
    return resolved.value;
  }

  // this level translation isn't supported yet, so lets add
  // an alert to the front and give the available version.
  var errorAlert = {
    type: 'ModalAlert',
    options: {
      markdown: str('error-untranslated')
    }
  };
  var fallbackDialog = resolved.value ||
    level.startDialog[getDefaultLocale()] ||
    level.startDialog;
  var startCopy = Object.assign({}, fallbackDialog);
  if (Array.isArray(fallbackDialog.childViews)) {
    startCopy.childViews = [errorAlert].concat(fallbackDialog.childViews);
  } else {
    startCopy.childViews = [errorAlert];
  }

  return startCopy;
};
