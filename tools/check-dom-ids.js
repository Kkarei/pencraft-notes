#!/usr/bin/env node
/* Static check: every literal id used via $('x') / getElementById('x') must exist in index.html or be
   created in a JS template (id="x"). A missing id is a latent "cannot read properties of null" crash. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'); global.self = global; require(path.join(root, 'js/manifest.js'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const have = new Set([...html.matchAll(/\bid=["']([^"'$\{]+)["']/g)].map(m => m[1]));
const used = new Map();
for (const f of self.PENCRAFT_MANIFEST.js) {
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  for (const m of src.matchAll(/\bid=["']([A-Za-z0-9_\-]+)["']/g)) have.add(m[1]);                      // ids created by templates
  for (const m of src.matchAll(/\.id\s*=\s*['"]([A-Za-z0-9_\-]+)['"]/g)) have.add(m[1]);                // el.id = 'x'
  src.split('\n').forEach(line => {
    for (const m of line.matchAll(/(?:\$|getElementById)\(\s*['"]([A-Za-z0-9_\-]+)['"]\s*\)/g)) {
      if (new RegExp('if\\s*\\(\\s*(?:\\$|document\\.getElementById)\\(\\s*[\'"]' + m[1] + '[\'"]').test(line)) continue;   // guarded optional element
      if (!used.has(m[1])) used.set(m[1], f);
    }
  });
}
const missing = [...used].filter(([id]) => !have.has(id));
missing.forEach(([id, f]) => console.error(`✖ #${id} is used in ${f} but not defined anywhere`));
console.log(missing.length ? `\n${missing.length} missing id(s)` : `✔ all ${used.size} DOM ids referenced from JS exist`);
process.exit(missing.length ? 1 : 0);
