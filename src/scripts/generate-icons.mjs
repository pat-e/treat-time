/** Writes the icons of the website into public/icons. Run with `npm run icons`. */
import fs from 'node:fs';
import path from 'node:path';
import { renderPng, renderSvg } from './icon-art.mjs';

const OUT = path.resolve(import.meta.dirname, '../public/icons');

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'icon.svg'), renderSvg());
for (const [name, size] of [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
]) {
  fs.writeFileSync(path.join(OUT, name), renderPng(size));
  console.log(`${name} (${size}×${size})`);
}
