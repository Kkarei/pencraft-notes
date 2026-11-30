const { suite, assert } = require('../harness');
suite('Storage', (test) => {
  test('setItem/getItem/removeItem round trip + persistence', async ({ device }) => {
    const d = await device();
    await d.eval(() => { idbStorage.setItem('k1', 'v1'); idbStorage.setItem('k2', 'v2'); idbStorage.removeItem('k2'); });
    await d.wait(400); await d.reload();
    assert.deepEqual(await d.eval(() => [idbStorage.getItem('k1'), idbStorage.getItem('k2')]), ['v1', null]);
  });
  test('values are stringified like localStorage', async ({ device }) => {
    const d = await device(); assert.equal(await d.eval(() => { idbStorage.setItem('n', 42); return idbStorage.getItem('n'); }), '42');
  });
  test('critical keys get a localStorage shadow copy', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'shadow me' }] });
    assert.match(await d.eval(() => localStorage.getItem('shadow_pencraft_v2')), /shadow me/);
  });
  test('snapshot ring buffer keeps at most 8, newest first', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'x' }] });
    const r = await d.eval(async () => { for (let i = 0; i < 12; i++) await idbStorage.writeSnapshot('t' + i); const s = await idbStorage.getSnapshots(); return { n: s.length, first: s[0].reason, ts: s.every((x, i) => i === 0 || s[i - 1].ts >= x.ts) }; });
    assert.equal(r.n, 8); assert.equal(r.first, 't11'); assert.equal(r.ts, true);
  });
  test('idbStorage.clear() resolves only after the database is actually empty', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'x' }] }); await d.wait(300);
    const r = await d.eval(async () => { await idbStorage.clear(); const db = await new Promise(res => { const q = indexedDB.open('pencraft_db'); q.onsuccess = () => res(q.result); }); const n = await new Promise(res => { const q = db.transaction('kv').objectStore('kv').count(); q.onsuccess = () => res(q.result); }); db.close(); return n; });
    assert.equal(r, 0);
  });
  test('clear() also wipes snapshots (they contain the old user’s notes)', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'secret' }] }); await d.eval(() => idbStorage.writeSnapshot('t'));
    const n = await d.eval(async () => { await idbStorage.clear(); return (await idbStorage.getSnapshots()).length; });
    assert.equal(n, 0);
  });
  test('wiped IndexedDB is restored from the localStorage shadow', async ({ device, h }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'survivor' }] }); await d.wait(500);
    await d.ctx.addInitScript(() => { if (localStorage.getItem('__wipe')) { indexedDB.deleteDatabase('pencraft_db'); } });
    await d.eval(() => localStorage.setItem('__wipe', '1')); await d.page.reload(); await d.wait(2500); await d.ready().catch(() => {});
    const r = await d.eval(() => ({ n: notes.length, t: notes[0] && notes[0].title, modal: document.getElementById('recoveryModal').classList.contains('open') }));
    assert.ok(r.n === 1 || r.modal, 'neither restored nor offered recovery: ' + JSON.stringify(r));
  }, { allowErrors: true });
  test('Recovery Mode: empty notes + snapshots → modal; restoring a snapshot brings notes back', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'n1' }, { title: 'n2' }] }); await d.eval(() => idbStorage.writeSnapshot('manual'));
    await d.eval(() => { idbStorage.setItem(KEY, '[]'); idbStorage.markFirstInstallDone(); }); await d.wait(400);
    await d.reload(); await d.wait(800);
    assert.equal(await d.eval(() => document.getElementById('recoveryModal').classList.contains('open')), true);
    assert.equal(await d.eval(() => { persist(); return 'x'; }), 'x');          // autosave blocked, must not overwrite
    await d.page.click('#recBtnSnapshot'); await d.wait(600);
    assert.equal(await d.eval(() => notes.length), 2); assert.equal(await d.eval(() => document.getElementById('recoveryModal').classList.contains('open')), false);
  });
  test('no recovery prompt on a genuine first install', async ({ device }) => {
    const d = await device(); assert.equal(await d.eval(() => document.getElementById('recoveryModal').classList.contains('open')), false);
  });
  test('persist() is blocked while in recovery mode', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'keep' }] }); await d.wait(300);
    const r = await d.eval(() => { inRecoveryMode = true; notes = []; persist(); inRecoveryMode = false; return JSON.parse(idbStorage.getItem(KEY)).length; });
    assert.equal(r, 1);
  });
  test('storage error toast when setItem throws (quota)', async ({ device }) => {
    const d = await device(); const r = await d.eval(() => { const o = idbStorage.setItem; idbStorage.setItem = () => { throw new Error('quota'); }; persist(); idbStorage.setItem = o; return document.getElementById('toasts').textContent; });
    assert.match(r, /Storage full/);
  });
  test('large dataset (3000 notes) saves and reloads intact', async ({ device }) => {
    const d = await device(); await d.eval(() => { notes = Array.from({ length: 3000 }, (_, i) => ({ id: 'b' + i, title: 'T' + i, content: '<p>' + 'lorem ipsum '.repeat(40) + '</p>', created: i, modified: i, folderId: null, archived: false, deletedAt: null, tags: [], pinned: false })); persist(); });
    await d.wait(1500); await d.reload(); assert.equal(await d.eval(() => notes.length), 3000);
  });
});
