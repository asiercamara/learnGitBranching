# Adaptación y changelog del fork de LearnGitBranching para `git-curso`

> Fork: `https://github.com/asiercamara/learnGitBranching.git` · Rama de integración: **`develop`** · Base `upstream/main`: `a8ff3b66` · Última PR de código: **PR #16 (`fix/sexta-ronda`)**
>
> Este fork **no enviará PRs al proyecto original** (`pcottle/learnGitBranching`). Se mantiene como submódulo de `git-curso` en `vendor/learnGitBranching/` bajo licencia **MIT** (`LICENSE.md` conservado y copiado a `build/`).

---

## 1. Objetivo de la integración

**`git-curso`** (`https://git-curso.exitcode.cc`) integra LearnGitBranching en una subruta del mismo despliegue estático (`learnGitBranching/index.html`) como entorno de práctica con terminal real embebido en un `<iframe>` (`?locale=es_ES&practica=<id>&incrustado=1`), conservando compatibilidad completa con los 36 niveles originales en modo normal.

---

## 2. Changelog completo sobre `upstream/main` (desde `a8ff3b66` hasta la PR #16)

Todas las PRs se han mezclado contra `develop` con `--merge` (historial completo conservado) y sus ramas de origen se han eliminado tras el merge.

### Ronda 0 — Base del fork (`PR #1`, `f1f4599d`)

| # | Commit | Qué cambia | Archivos principales |
|---|---|---|---|
| 1 | `a9c3f9ba` | Elimina Google Analytics (`gtag.js` `G-SF8FGS1DYX`) y banners/script promocionales (*BiteRead*, *WaitingFor.AI*). Excluye `biteRead.png` y `waitingFor.png` al copiar `assets/` a `build/`. | `index.html`, `scripts/postbuild.js` |
| 2 | `7795b84b` | Sustituye `gist_level_id` (GitHub Gist JSONP) por `?practica=<id>` (validado con `/^[a-z0-9_-]+$/i`, mismo origen). | `src/js/app/index.js` |
| 3 | `acf9bd3e` | Ignora `bun.lock` en `.gitignore` manteniendo `yarn.lock` como referencia de `upstream`. | `.gitignore` |
| 4 | `7d606644` | Elimina `packageManager` y `preinstall` para usar **Bun**; adapta scripts `dev`, `build`, `lint:fix` y añade `build:fast`. | `package.json` |
| 5 | `07409b08` | Envía `postMessage({ tipo: 'lgb:resuelto', id }, location.origin)` al resolver un nivel embebido. | `src/js/level/index.js` |
| 6 | `f8aeb88d` | Traduce a `es_ES` las 24 claves `command-description-*`. | `src/js/intl/strings.js` |
| 7 | `b00b5fd6` | Autocompletado y plantillas de sintaxis en `#shadow` con ciclado `Tab` (respeta `disabledMap`). | `src/js/commands/autocomplete.js`, `src/js/views/commandViews.js`, `__tests__/autocomplete.spec.js` |
| 8 | `fb2eb64f` | Barra de sintaxis en vivo (`CommandSyntaxBar.jsx`) encima de `#commandLineBar`, píldoras clicables de flags deduplicadas, catálogo `Comandos`, aviso ámbar para `disabledMap` y chips opcionales `comandosSugeridos`. | `src/js/react_views/CommandSyntaxBar.jsx`, `index.html`, `src/style/main.css` |
| 9 | `347a462a` | Resiliencia ante JSONs solo en `es_ES` (fallback `es_AR`→`es_ES`), modal final limpio en prácticas externas, validación JSON frente a SPA fallback, exclusión de comandos internos del historial `↑↓`, traducción 100 % `es_ES`, ajustes de `autocomplete.js` y exclusión de fuentes/docs sin uso en `postbuild.js` (`7,1 MB` → `5,7 MB`). | `src/js/intl/`, `src/js/level/index.js`, `src/js/views/`, `scripts/postbuild.js` |
| 10 | `6738a971` | Crea este documento de adaptación. | `ADAPTACION-GIT-CURSO.md` |

