#!/usr/bin/env node
/* Verifies js/manifest.js ↔ files on disk ↔ <link> tags in index.html.
   Run before every deploy:  node tools/check-manifest.js
   (A missing file makes the service worker's cache.addAll() fail, which breaks offline install.) */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
global.self = global;
require(path.join(root, 'js/manifest.js'));
const M = self.PENCRAFT_MANIFEST;
let bad = 0; const fail = (m) => { console.error('✖', m); bad++; };

for (const f of [...M.css, ...M.js]) if (!fs.existsSync(path.join(root, f))) fail('listed but missing on disk: ' + f);
if (new Set(M.js).size !== M.js.length) fail('duplicate entries in manifest js');

const onDisk = (dir) => fs.readdirSync(path.join(root, dir), { recursive: true })
  .filter((f) => f.endsWith('.' + dir)).map((f) => dir + '/' + f.split(path.sep).join('/'));
const skip = new Set(['js/manifest.js', 'js/boot.js']);
for (const f of onDisk('js')) if (!skip.has(f) && !M.js.includes(f)) fail('on disk but NOT in manifest (will never load): ' + f);
for (const f of onDisk('css')) if (!M.css.includes(f)) fail('css on disk but NOT in manifest: ' + f);

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const links = [...html.matchAll(/<link rel="stylesheet" href="(css\/[^"]+)"/g)].map((m) => m[1]);
if (JSON.stringify(links) !== JSON.stringify(M.css)) fail('index.html <link> order differs from manifest css order');

console.log(bad ? `\n${bad} problem(s)` : `✔ manifest ok — ${M.js.length} js, ${M.css.length} css, version ${M.version}`);
process.exit(bad ? 1 : 0);
