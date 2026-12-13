const { suite, assert, FakeDrive } = require('../harness');
const cfg = { driveClientId: 'test-client.apps.googleusercontent.com' };
const N = (o) => Object.assign({ title: 'n', content: '<p>x</p>', created: 1, modified: 1, folderId: null, archived: false, deletedAt: null, tags: [], pinned: false }, o);

suite('Backup & Sync labels', (test) => {
  test('local cards are called Export and Import (no “Backup Now” / “Restore Backup”)', async ({ device }) => {
    const d = await device(); await d.page.click('#navBackupBtn'); await d.wait(300);
    const txt = await d.page.innerText('#backupPanel');
    assert.doesNotMatch(txt, /Backup Now|Restore Backup/); assert.match(txt, /Export/); assert.match(txt, /Import/);
    assert.equal(await d.page.innerText('#btnBackupNow'), 'Export'); assert.equal(await d.page.innerText('#btnRestoreBackup'), 'Import');
  });
  test('Export downloads a zip of all notes', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'one' }] }); await d.page.click('#navBackupBtn'); await d.wait(300);
    const dl = d.page.waitForEvent('download'); await d.page.click('#btnBackupNow'); const w = await dl; assert.match(w.suggestedFilename(), /\.zip$/);
  });
  test('Import opens the import dialog and closes the panel', async ({ device }) => {
    const d = await device(); await d.page.click('#navBackupBtn'); await d.wait(300); await d.page.click('#btnRestoreBackup'); await d.wait(300);
    assert.equal(await d.eval(() => document.getElementById('impModal').classList.contains('open')), true);
    assert.equal(await d.eval(() => document.getElementById('backupPanel').classList.contains('panel-open')), false);
  });
});

suite('Drive sign-in', (test) => {
  test('unconfigured card explains how to set up', async ({ device }) => {
    const d = await device(); await d.page.click('#navBackupBtn'); await d.wait(300);
    assert.match(await d.page.innerText('#driveSyncCard'), /GOOGLE-DRIVE-SETUP\.md/);
  });
  test('closing the Google popup fails cleanly instead of hanging on “Connecting…”', async ({ device }) => {
    const d = await device(cfg); await d.wait(800); await d.eval(() => { window.__gisMode = 'popup_closed'; }); await d.page.click('#navBackupBtn');
    await d.eval(() => connectDrive()); await d.wait(200);
    const r = await d.eval(() => ({ s: driveState.status, e: driveState.error })); assert.equal(r.s, 'not_connected'); assert.match(r.e, /closed/);
    await d.page.click('#btnConnectDrive', { trial: true }); assert.match(await d.page.innerText('#driveSyncCard'), /closed before it finished/);
  });
  test('blocked popup explains how to fix it', async ({ device }) => {
    const d = await device(cfg); await d.wait(800); await d.eval(() => { window.__gisMode = 'popup_failed_to_open'; });
    await d.eval(() => connectDrive()); assert.match(await d.eval(() => driveState.error), /allow pop-ups/);
  });
  test('access denied is reported', async ({ device }) => {
    const d = await device(cfg); await d.wait(800); await d.eval(() => { window.__gisMode = 'access_denied'; }); await d.eval(() => connectDrive());
    assert.match(await d.eval(() => driveState.error), /not granted/);
  });
  test('a stalled sign-in does not wedge later attempts', async ({ device }) => {
    const d = await device(cfg); await d.wait(800); await d.eval(() => { window.__gisMode = 'popup_closed'; }); await d.eval(() => connectDrive());
    await d.eval(() => { window.__gisMode = 'ok'; }); await d.eval(() => connectDrive());
    assert.equal(await d.eval(() => driveState.status), 'connected');
  });
  test('first connect shows the account chooser; renewal hints the account and skips it', async ({ device }) => {
    const d = await device(cfg); await d.wait(800); await d.eval(() => connectDrive());
    await d.eval(() => { driveAccessToken = null; driveAccessTokenExpiry = 0; driveState.account = { email: 'me@example.com' }; }); await d.eval(() => getDriveAccessToken());
    const opts = await d.eval(() => window.__tokenOpts); assert.deepEqual(opts[0], { prompt: 'select_account' }); assert.deepEqual(opts[1], { prompt: '', login_hint: 'me@example.com' });
  });
  test('simultaneous requests share ONE Google popup', async ({ device }) => {
    const d = await device(cfg); await d.wait(800);
    await d.eval(async () => { await Promise.all([getDriveAccessToken(), getDriveAccessToken(), getDriveAccessToken()]); });
    assert.equal(await d.eval(() => window.__tokenRequests), 1);
  });
  test('an expired token (401) is renewed once and the call is retried', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive }); await d.wait(800); await d.eval(() => connectDrive());
    drive.validToken = 'token-2'; await d.eval(() => { window.__gisToken = 'token-2'; });
    await d.eval(() => backupToDrive()); await d.wait(300);
    assert.equal(await d.eval(() => driveState.status), 'connected'); assert.equal(drive.uploads, 1); assert.equal(await d.eval(() => window.__tokenRequests), 2);
  });
  test('Drive API not enabled gives an actionable message', async ({ device }) => {
    const d = await device({ ...cfg, driveHandler: async (route) => route.fulfill({ status: 403, json: { error: { message: 'Google Drive API has not been used in project 1 before or it is disabled.', errors: [{ reason: 'accessNotConfigured' }] } } }) });
    await d.wait(800); await d.eval(() => connectDrive()); await d.eval(() => backupToDrive()); await d.wait(200);
    assert.match(await d.eval(() => driveState.error), /Drive API is not enabled/);
  }, { allowErrors: true });
  test('disconnect revokes the token and forgets the account but keeps notes', async ({ device }) => {
    const d = await device(cfg); await d.wait(800); await d.seed({ notes: [N({ title: 'keep' })] }); await d.eval(() => connectDrive()); await d.eval(() => disconnectDrive());
    assert.deepEqual(await d.eval(() => [driveState.status, driveState.account, window.__revoked, notes.length]), ['not_connected', null, 'fake-token', 1]);
  });
  test('connection survives a reload (but access must be renewed)', async ({ device }) => {
    const d = await device(cfg); await d.wait(800); await d.eval(() => connectDrive()); await d.wait(300); await d.reload(); await d.wait(800);
    assert.deepEqual(await d.eval(() => [driveState.status, driveState.account.email, driveTokenValid()]), ['connected', 'drive@example.com', false]);
  });
});

