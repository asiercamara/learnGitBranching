// Stable machine-readable classification for `lgb:orden` in embedded mode
// (`?incrustado=1`). Parent UIs match on `codigo` rather than localized text.

var VALID_CODES = {
  'no-soportado': true,
  'comillas': true,
  'parametros': true,
  'archivo-no-existe': true,
  'archivo-sin-cambios': true,
  'rama-no-existe': true,
  'rama-ya-existe': true,
  'nada-que-guardar': true,
  'conflicto': true,
  'conflicto-sin-resolver': true,
  'archivos-sin-juntar': true,
  'operacion-a-medias': true,
  'nada-a-medias': true,
  'cajon-vacio': true,
  'pisaria-cambios': true,
  'rama-protegida': true,
  'sin-upstream': true,
  'sin-rastreo': true,
  'rechazado': true,
  'no-avance-rapido': true,
  'ya-al-dia': true,
  'nada-que-subir': true,
};

function getErrorText(errObj) {
  if (!errObj) {
    return null;
  }
  if (typeof errObj.get === 'function') {
    var msg = errObj.get('msg');
    if (msg !== undefined && msg !== null) {
      return String(msg);
    }
  }
  return String(errObj);
}

function classifyFromText(text, rawStr, isError) {
  if (!text) {
    return null;
  }
  var raw = String(rawStr || '').trim();
  var t = String(text);

  // Quotes & unsupported commands / syntax
  if (/comillas sin cerrar|quote that is never closed/i.test(t)) {
    return 'comillas';
  }
  if (/no está soportado|not supported|no compatible con esta demo|not compatible with/i.test(t)) {
    return 'no-soportado';
  }
  if (/Espero al menos|Espero al máximo|Espero a lo sumo|Expecting at least|Expecting at most|too many arguments|no general args|no acepta argumentos|no acepta parámetros generales|Nothing specified, nothing added/i.test(t)) {
    return 'parametros';
  }
  if (/option .* not supported|opción .* no compatible/i.test(t)) {
    return 'no-soportado';
  }

  // Conflicts and pending operations
  if (/CONFLICT \(content\)|Automatic merge failed/i.test(t)) {
    return 'conflicto';
  }
  if (/you must edit all merge conflicts/i.test(t)) {
    return 'conflicto-sin-resolver';
  }
  if (/unmerged files/i.test(t)) {
    return 'archivos-sin-juntar';
  }
  if (/You have not concluded your |cannot rebase: You have unstaged changes|cannot pull with rebase: You have unstaged changes|not currently on a branch/i.test(t)) {
    return 'operacion-a-medias';
  }
  if (/There is no .* to abort|No .* in progress/i.test(t)) {
    return 'nada-a-medias';
  }

  // Working tree / stash / files
  if (/pathspec .* did not match any files/i.test(t)) {
    return 'archivo-no-existe';
  }
  if (/No stash entries found/i.test(t)) {
    return 'cajon-vacio';
  }
  if (/would be overwritten/i.test(t)) {
    return 'pisaria-cambios';
  }
  if (/no hay cambios añadidos para confirmar|no changes added to commit|nothing to commit|No local changes to save/i.test(t)) {
    return 'nada-que-guardar';
  }

  // Remotes / upstream / push / pull / ff
  if (/protected branches/i.test(t)) {
    return 'rama-protegida';
  }
  if (/has no upstream branch/i.test(t)) {
    return 'sin-upstream';
  }
  if (/There is no tracking information|no rastrea ninguna rama remota|is not a remote tracking branch/i.test(t)) {
    return 'sin-rastreo';
  }
  if (/\[rejected\]|non-fast-forward|no es un avance en cámara rápida|no es un avance rápido|fetch first|rejected|rechazado/i.test(t) && /^git\s+push\b/i.test(raw)) {
    return 'rechazado';
  }
  if (/Not possible to fast-forward/i.test(t)) {
    return 'no-avance-rapido';
  }
  if (/Everything up-to-date|Ya actualizado con la versión más reciente|Already up[- ]to[- ]date|La rama ya se ha actualizado|Branch is already up to date|already up to date/i.test(t)) {
    if (/^git\s+push\b/i.test(raw)) {
      return 'nada-que-subir';
    }
    return 'ya-al-dia';
  }

  // Branches
  if (/already exists/i.test(t)) {
    return 'rama-ya-existe';
  }
  if (/es prohibido para nombrar una rama|is not allowed for branch|No se pudo resolver|not a valid branch|couldn't find remote ref|no existe o es desconocida|does not exist|no existe la rama|no es una rama|La rama .* no existe|not a ref|ref .* does not exist/i.test(t)) {
    if (/^git\s+(switch|checkout)\s+-[cCbB]\b/i.test(raw) && /es prohibido|already exists/i.test(t)) {
      return 'rama-ya-existe';
    }
    return 'rama-no-existe';
  }

  // Guard unused parameter lint while clarifying error vs result fallback
  void isError;
  return null;
}

function classifyOrder(command, Errors) {
  if (!command) {
    return { error: null, resultado: null, codigo: null };
  }
  var errObj = command.get('error');
  var isCommandResult = errObj && Errors && Errors.CommandResult && (errObj instanceof Errors.CommandResult);
  var isWarning = errObj && Errors && Errors.Warning && (errObj instanceof Errors.Warning);
  var errorMsg = null;
  var resultMsg = null;

  if (errObj) {
    var msg = getErrorText(errObj);
    if (isCommandResult || isWarning) {
      resultMsg = msg || null;
    } else {
      errorMsg = msg || null;
    }
  }

  var warnings = command.get('warnings');
  if (!errorMsg && !resultMsg && Array.isArray(warnings) && warnings.length) {
    resultMsg = warnings.join('\n');
  }
  if (!errorMsg && !resultMsg && typeof command.get === 'function') {
    var resAttr = command.get('result');
    if (resAttr) {
      resultMsg = String(resAttr);
    }
  }

  var explicit = typeof command.get === 'function' ? command.get('embeddedCode') : null;
  var rawStr = typeof command.get === 'function' ? command.get('rawStr') : '';
  var codigo = (explicit && VALID_CODES[explicit])
    ? explicit
    : (classifyFromText(errorMsg, rawStr, true) || classifyFromText(resultMsg, rawStr, false));

  return {
    error: errorMsg,
    resultado: resultMsg,
    codigo: codigo || null,
  };
}

module.exports = {
  VALID_CODES: VALID_CODES,
  classifyOrder: classifyOrder,
  classifyFromText: classifyFromText,
};
