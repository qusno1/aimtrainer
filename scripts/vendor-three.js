// Copies the three.js ESM build out of node_modules into vendor/ so the site is
// self-contained: no bundler, no CDN, works offline and on any static host.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = join(root, 'node_modules', 'three', 'build');
const to = join(root, 'vendor');

// three.module.min.js imports './three.core.min.js', so both must ship together.
const files = ['three.module.min.js', 'three.core.min.js'];

mkdirSync(to, { recursive: true });
for (const f of files) {
  copyFileSync(join(from, f), join(to, f));
  console.log(`vendored ${f}`);
}
