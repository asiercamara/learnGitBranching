var GRAPHICS = require('../util/constants').GRAPHICS;

var VisBase = require('../visuals/visBase').VisBase;
var TreeCompare = require('../graph/treeCompare');

// Accessible, high-contrast color palette (WCAG AA compliant)
// Colors chosen for maximum distinguishability and accessibility
const BRANCH_COLOR_PALETTE = [
  // Blue, Orange, Green, Red, Purple, Teal, Brown, Pink, Gray
  '#0074D9', // Blue
  '#FF851B', // Orange
  '#2ECC40', // Green
  '#FF4136', // Red
  '#B10DC9', // Purple
  '#39CCCC', // Teal
  '#8B4513', // Brown
  '#F012BE', // Pink
  // Additional high-contrast, accessible colors
  '#0055A4', // Deep Blue
  '#FFD700', // Gold (Yellow, high contrast on dark)
  '#228B22', // Forest Green
  '#E67E22', // Carrot Orange
  '#800000', // Maroon
  '#00CED1', // Dark Turquoise
  '#C71585', // Medium Violet Red
  '#FF69B4', // Hot Pink
  '#FFDAB9', // Peach Puff
  '#DC143C', // Crimson
  '#20B2AA', // Light Sea Green
  '#8A2BE2', // Blue Violet
  '#556B2F', // Dark Olive Green
  '#FF6347', // Tomato
  '#4682B4', // Steel Blue
  '#B22222', // Firebrick
  '#00FF7F', // Spring Green
  '#483D8B', // Dark Slate Blue
];

// Map common branch names to fixed colors
const BRANCH_NAME_COLOR_MAP = {
  main: '#00FF7F', // Spring Green
  master: '#0074D9',  // Blue (legacy)
  bugFix: '#4682B4',  // Steel blue
  develop: '#2ECC40', // Green
  feature: '#F012BE', // Pink
  release: '#B10DC9', // Purple
  hotfix: '#39CCCC',  // Teal
};

// Used to assign colors to branches not in the map
let branchColorIndex = 0;
const assignedBranchColors = {};

function getBranchColor(branchName) {
  if (BRANCH_NAME_COLOR_MAP[branchName]) {
    return BRANCH_NAME_COLOR_MAP[branchName];
  }
  if (assignedBranchColors[branchName]) {
    return assignedBranchColors[branchName];
  }
  // Cycle through palette for other branches
  const color = BRANCH_COLOR_PALETTE[branchColorIndex % BRANCH_COLOR_PALETTE.length];
  assignedBranchColors[branchName] = color;
  branchColorIndex++;
  return color;
}

// Deprecated: kept for API compatibility, but now takes branchName
var randomHueString = function(branchName) {
  return getBranchColor(branchName || '');
};

class VisBranch extends VisBase {
  constructor(options) {
    var defaults = {
      pos: null,
      text: null,
      rect: null,
      arrow: null,
      isHead: false,
      flip: 1,

      fill: GRAPHICS.rectFill,
      stroke: GRAPHICS.rectStroke,
      'stroke-width': GRAPHICS.rectStrokeWidth,

      offsetX: GRAPHICS.nodeRadius * 4.75,
      offsetY: 0,
      arrowHeight: 14,
      arrowInnerSkew: 0,
      arrowEdgeHeight: 6,
      arrowLength: 14,
      arrowOffsetFromCircleX: 10,

      vPad: 5,
      hPad: 5,

      animationSpeed: GRAPHICS.defaultAnimationTime,
      animationEasing: GRAPHICS.defaultEasing
    };
    super(Object.assign({}, defaults, options));
    this.initialize();
  }

  validateAtInit() {
    if (!this.get('branch')) {
      throw new Error('need a branch!');
    }
  }

  getID() {
    return this.get('branch').get('id');
  }

  initialize() {
    this.validateAtInit();

    // shorthand notation for the main objects
    this.gitVisuals = this.get('gitVisuals');
    this.gitEngine = this.get('gitEngine');
    if (!this.gitEngine) {
      throw new Error('asd wtf');
    }

    this.get('branch').set('visBranch', this);
    var id = this.get('branch').get('id');

    if (id == 'HEAD') {
      // switch to a head ref
      this.set('isHead', true);
      this.set('flip', -1);
      this.refreshOffset();

      this.set('fill', GRAPHICS.headRectFill);
    } else {
      // Use accessible color palette for branches
      this.set('fill', randomHueString(this.get('branch').get('id')));
    }
  }

