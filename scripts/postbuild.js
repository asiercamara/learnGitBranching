/**
 * Post-build step for the Vite pipeline.
 *
 * Vite emits index.html + hashed assets into ./build. The site (GitHub Pages,
 * Docker/nginx image) additionally expects the static `assets/` and
 * `generatedDocs/` directories to sit alongside index.html, which the old
 * previous builds used to copy over.
 */
const { cpSync, existsSync } = require('fs');
const { basename, join } = require('path');

const buildDir = join(__dirname, '..', 'build');
const excludedAssets = new Set(['biteRead.png', 'waitingFor.png']);

for (const dir of ['assets', 'generatedDocs']) {
  const srcDir = join(__dirname, '..', dir);
  if (existsSync(srcDir)) {
    cpSync(srcDir, join(buildDir, dir), {
      recursive: true,
      filter: (src) => dir !== 'assets' || !excludedAssets.has(basename(src)),
    });
    console.log(`Copied ${dir}/ into build/`);
  }
}
