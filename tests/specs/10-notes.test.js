const { suite, assert } = require('../harness');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
suite('Notes', (test) => {
  test('create via FAB opens editor with defaults', async ({ device }) => {
    const d = await device();
    await d.page.click('#homeFab'); await d.page.click('#fabNote');
    const n = await d.eval(() => ({ len: notes.length, n: notes[0], editorShown: getComputedStyle(editorUI).display, cur }));
    assert.equal(n.len, 1); assert.equal(n.n.title, ''); assert.equal(n.n.archived, false); assert.equal(n.n.deletedAt, null);
    assert.deepEqual(n.n.tags, []); assert.equal(n.n.folderId, null); assert.equal(n.editorShown, 'flex'); assert.equal(n.cur, n.n.id);
  });
  test('autosave persists title+content across reload', async ({ device }) => {
    const d = await device();
    await d.page.click('#homeFab'); await d.page.click('#fabNote');
    await d.page.fill('#titleInp', 'Hello'); await d.page.click('#editor'); await d.page.keyboard.type('body text');
    await d.wait(1800);
    await d.reload();
    const n = await d.eval(() => notes[0]);
    assert.equal(n.title, 'Hello'); assert.match(n.content, /body text/);
  });
  test('data is flushed to IndexedDB (not just memory)', async ({ device }) => {
    const d = await device();
    await d.seed({ notes: [{ title: 'persist-me' }] }); await d.wait(500);
    await d.reload();
    assert.equal(await d.eval(() => notes[0].title), 'persist-me');
  });
  test('title falls back to first line of content, truncated at 52', async ({ device }) => {
    const d = await device();
    const r = await d.eval(() => ({ a: noteTitle({ title: '', content: '' }), b: noteTitle({ title: '  T  ', content: 'x' }), c: noteTitle({ title: '', content: '<p>' + 'a'.repeat(80) + '</p>' }), d: noteTitle({ title: '', content: '<p>first</p><p>second</p>' }) }));
    assert.equal(r.a, 'New note'); assert.equal(r.b, 'T'); assert.equal(r.c.length, 53); assert.ok(r.c.endsWith('…')); assert.equal(r.d, 'first');
  });
  test('soft delete → trash, restore, permanent delete', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'A' }, { title: 'B' }] });
    const r = await d.eval(() => {
      const id = notes[0].id; softDeleteNoteUI(id);
      const inAll = getFilteredNotes().length; setView({ type: 'trash' }); const inTrash = getFilteredNotes().length;
      restoreNoteUI(id); const trashAfter = getFilteredNotes().length;
      softDeleteNotes([id]); permanentlyDeleteNotes([id]);
      return { inAll, inTrash, trashAfter, left: notes.length, has: !!getNote(id) };
    });
    assert.deepEqual(r, { inAll: 1, inTrash: 1, trashAfter: 0, left: 1, has: false });
  });
  test('trash purge removes only notes older than 30 days', async ({ device }) => {
    const d = await device(); const D = 86400000;
    await d.seed({ notes: [{ title: 'old', deletedAt: Date.now() - 31 * D }, { title: 'new', deletedAt: Date.now() - 29 * D }, { title: 'live' }] });
    const t = await d.eval(() => { purgeExpiredTrash(); return notes.map(n => n.title).sort(); });
    assert.deepEqual(t, ['live', 'new']);
    assert.equal(await d.eval(() => daysLeftInTrash(notes.find(n => n.title === 'new'))), 1);
  });
  test('archive / unarchive hides from All and shows in Archive', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'A' }] });
    const r = await d.eval(() => { const id = notes[0].id; toggleArchiveNoteUI(id); const a = getFilteredNotes().length; setView({ type: 'archive' }); const b = getFilteredNotes().length; toggleArchiveNoteUI(id); return [a, b, getNote(id).archived]; });
    assert.deepEqual(r, [0, 1, false]);
  });
  test('archiving a note then trashing it clears archived flag', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ archived: true }] });
    assert.equal(await d.eval(() => { softDeleteNotes([notes[0].id]); return notes[0].archived; }), false);
  });
  test('favorite toggles and does not bump modified', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'A', modified: 1000 }] });
    const r = await d.eval(() => { toggleFavoriteNoteUI(notes[0].id); const on = notes[0].pinned; setView({ type: 'favorites' }); const n = getFilteredNotes().length; return [on, n, notes[0].modified]; });
    assert.deepEqual(r, [true, 1, 1000]);
  });
  test('duplicate creates independent copy with new id', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'Orig', content: '<p>x</p>', tags: ['a'] }] });
    const r = await d.eval(() => { const c = duplicateNote(notes[0].id); c.tags.push('b'); return { n: notes.length, t: c.title, same: c.id === notes[1].id, origTags: notes.find(n => n.title === 'Orig').tags }; });
    assert.equal(r.n, 2); assert.equal(r.t, 'Orig (copy)'); assert.deepEqual(r.origTags, ['a'], 'copy must not alias tags array');
  });
  test('duplicate does not inherit sync bookkeeping', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'Orig', lastSyncedAt: Date.now() + 99999 }] });
    assert.equal(await d.eval(() => duplicateNote(notes[0].id).lastSyncedAt || 0), 0);
  });
  test('search matches title, body text and folder name; ignores trash and HTML tags', async ({ device }) => {
    const d = await device();
    await d.seed({ folders: [{ name: 'Recipes' }], notes: [{ title: 'Alpha' }, { title: 'x', content: '<p>needle here</p>' }, { title: 'in-folder', folderId: 'f0' }, { title: 'gone needle', deletedAt: Date.now() }, { title: 'tag', content: '<b class="needle">zzz</b>' }] });
    const f = (q) => d.eval((q) => { searchInp.value = q; return getFilteredNotes().map(n => n.title).sort(); }, q);
    assert.deepEqual(await f('alpha'), ['Alpha']); assert.deepEqual(await f('needle'), ['x']); assert.deepEqual(await f('recipes'), ['in-folder']);
  });
  test('sort modes order notes correctly', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'b', modified: 2, created: 3 }, { title: 'a', modified: 3, created: 1 }, { title: 'c', modified: 1, created: 2 }] });
    const order = (m) => d.eval((m) => { sortMode = m; renderList(); return [...notesList.querySelectorAll('.ni-title')].map(e => e.textContent.trim()); }, m);
    assert.deepEqual(await order('modified-desc'), ['a', 'b', 'c']); assert.deepEqual(await order('title-asc'), ['a', 'b', 'c']);
    assert.deepEqual(await order('title-desc'), ['c', 'b', 'a']); assert.deepEqual(await order('created-asc'), ['a', 'c', 'b']);
  });
  test('migrateNoteFields upgrades legacy notes', async ({ device }) => {
    const d = await device();
    const r = await d.eval(() => { notes = [{ id: 'legacy', title: 't', content: 'c', created: 1, modified: 1 }]; migrateNoteFields(); return notes[0]; });
    assert.equal(r.folderId, null); assert.equal(r.archived, false); assert.equal(r.deletedAt, null); assert.deepEqual(r.tags, []); assert.equal(r.pinned, false);
  });
  test('corrupt notes JSON loads as empty list without throwing', async ({ device }) => {
    const d = await device();
    const r = await d.eval(() => { idbStorage.setItem(KEY, '{not json'); loadNotes(); return notes.length; });
    assert.equal(r, 0);
  });
  test('word and character counts update', async ({ device }) => {
    const d = await device(); await d.page.click('#homeFab'); await d.page.click('#fabNote');
    await d.page.click('#editor'); await d.page.keyboard.type('one two three'); await d.wait(300);
    assert.match(await d.page.innerText('#wc'), /3/);
  });
  test('note content with script/handlers is inert when titled or previewed', async ({ device }) => {
    const d = await device();
    await d.seed({ notes: [{ title: '', content: '<img src=x onerror="window.__pwn=1"><p>hi</p>' }] });
    await d.eval(() => { noteTitle(notes[0]); renderList(); getFilteredNotes(); searchInp.value = 'hi'; getFilteredNotes(); searchInp.value = ''; });
    await d.wait(300);
    assert.equal(await d.eval(() => window.__pwn), undefined, 'plain()/render executed an event handler from note HTML');
  });
  test('opening a note with handler HTML does not execute it', async ({ device }) => {
    const d = await device();
    await d.seed({ notes: [{ title: 't', content: '<img src=x onerror="window.__pwn2=1"><svg onload="window.__pwn3=1"></svg>' }] });
    await d.eval(() => openNote(notes[0].id)); await d.wait(400);
    assert.deepEqual(await d.eval(() => [window.__pwn2, window.__pwn3]), [undefined, undefined], 'editor.innerHTML ran untrusted handlers');
  });
});