  getCommitPosition() {
    var commit = this.gitEngine.getCommitFromRef(this.get('branch'));
    var visNode = commit.get('visNode');

    this.set('flip', this.getFlipValue(commit, visNode));
    this.refreshOffset();
    return visNode.getScreenCoords();
  }

  getDashArray() {
    if (!this.get('gitVisuals').getIsGoalVis()) {
      return '';
    }
    return (this.getIsLevelBranchCompared()) ? '' : '--';
  }

  getIsGoalAndNotCompared() {
    if (!this.get('gitVisuals').getIsGoalVis()) {
      return false;
    }

    return !this.getIsLevelBranchCompared();
  }

  /**
   * returns true if we are a branch that is not being
   * compared in the goal (used in a goal visualization context
   */
  getIsLevelBranchCompared() {
    if (this.getIsMain()) {
      return true; // main always compared
    }
    // we are not main, so return true if its not just main being compared
    var levelBlob = this.get('gitVisuals').getLevelBlob();
    return !TreeCompare.onlyMainCompared(levelBlob);
  }

  getIsMain() {
    return this.get('branch').get('id') == 'main';
  }

  getFlipValue(commit, visNode) {
    var threshold = this.get('gitVisuals').getFlipPos();
    var overThreshold = (visNode.get('pos').x > threshold);

    // easy logic first
    if (commit.get('id') === 'C0') {
      return -1;
    }
    if (!this.get('isHead')) {
      return (overThreshold) ? -1 : 1;
    }

    // now for HEAD....
    if (overThreshold) {
      // if by ourselves, then feel free to squeeze in. but
      // if other branches are here, then we need to show separate
      return (this.isBranchStackEmpty()) ? -1 : 1;
    } else {
      return (this.isBranchStackEmpty()) ? 1 : -1;
    }
  }

  refreshOffset() {
    var baseOffsetX = GRAPHICS.nodeRadius * 4.75;
    var offsetY = 33;
    var deltaX = 10;
    if (this.get('flip') === 1) {
      this.set('offsetY', -offsetY);
      this.set('offsetX', baseOffsetX - deltaX);
    } else {
      this.set('offsetY', offsetY);
      this.set('offsetX', baseOffsetX - deltaX);
    }
  }

  getLayoutOverride() {
    var overrides = this.gitVisuals && this.gitVisuals._branchLayoutOverrides;
    if (!overrides) {
      return null;
    }
    return overrides[this.getCommitID()] || null;
  }

  getArrowTransform() {
    var ov = this.getLayoutOverride();
    if (ov) {
      return '';
    }
    var effFlip = (this.getTextPosition().x < this.getCommitPosition().x) ? -1 : 1;
    if (effFlip === 1) {
      return 't-2,-20R-35';
    } else {
      return 't2,20R-35';
    }
  }

  isHiddenByLevel() {
    var levelBlob = this.get('gitVisuals').getLevelBlob() || {};
    if (levelBlob.sinRamas) {
      return true;
    }
    if (levelBlob.sinSeguimiento && this.getIsRemote() && !this.getIsInOrigin()) {
      return true;
    }
    return false;
  }

  getBranchStackIndex() {
    if (this.get('isHead')) {
      // head is never stacked with other branches
      return 0;
    }

    var myArray = this.getBranchStackArray();
    var index = -1;
    myArray.forEach(function(branch, i) {
      if (branch.obj == this.get('branch')) {
        index = i;
      }
    }, this);
    return index;
  }

  getBranchStackLength() {
    if (this.get('isHead')) {
      // head is always by itself
      return 1;
    }

    return this.getBranchStackArray().length;
  }

  isBranchStackEmpty() {
    // useful function for head when computing flip logic
    var arr = this.gitVisuals.branchStackMap[this.getCommitID()];
    return (arr) ?
      arr.length === 0 :
      true;
  }

  getCommitID() {
    var target = this.get('branch').get('target');
    if (target.get('type') === 'branch') {
      // for HEAD
      target = target.get('target');
    }
    return target.get('id');
  }

  getBranchStackArray() {
    var arr = this.gitVisuals.branchStackMap[this.getCommitID()];
    if (arr === undefined) {
      // this only occurs when we are generating graphics inside of
      // a new Branch instantiation, so we need to force the update
      this.gitVisuals.calcBranchStacks();
      return this.gitVisuals.branchStackMap[this.getCommitID()] || [];
    }
    return arr;
  }

