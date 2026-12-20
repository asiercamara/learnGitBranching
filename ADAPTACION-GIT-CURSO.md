# Adaptación de LearnGitBranching para `git-curso`

> Fork: `https://github.com/asiercamara/learnGitBranching.git` · Rama: **`git-curso`** · Base `upstream/main`: `a8ff3b66` · Último commit de código: `347a462a`
>
> Este fork **no enviará PRs al proyecto original** (`pcottle/learnGitBranching`). Se mantiene como submódulo de `git-curso` en `vendor/learnGitBranching/` bajo licencia **MIT** (`LICENSE.md` conservado).

---

## 1. Objetivo de `git-curso`

**`git-curso`** (`https://git-curso.exitcode.cc`) es una web interactiva en español (Vue 3 + TypeScript + Pinia + Vite + Bun) pensada para enseñar Git desde cero a personas sin base técnica: cada commit es una foto del cartel de un festival ficticio colgada de una cuerda, con motor inmutable validado contra Git real, conflictos campo a campo, `stash`, Pull Requests, ramas protegidas y Gitflow. Se maneja con botones (sin terminal obligatorio).

### Por qué se integra LearnGitBranching
LearnGitBranching aporta, en una subruta del mismo despliegue estático (`https://git-curso.exitcode.cc/learnGitBranching/`), un **entorno de práctica con terminal real** para operaciones puras de grafo que complementan a `git-curso`:

- `git cherry-pick`
- `detached HEAD` y referencias relativas (`^`, `~`)
- `git commit --amend` y `git reset <ref>` / `git revert <ref>` / `git restore [--staged]` *(nota: LGB no simula `--soft` ni `--mixed`)*
- `git rebase -i` (reordenar y omitir commits; para *squash* existe `git merge --squash`)
- `git describe` y etiquetas complejas
- Refspecs avanzados (`push`/`fetch`/`pull origin origen:destino`, `:rama`)

---

## 2. Adaptaciones realizadas en este fork (`a8ff3b66..347a462a`)

| # | Commit | Qué cambia | Archivos principales |
|---|---|---|---|
| 1 | `a9c3f9ba` | Elimina Google Analytics (`gtag.js` `G-SF8FGS1DYX`) y los banners/script promocionales (*BiteRead*, *WaitingFor.AI*). Excluye `biteRead.png` y `waitingFor.png` (~2,1 MB) al copiar `assets/` a `build/` sin borrar los binarios del repo. | `index.html`, `scripts/postbuild.js` |
| 2 | `7795b84b` | Sustituye `gist_level_id` (GitHub Gist JSONP) por `?practica=<id>`, valida `/^[a-z0-9_-]+$/i`, carga `/practicas/<id>.json` del mismo origen (`credentials: 'same-origin'`), sincroniza con `gitEngineReady` mediante `Promise.all` y ejecuta `importLevelNow <escape(content)>; clear; show goal;`. | `src/js/app/index.js` |
| 3 | `acf9bd3e` | Ignora `bun.lock` en `.gitignore` manteniendo `yarn.lock` como referencia de `upstream`. | `.gitignore` |
| 4 | `7d606644` | Elimina `packageManager` y `preinstall` (`check-package-manager.js`) para usar **Bun** directamente. Adapta `dev` (`--port 5174 --base /learnGitBranching/`), `build`, `lint:fix` y añade `build:fast` (sin lanzar Jasmine). | `package.json` |
| 5 | `07409b08` | Envía `window.parent.postMessage({ tipo: 'lgb:resuelto', id }, window.location.origin)` al resolver un nivel si está embebido (`window.parent !== window`), `window` existe y no es `show solution`. | `src/js/level/index.js` |
| 6 | `f8aeb88d` | Traduce a `es_ES` las **24** claves `command-description-*` para que `help <comando>` y `show commands` salgan en español. | `src/js/intl/strings.js` |
| 7 | `b00b5fd6` | Autocompletado inteligente y plantillas de sintaxis en `#shadow` + ciclado con `Tab`: flags desde `optionMap` (sin flags internos), ramas locales/remotas (`o/...`), tags, commits y archivos de `workingChanges`; respeta `disabledMap` y no interfiere con `~`/`^`. | `src/js/commands/autocomplete.js`, `src/js/views/commandViews.js`, `__tests__/autocomplete.spec.js` |
| 8 | `fb2eb64f` | Añade **barra de sintaxis en vivo y chips clicables** (`CommandSyntaxBar.jsx`) justo encima de `#commandLineBar`: comando activo con descripción `es_ES`, sintaxis, `?` (`help`), píldoras clicables de flags deduplicadas desde `getOptionSpecs()` (estado `.is-used` y espacio automático tras flags con valor), aviso ámbar para comandos en `disabledMap`, chips opcionales `comandosSugeridos` desde el JSON de la práctica y catálogo desplegable `Comandos`. Corrige el ajuste en 1 línea de `#shadow` y el fondo heredado de `code`. | `src/js/react_views/CommandSyntaxBar.jsx`, `index.html`, `src/js/app/index.js`, `src/js/views/commandViews.js`, `src/js/commands/autocomplete.js`, `src/style/main.css`, `__tests__/autocomplete.spec.js` |
| 9 | `347a462a` | **Auditoría y endurecimiento para `git-curso`:** resiliencia ante JSONs con solo `es_ES` (o sin `name`/`hint`/`startDialog`) y fallback `es_AR`→`es_ES`; `getEnglishName()` seguro para `postMessage`; modal final `NextLevelConfirm` limpio para prácticas externas (y propagación de `disableCancelButton`); validación JSON frente a SPA fallback + modal `practica-load-failed` + fallback automático de `id`; exclusión de `importLevelNow`/`importTreeNow` del historial `↑↓`; traducción **100 % `es_ES`** (94 claves + 13 nuevas, incluyendo `rebase -i`, `GitDemonstrationView`, navegación de diálogos, `fakeTeamwork` y `mergeMR`); correcciones en `autocomplete.js` y `CommandSyntaxBar.jsx` (sin `--soft` en `reset`, hints de `rebase`/`mergeMR`, `--contains` en `branch`, alias `-m`/`--message`, espacio automático en comandos posicionales y ocultación en `hgMode`); exclusión de `assets/font/`, `assets/webfonts/` y `generatedDocs/` en `postbuild.js` (`7,1 MB` → **`5,7 MB`**). | `src/js/intl/index.js`, `src/js/intl/strings.js`, `src/js/level/index.js`, `src/js/views/index.js`, `src/js/views/commandViews.js`, `src/js/views/gitDemonstrationView.js`, `src/js/views/rebaseView.js`, `src/js/app/index.js`, `src/js/git/commands.js`, `src/js/commands/autocomplete.js`, `src/js/react_views/CommandSyntaxBar.jsx`, `index.html`, `scripts/postbuild.js`, `__tests__/autocomplete.spec.js`, `__tests__/intl.spec.js` |

