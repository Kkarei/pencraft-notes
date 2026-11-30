const { suite, assert, FakeBackend } = require('../harness');
const U1 = { id: 'user-1', email: 'one@example.com' }, U2 = { id: 'user-2', email: 'two@example.com' };
const rows = (b, t) => b.rows(t);
suite('Sync (Supabase)', (test) => {
  test('signed-in boot connects account without prompting', async ({ device }) => {
    const d = await device({ session: U1 }); await d.wait(500);
    assert.equal(await d.eval(() => syncState.account && syncState.account.email), U1.email);
    assert.equal(d.dialogs.length, 0);
    assert.equal(await d.eval(() => getSyncOwner()), 'user-1');
  });
  test('new note is pushed in the background after persist', async ({ device }) => {
    const b = new FakeBackend(); const d = await device({ session: U1, backend: b }); await d.wait(400);
    await d.seed({ notes: [{ title: 'pushed', content: '<p>x</p>' }] }); await d.wait(800);
    assert.equal(rows(b, 'notes').length, 1); assert.equal(rows(b, 'notes')[0].title, 'pushed'); assert.equal(rows(b, 'notes')[0].user_id, 'user-1');
  });
  test('syncNow is idempotent (second pass pushes nothing)', async ({ device }) => {
    const b = new FakeBackend(); const d = await device({ session: U1, backend: b }); await d.wait(400);
    await d.seed({ notes: [{ title: 'a' }, { title: 'b' }] }); await d.wait(600);
    await d.eval(() => syncNow()); const before = b.log.filter(x => x === 'notes.upsert').length;
    await d.eval(() => syncNow()); const after = b.log.filter(x => x === 'notes.upsert').length;
    assert.equal(after, before);
  });
  test('pull brings remote notes in; older remote does not overwrite newer local', async ({ device }) => {
    const b = new FakeBackend(); const d = await device({ session: U1, backend: b }); await d.wait(400);
    await d.seed({ notes: [{ id: 'L', title: 'local-new', modified: 5000 }] }); await d.wait(600);
    b.rows('notes').find(r => r.id === 'L').updated_at = 1000; b.rows('notes').find(r => r.id === 'L').title = 'remote-old';
    b.rows('notes').push({ id: 'R', user_id: 'user-1', title: 'remote-only', content: '', created_at: 1, updated_at: Date.now() + 10, deleted_at: null, tags: [] });
    await d.eval(() => { syncState.lastSyncAt = 0; return syncNow(); });
    const r = await d.eval(() => ({ L: getNote('L').title, R: getNote('R') && getNote('R').title }));
    assert.deepEqual(r, { L: 'local-new', R: 'remote-only' });
  });
  test('newer remote overwrites local copy', async ({ device }) => {
    const b = new FakeBackend(); const d = await device({ session: U1, backend: b }); await d.wait(400);
    await d.seed({ notes: [{ id: 'L', title: 'old', modified: 1000 }] }); await d.wait(600);
    b.rows('notes').find(r => r.id === 'L').title = 'from-other-device'; b.rows('notes').find(r => r.id === 'L').updated_at = Date.now() + 5000;
    await d.eval(() => { syncState.lastSyncAt = 0; return syncNow(); });
    assert.equal(await d.eval(() => getNote('L').title), 'from-other-device');
  });
  test('trash and permanent delete propagate', async ({ device }) => {
    const b = new FakeBackend(); const d = await device({ session: U1, backend: b }); await d.wait(400);
    await d.seed({ notes: [{ id: 'T', title: 't' }] }); await d.wait(600);
    await d.eval(() => softDeleteNotes(['T'])); await d.wait(800);
    assert.ok(rows(b, 'notes').find(r => r.id === 'T').deleted_at, 'soft delete not pushed');
    await d.eval(() => permanentlyDeleteNotes(['T'])); await d.wait(800);
    assert.equal(rows(b, 'notes').find(r => r.id === 'T'), undefined, 'permanent delete not propagated');
  });
  test('vault notes and vault folders are never pushed', async ({ device }) => {
    const b = new FakeBackend(); const d = await device({ session: U1, backend: b }); await d.wait(400);
    await d.seed({ folders: [{ name: 'secret', inVault: true }], notes: [{ id: 'V1', title: 'vaulted', inVault: true }, { id: 'V2', title: 'in vault folder', folderId: 'f0' }, { id: 'P', title: 'public' }] });
    await d.eval(() => syncNow()); await d.wait(500);
    assert.deepEqual(rows(b, 'notes').map(r => r.id), ['P']); assert.equal(rows(b, 'folders').length, 0);
  });
  test('moving an already-synced note into the vault removes it from the cloud', async ({ device }) => {
    const b = new FakeBackend(); const d = await device({ session: U1, backend: b }); await d.wait(400);
    await d.seed({ notes: [{ id: 'S', title: 'was public' }] }); await d.wait(700);
    assert.equal(rows(b, 'notes').length, 1);
    await d.eval(() => { vault.enabled = true; vault.unlocked = true; moveNoteToVault('S'); }); await d.wait(1200);
    assert.equal(rows(b, 'notes').find(r => r.id === 'S'), undefined, 'vaulted note content stays in the cloud');
  });
  test('moving a folder of already-synced notes into the vault removes them from the cloud', async ({ device }) => {
    const b = new FakeBackend(); const d = await device({ session: U1, backend: b }); await d.wait(400);
    await d.seed({ folders: [{ id: 'FV', name: 'to-vault' }], notes: [{ id: 'N1', title: 'a', folderId: 'FV' }, { id: 'N2', title: 'b' }] }); await d.wait(800);
    assert.equal(rows(b, 'notes').length, 2);
    await d.eval(() => { vault.enabled = true; vault.unlocked = true; moveFolderToVault('FV'); }); await d.wait(1500);
    assert.equal(rows(b, 'notes').find(r => r.id === 'N1'), undefined, 'note inside vaulted folder remains in cloud');
    assert.equal(rows(b, 'folders').find(r => r.id === 'FV'), undefined, 'vaulted folder remains in cloud');
  });
  test('folders, tasks, maps, trackers round-trip to a second device', async ({ device }) => {
    const b = new FakeBackend(); const A = await device({ session: U1, backend: b }); await A.wait(400);
    await A.seed({ folders: [{ id: 'F1', name: 'Shared' }], tasks: [{ id: 'T1', title: 'task1', priority: 'normal', complete: false, created: 1, dueDate: '', dueTime: '' }], maps: [{ id: 'M1', title: 'plan', vision: '', mission: '', actionPlan: [], deadline: '', addToTodo: true, created: 1, modified: 1 }], trackers: [{ id: 'K1', goal: 'save', description: '', targetAmount: 10, income: [], expenses: [], created: 1, modified: 1 }] });
    await A.eval(() => syncNow()); await A.wait(300);
    const B = await device({ session: U1, backend: b }); await B.wait(500); await B.eval(() => syncNow());
    const r = await B.eval(() => ({ f: folders.map(f => f.name), t: tasks.map(t => t.title), m: maps.map(m => m.title), k: trackers.map(t => t.goal) }));
    assert.deepEqual(r, { f: ['Shared'], t: ['task1'], m: ['plan'], k: ['save'] });
  });
  test('deleting a task / folder / map / tracker removes the cloud row', async ({ device }) => {
    const b = new FakeBackend(); const d = await device({ session: U1, backend: b }); await d.wait(400);
    await d.seed({ folders: [{ id: 'F1', name: 'x' }], tasks: [{ id: 'T1', title: 't', priority: 'normal', complete: false, created: 1 }], trackers: [{ id: 'K1', goal: 'g', income: [], expenses: [], created: 1, modified: 1 }] });
    await d.eval(() => syncNow()); await d.wait(300);
    await d.eval(() => { deleteTask('T1'); deleteTracker('K1'); deleteFolderRecord('F1'); }); await d.wait(1000);
    assert.deepEqual([rows(b, 'tasks').length, rows(b, 'expense_trackers').length, rows(b, 'folders').length], [0, 0, 0]);
  });
  test('push failure marks sync_failed, keeps data, and recovers on retry', async ({ device }) => {
    const b = new FakeBackend(); const d = await device({ session: U1, backend: b }); await d.wait(400);
    await d.seed({ notes: [{ id: 'X', title: 'keep me' }] }); await d.wait(600);
    await d.eval(() => { notes[0].modified = Date.now() + 1; persist(); }); b.failNext('notes', 'upsert'); 
    await d.eval(() => { notes[0].title = 'edited'; notes[0].modified = Date.now() + 2; return syncNow(); });
    assert.equal(await d.eval(() => getNote('X').title), 'edited');
    await d.eval(() => syncNow()); await d.wait(300);
    assert.equal(rows(b, 'notes').find(r => r.id === 'X').title, 'edited');
  }, { allowErrors: true });
  test('offline → no background push; online event resyncs', async ({ device }) => {
    const b = new FakeBackend(); const d = await device({ session: U1, backend: b }); await d.wait(400);
    await d.eval(() => { syncState.status = 'offline'; });
    await d.seed({ notes: [{ id: 'O', title: 'offline note' }] }); await d.wait(500);
    assert.equal(rows(b, 'notes').length, 0);
    await d.eval(() => { syncState.status = 'connected'; window.dispatchEvent(new Event('online')); }); await d.wait(800);
    assert.equal(rows(b, 'notes').length, 1);
  });
  test('owner mismatch shows exactly ONE confirm prompt', async ({ device }) => {
    const b = new FakeBackend(); const A = await device({ session: U1, backend: b }); await A.wait(300);
    await A.seed({ notes: [{ title: 'user1 private' }] }); await A.wait(500);
    const d = await device({ session: U2, backend: b }); // fresh context but we copy ownership marker:
    await d.eval(() => { setSyncOwner('user-1'); }); d.dialogAnswer = false; d.dialogs.length = 0;
    await d.reload(); await d.wait(800);
    assert.equal(d.dialogs.filter(m => /different account/.test(m)).length, 1, 'prompted ' + d.dialogs.length + ' times: INITIAL_SESSION + getSession both run the check');
  });
  test('cancelling an account switch signs back out and keeps local data', async ({ device }) => {
    const d = await device({ session: U2 }); await d.seed({ notes: [{ title: 'mine' }] }); await d.eval(() => setSyncOwner('user-1'));
    d.dialogAnswer = false; await d.wait(400); await d.reload(); await d.wait(800);
    assert.equal(await d.eval(() => notes.length), 1); assert.equal(await d.eval(() => syncState.account), null);
  });
  test('confirming an account switch wipes the previous user’s data everywhere', async ({ device }) => {
    const d = await device({ session: U2 }); await d.seed({ notes: [{ title: 'user1 private note' }] }); await d.eval(() => { setSyncOwner('user-1'); return idbStorage.writeSnapshot('test'); }); await d.wait(400);
    await d.page.reload(); await d.wait(2500); await d.ready(); await d.wait(500);
    const r = await d.eval(async () => ({ n: notes.length, snaps: (await idbStorage.getSnapshots()).length, recovery: document.getElementById('recoveryModal').classList.contains('open') }));
    assert.equal(r.n, 0, 'old notes still present'); assert.equal(r.snaps, 0, 'old account snapshots survived the wipe'); assert.equal(r.recovery, false, 'Recovery Mode offered the previous account’s notes');
  });
  test('sign-out event clears account state but keeps local notes', async ({ device }) => {
    const d = await device({ session: U1 }); await d.seed({ notes: [{ title: 'stay' }] }); await d.wait(400);
    await d.eval(() => disconnectSync()); await d.wait(300);
    assert.equal(await d.eval(() => [notes.length, syncState.account, syncState.status]).then(x => x.join()), '1,,not_connected');
  });
  test('cloud card renders in Backup & Sync panel', async ({ device }) => {
    const d = await device({ session: U1 }); await d.wait(400); await d.page.click('#navBackupBtn'); await d.wait(300);
    assert.match(await d.page.innerText('#backupPanel'), /one@example\.com/);
  });
});