  getTextPosition() {
    var ov = this.getLayoutOverride();
    if (ov) {
      var ovIdx = Math.max(0, this.getBranchStackIndex());
      return {
        x: ov.x,
        y: ov.y + ovIdx * (ov.stepY || GRAPHICS.multiBranchY)
      };
    }

    var pos = this.getCommitPosition();
    var f = this.get('flip');
    var baseX = pos.x + f * this.get('offsetX');
    var myPos = Math.max(0, this.getBranchStackIndex());
    var baseY = pos.y + myPos * GRAPHICS.multiBranchY + this.get('offsetY');

    var paper = this.gitVisuals && this.gitVisuals.paper;
    var hasTextNode = Boolean(this.get('text') && this.get('text').node);
    if (hasTextNode) {
      var textSize = this.getTextSize();
      var halfBox = textSize.w * 0.5 + this.get('hPad');
      var halfH = textSize.h * 0.5 + this.get('vPad');
      var minEdge = this.get('arrowOffsetFromCircleX') + this.get('arrowLength') + 10;
      if (f === 1) {
        baseX = Math.max(baseX, pos.x + minEdge + halfBox);
      } else {
        baseX = Math.min(baseX, pos.x - minEdge - halfBox);
      }

      // Clamp label strictly inside its own half-pane (local vs origin).
      var levelBlob = this.gitVisuals.getLevelBlob ? this.gitVisuals.getLevelBlob() : {};
      var isHorizontal = levelBlob.direccion === 'horizontal';
      if (paper && paper.width) {
        var paneMinX = 4;
        var paneMaxX = paper.width - 4;
        if (!isHorizontal) {
          if (this.gitEngine.hasOrigin()) {
            paneMaxX = paper.width * 0.5 - 6;
          } else if (this.gitEngine.isOrigin()) {
            paneMinX = paper.width * 0.5 + 6;
          }
        }
        // If flipped side overflows its pane, try the opposite side of the commit.
        var overflows = (baseX - halfBox < paneMinX) || (baseX + halfBox > paneMaxX);
        if (overflows) {
          var altX = f === 1
            ? (pos.x - minEdge - halfBox)
            : (pos.x + minEdge + halfBox);
          var altFits = (altX - halfBox >= paneMinX) && (altX + halfBox <= paneMaxX);
          if (altFits) {
            baseX = altX;
            baseY = pos.y + myPos * GRAPHICS.multiBranchY + (f === 1 ? 33 : -33);
          }
        }
        if (baseX - halfBox < paneMinX) {
          baseX = paneMinX + halfBox;
        }
        if (baseX + halfBox > paneMaxX) {
          baseX = paneMaxX - halfBox;
        }
      }

      if (paper && paper.height) {
        var minY = halfH + 4;
        var maxY = paper.height - halfH - 4;
        if (isHorizontal) {
          if (this.gitEngine.hasOrigin()) {
            maxY = paper.height * 0.5 - halfH - 6;
          } else if (this.gitEngine.isOrigin()) {
            minY = paper.height * 0.5 + halfH + 26;
          }
        }
        if (baseY < minY) {
          baseY = minY;
        }
        if (baseY > maxY) {
          baseY = maxY;
        }
      }
    }

    return {
      x: baseX,
      y: baseY
    };
  }

  getRectPosition() {
    var ov = this.getLayoutOverride();
    if (ov && (this.get('isHead') || this.getBranchStackIndex() === 0)) {
      return { x: ov.rectX, y: ov.rectY };
    }
    var pos = this.getTextPosition();
    var f = (this.getTextPosition().x < this.getCommitPosition().x) ? -1 : 1;

    // first get text width and height
    var textSize = this.getTextSize();
    return {
      x: pos.x - 0.5 * textSize.w - this.get('hPad'),
      y: pos.y - 0.5 * textSize.h - this.get('vPad')
    };
  }

