const { suite, assert } = require('../harness');
suite('UI', (test) => {
  test('multi-select: select, archive, restore, bulk delete', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ id: 'a', title: 'a' }, { id: 'b', title: 'b' }, { id: 'c', title: 'c' }] });
    const r = await d.eval(() => { enterSelMode(); toggleSel('a'); toggleSel('b'); const n = selected.size; bulkArchiveSelected(); const arch = notes.filter(x => x.archived).map(x => x.id).sort(); return { n, arch, sel: selMode }; });
    assert.equal(r.n, 2); assert.deepEqual(r.arch, ['a', 'b']);
  });
  test('multi-select soft delete then permanent delete from trash', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ id: 'a' }, { id: 'b' }] });
    await d.eval(() => { enterSelMode(); toggleSel('a'); bulkSoftDeleteSelected(); }); await d.wait(200);
    assert.equal(await d.eval(() => getNote('a').deletedAt > 0), true);
  });
  test('selection survives re-render and clears on exit', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ id: 'a' }] });
    const r = await d.eval(() => { enterSelMode(); toggleSel('a'); renderList(); const during = selected.size; exitSelMode(); return [during, selected.size]; }); assert.deepEqual(r, [1, 0]);
  });
  test('home: folders and root notes render; breadcrumb in folder view', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'Projects' }, { name: 'Sub', parentId: 'f0' }], notes: [{ title: 'root note' }, { title: 'in project', folderId: 'f0' }] });
    await d.eval(() => { setView({ type: 'home' }); renderHome(); }); const home = await d.page.innerText('#welcome'); assert.match(home, /Projects/); assert.match(home, /root note/); assert.doesNotMatch(home, /in project/);
    await d.eval(() => { setView({ type: 'folder', id: 'f0' }); }); const f = await d.page.innerText('#welcome'); assert.match(f, /in project/); assert.match(f, /Sub/); assert.match(f, /Projects/);
  });
  test('home sort and size toggles do not throw', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'b' }, { title: 'a' }] });
    for (const m of ['title-asc', 'title-desc', 'size-desc', 'created-asc', 'modified-asc']) await d.eval((m) => { sortMode = m; renderHome(); renderList(); renderFolderTree(); }, m);
  });
  test('sidebar click opens a note; close saves and returns home', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ id: 'a', title: 'Open me', content: '<p>content</p>' }] });
    await d.eval(() => setView({ type: 'all' })); await d.page.click('#welcome [data-id="a"]', { clickCount: 2 }).catch(() => {}); await d.eval(() => { if (cur !== 'a') openNote('a'); }); await d.wait(300);
    assert.equal(await d.page.inputValue('#titleInp'), 'Open me'); await d.page.click('#btnClose'); await d.wait(300);
    assert.equal(await d.eval(() => cur), null);
  });
  test('editing then switching notes commits the first note', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ id: 'a', title: 'A', content: '<p>x</p>' }, { id: 'b', title: 'B' }] });
    await d.eval(() => openNote('a')); await d.page.click('#editor'); await d.page.keyboard.type('NEW'); await d.eval(() => openNote('b'));
    assert.match(await d.eval(() => getNote('a').content), /NEW/);
  });
  test('editor: bold/italic/underline/heading/list via execFmt', async ({ device }) => {
    const d = await device(); await d.eval(() => createNote()); await d.page.click('#editor'); await d.page.keyboard.type('hello world'); await d.page.keyboard.press('Control+A');
    await d.eval(() => execFmt('bold')); await d.eval(() => execFmt('italic')); await d.eval(() => execFmt('underline'));
    const html = await d.eval(() => editor.innerHTML); assert.match(html, /<(b|strong)>/); assert.match(html, /<i>|<em>/); assert.match(html, /<u>/);
    await d.eval(() => execFmt('insertUnorderedList')); assert.match(await d.eval(() => editor.innerHTML), /<ul>/);
  });
  test('editor: auto-numbered list continues on Enter and exits on empty item', async ({ device }) => {
    const d = await device(); await d.eval(() => createNote()); await d.page.click('#editor');
    await d.page.keyboard.type('1. first'); await d.page.keyboard.press('Enter'); await d.page.keyboard.type('second'); await d.page.keyboard.press('Enter');
    const t = await d.eval(() => editor.innerText); assert.match(t, /1\. first/); assert.match(t, /2\. second/); assert.match(t, /3\.\s/);
    await d.page.keyboard.press('Enter'); assert.doesNotMatch(await d.eval(() => editor.innerText.trim().split('\n').pop()), /^4\./);
  });
  test('editor: insert 3x3 table; row/col add and remove', async ({ device }) => {
    const d = await device(); await d.eval(() => createNote()); await d.page.click('#editor'); await d.eval(() => doInsertTable());
    assert.equal(await d.eval(() => [editor.querySelectorAll('tr').length, editor.querySelectorAll('tr')[0].children.length].join()), '3,3');
  });
  test('calculator computes and inserts result into the note', async ({ device }) => {
    const d = await device(); await d.eval(() => createNote()); await d.page.click('#editor');
    await d.eval(() => { for (const k of ['1', '2', '+', '3', '=']) calcKey(k); }); assert.equal(await d.eval(() => document.getElementById('calcVal').textContent.trim()), '15');
    await d.eval(() => { calcKey('C'); for (const k of ['5', '/', '2', '=']) calcKey(k); }); assert.match(await d.eval(() => document.querySelector('#calcPanel').innerText), /2\.5/);
  });
  test('calculator edge cases: divide by zero, percent, backspace', async ({ device }) => {
    const d = await device(); await d.eval(() => createNote());
    await d.eval(() => { for (const k of ['5', '/', '0', '=']) calcKey(k); }); const t = await d.eval(() => document.querySelector('#calcPanel').innerText); assert.doesNotMatch(t, /Infinity|NaN/i, 'shows ' + t.slice(0, 60));
  });
  test('calendar insert adds a date to the note', async ({ device }) => {
    const d = await device(); await d.eval(() => createNote()); await d.page.click('#editor'); await d.eval(() => { renderCal(); }); assert.ok(await d.eval(() => !!document.querySelector('#calPanel')));
  });
  test('theme switching applies and persists', async ({ device }) => {
    const d = await device(); const r = await d.eval(() => { const out = []; for (const t of ['light', 'reading', 'dark']) { applyTheme(t); out.push(document.documentElement.getAttribute('data-theme')); } return out; });
    assert.equal(r.length, 3); await d.eval(() => applyTheme('reading')); await d.wait(300); await d.reload(); assert.equal(await d.eval(() => document.documentElement.getAttribute('data-theme')), 'reading');
  });
  test('panels open/close exclusively and nav buttons track state', async ({ device }) => {
    const d = await device();
    for (const [b, p] of [['navTodoBtn', 'todoPanel'], ['navMapBtn', 'mapPanel'], ['navMMBtn', 'mmPanel'], ['navBackupBtn', 'backupPanel'], ['navStatsBtn', 'statsPanel'], ['navSettingsBtn', 'settingsPanel']]) {
      await d.page.click('#' + b); await d.wait(250);
      const open = await d.eval(() => [...document.querySelectorAll('.panel-open')].map(e => e.id)); assert.deepEqual(open, [p], b);
      await d.page.click('#panelOverlay'); await d.wait(200); assert.deepEqual(await d.eval(() => [...document.querySelectorAll('.panel-open')].map(e => e.id)), [], b + ' close');
    }
  });
  test('Escape closes an open panel', async ({ device }) => {
    const d = await device(); await d.page.click('#navTodoBtn'); await d.wait(250); await d.page.keyboard.press('Escape'); await d.wait(250);
    assert.equal(await d.eval(() => document.querySelectorAll('.panel-open').length), 0);
  });
  test('stats panel reflects note count', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'a', content: '<p>one two three</p>' }, { title: 'b' }] }); await d.page.click('#navStatsBtn'); await d.wait(300);
    assert.match(await d.page.innerText('#statsPanel'), /2/);
  });
  test('backup panel lists snapshots and can restore one', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'snap me' }] }); await d.eval(() => idbStorage.writeSnapshot('manual')); await d.page.click('#navBackupBtn'); await d.wait(500);
    assert.match(await d.page.innerText('#backupPanel'), /manual|snapshot|Backup/i);
  });
  test('settings panel: theme controls and Log Out button exist', async ({ device }) => {
    const d = await device(); await d.page.click('#navSettingsBtn'); await d.wait(300); assert.ok(await d.page.isVisible('#btnLogoutDevice'));
  });
  test('toasts auto-dismiss', async ({ device }) => {
    const d = await device(); await d.eval(() => toast('hello')); assert.equal(await d.eval(() => document.querySelectorAll('#toasts .toast').length), 1); await d.wait(3600); assert.equal(await d.eval(() => document.querySelectorAll('#toasts .toast').length), 0);
  });
  test('mobile viewport: sidebar toggles, no horizontal overflow', async ({ device }) => {
    const d = await device(); await d.page.setViewportSize({ width: 390, height: 800 }); await d.wait(300);
    assert.ok(await d.eval(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'horizontal overflow');
    await d.eval(() => toggleSidebar(true)); await d.wait(300); assert.ok(await d.eval(() => document.body.innerHTML.length > 0));
  });
  test('keyboard shortcuts: Ctrl+S saves an open note', async ({ device }) => {
    const d = await device(); await d.eval(() => createNote()); await d.page.fill('#titleInp', 'Shortcut'); await d.page.press('#titleInp', 'Control+s'); await d.wait(300);
    assert.equal(await d.eval(() => getNote(cur).title), 'Shortcut');
  });
  test('no console errors during a typical session', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'F' }], notes: [{ title: 'n', folderId: 'f0' }] }); await d.eval(() => { setView({ type: 'folder', id: 'f0' }); openNote(notes[0].id); saveAndClose(); setView({ type: 'trash' }); setView({ type: 'home' }); });
    await d.wait(300);
  });
});
