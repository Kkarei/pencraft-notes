const { suite, assert, FakeBackend, FakeDrive } = require('../harness');
const U1 = { id: 'user-1', email: 'one@example.com' };
suite('Device session', (test) => {
  test('computeLogoutRisk counts pending and vault items', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'V', inVault: true }], notes: [{ title: 'a' }, { title: 'v', inVault: true }, { title: 'w', folderId: 'f0' }] });
    const r = await d.eval(() => computeLogoutRisk());
    assert.equal(r.hasVaultContent, true); assert.equal(r.vaultNoteCount, 2); assert.equal(r.vaultFolderCount, 1); assert.equal(r.isConnected, false);
  });
  test('logout asks for confirmation AND typed LOGOUT; cancelling changes nothing', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'keep' }] });
    d.dialogAnswer = false; await d.eval(() => logoutAndClearDevice()); await d.wait(300);
    assert.equal(await d.eval(() => notes.length), 1);
  });
  test('wrong typed word cancels logout', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'keep' }] }); d.promptAnswer = 'logout';
    await d.eval(() => logoutAndClearDevice()); await d.wait(300); assert.equal(await d.eval(() => notes.length), 1);
  });
  test('logout wipes notes, snapshots, localStorage, session; syncs first when connected', async ({ device }) => {
    const b = new FakeBackend(); const d = await device({ session: U1, backend: b }); await d.wait(400);
    await d.seed({ notes: [{ id: 'A', title: 'unsynced' }] }); await d.eval(() => idbStorage.writeSnapshot('x'));
    await d.eval(() => { logoutAndClearDevice(); }); await d.page.waitForTimeout(2500); await d.ready();
    assert.equal(b.rows('notes').find(r => r.id === 'A') && 'pushed', 'pushed', 'final sync did not push before wipe');
    const r = await d.eval(async () => ({ n: notes.length, snaps: (await idbStorage.getSnapshots()).length, ls: Object.keys(localStorage).filter(k => /pencraft|shadow_/.test(k)), modal: document.getElementById('recoveryModal').classList.contains('open') }));
    assert.equal(r.n, 0); assert.equal(r.snaps, 0, 'snapshots survived logout'); assert.deepEqual(r.ls.filter(k => !/pencraft_theme/.test(k)), [], 'localStorage leftovers: ' + r.ls); assert.equal(r.modal, false);
    assert.equal(d.session, null);
  });
  test('offline logout warns that unsynced data will be lost', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'a' }] }); d.dialogAnswer = false; await d.eval(() => logoutAndClearDevice());
    assert.match(d.dialogs[0], /not connected to cloud backup/);
  });
});
suite('Drive backup', (test) => {
  const cfg = { driveClientId: 'test-client.apps.googleusercontent.com' };
  test('unconfigured by default (placeholder client id)', async ({ device }) => {
    const d = await device(); assert.equal(await d.eval(() => driveConfigured), false);
  });
  test('connect → backup uploads snapshot without vault items', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive }); await d.wait(800);
    assert.equal(await d.eval(() => driveConfigured), true);
    await d.seed({ folders: [{ name: 'pub' }, { name: 'vf', inVault: true }], notes: [{ id: 'A', title: 'a' }, { id: 'V', title: 'v', inVault: true }, { id: 'W', title: 'w', folderId: 'f1' }], tasks: [{ id: 'T', title: 't', priority: 'normal', complete: false, created: 1 }] });
    await d.eval(() => connectDrive()); await d.wait(500); await d.eval(() => backupToDrive()); await d.wait(600);
    const snap = JSON.parse(drive.file);
    assert.deepEqual(snap.notes.map(n => n.id), ['A']); assert.deepEqual(snap.folders.map(f => f.name), ['pub']); assert.equal(snap.tasks.length, 1);
    assert.equal(await d.eval(() => driveState.status), 'connected');
  });
  test('second backup reuses the token and PATCHes the same file', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive }); await d.wait(800);
    await d.eval(() => connectDrive()); await d.wait(400); await d.eval(() => backupToDrive()); await d.wait(300); await d.eval(() => backupToDrive()); await d.wait(400);
    assert.ok(drive.requests.some(r => r.startsWith('POST')), 'no create'); assert.ok(drive.requests.some(r => r.startsWith('PATCH')), 'no update');
  });
  test('restore merges snapshot into local data and never deletes local notes', async ({ device }) => {
    const drive = new FakeDrive(); drive.file = JSON.stringify({ notes: [{ id: 'R', title: 'remote', content: '', folderId: null, archived: false, deletedAt: null, tags: [], pinned: false, created: 1, modified: 1 }], folders: [], tasks: [], maps: [], trackers: [] });
    const d = await device({ ...cfg, drive }); await d.wait(800); await d.seed({ notes: [{ id: 'L', title: 'local only' }] });
    await d.eval(() => restoreFromDrive()); await d.wait(800);
    assert.deepEqual(await d.eval(() => notes.map(n => n.id).sort()), ['L', 'R']);
  });
  test('restore with no backup shows a message and changes nothing', async ({ device }) => {
    const d = await device({ ...cfg }); await d.wait(800); await d.seed({ notes: [{ title: 'x' }] }); await d.eval(() => restoreFromDrive()); await d.wait(500);
    assert.match(await d.page.innerText('#toasts'), /No backup found/); assert.equal(await d.eval(() => notes.length), 1);
  });
  test('corrupt backup file fails gracefully', async ({ device }) => {
    const drive = new FakeDrive(); drive.file = '{not json';
    const d = await device({ ...cfg, drive }); await d.wait(800); await d.seed({ notes: [{ title: 'x' }] }); await d.eval(() => restoreFromDrive()); await d.wait(600);
    assert.match(await d.page.innerText('#toasts'), /Restore failed/); assert.equal(await d.eval(() => notes.length), 1);
  }, { allowErrors: true });
  test('upload failure sets sync_failed without losing data', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive, driveHandler: async (route) => { const u = route.request().url(); if (/upload/.test(u)) return route.fulfill({ status: 500, json: { error: { message: 'boom' } } }); return route.fulfill({ json: { files: [], email: 'e@x' } }); } });
    await d.wait(800); await d.seed({ notes: [{ title: 'x' }] }); await d.eval(() => connectDrive()); await d.wait(300); await d.eval(() => backupToDrive()); await d.wait(500);
    assert.equal(await d.eval(() => driveState.status), 'sync_failed'); assert.equal(await d.eval(() => notes.length), 1);
  }, { allowErrors: true });
  test('restoring a snapshot with cyclic folders does not freeze the app', async ({ device }) => {
    const drive = new FakeDrive(); drive.file = JSON.stringify({ notes: [{ id: 'N', title: 'n', content: '', folderId: 'A', created: 1, modified: 1 }], folders: [{ id: 'A', name: 'A', parentId: 'B', created: 1, modified: 1 }, { id: 'B', name: 'B', parentId: 'A', created: 1, modified: 1 }] });
    const d = await device({ ...cfg, drive }); await d.wait(800);
    const res = await Promise.race([d.eval(() => restoreFromDrive().then(() => 'done')), new Promise(r => setTimeout(() => r('HANG'), 6000))]);
    assert.notEqual(res, 'HANG', 'UI thread froze on a folder cycle from a backup');
  }, { allowErrors: true });
});