  getArrowPath() {
    var ov = this.getLayoutOverride();
    var toStringCoords = function(pos) {
      return String(Math.round(pos.x)) + ',' + String(Math.round(pos.y));
    };
    if (ov && ov.arrowMode === 'none') {
      var cpNone = this.getCommitPosition();
      var rNone = GRAPHICS.nodeRadius;
      var nearX = Math.max(ov.rectX, Math.min(cpNone.x, ov.rectX + ov.w));
      var nearY = Math.max(ov.rectY, Math.min(cpNone.y, ov.rectY + ov.h));
      var dx = cpNone.x - nearX;
      var dy = cpNone.y - nearY;
      var dist = Math.hypot(dx, dy) || 1;
      var ux = dx / dist;
      var uy = dy / dist;
      var px = -uy;
      var py = ux;
      var tipLen = Math.max(0, dist - (rNone - 2));
      var tipNone = { x: nearX + ux * tipLen, y: nearY + uy * tipLen };
      var baseL = { x: nearX - ux * 2 + px * 5, y: nearY - uy * 2 + py * 5 };
      var baseR = { x: nearX - ux * 2 - px * 5, y: nearY - uy * 2 - py * 5 };
      return 'M' + toStringCoords(tipNone) +
        ' L' + toStringCoords(baseL) +
        ' L' + toStringCoords(baseR) + ' z';
    }
    if (ov && ov.arrowMode === 'vertical') {
      var cp = this.getCommitPosition();
      var r = GRAPHICS.nodeRadius;
      var dir = (ov.side === 'above') ? -1 : 1;
      var tip = { x: cp.x, y: cp.y + dir * (r - 2) };
      var baseY = cp.y + dir * (r + 12);
      return 'M' + toStringCoords(tip) +
        ' L' + toStringCoords({ x: cp.x - 8, y: baseY }) +
        ' L' + toStringCoords({ x: cp.x + 8, y: baseY }) + ' z';
    }
    // should make these util functions...
    var offset2d = function(pos, x, y) {
      return {
        x: pos.x + x,
        y: pos.y + y
      };
    };
    var f = (this.getTextPosition().x < this.getCommitPosition().x) ? -1 : 1;

    var arrowTip = offset2d(this.getCommitPosition(),
      f * this.get('arrowOffsetFromCircleX'),
      0
    );
    var arrowEdgeUp = offset2d(arrowTip, f * this.get('arrowLength'), -this.get('arrowHeight'));
    var arrowEdgeLow = offset2d(arrowTip, f * this.get('arrowLength'), this.get('arrowHeight'));

    var arrowInnerUp = offset2d(arrowEdgeUp,
      f * this.get('arrowInnerSkew'),
      this.get('arrowEdgeHeight')
    );
    var arrowInnerLow = offset2d(arrowEdgeLow,
      f * this.get('arrowInnerSkew'),
      -this.get('arrowEdgeHeight')
    );

    var tailLength = ov ? 12 : 49;
    var arrowStartUp = offset2d(arrowInnerUp, f * tailLength, 0);
    var arrowStartLow = offset2d(arrowInnerLow, f * tailLength, 0);

    var pathStr = '';
    pathStr += 'M' + toStringCoords(arrowStartUp) + ' ';
    var coords = [
      arrowInnerUp,
      arrowEdgeUp,
      arrowTip,
      arrowEdgeLow,
      arrowInnerLow,
      arrowStartLow
    ];
    coords.forEach(function(pos) {
      pathStr += 'L' + toStringCoords(pos) + ' ';
    }, this);
    pathStr += 'z';
    return pathStr;
  }

  getTextSize() {
    var measureNode = function(node) {
      if (!node) {
        return { w: 0, h: 0 };
      }
      // getBBox() stays in SVG user units even when an outer iframe applies
      // transform: scale(); fall back to getBoundingClientRect() otherwise.
      if (typeof node.getBBox === 'function') {
        try {
          var bbox = node.getBBox();
          if (bbox && bbox.width > 0) {
            return { w: bbox.width, h: bbox.height };
          }
        } catch (e) {
          // ignore unmounted SVG nodes
        }
      }
      var rect = node.getBoundingClientRect();
      return { w: rect.width, h: rect.height };
    };
    var getTextWidth = function(visBranch) {
      var textNode = (visBranch.get('text')) ? visBranch.get('text').node : null;
      return measureNode(textNode).w;
    };

    var firefoxFix = function(obj) {
      if (!obj.w) { obj.w = 75; }
      if (!obj.h) { obj.h = 20; }
      return obj;
    };

    var textNode = this.get('text').node;
    var selfSize = measureNode(textNode);
    if (this.get('isHead')) {
      // HEAD is a special case
      return firefoxFix({
        w: selfSize.w,
        h: selfSize.h
      });
    }

    var maxWidth = 0;
    this.getBranchStackArray().forEach(function(branch) {
      maxWidth = Math.max(maxWidth, getTextWidth(
        branch.obj.get('visBranch')
      ));
    });

    return firefoxFix({
      w: maxWidth,
      h: selfSize.h,
    });
  }

