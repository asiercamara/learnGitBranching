var React = require('react');
var Main = require('../app');
var Commands = require('../commands');
var GlobalStateStore = require('../stores/GlobalStateStore');
var LocaleStore = require('../stores/LocaleStore');
var autocomplete = require('../commands/autocomplete');

var QUICK_COMMANDS = [
  'commit',
  'switch',
  'branch',
  'merge',
  'rebase',
  'cherry-pick',
  'reset',
  'revert',
  'tag',
  'describe',
  'add',
  'restore',
  'status',
  'log',
  'show',
  'fetch',
  'pull',
  'push',
  'clone',
  'checkout',
  'remote',
];

var LABELS_ES = {
  commands: 'Comandos',
  close: 'Cerrar',
  hintKeys: 'Tab: completar · ↑↓: historial',
  suggestions: 'Para esta práctica',
  flags: 'Opciones',
  disabled: 'Comando deshabilitado en este ejercicio',
  helpTitle: 'Ver ayuda de este comando',
  prefillTitle: 'Rellenar en la línea de comandos',
  flagTitle: 'Añadir opción',
};

var LABELS_EN = {
  commands: 'Commands',
  close: 'Close',
  hintKeys: 'Tab: complete · ↑↓: history',
  suggestions: 'For this exercise',
  flags: 'Options',
  disabled: 'Command disabled in this exercise',
  helpTitle: 'Show help for this command',
  prefillTitle: 'Insert into command line',
  flagTitle: 'Append option',
};

function getLabels() {
  var locale = LocaleStore.getLocale ? LocaleStore.getLocale() : 'en_US';
  return String(locale).indexOf('es') === 0 ? LABELS_ES : LABELS_EN;
}

function getActiveLevel() {
  var sandbox = Main.getSandbox ? Main.getSandbox() : null;
  if (sandbox && sandbox.currentLevel && sandbox.currentLevel.level) {
    return sandbox.currentLevel.level;
  }
  return null;
}

function normalizeSuggestedCommands(level) {
  if (!level || !Array.isArray(level.comandosSugeridos)) {
    return [];
  }
  return level.comandosSugeridos.map(function(entry) {
    if (typeof entry === 'string') {
      return { cmd: entry, label: '', syntax: '' };
    }
    if (entry && typeof entry === 'object' && entry.cmd) {
      return {
        cmd: String(entry.cmd),
        label: entry.etiqueta || entry.label || '',
        syntax: entry.sintaxis || entry.syntax || '',
      };
    }
    return null;
  }).filter(Boolean);
}

