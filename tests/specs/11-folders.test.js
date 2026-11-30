const { suite, assert } = require('../harness');
suite('Folders', (test) => {
  test('create / validate / rename', async ({ device }) => {
    const d = await device();
    const r = await d.eval(() => {
      const a = createFolder('  Work  '); const bad = createFolder('   '); const long = createFolder('x'.repeat(61));
      const ok = renameFolder(a.id, 'Job'); const bad2 = renameFolder(a.id, '');
      return { name: getFolder(a.id).name, bad, long, ok, bad2 };
    });
    assert.equal(r.name, 'Job'); assert.equal(r.bad, null); assert.equal(r.long, null); assert.equal(r.ok, true); assert.equal(r.bad2, false);
  });
  test('nesting: path, descendants, counts exclude trash/archive', async ({ device }) => {
    const d = await device();
    await d.seed({ folders: [{ name: 'A' }, { name: 'B', parentId: 'f0' }, { name: 'C', parentId: 'f1' }], notes: [{ folderId: 'f2' }, { folderId: 'f2', deletedAt: 1 }, { folderId: 'f2', archived: true }] });
    const r = await d.eval(() => ({ path: folderPathStr('f2'), desc: [...folderDescendantIds('f0')].sort(), count: folderNoteCount('f2'), isDesc: isFolderOrDescendant('f0', 'f2') }));
    assert.equal(r.path, 'A › B › C'); assert.deepEqual(r.desc, ['f1', 'f2']); assert.equal(r.count, 1); assert.equal(r.isDesc, true);
  });
  test('move: blocks self and descendant cycles, allows valid move', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'A' }, { name: 'B', parentId: 'f0' }, { name: 'X' }] });
    const r = await d.eval(() => ({ self: moveFolder('f0', 'f0'), cyc: moveFolder('f0', 'f1'), ok: moveFolder('f1', 'f2'), parent: getFolder('f1').parentId, root: moveFolder('f1', null) }));
    assert.deepEqual(r, { self: false, cyc: false, ok: true, parent: 'f2', root: true });
  });
  test('reorder before/after/inside keeps a valid tree', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] });
    const r = await d.eval(() => { reorderFolder('f2', 'f0', 'before'); const o1 = folderChildren(null).map(f => f.name); reorderFolder('f0', 'f1', 'inside'); return { o1, parent: getFolder('f0').parentId }; });
    assert.deepEqual(r.o1, ['C', 'A', 'B']); assert.equal(r.parent, 'f1');
  });
  test('reorder into own subtree is rejected', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'A' }, { name: 'B', parentId: 'f0' }] });
    const r = await d.eval(() => { reorderFolder('f0', 'f1', 'before'); return getFolder('f0').parentId; });
    assert.equal(r, null);
  });
  test('delete cascade trashes contained notes and removes subfolders', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'A' }, { name: 'B', parentId: 'f0' }], notes: [{ title: 'in A', folderId: 'f0' }, { title: 'in B', folderId: 'f1' }, { title: 'out' }] });
    const r = await d.eval(() => { const t = deleteFolderCascade('f0'); return { t, folders: folders.length, trashed: notes.filter(n => n.deletedAt).map(n => n.title).sort() }; });
    assert.deepEqual(r, { t: 2, folders: 0, trashed: ['in A', 'in B'] });
  });
  test('delete-and-move-contents relocates notes and subfolders', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'A' }, { name: 'B', parentId: 'f0' }, { name: 'T' }], notes: [{ folderId: 'f0' }] });
    const r = await d.eval(() => { moveFolderContentsTo('f0', 'f2'); return { notesIn: notes[0].folderId, bParent: getFolder('f1').parentId, gone: !getFolder('f0') }; });
    assert.deepEqual(r, { notesIn: 'f2', bParent: 'f2', gone: true });
  });
  test('moveFolderContentsTo with a descendant as target cannot corrupt the tree', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'A' }, { name: 'B', parentId: 'f0' }] });
    const r = await d.eval(() => { try { moveFolderContentsTo('f0', 'f1'); } catch (e) {} const selfParent = folders.some(f => f.parentId === f.id); let hang = false; try { folderPath('f1'); } catch (e) {} return { selfParent, B: !!getFolder('f1') }; });
    assert.equal(r.selfParent, false, 'a folder became its own parent');
  });
  test('folder path with a cyclic parent chain does not hang', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'A', parentId: 'f1' }, { name: 'B', parentId: 'f0' }] });
    const r = await Promise.race([d.eval(() => folderPath('f0').length), new Promise(r => setTimeout(() => r('HANG'), 3000))]);
    assert.notEqual(r, 'HANG', 'folderPath loops forever on corrupt/synced cyclic data');
  }, { allowErrors: true });
  test('move notes into folder and via setView folder filtering', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'A' }], notes: [{ title: 'x' }, { title: 'y' }] });
    const r = await d.eval(() => { const n = moveNotesToFolder([notes[0].id], 'f0'); setView({ type: 'folder', id: 'f0' }); return [n, getFilteredNotes().length]; });
    assert.deepEqual(r, [1, 1]);
  });
  test('new note created while viewing a folder lands in that folder', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'A' }] });
    await d.eval(() => setView({ type: 'folder', id: 'f0' })); await d.eval(() => createNote());
    assert.equal(await d.eval(() => notes[0].folderId), 'f0');
  });
  test('folder color/icon/pin, persisted across reload', async ({ device }) => {
    const d = await device(); await d.eval(() => { const f = createFolder('P'); setFolderColor(f.id, 'blue'); setFolderIcon(f.id, 'star'); toggleFolderPin(f.id); });
    await d.reload(); const f = await d.eval(() => folders[0]);
    assert.equal(f.color, 'blue'); assert.equal(f.icon, 'star'); assert.equal(f.pinned, true);
  });
  test('expand/collapse state and current view persist across reload', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'A' }, { name: 'B', parentId: 'f0' }] });
    await d.eval(() => { expandAllFolders(); setView({ type: 'folder', id: 'f1' }); }); await d.reload();
    const r = await d.eval(() => ({ view: currentView, exp: [...expandedFolders].sort() }));
    assert.deepEqual(r.view, { type: 'folder', id: 'f1' }); assert.deepEqual(r.exp, ['f0', 'f1']);
  });
  test('persisted view pointing at a deleted folder does not break startup', async ({ device }) => {
    const d = await device(); await d.eval(() => { idbStorage.setItem(FOLDER_UI_KEY, JSON.stringify({ expanded: [], view: { type: 'folder', id: 'ghost' } })); });
    await d.wait(500); await d.reload();
    assert.ok(await d.eval(() => !!document.getElementById('notesList')));
  });
  test('persisted Vault view at startup does not crash boot', async ({ device }) => {
    const d = await device(); await d.eval(() => { idbStorage.setItem(FOLDER_UI_KEY, JSON.stringify({ expanded: [], view: { type: 'vault' } })); });
    await d.wait(500); await d.reload();
    assert.equal(await d.eval(() => __PENCRAFT_BOOT__.failed), null);
  });
  test('sidebar folder tree renders nested rows and badge counts', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'Alpha' }, { name: 'Beta', parentId: 'f0' }], notes: [{ folderId: 'f0' }, { folderId: 'f0' }] });
    await d.eval(() => { expandAllFolders(); });
    const txt = await d.page.innerText('#fsBody'); assert.match(txt, /Alpha/); assert.match(txt, /Beta/);
  });
  test('folder with HTML in its name is escaped in the tree and home grid', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: '<img src=x onerror="window.__fx=1">' }] });
    await d.eval(() => { renderFolderTree(); renderHome(); }); await d.wait(300);
    assert.equal(await d.eval(() => window.__fx), undefined);
  });
});