  getSingleRectSize() {
    var textSize = this.getTextSize();
    var vPad = this.get('vPad');
    var hPad = this.get('hPad');
    return {
      w: textSize.w + vPad * 2,
      h: textSize.h + hPad * 2
    };
  }

  getRectSize() {
    var textSize = this.getTextSize();
    // enforce padding
    var vPad = this.get('vPad');
    var hPad = this.get('hPad');

    // number of other branch names we are housing
    var totalNum = this.getBranchStackLength();
    return {
      w: textSize.w + vPad * 2,
      h: textSize.h * totalNum * 1.1 + hPad * 2
    };
  }

  getIsRemote() {
    return this.get('branch').getIsRemote();
  }

  getName() {
    var name = this.get('branch').getName();
    var selected = this.get('branch') === this.gitEngine.HEAD.get('target');
    var isRemote = this.getIsRemote();
    var isHg = this.gitEngine.getIsHg();

    if (name === 'HEAD' && isHg) {
      name = '.';
    }

    if (isRemote && typeof document !== 'undefined' &&
        document.body && document.body.classList &&
        document.body.classList.contains('incrustado') &&
        name.indexOf('o/') === 0) {
      name = 'origin/' + name.slice(2);
    }

    var after = (selected && !this.getIsInOrigin() && !isRemote) ? '*' : '';
    return name + after;
  }

  nonTextToFront() {
    this.get('arrow').toFront();
    this.get('rect').toFront();
  }

  textToFront() {
    this.get('text').toFront();
  }

  textToFrontIfInStack() {
    if (this.getBranchStackIndex() !== 0) {
      this.get('text').toFront();
    }
  }

  getFill() {
    // in the easy case, just return your own fill if you are:
    // - the HEAD ref
    // - by yourself (length of 1)
    // - part of a multi branch, but your thing is hidden
    if (this.get('isHead') ||
        this.getBranchStackLength() == 1 ||
        this.getBranchStackIndex() !== 0) {
      return this.get('fill');
    }

    // woof. now it's hard, we need to blend hues...
    return this.gitVisuals.blendHuesFromBranchStack(this.getBranchStackArray());
  }

  remove() {
    this.removeKeys(['text', 'arrow', 'rect']);
    // also need to remove from this.gitVisuals
    this.gitVisuals.removeVisBranch(this);
  }

  handleModeChange() {

  }

  genGraphics(paper) {
    var textPos = this.getTextPosition();
    var name = this.getName();

    // when from a reload, we don't need to generate the text
    var text = paper.text(textPos.x, textPos.y, String(name));
    text.attr({
      'font-size': 14,
      'font-family': 'Menlo, Monaco, Consolas, \'Droid Sans Mono\', monospace',
      opacity: this.getTextOpacity()
    });
    this.set('text', text);
    var attr = this.getAttributes();

    var rectPos = this.getRectPosition();
    var sizeOfRect = this.getRectSize();
    var rect = paper
      .rect(rectPos.x, rectPos.y, sizeOfRect.w, sizeOfRect.h, 8)
      .attr(attr.rect);
    this.set('rect', rect);

    var arrowPath = this.getArrowPath();
    var arrow = paper
      .path(arrowPath)
      .attr(attr.arrow);
    this.set('arrow', arrow);

    // set CSS
    var keys = ['text', 'rect', 'arrow'];
    keys.forEach(function(key) {
      $(this.get(key).node).css(attr.css);
    }, this);

    this.attachClickHandlers();
    rect.toFront();
    text.toFront();
  }

  attachClickHandlers() {
    if (this.get('gitVisuals').options.noClick) {
      return;
    }
    var objs = [
      this.get('rect'),
      this.get('text'),
      this.get('arrow')
    ];

    objs.forEach(function(rObj) {
      rObj.click(this.onClick.bind(this));
    }, this);
  }

  shouldDisableClick() {
    return this.get('isHead') && !this.gitEngine.getDetachedHead();
  }

