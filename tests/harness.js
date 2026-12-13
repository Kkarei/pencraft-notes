/* Pencraft test harness — Playwright + a static server + fake Supabase/Drive backends.
   Run:  node tests/run.js [filter]        (needs `playwright` + a Chromium)
   Env:  PW_CHROMIUM=/path/to/chrome  (optional)   PENCRAFT_ROOT=/path/to/build (default: project root) */
const http = require('http'), fs = require('fs'), path = require('path');
const pw = require('playwright');
const assert = require('node:assert/strict');

const ROOT = process.env.PENCRAFT_ROOT || path.join(__dirname, '..');
const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.png':'image/png' };

function serve(root) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(root, p);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(f).pipe(res);
    }).listen(0, '127.0.0.1', () => resolve({ srv, url: 'http://127.0.0.1:' + srv.address().port }));
  });
}

/* ── Fake Supabase backend (shared by devices so multi-device sync can be tested) ── */
class FakeBackend {
  constructor() { this.tables = {}; this.log = []; this.fail = []; }
  rows(t) { return this.tables[t] || (this.tables[t] = []); }
  failNext(table, op, message = 'injected failure') { this.fail.push({ table, op, message }); }
  exec(session, q) {
    this.log.push(`${q.table}.${q.op}`);
    const i = this.fail.findIndex(f => f.table === q.table && f.op === q.op);
    if (i >= 0) { const f = this.fail.splice(i, 1)[0]; return { data: null, error: { message: f.message } }; }
    if (!session) return { data: null, error: { message: 'not authenticated' } };
    const T = this.rows(q.table);
    const match = (r) => q.filters.every(([k, c, v]) => k === 'eq' ? r[c] === v : k === 'in' ? v.includes(r[c]) : k === 'gt' ? r[c] > v : true);
    if (q.op === 'select') return { data: T.filter(r => r.user_id === session.user.id && match(r)).map(r => ({ ...r })), error: null };
    if (q.op === 'upsert') {
      for (const row of [].concat(q.rows)) {
        if (row.user_id && row.user_id !== session.user.id) return { data: null, error: { message: 'RLS violation' } };
        const k = T.findIndex(r => r.id === row.id);
        if (k >= 0) T[k] = { ...T[k], ...row }; else T.push({ ...row });
      }
      return { data: null, error: null };
    }
    if (q.op === 'delete') { this.tables[q.table] = T.filter(r => !(r.user_id === session.user.id && match(r))); return { data: null, error: null }; }
    return { data: null, error: { message: 'unsupported ' + q.op } };
  }
}
const SUPABASE_STUB = `
window.supabase = { createClient() {
  const listeners = []; window.__sbEmit = (ev, s) => listeners.forEach(cb => cb(ev, s));
  function builder(table) {
    const q = { table, op: 'select', filters: [], rows: null };
    const b = {
      select() { return b; }, upsert(rows) { q.op = 'upsert'; q.rows = rows; return b; }, delete() { q.op = 'delete'; return b; },
      eq(c, v) { q.filters.push(['eq', c, v]); return b; }, in(c, v) { q.filters.push(['in', c, v]); return b; }, gt(c, v) { q.filters.push(['gt', c, v]); return b; },
      then(res, rej) { return window.__sbExec(q).then(res, rej); }
    }; return b;
  }
  return {
    auth: {
      getSession: async () => ({ data: { session: await window.__sbSession() } }),
      getUser: async () => { const s = await window.__sbSession(); return { data: { user: s ? s.user : null }, error: null }; },
      onAuthStateChange(cb) { listeners.push(cb); /* real supabase-js v2 emits INITIAL_SESSION as soon as a listener registers */ setTimeout(async () => cb('INITIAL_SESSION', await window.__sbSession()), 0); return { data: { subscription: { unsubscribe() {} } } }; },
      signOut: async () => { await window.__sbSignOut(); listeners.forEach(cb => cb('SIGNED_OUT', null)); return { error: null }; },
      signInWithOAuth: async () => { window.__oauthCalls = (window.__oauthCalls || 0) + 1; return { error: null }; },
    },
    from: builder,
  };
} };`;
const GOOGLE_STUB = `
window.google = { accounts: { oauth2: {
  initTokenClient(cfg) {
    const c = { callback: cfg.callback, requestAccessToken(opts) {
      window.__tokenRequests = (window.__tokenRequests || 0) + 1; (window.__tokenOpts = window.__tokenOpts || []).push(opts || {});
      const mode = window.__gisMode || 'ok';   // ok | access_denied | popup_closed | popup_failed_to_open | hang
      setTimeout(() => {
        if (mode === 'ok') c.callback({ access_token: window.__gisToken || 'fake-token', expires_in: window.__gisExpires || 3600 });
        else if (mode === 'access_denied') c.callback({ error: 'access_denied' });
        else if (mode === 'hang') { /* never answers */ }
        else cfg.error_callback && cfg.error_callback({ type: mode });
      }, 10);
    } };
    return c;
  },
  revoke(t, cb) { window.__revoked = t; cb && cb(); } } } };`;