### Ronda 1 — Contrato incrustado, comandos, archivos/conflictos/`stash` y mejoras visuales

| PR | Merge SHA | Bloque | Qué cambia |
|---|---|---|---|
| **#2** | `4f9cdede` | Bloque 1: modo incrustado | `?incrustado=1` con layout fijo de 3 zonas sin solapes, `smallCanvas: true`, sin cromo/diálogos/`beforeunload`, `prefers-reduced-motion`, `build:incrustado` (`--base=./`), rutas relativas `../practicas/<id>.json` (`cache: 'no-cache'`), `LICENSE.md` copiado a `build/`, `Esc` → `lgb:salir`, accesibilidad (`aria-label`, `aria-live`, `button.close`, sin `LevelDropdownView`), puente `postMessage` completo (`lgb:listo`/`error`/`orden`/`resuelto`/`salir` ↔ `curso:reiniciar`/`deshacer`/`escribir`/`equipo`). |
| **#3** | `b13186dd` | Bloque 2: comandos y campos JSON | `push -u`/`--set-upstream`, `push` estricto sin upstream en incrustado/`estricto`, `--force-with-lease`, `push origin <tag>`/`--tags`, `pull --ff-only`/`--no-rebase`, `fetch --prune`/`-p`, `merge --ff-only`, `branch -d` vs `-D`, `tag -a -m`, `log --oneline`/`--graph`/`--all`, `clone <url>`, `restore .`, `add <inexistente>` (`pathspec`), `revert -m 1`, `switch -c --no-track origin/<otra>`, alias `origin/<rama>` → `o/<rama>`, ramas de hasta 30 caracteres, `sinRamas`, `sinSeguimiento`, `protegidas` (error GitLab) y actualización de `autocomplete.js` y `CommandSyntaxBar.jsx`. |
| **#4** | `4be31048` | Bloque 3: archivos, conflictos, `stash`, `comparar` | Nuevo módulo `src/js/git/fileState.js` (activado con `archivos`/`comparar`), `editar <archivo>` y modal accesible `src/js/views/fileEditorModal.js` (también clicando chips), `git diff`/`--staged`, guarda de `git switch`, conflictos 3-way en `merge`/`pull`/`rebase`/`cherry-pick`/`revert`/`stash pop`, `--continue`/`--abort`, `git reset --merge`, prompt `(main|MERGING) $` / `(main|REBASING) $`, `git stash` (`push -m`/`-u`, `list`, `pop`, `apply`, `drop`) y comparador declarativo `comparar` en `TreeCompare`. |
| **#5** | `d28c38c2` | Bloque 4: mejoras visuales | `<title>`, `aria-label` y `tabindex="0"` con mensaje de commit en cada círculo; `getRevertID()` (`-C2` en incrustado/`revertPrefijo`); `direccion: "horizontal"`; `sinClonar: true`. |

### Ronda 2 — Bloqueantes, dibujo, paridad con Git y accesibilidad