  onClick() {
    if (this.shouldDisableClick()) {
      return;
    }

    var commandStr = 'git checkout ' + this.gitEngine.resolveNameNoPrefix(this.get('branch'))
    var Main = require('../app');
    Main.getEventBaton().trigger('commandSubmitted', commandStr);
  }

  updateName() {
    this.get('text').attr({
      text: this.getName()
    });
  }

  getNonTextOpacity() {
    if (this.isHiddenByLevel()) {
      return 0;
    }
    if (this.get('isHead')) {
      return this.gitEngine.getDetachedHead() ? 1 : 0;
    }
    if (this.getBranchStackIndex() !== 0) {
      return 0.0;
    }

    return 1;
  }

  getTextOpacity() {
    if (this.isHiddenByLevel()) {
      return 0;
    }
    if (this.get('isHead')) {
      return this.gitEngine.getDetachedHead() ? 1 : 0;
    }

    if (this.getIsGoalAndNotCompared()) {
      return (this.getBranchStackIndex() === 0) ? 0.7 : 0.3;
    }

    return 1;
  }

  getStrokeWidth() {
    if (this.getIsGoalAndNotCompared()) {
      return this.get('stroke-width') / 5.0;
    }

    return this.get('stroke-width');
  }

  getAttributes() {
    var textOpacity = this.getTextOpacity();
    this.updateName();

    var textPos = this.getTextPosition();
    var rectPos = this.getRectPosition();
    var rectSize = this.getRectSize();

    var arrowPath = this.getArrowPath();
    var dashArray = this.getDashArray();
    var cursorStyle = (this.shouldDisableClick()) ?
      'auto' :
      'pointer';

    return {
      css: {
        cursor: cursorStyle
      },
      text: {
        x: textPos.x,
        y: textPos.y,
        opacity: textOpacity
      },
      rect: {
        x: rectPos.x,
        y: rectPos.y,
        width: rectSize.w,
        height: rectSize.h,
        opacity: this.getNonTextOpacity(),
        fill: this.getFill(),
        stroke: this.get('stroke'),
        'stroke-dasharray': dashArray,
        'stroke-width': this.getStrokeWidth()
      },
      arrow: {
        path: arrowPath,
        opacity: this.getNonTextOpacity(),
        fill: this.getFill(),
        stroke: this.get('stroke'),
        transform: this.getArrowTransform(),
        'stroke-dasharray': dashArray,
        'stroke-width': this.getStrokeWidth()
      }
    };
  }

  animateUpdatedPos(speed, easing) {
    var attr = this.getAttributes();
    this.animateToAttr(attr, speed, easing);
  }

  animateFromAttrToAttr(fromAttr, toAttr, speed, easing) {
    // an animation of 0 is essentially setting the attribute directly
    this.animateToAttr(fromAttr, 0);
    this.animateToAttr(toAttr, speed, easing);
  }

  setAttr(attr, instant, speed, easing) {
    var keys = ['text', 'rect', 'arrow'];
    this.setAttrBase(keys, attr, instant, speed, easing);
  }
}

class VisBranchCollection {
  constructor() {
    this._events = {};
    this.models = [];
    this.length = 0;
  }
  add(model) {
    this.models.push(model);
    this.length = this.models.length;
  }
  remove(model) {
    var index = this.models.indexOf(model);
    if (index > -1) {
      this.models.splice(index, 1);
      this.length = this.models.length;
    }
  }
  reset() {
    this.models = [];
    this.length = 0;
  }
  each(callback, context) {
    this.models.forEach(callback, context);
  }
  toArray() {
    return this.models.slice();
  }
  on(eventName, callback, context) {
    if (!this._events[eventName]) this._events[eventName] = [];
    this._events[eventName].push({ callback, context: context || this });
  }
  trigger(eventName, ...args) {
    var listeners = this._events[eventName];
    if (listeners) listeners.forEach(l => l.callback.apply(l.context, args));
  }
}

exports.VisBranchCollection = VisBranchCollection;
exports.VisBranch = VisBranch;
exports.randomHueString = randomHueString;
exports.BRANCH_COLOR_PALETTE = BRANCH_COLOR_PALETTE;
exports.branchColorIndex = branchColorIndex;
exports.assignedBranchColors = assignedBranchColors;
exports.BRANCH_NAME_COLOR_MAP = BRANCH_NAME_COLOR_MAP;
