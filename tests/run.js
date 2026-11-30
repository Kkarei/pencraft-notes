#!/usr/bin/env node
/* node tests/run.js [name-filter] [--workers=3] [--json=report.json] */
const fs = require('fs'), path = require('path');
const { Harness, registry } = require('./harness');
const args = process.argv.slice(2);
const workers = +(args.find(a => a.startsWith('--workers=')) || '--workers=3').split('=')[1];
const jsonOut = (args.find(a => a.startsWith('--json=')) || '').split('=')[1];
const filter = args.find(a => !a.startsWith('--'));
for (const f of fs.readdirSync(path.join(__dirname, 'specs')).sort()) if (f.endsWith('.js')) require('./specs/' + f);

(async () => {
  const h = await Harness.start();
  const tests = [];
  for (const s of registry) {
    const t = { test: (name, fn, o = {}) => tests.push({ suite: s.name, name, fn, ...o }) };
    s.fn(t.test);
  }
  const todo = tests.filter(t => !filter || (t.suite + ' ' + t.name).toLowerCase().includes(filter.toLowerCase()));
  const results = []; let next = 0, t0 = Date.now();
  async function worker() {
    while (next < todo.length) {
      const t = todo[next++]; const start = Date.now(); let err = null, devs = [];
      const ctxH = { device: async (o) => { const d = await h.device(o); devs.push(d); return d; }, h };
      try {
        await Promise.race([t.fn(ctxH), new Promise((_, rej) => setTimeout(() => rej(new Error('test timeout 45s')), 45000))]);
        if (!t.allowErrors) for (const d of devs) if (d.errors.length) throw new Error('unexpected page errors: ' + d.errors.join(' | ').slice(0, 400));
      } catch (e) { err = e; }
      for (const d of devs) await d.close().catch(() => {});
      const r = { suite: t.suite, name: t.name, ok: !err, ms: Date.now() - start, error: err ? (String(err.message || err).split('\n')[0].slice(0, 200) + (err.code === 'ERR_ASSERTION' && err.actual !== undefined ? '  | actual=' + JSON.stringify(err.actual) + ' expected=' + JSON.stringify(err.expected) : '')).slice(0, 420) : null, known: t.known || null };
      results.push(r);
      console.log((r.ok ? '  ✔ ' : '  ✖ ') + t.suite + ' › ' + t.name + (r.ok ? '' : '\n      ' + r.error));
    }
  }
  await Promise.all(Array.from({ length: workers }, worker));
  await h.stop();
  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(results, null, 1));
  process.exit(failed.length ? 1 : 0);
})();