| PR | Merge SHA | Apartados | Qué cambia |
|---|---|---|---|
| **#6** | `8398e18e` | 1.1, 1.2 | `getBranchStackArray()` evita recursión infinita con `sinRamas`/`sinSeguimiento`; `rebaseFinish` vuelve a usar `rebaseAltID` (`C2'`, `C3'`). Test `__tests__/segundaRonda1.spec.js`. |
| **#7** | `63de5f0e` | 2.1, 2.2, 2.4, 2.5, 2.6 | Barra HTML `#mainMesaBar`/`#goalMesaBar` en español («Tu mesa», «En la próxima foto», «! Conflictos», «Cajón» sin `stash@{0}:`), confinamiento por mitad en `VisBranch`/`VisNode`, `isOriginVis`/`isGoalVis` para `sinClonar`, `--prompt-offset` en `(main|MERGING) $`, `sanitizeCommandHtml()` para escapar `<file>`/`<<<<<<<`/`>>>>>>>` y refresco de mesa tras errores. |
| **#8** | `9b059727` | 3 (paridad Git) | Guardas de mesa sucia en `stash pop`/`apply`, `merge` (incluido *fast-forward*), `cherry-pick` y `revert`; `rebase` rechaza con cambios sin guardar; `cherry-pick` permite reaplicar commits revertidos; `stash pop` deja la mesa limpia si `HEAD` ya coincide. Test `__tests__/segundaRonda3.spec.js`. |
| **#9** | `b125e9ce` | 2.3 (horizontal) | Aristas y flechas horizontales en `visEdge.js`, margen derecho ampliado, clamping vertical y rótulos sobre cada fila (`.is-horizontal`). |
| **#10** | `e8eade01` | 2.7, 5 (a11y) | Contraste AA en «Guardar» (`#166534`), `#terminal` enfocable (`tabindex="0" role="region" aria-label="Historial de comandos"`), focus trap en el editor, cursor al inicio en conflictos, aviso `origin/<rama>` sin duplicar e icono de «hecho» fijado a la primera línea. |
| **#11** | `aa5dfe87` | Delta (1.3, 1.4, `pull`, `comparar.mesa`, `untracked`, ancho) | `sameCommitOptions()` preserva metadatos en `push`/`pushTags`/`fetchCore`; `afterCommandDefer` usa `exportTreeString()` con `comparar`; `git pull` sin `destination` actualiza todas las `origin/*`; `TreeCompare.trimBlankLines` ignora líneas vacías al principio/final en `comparar.archivos` y `comparar.mesa`; soporte de `comparar.mesa`; `stashPush`/`stashApply` preservan `untracked: true`; `#controls` limitado a `max-width: 400px`; captura de `GitError` en `pullFinishWithMerge`/`Rebase`, normalización de `targetLabel` a string en `merge()` y preservación del icono `!` rojo en `dispatchProcess().whenDone()`. Test `__tests__/segundaRondaDelta.spec.js`. |

### Ronda 3 — Layout vertical con copia del equipo, badge compacto y paridad Git

| PR | Merge SHA | Apartados | Qué cambia |
|---|---|---|---|
| **#12** | `e0c50ffb` | 1, 2, 3 | Nuevo `src/js/visuals/splitLayout.js` (vertical con copia del equipo): márgenes exteriores ampliados en `toScreenCoords()`, rótulos hacia fuera (`left`/`right`) y carril central debajo/arriba con flecha vertical; prioridad estricta de ramas sobre chips de archivo (esquivan círculos, ramas, flechas laterales y otros chips, se acortan `18 → 12 → 8` u ocultan); `getBBox()` en `VisBranch.getTextSize()`. Badge de comando compacto (`~33 px`) y `padding-right: 36px` en `div.reactCommandView p.commandLine`. `exportTree()` clona en profundidad `workingChanges` (arregla `--abort` con otro archivo sucio) y `git pull --rebase` rechaza antes de `fetch` con `cannot pull with rebase: You have unstaged changes.`. Test `__tests__/terceraRonda.spec.js`. |

### Ronda 4 — Flechas, punteros y textos de la barra de mesa

| PR | Merge SHA | Apartados | Qué cambia |
|---|---|---|---|
| **#13** | `55b54a23` | 1, 2, 3 | `VisBranch.getArrowTransform()` devuelve `''` cuando hay `layoutOverride` (sin rotación de `-35°`) y `getArrowPath()` usa `tailLength = ov ? 12 : 49`; `arrowBoxes` ajustado al recorrido horizontal real. `arrowMode: 'none'` dibuja un puntero triangular corto del color de la etiqueta hacia el círculo del commit. Barra de mesa en modo incrustado: «Tu mesa: **sin cambios**» y «En la próxima foto: **nada todavía**» (sin cambios en modo normal). Test `__tests__/cuartaRonda.spec.js`. |

### Ronda 5 — Códigos de estado, deshacer completo y paridad Git 2.56.1 (solo modo incrustado)