suite('Drive backup & merge', (test) => {
  test('snapshot has no per-device sync bookkeeping or vault items', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive }); await d.wait(800);
    await d.seed({ notes: [N({ id: 'a', lastSyncedAt: 12345 }), N({ id: 'v', inVault: true })] }); await d.eval(() => connectDrive()); await d.eval(() => backupToDrive()); await d.wait(300);
    const snap = JSON.parse(drive.file); assert.deepEqual(snap.notes.map(n => n.id), ['a']); assert.equal('lastSyncedAt' in snap.notes[0], false);
  });
  test('a second device merges the first device’s notes instead of overwriting them', async ({ device }) => {
    const drive = new FakeDrive();
    const A = await device({ ...cfg, drive }); await A.wait(800); await A.seed({ notes: [N({ id: 'fromA', title: 'A note' })] }); await A.eval(() => connectDrive()); await A.eval(() => backupToDrive()); await A.wait(300);
    const B = await device({ ...cfg, drive }); await B.wait(800); await B.seed({ notes: [N({ id: 'fromB', title: 'B note' })] }); await B.eval(() => connectDrive()); await B.eval(() => backupToDrive()); await B.wait(300);
    assert.deepEqual(JSON.parse(drive.file).notes.map(n => n.id).sort(), ['fromA', 'fromB'], 'device B overwrote device A');
    assert.deepEqual(await B.eval(() => notes.map(n => n.id).sort()), ['fromA', 'fromB']);
  });
  test('merge keeps the newer copy of a note and never touches tasks it already has', async ({ device }) => {
    const drive = new FakeDrive(); drive.file = JSON.stringify({ exportedAt: 5000, notes: [N({ id: 'x', title: 'remote-old', modified: 100 }), N({ id: 'y', title: 'remote-new', modified: 900 })], folders: [], tasks: [{ id: 't', title: 'remote task' }], maps: [], trackers: [] });
    const d = await device({ ...cfg, drive }); await d.wait(800);
    await d.seed({ notes: [N({ id: 'x', title: 'local-new', modified: 500 }), N({ id: 'y', title: 'local-old', modified: 200 })], tasks: [{ id: 't', title: 'local task', priority: 'normal', complete: false, created: 1 }] });
    await d.eval(() => connectDrive()); await d.eval(() => backupToDrive()); await d.wait(300);
    assert.deepEqual(await d.eval(() => [getNote('x').title, getNote('y').title, tasks[0].title]), ['local-new', 'remote-new', 'local task']);
  });
  test('backing up twice from the same device does not re-merge (no resurrected deletions)', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive }); await d.wait(800);
    await d.seed({ notes: [N({ id: 'a' }), N({ id: 'b' })] }); await d.eval(() => connectDrive()); await d.eval(() => backupToDrive()); await d.wait(200);
    await d.eval(() => permanentlyDeleteNotes(['b'])); await d.eval(() => backupToDrive()); await d.wait(300);
    assert.deepEqual(JSON.parse(drive.file).notes.map(n => n.id), ['a']);
  });
  test('a corrupt remote file is replaced, a network failure is NOT overwritten', async ({ device }) => {
    const drive = new FakeDrive(); drive.file = '{broken'; const d = await device({ ...cfg, drive }); await d.wait(800);
    await d.seed({ notes: [N({ id: 'a' })] }); await d.eval(() => connectDrive()); await d.eval(() => backupToDrive()); await d.wait(300);
    assert.deepEqual(JSON.parse(drive.file).notes.map(n => n.id), ['a']);
    const keep = new FakeDrive(); keep.file = JSON.stringify({ exportedAt: 1, notes: [N({ id: 'precious' })] });
    const e = await device({ ...cfg, drive: keep, driveHandler: async (route, dr) => /alt=media/.test(route.request().url()) ? route.fulfill({ status: 500, json: { error: { message: 'boom' } } }) : (dr.requests.push('x'), /\/files\?/.test(route.request().url()) ? route.fulfill({ json: { files: [{ id: 'f1' }] } }) : route.fulfill({ status: 500, body: 'no upload expected' })) });
    await e.wait(800); await e.eval(() => connectDrive()); await e.eval(() => backupToDrive()); await e.wait(300);
    assert.equal(await e.eval(() => driveState.status), 'sync_failed'); assert.match(keep.file, /precious/);
  }, { allowErrors: true });
  test('restore reports when the backup was made and keeps merge semantics', async ({ device }) => {
    const drive = new FakeDrive(); drive.file = JSON.stringify({ exportedAt: Date.UTC(2026, 0, 2, 3, 4), notes: [N({ id: 'r', title: 'remote' })] });
    const d = await device({ ...cfg, drive }); await d.wait(800); await d.eval(() => connectDrive()); await d.eval(() => restoreFromDrive()); await d.wait(300);
    assert.match(d.dialogs[d.dialogs.length - 1], /Restore from Google Drive from .*2026/); assert.equal(await d.eval(() => getNote('r').title), 'remote');
  });
  test('cancelling the restore confirmation changes nothing', async ({ device }) => {
    const drive = new FakeDrive(); drive.file = JSON.stringify({ exportedAt: 1, notes: [N({ id: 'r' })] }); const d = await device({ ...cfg, drive }); await d.wait(800);
    await d.eval(() => connectDrive()); d.dialogAnswer = false; await d.eval(() => restoreFromDrive()); await d.wait(200); assert.equal(await d.eval(() => notes.length), 0);
  });
});