### Qué NO se ha tocado
- Motor Git (`src/js/git/`), visualización SVG (`src/js/visuals/`), niveles originales (`src/levels/`), `vite.config.mjs` (el `--base` va en los scripts), `yarn.lock` y `LICENSE.md`.

---

## 3. Contrato con `git-curso`

- **URL de apertura:** `/learnGitBranching/?locale=es_ES&practica=<id>`
- **Origen de las prácticas:** `/practicas/<id>.json` (en `git-curso`: `public/practicas/<id>.json` → `dist/practicas/<id>.json`).
- **Campos mínimos del JSON:** `goalTreeString` y `solutionCommand`. Recomendados: `id` (si se omite, el fork usa el `<id>` de `?practica=<id>`), `name.es_ES`, `hint.es_ES`, `startTree`, `startDialog.es_ES`, `compareOnlyMainHashAgnostic`, `disabledMap` y la extensión opcional **`comandosSugeridos`** (`Array<string | { cmd, etiqueta?, sintaxis? }>`).
- **Aviso al padre (`iframe`):** `{ tipo: 'lgb:resuelto', id: this.level.id || null }` hacia `window.location.origin`.
- **`localStorage`:** sin colisiones (`git-curso` usa prefijo `git-curso:`).
- **Comandos de desarrollo y build con Bun:**
  ```sh
  bun install        # instala sin requerir yarn (migra yarn.lock)
  bun run dev        # http://localhost:5174/learnGitBranching/
  bun run build:fast # generate + vite build --base=/learnGitBranching/ + postbuild
  bun run build      # incluye los 510 specs de Jasmine
  bun run lint       # ESLint (0 errores)
  ```

---

## 4. Documentación relacionada (en `git-curso`)

- Plan de integración y checklist de despliegue: `../git-curso/PLAN-INTEGRACION-LEARN-GIT-BRANCHING.md`
- Guía completa de creación de prácticas (campos, `TreeCompare`, `ModalAlert`, `GitDemonstrationView`, `disabledMap`, `comandosSugeridos` y los 26 comandos Git con sus flags): `../git-curso/GUIA-PRACTICAS-LEARN-GIT-BRANCHING.md`

---

## 5. Verificación realizada

- **Jasmine:** 510 specs, 0 fallos (`0,266 s`).
- **ESLint:** 0 errores (9 warnings preexistentes `no-dupe-keys` en `src/levels/remote/`).
- **`lint:strings`:** exit code 0 (194 claves válidas detectadas; **0 claves sin `es_ES`** en `src/js/intl/strings.js`).
- **Vite build (`--base=/learnGitBranching/`):** correcto (`255 ms`); **`build/` en `5,7 MB`**; excluidos `biteRead.png`, `waitingFor.png`, `assets/font/`, `assets/webfonts/` y `generatedDocs/`; fuentes con hash (`fa-*`, `fontawesome-webfont-*`) presentes en `build/assets/` y sin referencias sin hash.
- **`playwright-cli` (verificación previa en `fb2eb64f`, `1440x900` y `1024x768`, 0 errores de consola):** verificados autocompletado `#shadow`/`Tab`, ayuda en español, `?practica=` con tildes y `ñ`, rechazo de `?practica=../evil`, catálogo de `CommandSyntaxBar`, píldoras de flags con `.is-used` y espacio tras `--message`, chips `comandosSugeridos` y aviso ámbar para `disabledMap`.
