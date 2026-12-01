const { suite, assert, ROOT } = require('../harness');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

/* Serves `root()` with a 10-minute HTTP cache — what GitHub Pages sends. The directory can be swapped to "deploy". */
function cachingServer(rootRef) {
  return new Promise(res => {
    const srv = http.createServer((q, r) => {
      let p = q.url.split('?')[0]; if (p.endsWith('/')) p += 'index.html';
      const f = path.join(rootRef.dir, p);
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'text/plain', 'Cache-Control': 'max-age=600' }); fs.createReadStream(f).pipe(r);
    }).listen(0, '127.0.0.1', () => res({ srv, url: 'http://127.0.0.1:' + srv.address().port + '/' }));
  });
}
function makeBuild(tag, versionSuffix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-sw-' + tag + '-'));
  fs.cpSync(ROOT, dir, { recursive: true, filter: s => !/[\\/](tests|node_modules|\.git)([\\/]|$)/.test(s) });
  const m = path.join(dir, 'js/manifest.js'); fs.writeFileSync(m, fs.readFileSync(m, 'utf8').replace(/version: '[^']*'/, `version: '${versionSuffix}'`));
  fs.appendFileSync(path.join(dir, 'js/app-core/io/import.js'), `\nwindow.__build='${tag}';\n`);
  return dir;
}
const swContext = async (h) => { const ctx = await h.browser.newContext(); await ctx.route('**/*', r => r.request().url().startsWith('http://127.0.0.1') ? r.continue() : r.abort()); return ctx; };

suite('Service worker', (test) => {
  test('offline reload boots every module from the precache', async ({ h }) => {
    const ref = { dir: makeBuild('A', 'sw-test-offline') }; const { srv, url } = await cachingServer(ref);
    const ctx = await swContext(h); const pg = await ctx.newPage();
    try {
      await pg.goto(url); await pg.waitForFunction(() => navigator.serviceWorker.controller || false, null, { timeout: 15000 }).catch(() => {});
      await pg.evaluate(() => navigator.serviceWorker.ready); await pg.waitForTimeout(1500);
      await ctx.setOffline(true); await pg.reload(); await pg.waitForFunction(() => window.__PENCRAFT_BOOT__ && window.__PENCRAFT_BOOT__.readyMs != null, null, { timeout: 15000 });
      const r = await pg.evaluate(() => ({ failed: !!__PENCRAFT_BOOT__.failed, n: __PENCRAFT_BOOT__.files.length, total: PENCRAFT_MANIFEST.js.length }));
      assert.deepEqual(r, { failed: false, n: r.total, total: r.total });
    } finally { await ctx.close(); srv.close(); }
  });
  test('a deploy reaches users even when the host caches files for 10 minutes', async ({ h }) => {
    const ref = { dir: makeBuild('A', 'sw-test-1') }; const { srv, url } = await cachingServer(ref);
    const ctx = await swContext(h); const pg = await ctx.newPage(); const build = () => pg.evaluate(() => window.__build);
    try {
      await pg.goto(url); await pg.evaluate(() => navigator.serviceWorker.ready); await pg.waitForTimeout(1500);
      assert.equal(await build(), 'A');
      ref.dir = makeBuild('B', 'sw-test-2');                       // "deploy"
      await pg.reload();                                             // a normal visit after the deploy
      await pg.waitForFunction(() => window.__build === 'B', null, { timeout: 20000 }).catch(() => {});   // survives the self-reload
      const seen = await build();
      assert.equal(seen, 'B', 'new build never arrived (stale service-worker cache)');
    } finally { await ctx.close(); srv.close(); }
  });
  test('a controlled page reloads itself into the new build', async ({ h }) => {
    const ref = { dir: makeBuild('A', 'sw-test-3') }; const { srv, url } = await cachingServer(ref);
    const ctx = await swContext(h); const pg = await ctx.newPage();
    try {
      await pg.goto(url); await pg.evaluate(() => navigator.serviceWorker.ready); await pg.waitForTimeout(1200);
      await pg.reload(); await pg.waitForFunction(() => window.__PENCRAFT_BOOT__ && window.__PENCRAFT_BOOT__.readyMs != null); await pg.waitForTimeout(800);   // now controlled
      await pg.evaluate(() => { window.__sameDocument = true; });
      ref.dir = makeBuild('B', 'sw-test-4');
      await pg.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
      await pg.waitForFunction(() => window.__build === 'B', null, { timeout: 15000 });
      assert.equal(await pg.evaluate(() => window.__sameDocument), undefined, 'page was not reloaded');
    } finally { await ctx.close(); srv.close(); }
  });
  test('the running app version is shown in the import dialog', async ({ device }) => {
    const d = await device(); assert.match(await d.eval(() => document.getElementById('appVersion').textContent), /^App version \d{4}-\d{2}-\d{2}\.\d+$/);
  });
});
