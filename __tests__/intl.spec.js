var LocaleActions = require('../src/js/actions/LocaleActions');
var intl = require('../src/js/intl');
var fetchLocale = require('../src/js/intl/localeLoader').fetchLocale;

describe('intl locale loading', function() {
  afterEach(function() {
    LocaleActions.changeLocale('en_US');
  });

  it('falls back to English for an unsupported locale', function() {
    LocaleActions.changeLocale('xx_YY');
    expect(intl.str('learn-git-branching')).toEqual('Learn Git Branching');
  });

  it('warns and returns an error string for an unknown key', function() {
    spyOn(console, 'warn');
    expect(intl.str('definitely-not-a-key')).toContain('NO INTL support');
  });

  it('has a distinct string for a failed level load', function() {
    var msg = intl.str('level-load-failed', { id: 'intro1' });
    expect(msg).toContain('intro1');
    expect(msg).not.toContain('NO INTL');
  });

  it('resolves null for a locale with no loader', function(done) {
    intl.loadLocale('xx_YY').then(function(data) {
      expect(data).toBe(null);
      done();
    }).catch(function(err) {
      fail(err);
      done();
    });
  });

  it('loads a locale on demand and translates with it', function(done) {
    LocaleActions.changeLocale('fr_FR');
    intl.loadLocale('fr_FR').then(function() {
      expect(intl.str('learn-git-branching')).toEqual('Apprenez Git Branching');
      done();
    }).catch(function(err) {
      fail(err);
      done();
    });
  });

  it('loads the intentional regional fallback alongside the active locale', function(done) {
    LocaleActions.changeLocale('zh_TW');
    intl.loadLocale('zh_TW').then(function() {
      // zh_TW does not define this key, but zh_CN does.
      expect(intl.str('helper-bar-back')).toEqual('返回');
      done();
    }).catch(function(err) {
      fail(err);
      done();
    });
  });

  it('uses the Spanish fallback only where it adds a translation', function(done) {
    LocaleActions.changeLocale('es_MX');
    intl.loadLocale('es_MX').then(function() {
      // es_MX does not define this key, but es_ES does.
      expect(intl.str('main-levels-tab')).toEqual('Principal');
      done();
    }).catch(function(err) {
      fail(err);
      done();
    });
  });

  it('handles es_ES-only custom practice JSON across locales and missing optional fields', function() {
    var strings = require('../src/js/intl/strings').strings;
    var missingEs = Object.keys(strings).filter(function(key) {
      return !strings[key].es_ES;
    });
    expect(missingEs).toEqual([]);

    var customLevel = {
      id: 'cherry-pick',
      name: { es_ES: 'Rescatar un commit' },
      hint: { es_ES: 'Usa cherry-pick' },
      startDialog: {
        es_ES: {
          childViews: [{ type: 'ModalAlert', options: { markdowns: ['Hola'] } }]
        }
      }
    };

    LocaleActions.changeLocale('es_ES');
    expect(intl.getName(customLevel)).toBe('Rescatar un commit');
    expect(intl.getHint(customLevel)).toBe('Usa cherry-pick');
    expect(intl.getStartDialog(customLevel).childViews.length).toBe(1);

    LocaleActions.changeLocale('es_AR');
    expect(intl.getName(customLevel)).toBe('Rescatar un commit');
    expect(intl.getHint(customLevel)).toBe('Usa cherry-pick');
    expect(intl.getStartDialog(customLevel).childViews.length).toBe(1);

    LocaleActions.changeLocale('fr_FR');
    var fallbackDialog = intl.getStartDialog(customLevel);
    expect(fallbackDialog.childViews.length).toBe(2);
    expect(customLevel.startDialog.es_ES.childViews.length).toBe(1);

    var minimalLevel = { id: 'sin-metadatos' };
    expect(intl.getName(minimalLevel)).toBe('sin-metadatos');
    expect(intl.getHint(minimalLevel)).toBe('');
    expect(intl.getStartDialog(minimalLevel)).toBe(null);
  });
});

describe('locale loader', function() {
  it('unwraps mod.strings and mod.default.strings', function(done) {
    fetchLocale(function() {
      return Promise.resolve({ strings: { a: '1' } });
    }).then(function(data) {
      expect(data).toEqual({ a: '1' });
      return fetchLocale(function() {
        return Promise.resolve({ default: { strings: { b: '2' } } });
      });
    }).then(function(data) {
      expect(data).toEqual({ b: '2' });
      done();
    }).catch(function(err) {
      fail(err);
      done();
    });
  });

  it('resolves null when the import rejects', function(done) {
    spyOn(console, 'warn');
    fetchLocale(function() {
      return Promise.reject(new Error('boom'));
    }).then(function(data) {
      expect(data).toBe(null);
      done();
    }).catch(function(err) {
      fail(err);
      done();
    });
  });

  it('resolves null when the loader throws synchronously', function(done) {
    spyOn(console, 'warn');
    fetchLocale(function() {
      throw new Error('sync');
    }).then(function(data) {
      expect(data).toBe(null);
      done();
    }).catch(function(err) {
      fail(err);
      done();
    });
  });

  it('resolves null when the module has no string table', function(done) {
    Promise.all([
      fetchLocale(function() { return Promise.resolve(null); }),
      fetchLocale(function() { return Promise.resolve({}); }),
      fetchLocale(function() { return Promise.resolve({ default: {} }); })
    ]).then(function(results) {
      expect(results).toEqual([null, null, null]);
      done();
    }).catch(function(err) {
      fail(err);
      done();
    });
  });
});