| PR | Rama / Merge | Bloques | Qué cambia |
|---|---|---|---|
| **#15** | `feat/quinta-ronda` | 1, 2, 3, 4 | **Bloque 1:** nuevo `src/js/util/embeddedStatus.js` y campos `resultado`, `codigo` (22 códigos exactos) y `deshacibles` en `lgb:orden`. **Bloque 2:** `undoBookkeeping` soporta `alwaysOnChange` + `undoCounts` para deshacer conflictos/errores que cambian el árbol sin desincronizar `gitCommandsIssued`; `editFileCommand()` guarda snapshots para deshacer `editar`; nuevo mensaje `lgb:estado` (`arbol`, `resuelto`, `deshacibles`) tras `curso:deshacer` y `curso:reiniciar`; `syncSolvedFromCurrentTree()` vuelve `resuelto` a `false` al deshacer tras resolver (y re-envía `lgb:resuelto` al volver a resolver). **Bloque 3 (Git 2.56.1):** `git add` a secas no mete nada (`Nothing specified, nothing added.`, `parametros`), `git add <archivo>` sin cambios no da error (`archivo-sin-cambios`), `git commit` mid-rebase guarda el commit (`currentCommitted`) y `rebase --continue` sigue con el resto, `git switch -c <existente>` dice `fatal: a branch named '...' already exists` (`rama-ya-existe`), `git push` en detached HEAD dice `fatal: You are not currently on a branch.` (`operacion-a-medias`), `git pull` sin tracking dice `There is no tracking information for the current branch.` (`sin-rastreo`), `validateArgBounds()` quita el `with ` sobrante en `git merge` sin args. **Bloque 4:** `editar` rechaza archivos inexistentes (`archivo-no-existe`) sin crear ni abrir modal; sin aviso `already-solved` en modo incrustado. Test `__tests__/quintaRonda.spec.js`. |

### Ronda 6 — Idiomas y correcciones del motor (PR #16, `fix/sexta-ronda`)

**Idiomas**

- `edit <archivo>` abre el editor igual que `editar <archivo>`. Las dos valen en cualquier idioma; al pulsar un archivo se escribe `editar` en español y `edit` en los demás (`src/js/util/editCommand.js`).
- Los `codigo` de `lgb:orden` ya no dependen del idioma: los mensajes traducidos se reconocen por su clave (`intl.isMessage()`), no por su texto en español.
- `git status`, `log`, `diff` y `show` llevan siempre `codigo: null` cuando no fallan. Antes, `git status` podía dar `nada-que-guardar`.
- Los textos que estaban fijos en español pasan a `strings.js` (`en_US` y `es_ES`): rótulos, mesa, editor, barra de sintaxis y sus pistas, avisos y nombres accesibles. El inglés sigue el glosario de `TRADUCCION.md` del curso. Los demás idiomas muestran el inglés hasta que se traduzcan.
- Si un idioma y su respaldo no tienen una cadena, sale en inglés en vez de «sin traducir».

**Motor**

- El indicador `(main|MERGING) $` se actualiza al deshacer y al reiniciar.
- Con `archivos`: `reset --hard` limpia la mesa y cancela lo que esté a medias (sin argumento usa `HEAD`), `commit --amend` y `rebase -i` conservan el contenido, y `rebase` rechaza cambios preparados y no copia los merges.
- `revert --continue` sigue usando `-C3`, y `rebase` admite commits llamados `-C2` (antes lanzaba una excepción).
- Sin `archivos`, `stash pop` devuelve los cambios.

**Textos de la práctica (`textos`)**

- Campo opcional del JSON de la práctica que sustituye cualquier texto del simulador, por clave: `"textos": { "mesa-working": "La teva taula" }`. Va por encima de `strings.js` y sirve también para idiomas que el simulador no tiene (`locale=ca`).
- Lo que no se mande sale como siempre: en el idioma activo o en inglés. Una clave desconocida, un texto vacío o uno al que le falte o le sobre un hueco (`{file}`) se ignora, con un aviso en la consola.
- Los `codigo` siguen saliendo igual con mensajes propios.
- El catálogo se publica en `build/textos.json`: cada clave con `nota`, `es`, `en` y `huecos`. Sin compilar: `node scripts/practiceTexts.js`. **Sus claves son parte del contrato: no se renombran sin avisar.**
- No llevan clave los mensajes que imitan a Git (`CONFLICT…`, `fatal: …`), que salen en inglés, ni las órdenes `edit` y `editar`.