suite('Drive auto-backup', (test) => {
  const tick = async (d) => { await d.eval(() => driveAutoTick()); };
  test('changes are backed up after one quiet interval; unchanged data is not re-uploaded', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive }); await d.wait(800); await d.eval(() => connectDrive()); await tick(d);   // baseline
    await d.seed({ notes: [N({ id: 'a', title: 'edited' })] });
    await tick(d); assert.equal(drive.uploads, 0, 'must wait for a quiet interval'); await tick(d); await d.wait(400);
    assert.equal(drive.uploads, 1); assert.match(drive.file, /edited/);
    await tick(d); await tick(d); await d.wait(200); assert.equal(drive.uploads, 1, 'uploaded again with no change');
  });
  test('keeps waiting while the data is still changing', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive }); await d.wait(800); await d.eval(() => connectDrive()); await tick(d);
    for (let i = 0; i < 4; i++) { await d.seed({ notes: [N({ id: 'a', title: 'v' + i })] }); await tick(d); }
    assert.equal(drive.uploads, 0);
  });
  test('turned off → nothing is uploaded', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive }); await d.wait(800); await d.eval(() => connectDrive()); await d.eval(() => { driveState.autoBackup = false; }); await tick(d);
    await d.seed({ notes: [N()] }); await tick(d); await tick(d); await d.wait(200); assert.equal(drive.uploads, 0);
  });
  test('with expired Google access it stays quiet: no popup, no upload, card says paused', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive }); await d.wait(800); await d.eval(() => connectDrive()); await tick(d);
    const before = await d.eval(() => window.__tokenRequests); await d.eval(() => { driveAccessTokenExpiry = Date.now() - 1000; });
    await d.seed({ notes: [N()] }); await tick(d); await tick(d); await d.wait(200);
    assert.equal(drive.uploads, 0); assert.equal(await d.eval(() => window.__tokenRequests), before);
    await d.page.click('#navBackupBtn'); await d.wait(300); assert.match(await d.page.innerText('#driveSyncCard'), /paused until you renew/);
  });
  test('an automatic failure is shown on the card but does not toast or lose data', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive, driveHandler: async (route) => /upload/.test(route.request().url()) ? route.fulfill({ status: 500, json: { error: { message: 'server down' } } }) : route.fulfill({ json: { files: [], email: 'e@x' } }) });
    await d.wait(800); await d.eval(() => connectDrive()); await tick(d); await d.seed({ notes: [N()] }); await tick(d); await tick(d); await d.wait(300);
    assert.deepEqual(await d.eval(() => [driveState.status, driveState.error, notes.length]), ['sync_failed', 'server down', 1]);
    assert.doesNotMatch(await d.page.innerText('#toasts'), /Backup failed/);
  }, { allowErrors: true });
});

