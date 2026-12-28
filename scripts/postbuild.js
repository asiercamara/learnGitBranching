/**
 * Post-build step for the Vite pipeline.
 *
 * Vite emits index.html + hashed assets into ./build. The site (GitHub Pages,
 * Docker/nginx image) additionally expects the static `assets/` and
 * `generatedDocs/` directories to sit alongside index.html, which the old
 * previous builds used to copy over.
 */
const { cpSync, existsSync, writeFileSync } = require('fs');
const { basename, join } = require('path');
const { getPracticeTexts } = require('./practiceTexts');

const buildDir = join(__dirname, '..', 'build');
const excludedAssets = new Set(['biteRead.png', 'waitingFor.png', 'font', 'webfonts']);

const assetsSrc = join(__dirname, '..', 'assets');
if (existsSync(assetsSrc)) {
  cpSync(assetsSrc, join(buildDir, 'assets'), {
    recursive: true,
    filter: (src) => !excludedAssets.has(basename(src)),
  });
  console.log('Copied assets/ into build/');
}

const licenseSrc = join(__dirname, '..', 'LICENSE.md');
if (existsSync(licenseSrc)) {
  cpSync(licenseSrc, join(buildDir, 'LICENSE.md'));
  console.log('Copied LICENSE.md into build/');
}

writeFileSync(join(buildDir, 'textos.json'), JSON.stringify(getPracticeTexts(), null, 2) + '\n');
console.log('Wrote textos.json into build/');
