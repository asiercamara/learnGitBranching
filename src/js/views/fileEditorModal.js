// Minimal accessible modal editor for `edit <file>` / `editar <archivo>` (Bloque 3).
// Supports keyboard navigation (Tab, Enter/Ctrl+Enter to save, Escape to cancel).

var intl = require('../intl');

function openFileEditor(filename, currentValue) {
  return new Promise(function(resolve) {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }

    var overlay = document.createElement('div');
    overlay.className = 'lgbFileEditorOverlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', intl.str('file-editor-title', { file: filename }));
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.55);display:flex;' +
      'align-items:center;justify-content:center;z-index:10000;';

    var card = document.createElement('div');
    card.style.cssText =
      'background:#22252a;color:#f1f5f9;border:2px solid #4b5563;border-radius:6px;' +
      'padding:16px;width:min(440px,90vw);font-family:Menlo,Monaco,Consolas,monospace;';

    var title = document.createElement('div');
    title.textContent = intl.str('file-editor-title', { file: filename });
    title.style.cssText = 'font-weight:bold;margin-bottom:10px;font-size:15px;';

    var input = document.createElement('textarea');
    input.value = currentValue === undefined || currentValue === null ? '' : String(currentValue);
    input.rows = 5;
    input.setAttribute('aria-label', intl.str('file-editor-content', { file: filename }));
    input.style.cssText =
      'width:100%;box-sizing:border-box;background:#111317;color:#f8fafc;' +
      'border:1px solid #6b7280;border-radius:4px;padding:8px;font-family:inherit;font-size:14px;';

    var actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;margin-top:12px;';

    var cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = intl.str('file-editor-cancel');
    cancelBtn.style.cssText =
      'padding:6px 12px;border-radius:4px;border:1px solid #6b7280;background:#374151;color:#fff;cursor:pointer;';

    var saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.textContent = intl.str('file-editor-save');
    saveBtn.style.cssText =
      'padding:6px 12px;border-radius:4px;border:1px solid #14532d;background:#166534;color:#fff;cursor:pointer;font-weight:bold;';

    var cleanup = function(result) {
      document.removeEventListener('keydown', onKey);
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
      var cmdField = document.getElementById('commandTextField');
      if (cmdField && typeof cmdField.focus === 'function') {
        cmdField.focus();
      }
      resolve(result);
    };

    var focusable = [input, cancelBtn, saveBtn];
    var onKey = function(e) {
      if (e.key === 'Tab') {
        var idx = focusable.indexOf(document.activeElement);
        if (idx === -1) {
          idx = 0;
        }
        e.preventDefault();
        var nextIdx = e.shiftKey
          ? (idx - 1 + focusable.length) % focusable.length
          : (idx + 1) % focusable.length;
        focusable[nextIdx].focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cleanup(null);
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        cleanup(input.value);
      }
    };

    cancelBtn.addEventListener('click', function() { cleanup(null); });
    saveBtn.addEventListener('click', function() { cleanup(input.value); });
    document.addEventListener('keydown', onKey);

    actions.appendChild(cancelBtn);
    actions.appendChild(saveBtn);
    card.appendChild(title);
    card.appendChild(input);
    card.appendChild(actions);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    input.focus();
    var hasConflict = input.value.indexOf('<<<<<<<') !== -1 &&
      input.value.indexOf('=======') !== -1 &&
      input.value.indexOf('>>>>>>>') !== -1;
    if (hasConflict) {
      input.setSelectionRange(0, 0);
    } else {
      input.select();
    }
  });
}

module.exports = { openFileEditor };
