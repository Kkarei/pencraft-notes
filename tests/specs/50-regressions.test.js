const { suite, assert } = require('../harness');
suite('Regressions', (test) => {
  test('load-order: every file can be evaluated in manifest order (hoisting emulation)', async ({ device }) => {
    const d = await device(); assert.equal(await d.eval(() => __PENCRAFT_BOOT__.failed), null);
  });
  test('startup with saved view of a deleted folder falls back to Home', async ({ device }) => {
    const d = await device(); await d.eval(() => { idbStorage.setItem(FOLDER_UI_KEY, JSON.stringify({ expanded: [], view: { type: 'folder', id: 'ghost' } })); }); await d.wait(400);
    await d.reload(); assert.equal(await d.eval(() => currentView.type), 'home');
  });
  test('startup repairs parent cycles and orphaned folders instead of hiding or freezing them', async ({ device }) => {
    const d = await device(); await d.eval(() => { idbStorage.setItem(FOLDERS_KEY, JSON.stringify([{ id: 'A', name: 'A', parentId: 'B' }, { id: 'B', name: 'B', parentId: 'A' }, { id: 'C', name: 'C', parentId: 'missing' }, { id: 'D', name: 'D', parentId: 'A' }])); }); await d.wait(400);
    await d.reload(); const r = await d.eval(() => ({ roots: folderChildren(null).map(f => f.name).sort(), reach: folders.every(f => folderPath(f.id).length > 0) }));
    assert.ok(r.roots.includes('C'), 'orphan not reachable'); assert.ok(r.roots.length >= 2); assert.equal(r.reach, true);
  });
  test('edit followed by immediate reload is not lost (shadow ahead of IndexedDB)', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ id: 'A', title: 'v1' }] }); await d.wait(600);
    await d.eval(() => { notes[0].title = 'v2-latest'; persist(); }); await d.page.reload(); await d.ready();
    assert.equal(await d.eval(() => notes[0].title), 'v2-latest');
  });
  test('many persist() calls in one tick write IndexedDB once with the latest value', async ({ device }) => {
    const d = await device(); await d.wait(300);
    const r = await d.eval(async () => { let puts = 0; const orig = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { puts++; return orig.apply(this, arguments); };
      for (let i = 0; i < 25; i++) { notes = [{ id: 'x', title: 't' + i, content: '', created: 1, modified: 1, folderId: null, archived: false, deletedAt: null, tags: [], pinned: false }]; persist(); }
      await new Promise(r => setTimeout(r, 600)); IDBObjectStore.prototype.put = orig; return { puts, title: JSON.parse(idbStorage.getItem(KEY))[0].title }; });
    assert.ok(r.puts <= 3, 'puts=' + r.puts); assert.equal(r.title, 't24');
  });
  test('writes issued right after clear() survive', async ({ device }) => {
    const d = await device(); const r = await d.eval(async () => { idbStorage.setItem('a', '1'); const p = idbStorage.clear(); idbStorage.setItem('b', '2'); await p; await new Promise(r => setTimeout(r, 300)); return [idbStorage.getItem('a'), idbStorage.getItem('b')]; });
    assert.deepEqual(r, [null, '2']);
  });
  test('vault state (incl. unlock-attempt limiter) survives reload', async ({ device }) => {
    const d = await device(); await d.eval(() => { vault.enabled = true; vault.pwHash = 'x'; vault.unlockFails = 6; vault.lockUntil = Date.now() + 60000; saveVault(); }); await d.wait(400); await d.reload();
    assert.deepEqual(await d.eval(() => [vault.unlockFails, vault.lockUntil > Date.now()]), [6, true]);
  });
  test('sanitizeHtml keeps formatting and strips active content', async ({ device }) => {
    const d = await device(); const out = await d.eval(() => sanitizeHtml('<p style="color:red">a <b>b</b> <a href="https://ok.example/x">l</a> <a href="javascript:alert(1)">bad</a> <img src="data:image/png;base64,AAAA"> <img src="data:text/html,<script>1</script>"><svg onload=alert(1)></svg><iframe src=x></iframe><table><tr><td style="width:10px">c</td></tr></table></p>'));
    assert.match(out, /<b>b<\/b>/); assert.match(out, /href="https:\/\/ok\.example\/x"/); assert.match(out, /<table>/); assert.match(out, /data:image\/png/); assert.match(out, /style="width:10px"/);
    assert.doesNotMatch(out, /javascript:|onload|<iframe|data:text\/html/i);
  });
  test('plain() keeps paragraph breaks and never executes handlers', async ({ device }) => {
    const d = await device(); assert.equal(await d.eval(() => plain('<p>a</p><p>b<br>c</p><ul><li>x</li><li>y</li></ul>').trim().replace(/\n+/g, '|')), 'a|b|c|x|y');
  });
  test('notePlain cache invalidates when content changes', async ({ device }) => {
    const d = await device(); assert.deepEqual(await d.eval(() => { const n = { content: '<p>one</p>' }; const a = notePlain(n); n.content = '<p>two</p>'; return [a.trim(), notePlain(n).trim(), notePlainLower({ content: '<p>ABC</p>' }).trim()]; }), ['one', 'two', 'abc']);
  });
  test('moving contents into own descendant re-parents safely', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'A' }, { name: 'B', parentId: 'f0' }], notes: [{ folderId: 'f0' }] });
    const r = await d.eval(() => { moveFolderContentsTo('f0', 'f1'); return { selfParent: folders.some(f => f.parentId === f.id), b: getFolder('f1') && getFolder('f1').parentId, note: notes[0].folderId }; });
    assert.equal(r.selfParent, false); assert.equal(r.b, null);
  });
});

suite('Regressions 2', (test) => {
  test('small non-critical keys also survive an immediate reload', async ({ device }) => {
    const d = await device(); await d.eval(() => { setSyncOwner('user-9'); createTask({ title: 'quick' }); }); await d.page.reload(); await d.ready();
    assert.deepEqual(await d.eval(() => [getSyncOwner(), tasks.map(t => t.title)]), ['user-9', ['quick']]);
  });
  test('clear() removes every shadow/seq key (nothing of the old account stays in localStorage)', async ({ device }) => {
    const d = await device(); await d.eval(() => { setSyncOwner('u'); createTask({ title: 't' }); }); await d.seed({ notes: [{ title: 'x' }] });
    const left = await d.eval(async () => { await idbStorage.clear(); return Object.keys(localStorage).filter(k => /^(shadow_|idb_seq_)/.test(k)); }); assert.deepEqual(left, []);
  });
  test('formatting shortcuts work with Caps Lock (uppercase key)', async ({ device }) => {
    const d = await device(); await d.eval(() => createNote()); await d.page.click('#editor'); await d.page.keyboard.type('word'); await d.page.keyboard.press('Control+A');
    await d.eval(() => editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', ctrlKey: true, bubbles: true }))); assert.match(await d.eval(() => editor.innerHTML), /<(b|strong)>/);
  });
  test('vault notes do not appear in the sidebar list right after startup', async ({ device }) => {
    const d = await device(); await d.eval(() => { vault.enabled = true; vault.unlocked = true; }); await d.seed({ notes: [{ id: 'S', title: 'topsecret', inVault: true }] }); await d.eval(() => saveVault()); await d.wait(600);
    await d.reload(); assert.doesNotMatch(await d.eval(() => notesList.innerText), /topsecret/);
  });
});
