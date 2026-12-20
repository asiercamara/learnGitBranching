// Helpers for embedded (`?incrustado=1`) mode, reduced motion, and same-origin
// postMessage communication with the parent `curso-git` frame.

var _practicaId = null;
var _overrideEmbedded = null;

function getQueryParam(name) {
  if (typeof window === 'undefined' || !window.location || !window.location.search) {
    return null;
  }
  try {
    var params = new URLSearchParams(window.location.search);
    return params.get(name);
  } catch (e) {
    return null;
  }
}

function isEmbedded() {
  if (_overrideEmbedded !== null) {
    return _overrideEmbedded;
  }
  var val = getQueryParam('incrustado');
  return val === '1' || val === 'true';
}

function setEmbeddedForTest(value) {
  _overrideEmbedded = value;
}

function setPracticaId(id) {
  _practicaId = id || null;
}

function getPracticaId() {
  return _practicaId;
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    return false;
  }
}

function getAnimationTime(ms) {
  return prefersReducedMotion() ? 0 : ms;
}

function postToParent(payload) {
  if (typeof window === 'undefined' || !window.parent || window.parent === window) {
    return;
  }
  var message = Object.assign({}, payload);
  if (message.id === undefined) {
    message.id = _practicaId;
  }
  try {
    window.parent.postMessage(message, window.location.origin);
  } catch (e) {
    // Ignore cross-origin or detached-frame errors.
  }
}

function isValidParentEvent(event) {
  if (typeof window === 'undefined' || !event) {
    return false;
  }
  return event.origin === window.location.origin &&
    Boolean(event.data) &&
    typeof event.data === 'object';
}

function isBlockedEmbeddedCommand(rawStr) {
  var text = String(rawStr || '').trim();
  return /^(levels|level|sandbox|build\s+level|import(\s+level|\s+tree|LevelNow|TreeNow)?|export(\s+tree)?|exit\s+level)(\s|$)/i.test(text);
}

function isDialogOpen() {
  if (typeof document === 'undefined') {
    return false;
  }
  var selectors = ['.terminal-window', '.modalView', '.ui-dialog'];
  for (var i = 0; i < selectors.length; i++) {
    var nodes = document.querySelectorAll(selectors[i]);
    for (var j = 0; j < nodes.length; j++) {
      var el = nodes[j];
      var style = window.getComputedStyle(el);
      var rect = el.getBoundingClientRect();
      var onScreen = rect.width > 0 && rect.height > 0 &&
        rect.bottom > 0 && rect.right > 0 &&
        rect.top < window.innerHeight && rect.left < window.innerWidth;
      if (style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null && onScreen) {
        return true;
      }
    }
  }
  return false;
}

function syncOriginHeader(panelId, hasOrigin) {
  if (typeof document === 'undefined') {
    return;
  }
  var panel = document.getElementById(panelId);
  if (panel) {
    panel.classList.toggle('has-origin', Boolean(hasOrigin));
  }
}

function treeHasOrigin(treeStringOrObj) {
  if (!treeStringOrObj) {
    return false;
  }
  if (typeof treeStringOrObj === 'object') {
    return Boolean(treeStringOrObj.originTree);
  }
  try {
    return Boolean(JSON.parse(unescape(treeStringOrObj)).originTree);
  } catch (e) {
    return false;
  }
}

module.exports = {
  isEmbedded: isEmbedded,
  setEmbeddedForTest: setEmbeddedForTest,
  setPracticaId: setPracticaId,
  getPracticaId: getPracticaId,
  prefersReducedMotion: prefersReducedMotion,
  getAnimationTime: getAnimationTime,
  postToParent: postToParent,
  isValidParentEvent: isValidParentEvent,
  isBlockedEmbeddedCommand: isBlockedEmbeddedCommand,
  isDialogOpen: isDialogOpen,
  syncOriginHeader: syncOriginHeader,
  treeHasOrigin: treeHasOrigin
};