suite('Drive card', (test) => {
  test('connected card shows account, last backup, pending changes and the auto-backup checkbox', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive }); await d.wait(800); await d.eval(() => connectDrive());
    await d.eval(() => { driveState.lastBackupAt = 1000; }); await d.seed({ notes: [N({ modified: Date.now() })] }); await d.page.click('#navBackupBtn'); await d.wait(300);
    const t = await d.page.innerText('#driveSyncCard'); assert.match(t, /drive@example\.com/); assert.match(t, /Changes not yet backed up/); assert.match(t, /Back up automatically/);
    assert.ok(await d.page.isChecked('#chkDriveAuto')); await d.page.uncheck('#chkDriveAuto'); await d.wait(100);
    assert.equal(await d.eval(() => driveState.autoBackup), false); await d.reload(); assert.equal(await d.eval(() => driveState.autoBackup), false, 'preference not persisted');
  });
  test('buttons are labelled Back up to Drive / Restore from Drive', async ({ device }) => {
    const d = await device(cfg); await d.wait(800); await d.eval(() => connectDrive()); await d.page.click('#navBackupBtn'); await d.wait(300);
    assert.equal(await d.page.innerText('#btnDriveBackup'), 'Back up to Drive'); assert.equal(await d.page.innerText('#btnDriveRestore'), 'Restore from Drive');
  });
  test('clicking Back up to Drive in the card uploads', async ({ device }) => {
    const drive = new FakeDrive(); const d = await device({ ...cfg, drive }); await d.wait(800); await d.seed({ notes: [N({ title: 'via card' })] }); await d.eval(() => connectDrive());
    await d.page.click('#navBackupBtn'); await d.wait(300); await d.page.click('#btnDriveBackup'); await d.wait(600); assert.equal(drive.uploads, 1);
    assert.match(await d.page.innerText('#driveSyncCard'), /Last backup:\s+(?!Never)/);
  });
  test('an error text containing HTML is escaped', async ({ device }) => {
    const d = await device(cfg); await d.wait(800); await d.eval(() => { driveState.account = { email: 'a@b.c' }; driveState.status = 'sync_failed'; driveState.error = '<img src=x onerror="window.__de=1">'; });
    await d.page.click('#navBackupBtn'); await d.wait(300); assert.equal(await d.eval(() => window.__de), undefined);
  });
});