class CommandSyntaxBar extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      value: '',
      lastCommand: '',
      catalogOpen: false,
      tick: 0,
    };
    this._refreshTimer = null;
    this._onPromptChange = this._onPromptChange.bind(this);
    this._onStoreChange = this._onStoreChange.bind(this);
  }

  componentDidMount() {
    Main.getEvents().on('commandPrompt_change', this._onPromptChange);
    GlobalStateStore.subscribe(this._onStoreChange);
    LocaleStore.subscribe(this._onStoreChange);
  }

  componentWillUnmount() {
    if (this._refreshTimer) {
      clearTimeout(this._refreshTimer);
      this._refreshTimer = null;
    }
    Main.getEvents().removeListener('commandPrompt_change', this._onPromptChange);
    GlobalStateStore.unsubscribe(this._onStoreChange);
    LocaleStore.unsubscribe(this._onStoreChange);
  }

  _onPromptChange(payload) {
    var value = (payload && payload.value) || '';
    var lastCommand = (payload && payload.lastCommand) || '';
    this.setState(function(prev) {
      if (prev.value === value && prev.lastCommand === lastCommand) {
        return null;
      }
      return {
        value: value,
        lastCommand: lastCommand,
        catalogOpen: lastCommand.trim() ? false : prev.catalogOpen,
      };
    });
  }

  _onStoreChange() {
    this.setState(function(prev) {
      return { tick: prev.tick + 1 };
    });
    // Level.initialize() emits GlobalStateStore before Sandbox assigns
    // `this.currentLevel`; refresh on the next macrotask so newly opened
    // levels' `comandosSugeridos` and `disabledMap` show up immediately.
    if (this._refreshTimer) {
      clearTimeout(this._refreshTimer);
    }
    this._refreshTimer = setTimeout(function() {
      this._refreshTimer = null;
      this.setState(function(prev) {
        return { tick: prev.tick + 1 };
      });
    }.bind(this), 0);
  }

  _prefill(text) {
    Main.getEvents().trigger('commandBox_setText', text);
    this.setState({ catalogOpen: false });
  }

  _appendFlag(cmd, flag) {
    var next = autocomplete.appendFlagToCommand(
      this.state.value,
      cmd,
      flag,
      Commands.commands.getOptionSpecs()
    );
    Main.getEvents().trigger('commandBox_setText', next);
  }

  _showHelp(fullName) {
    Main.getEventBaton().trigger('commandSubmitted', 'help ' + fullName);
  }

  _toggleCatalog() {
    this.setState(function(prev) {
      return { catalogOpen: !prev.catalogOpen };
    });
  }

  _preventBlur(e) {
    e.preventDefault();
  }

  render() {
    if (typeof document !== 'undefined' && document.body && document.body.classList.contains('hgMode')) {
      return null;
    }

    var labels = getLabels();
    var optionMap = Commands.commands.getOptionMap();
    var optionSpecs = Commands.commands.getOptionSpecs();
    var descriptionMap = Commands.commands.getDescriptionMap();
    var level = getActiveLevel();
    var disabledMap = level && level.disabledMap ? level.disabledMap : null;
    var suggested = normalizeSuggestedCommands(level);

    var active = autocomplete.getCommandForSyntaxBar(this.state.lastCommand, optionMap, optionSpecs);

    // State 1: user is typing a recognized `git <cmd>` command.
    if (active) {
      var disabled = autocomplete.isCommandDisabled(active.fullName, disabledMap);
      var description = descriptionMap && descriptionMap.git
        ? descriptionMap.git[active.cmd]
        : '';

      return (
        <div
          className={'commandSyntaxBar is-active' + (disabled ? ' is-disabled' : '')}
          role="region"
          aria-label={active.fullName}
          onClick={function(e) { e.stopPropagation(); }}
        >
          <div className="csb-header">
            <div className="csb-title-group">
              <code className="csb-cmd">{active.fullName}</code>
              {!disabled && active.syntax ? (
                <code className="csb-syntax">
                  {active.activeFlagHint ? active.activeFlagHint : active.syntax}
                </code>
              ) : null}
            </div>
            <div className="csb-actions">
              {!disabled ? (
                <span className="csb-kbd" aria-hidden="true">Tab</span>
              ) : null}
              <button
                type="button"
                className="csb-icon-btn"
                title={labels.helpTitle}
                aria-label={labels.helpTitle}
                onMouseDown={this._preventBlur}
                onClick={this._showHelp.bind(this, active.fullName)}
              >
                ?
              </button>
            </div>
          </div>

          {disabled ? (
            <div className="csb-disabled">{labels.disabled}</div>
          ) : (
            <React.Fragment>
              {description ? (
                <div className="csb-desc">{description}</div>
              ) : null}
              {active.displayFlags.length ? (
                <div className="csb-row">
                  <span className="csb-label">{labels.flags}:</span>
                  <div className="csb-chips">
                    {active.displayFlags.map(function(flag) {
                      var used = active.usedFlags.indexOf(flag) !== -1;
                      return (
                        <button
                          key={flag}
                          type="button"
                          className={'csb-chip csb-flag' + (used ? ' is-used' : '')}
                          title={labels.flagTitle + ' ' + flag}
                          onMouseDown={this._preventBlur}
                          onClick={this._appendFlag.bind(this, active.cmd, flag)}
                        >
                          {flag}
                        </button>
                      );
                    }, this)}
                  </div>
                </div>
              ) : null}
            </React.Fragment>
          )}
        </div>
      );
    }

    // State 2: prompt is empty (or incomplete) and level defines `comandosSugeridos`.
    if (suggested.length && !this.state.catalogOpen) {
      return (
        <div
          className="commandSyntaxBar is-suggested"
          role="region"
          aria-label={labels.suggestions}
          onClick={function(e) { e.stopPropagation(); }}
        >
          <div className="csb-header">
            <span className="csb-label">{labels.suggestions}</span>
            <button
              type="button"
              className="csb-toggle-btn"
              aria-expanded={this.state.catalogOpen}
              onMouseDown={this._preventBlur}
              onClick={this._toggleCatalog.bind(this)}
            >
              {labels.commands}
            </button>
          </div>
          <div className="csb-chips">
            {suggested.map(function(item, idx) {
              return (
                <button
                  key={item.cmd + '-' + idx}
                  type="button"
                  className="csb-chip csb-suggested-chip"
                  title={item.syntax || labels.prefillTitle}
                  onMouseDown={this._preventBlur}
                  onClick={this._prefill.bind(this, item.cmd)}
                >
                  {item.label ? (
                    <span className="csb-chip-label">{item.label}</span>
                  ) : null}
                  <code className="csb-chip-cmd">{item.cmd.trim()}</code>
                </button>
              );
            }, this)}
          </div>
        </div>
      );
    }

    // State 3 / 4: minimal idle strip with expandable command catalog.
    var availableCommands = QUICK_COMMANDS.filter(function(cmd) {
      return !autocomplete.isCommandDisabled('git ' + cmd, disabledMap) &&
        !autocomplete.isCommandHiddenByLevel('git ' + cmd, level);
    });

    return (
      <div
        className={'commandSyntaxBar is-idle' + (this.state.catalogOpen ? ' is-open' : '')}
        onClick={function(e) { e.stopPropagation(); }}
      >
        <div className="csb-header">
          <button
            type="button"
            className="csb-toggle-btn"
            aria-expanded={this.state.catalogOpen}
            onMouseDown={this._preventBlur}
            onClick={this._toggleCatalog.bind(this)}
          >
            {this.state.catalogOpen ? labels.close : labels.commands}
          </button>
          <span className="csb-meta">{labels.hintKeys}</span>
        </div>
        {this.state.catalogOpen ? (
          <div className="csb-chips csb-catalog">
            {availableCommands.map(function(cmd) {
              var desc = descriptionMap && descriptionMap.git
                ? descriptionMap.git[cmd]
                : '';
              return (
                <button
                  key={cmd}
                  type="button"
                  className="csb-chip"
                  title={desc || labels.prefillTitle}
                  onMouseDown={this._preventBlur}
                  onClick={this._prefill.bind(this, 'git ' + cmd + ' ')}
                >
                  {cmd}
                </button>
              );
            }, this)}
          </div>
        ) : null}
      </div>
    );
  }
}

module.exports = CommandSyntaxBar;