Test: `__tests__/sextaRonda.spec.js`.

### Qué NO se ha tocado respecto a `upstream/main`
- Los 36 niveles originales (`src/levels/`), `vite.config.mjs` (el `--base` va en los scripts), `yarn.lock` y `LICENSE.md`.

---

## 3. Contrato con `git-curso`

- **URL incrustada:** `learnGitBranching/index.html?locale=es_ES&practica=<id>&incrustado=1`
- **Origen de las prácticas:** `../practicas/<id>.json` (`credentials: 'same-origin'`, `cache: 'no-cache'`).
- **Campos mínimos del JSON:** `goalTreeString` y `solutionCommand`. Extensiones del fork: `comandosSugeridos`, `sinRamas`, `sinSeguimiento`, `protegidas`, `estricto`, `archivos`, `comparar` (con `mesa` y recorte de líneas vacías), `direccion: "horizontal"`, `sinClonar`, `revertPrefijo` y `textos`. Sus textos (`etiqueta`, `sintaxis`, mensajes de commit, archivos) se muestran tal cual: van ya en el idioma de la práctica.
- **Puente `postMessage` (mismo origen):**
  - Simulador → curso: `lgb:listo`, `lgb:error`, `lgb:orden` (`error`, `resultado`, `codigo`, `arbol`, `resuelto`, `deshacibles`), `lgb:estado` (`arbol`, `resuelto`, `deshacibles`), `lgb:resuelto`, `lgb:salir`.
  - Curso → simulador: `curso:reiniciar`, `curso:deshacer`, `curso:escribir`, `curso:equipo`.
- **Comandos de desarrollo y build con Bun:**
  ```sh
  bun install              # instala sin requerir yarn (migra yarn.lock)
  bun run dev              # http://localhost:5174/learnGitBranching/
  bun run build:incrustado # generate + vite build --base=./ + postbuild (incluye LICENSE.md)
  bun run build:fast       # generate + vite build --base=/learnGitBranching/ + postbuild
  bun run test             # Jasmine (587 specs)
  bun run lint             # ESLint (0 errores)
  ```

---

## 4. Verificación actual

- **Jasmine:** 587 specs, 0 fallos.
- **ESLint:** 0 errores (9 warnings preexistentes `no-dupe-keys` en `src/levels/remote/`).
- **`build:incrustado`:** OK (`build/LICENSE.md` presente).
- **E2E en navegador dentro de `<iframe>`:**
  - Segunda ronda (`aa5dfe87`): las 23 prácticas reales de `git-curso` resueltas en Chromium y Firefox sin errores en consola y con `axe-core` limpio; ~4900 pasos en 360 partidas al azar contra Git real.
  - Tercera ronda (`e0c50ffb`): comprobada en Chromium y Firefox sobre las 6 prácticas reales sin solapes de ramas ni círculos.
  - Cuarta ronda (`55b54a23`): comprobada en Chromium (`1200×850`) sobre escenarios de 2 y 3 carriles con flechas rectas, punteros en etiquetas desplazadas y textos «sin cambios» / «nada todavía», 0 errores en consola.
  - Quinta ronda (`feat/quinta-ronda`): comprobada en Chromium (`1200×850`) — `resultado`/`codigo`/`deshacibles` en `lgb:orden`, `editar` rechazando archivos inexistentes, `git add` a secas y sin cambios, `curso:deshacer` sobre conflicto y sobre `editar` emitiendo `lgb:estado`, sin aviso `already-solved`, y vuelta a `resuelto: false` con re-emisión de `lgb:resuelto` al volver a resolver.
  - Sexta ronda (`fix/sexta-ronda`): comprobada en Chromium en `en_US`, `es_ES` y `fr_FR` con una práctica de prueba, sin errores en consola. Con el curso en `2a595ad`, en una copia con este simulador: sus 586 tests y las 96 pruebas de `ordenador.e2e.ts`, con las 23 prácticas resueltas en Chromium, Firefox y pantalla mínima sin movimiento.
