var LocaleActions = require('../src/js/actions/LocaleActions');
var intl = require('../src/js/intl');
var VisBranch = require('../src/js/visuals/visBranch').VisBranch;
var getMesaLabels = require('../src/js/visuals/visStagingArea').getMesaLabels;

function makeFakeBranch(ov, commitPos, textPos) {
  var attrs = {
    arrowOffsetFromCircleX: 10,
    arrowLength: 14,
    arrowHeight: 14,
    arrowInnerSkew: 0,
    arrowEdgeHeight: 6,
  };
  var fake = Object.create(VisBranch.prototype);
  fake.getLayoutOverride = function() { return ov; };
  fake.getCommitPosition = function() { return commitPos || { x: 200, y: 150 }; };
  fake.getTextPosition = function() { return textPos || { x: 270, y: 150 }; };
  fake.get = function(k) { return attrs[k]; };
  return fake;
}

describe('Cuarta ronda', function() {
  beforeAll(function() {
    LocaleActions.changeLocale('es_ES');
    return intl.loadLocale('es_ES');
  });

  afterAll(function() {
    LocaleActions.changeLocale('en_US');
  });

  it('1: las flechas con layout override no llevan rotación de 35° y usan cola corta', function() {
    var bSide = makeFakeBranch({ arrowMode: 'side', side: 'right', rectX: 230, rectY: 135, w: 80, h: 30 });
    expect(bSide.getArrowTransform()).toBe('');
    var path = bSide.getArrowPath();
    // tip at x=210, edge at x=224, short tail=12 -> start x=236 (not 273 with tail=49)
    expect(path).toContain('M236,');
    expect(path).not.toContain('M273,');

    var bNoOv = makeFakeBranch(null);
    expect(bNoOv.getArrowTransform()).toBe('t-2,-20R-35');
    expect(bNoOv.getArrowPath()).toContain('M273,');
  });

  it('2: arrowMode none dibuja un puntero real hacia el círculo del commit', function() {
    var bNone = makeFakeBranch(
      { arrowMode: 'none', side: 'left', rectX: 40, rectY: 80, w: 90, h: 30 },
      { x: 140, y: 150 },
      { x: 85, y: 95 }
    );
    expect(bNone.getArrowTransform()).toBe('');
    var path = bNone.getArrowPath();
    var lCount = (path.match(/L/g) || []).length;
    expect(lCount).toBe(2);
    expect(path).toMatch(/^M\d+,\d+ L\d+,\d+ L\d+,\d+ z$/);
  });

  it('3: en modo incrustado la mesa usa "sin cambios" y "nada todavía"', function() {
    var origWindow = global.window;
    global.window = { location: { search: '?incrustado=1' } };
    try {
      var labels = getMesaLabels();
      expect(labels.working).toBe('Tu mesa');
      expect(labels.staging).toBe('En la próxima foto');
      expect(labels.empty).toBe('sin cambios');
      expect(labels.emptyStaging).toBe('nada todavía');
    } finally {
      global.window = origWindow;
    }

    var normalLabels = getMesaLabels();
    expect(normalLabels.empty).toBe('clean');
    expect(normalLabels.emptyStaging).toBe('clean');
  });
});