/* ── Fake Google Drive (appDataFolder single file) ── */
class FakeDrive { constructor() { this.file = null; this.requests = []; this.validToken = 'fake-token'; this.uploads = 0; } }

/* read a file from an installed npm package without relying on its "exports" map */
function vendor(pkg, file) {
  const dirs = [...module.paths, ...(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)];
  for (const d of dirs) { const f = path.join(d, pkg, file); if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8'); }
  throw new Error('install dev deps: npm i -D playwright jszip marked  (missing ' + pkg + ')');
}

class Harness {
  static async start() {
    const h = new Harness();
    h.browser = await pw.chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
    const s = await serve(ROOT); h.srv = s.srv; h.url = s.url;
    h.jszip = vendor('jszip', 'dist/jszip.min.js');
    h.marked = vendor('marked', 'lib/marked.umd.js');
    return h;
  }
  async stop() { await this.browser.close(); this.srv.close(); }

  /* opts: session {id,email}|null · backend FakeBackend · drive FakeDrive · driveClientId · permanent (keep ctx between reloads) */
  async device(opts = {}) {
    const ctx = await this.browser.newContext({ serviceWorkers: 'block', acceptDownloads: true, viewport: { width: 1280, height: 800 } });
    const dev = { ctx, errors: [], logs: [], dialogs: [], session: opts.session ? { user: { id: opts.session.id, email: opts.session.email } } : null, downloads: [] };
    dev.backend = opts.backend || new FakeBackend(); dev.drive = opts.drive || new FakeDrive();
    await ctx.exposeFunction('__sbExec', (q) => dev.backend.exec(dev.session, q));
    await ctx.exposeFunction('__sbSession', () => dev.session);
    await ctx.exposeFunction('__sbSignOut', () => { dev.session = null; });
    await ctx.route('**/*', async (route) => {
      const u = route.request().url();
      if (u.startsWith(this.url)) {
        if (opts.driveClientId && u.endsWith('/js/config.js')) {
          const body = fs.readFileSync(path.join(ROOT, 'js/config.js'), 'utf8').replace(/YOUR_GOOGLE_CLIENT_ID/g, opts.driveClientId);
          return route.fulfill({ status: 200, contentType: 'text/javascript', body });
        }
        return route.continue();
      }
      if (/jszip/i.test(u)) return route.fulfill({ contentType: 'text/javascript', body: this.jszip });
      if (/marked/i.test(u)) return route.fulfill({ contentType: 'text/javascript', body: this.marked });
      if (/supabase-js/i.test(u)) return route.fulfill({ contentType: 'text/javascript', body: SUPABASE_STUB });
      if (/accounts\.google\.com\/gsi/i.test(u)) return route.fulfill({ contentType: 'text/javascript', body: GOOGLE_STUB });
      if (/googleapis\.com/i.test(u)) return opts.driveHandler ? opts.driveHandler(route, dev.drive) : this._drive(route, dev.drive);
      return route.abort();
    });
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    page.on('pageerror', e => dev.errors.push(String(e)));
    page.on('console', m => { dev.logs.push(m.type() + ': ' + m.text()); if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) dev.errors.push('console.error: ' + m.text()); });
    page.on('dialog', d => { dev.dialogs.push(d.message()); if (dev.dialogAnswer === false) return d.dismiss(); return d.type() === 'prompt' ? d.accept(dev.promptAnswer || 'LOGOUT') : d.accept(); });
    dev.page = page;
    dev.goto = async (qs = '') => { await page.goto(this.url + '/' + qs); await dev.ready(); };
    dev.reload = async () => { await page.reload(); await dev.ready(); };
    dev.ready = async () => {
      await page.waitForFunction(() => window.__PENCRAFT_BOOT__ && (window.__PENCRAFT_BOOT__.readyMs != null || window.__PENCRAFT_BOOT__.failed), null, { timeout: 40000 });
      const f = await page.evaluate(() => window.__PENCRAFT_BOOT__.failed && String(window.__PENCRAFT_BOOT__.failed.error));
      if (f) throw new Error('boot failed: ' + f);
      await page.waitForTimeout(150);
    };
    dev.eval = (fn, arg) => page.evaluate(fn, arg);
    dev.wait = (ms) => page.waitForTimeout(ms);
    dev.settle = async (ms = 400) => { await page.waitForTimeout(ms); };
    dev.close = () => ctx.close();
    /* seed({notes,folders,tasks,maps,trackers}) — replaces data through the app's own persistence, then re-renders */
    dev.seed = (data) => page.evaluate((d) => {
      const mk = (n, i) => Object.assign({ id: 'n' + i + '_' + Math.random().toString(36).slice(2, 6), title: '', content: '', created: Date.now() - i, modified: Date.now() - i, dateTime: Date.now(), dateMode: 'auto', folderId: null, archived: false, deletedAt: null, tags: [], pinned: false }, n);
      if (d.folders) { folders = d.folders.map((f, i) => Object.assign({ id: 'f' + i, name: 'F' + i, parentId: null, color: null, icon: 'folder', pinned: false, order: i, created: Date.now(), modified: Date.now() }, f)); persistFolders(); }
      if (d.notes) { notes = d.notes.map(mk); persist(); }
      if (d.tasks) { tasks = d.tasks; persistTasks(); }
      if (d.maps) { maps = d.maps; persistMaps(); }
      if (d.trackers) { trackers = d.trackers; persistTrackers(); }
      renderList(); renderFolderTree(); if (cur === null) renderHome();
    }, data);
    await dev.goto();
    return dev;
  }
  async _drive(route, drive) {
    const req = route.request(), u = req.url(), m = req.method();
    drive.requests.push(m + ' ' + u.replace(/\?.*/, ''));
    if (/googleapis\.com\/(drive|upload)/.test(u) && (req.headers().authorization || '') !== 'Bearer ' + drive.validToken)
      return route.fulfill({ status: 401, json: { error: { code: 401, message: 'Invalid Credentials' } } });
    if (m === 'GET' && /\/drive\/v3\/files\?/.test(u)) return route.fulfill({ json: { files: drive.file ? [{ id: 'f1', name: 'pencraft-backup.json' }] : [] } });
    if (m === 'GET' && /\/files\/f1\?alt=media/.test(u)) return route.fulfill({ contentType: 'application/json', body: drive.file });
    if ((m === 'POST' || m === 'PATCH') && /upload\/drive\/v3\/files/.test(u)) { const b = req.postData() || ''; const m = b.match(/Content-Type: application\/json\r\n\r\n([\s\S]*?)\r\n--pencraft\d+--/); drive.file = m ? m[1] : b; drive.raw = b; drive.uploads++; return route.fulfill({ json: { id: 'f1' } }); }
    if (/userinfo|about/.test(u)) return route.fulfill({ json: { email: 'drive@example.com', user: { emailAddress: 'drive@example.com' } } });
    return route.fulfill({ status: 404, body: 'unhandled ' + u });
  }
}

/* ── tiny runner ── */
const registry = [];
function suite(name, fn) { registry.push({ name, fn }); }
module.exports = { Harness, FakeBackend, FakeDrive, assert, suite, registry, ROOT };
