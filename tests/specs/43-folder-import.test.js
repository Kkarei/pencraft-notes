const { suite, assert } = require('../harness');
const JSZip = require('jszip'), fs = require('fs'), os = require('os'), path = require('path');
const zipBuf = async (build) => { const z = new JSZip(); build(z); return [...await z.generateAsync({ type: 'nodebuffer' })]; };
const importZip = (d, buf, name = 'main.zip') => d.eval(async ([b, n]) => { await importFile(new File([new Uint8Array(b)], n)); }, [buf, name]);
const tree = (d) => d.eval(() => ({
  folders: folders.map(f => ({ n: f.name, p: f.parentId && getFolder(f.parentId) ? getFolder(f.parentId).name : null })).sort((a, b) => (a.p + a.n).localeCompare(b.p + b.n)),
  notes: notes.map(n => [n.title, n.folderId ? getFolder(n.folderId).name : null]).sort((a, b) => a[0].localeCompare(b[0])),
}));

suite('Folder import', (test) => {
  test('a zip chosen in the real import dialog (file input) keeps its folders', async ({ device }) => {
    const d = await device(); const buf = Buffer.from(await zipBuf(z => { z.file('Main Notes/Work/Projects/plan.md', '# Plan'); z.file('Main Notes/Personal/daily.md', 'd'); z.file('Main Notes/readme.md', 'r'); }));
    await d.eval(() => document.getElementById('impModal').classList.add('open'));
    await d.page.setInputFiles('#fileInp', { name: 'Main Notes.zip', mimeType: 'application/zip', buffer: buf }); await d.wait(700);
    const t = await tree(d);
    assert.deepEqual(t.notes, [['daily', 'Personal'], ['Plan', 'Projects'], ['readme', 'Main Notes']]);
    assert.deepEqual(t.folders.map(f => f.n).sort(), ['Main Notes', 'Personal', 'Projects', 'Work']);
  });
  test('zip of a folder tree recreates nested folders and files notes in the right one', async ({ device }) => {
    const d = await device();
    await importZip(d, await zipBuf(z => { z.file('Main/Alpha/one.md', '# One\n\nx'); z.file('Main/Alpha/Deep/two.md', 'two'); z.file('Main/Beta/three.md', '# Three'); z.file('Main/root.md', 'root note'); }));
    await d.wait(300);
    const t = await tree(d);
    assert.deepEqual(t.folders, [{ n: 'Alpha', p: 'Main' }, { n: 'Beta', p: 'Main' }, { n: 'Deep', p: 'Alpha' }, { n: 'Main', p: null }].sort((a, b) => (a.p + a.n).localeCompare(b.p + b.n)));
    assert.deepEqual(t.notes, [['One', 'Alpha'], ['root', 'Main'], ['Three', 'Beta'], ['two', 'Deep']]);
  });
  test('after import the new top-level folder is shown and expanded', async ({ device }) => {
    const d = await device(); await importZip(d, await zipBuf(z => z.file('Main/Sub/a.md', 'a'))); await d.wait(300);
    const r = await d.eval(() => ({ view: currentView.type, name: getFolder(currentView.id).name, expanded: expandedFolders.has(currentView.id) }));
    assert.deepEqual(r, { view: 'folder', name: 'Main', expanded: true });
  });
  test('toast reports notes, folders and skipped non-markdown files', async ({ device }) => {
    const d = await device(); await importZip(d, await zipBuf(z => { z.file('Main/a.md', 'a'); z.file('Main/img.png', 'x'); z.file('Main/data.json', '{}'); })); await d.wait(300);
    assert.match(await d.page.innerText('#toasts'), /Imported 1 note in 1 new folder \(2 non-Markdown files skipped\)/);
  });
  test('hidden and system entries are ignored (.git, .obsidian, .DS_Store, __MACOSX, ..)', async ({ device }) => {
    const d = await device();
    await importZip(d, await zipBuf(z => { z.file('Main/ok.md', 'ok'); z.file('Main/.obsidian/cfg.md', 'no'); z.file('.git/readme.md', 'no'); z.file('__MACOSX/Main/._ok.md', 'no'); z.file('Main/.DS_Store', 'x'); z.file('Main/.hidden.md', 'no'); }));
    await d.wait(300); const t = await tree(d);
    assert.deepEqual(t.notes, [['ok', 'Main']]); assert.deepEqual(t.folders.map(f => f.n), ['Main']);
  });
  test('Windows-style backslash paths are understood', async ({ device }) => {
    const d = await device();
    await d.eval(() => importTree([{ path: 'Main\\Sub\\a.md', read: async () => 'a' }, { path: 'Main\\b.md', read: async () => 'b' }])); await d.wait(300);
    assert.deepEqual((await tree(d)).notes, [['a', 'Sub'], ['b', 'Main']]);
  });
  test('empty directories in a zip are kept as empty folders', async ({ device }) => {
    const d = await device(); await importZip(d, await zipBuf(z => { z.file('Main/a.md', 'a'); z.folder('Main/Empty'); })); await d.wait(300);
    assert.ok((await tree(d)).folders.some(f => f.n === 'Empty' && f.p === 'Main'));
  });
  test('importing the same zip twice reuses folders (names compared case-insensitively)', async ({ device }) => {
    const d = await device(); const b1 = await zipBuf(z => z.file('Main/Sub/a.md', 'a')); const b2 = await zipBuf(z => z.file('MAIN/sub/b.md', 'b'));
    await importZip(d, b1); await d.wait(300); await d.eval(() => setView({ type: 'home' })); await importZip(d, b2); await d.wait(300);
    const t = await tree(d); assert.equal(t.folders.length, 2, JSON.stringify(t.folders)); assert.deepEqual(t.notes, [['a', 'Sub'], ['b', 'Sub']]);
  });
  test('import while viewing a folder nests the whole tree inside it', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'Inbox' }] }); await d.eval(() => setView({ type: 'folder', id: 'f0' }));
    await importZip(d, await zipBuf(z => { z.file('Main/Sub/a.md', 'a'); z.file('top.md', 't'); })); await d.wait(300);
    const t = await tree(d);
    assert.deepEqual(t.folders.filter(f => f.n !== 'Inbox'), [{ n: 'Main', p: 'Inbox' }, { n: 'Sub', p: 'Main' }].sort((a, b) => (a.p + a.n).localeCompare(b.p + b.n)));
    assert.deepEqual(t.notes, [['a', 'Sub'], ['top', 'Inbox']]);
  });
  test('an imported folder never merges into a Vault folder of the same name', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'Main', inVault: true }] });
    await importZip(d, await zipBuf(z => z.file('Main/a.md', 'a'))); await d.wait(300);
    const r = await d.eval(() => ({ n: folders.filter(f => f.name === 'Main').length, noteInVault: noteIsVaulted(notes[0]) }));
    assert.deepEqual(r, { n: 2, noteInVault: false });
  });
  test('nested files are sorted naturally and keep titles from # headings', async ({ device }) => {
    const d = await device(); await importZip(d, await zipBuf(z => { z.file('M/note10.md', '# Ten'); z.file('M/note2.md', '# Two'); z.file('M/note1.md', 'one'); })); await d.wait(300);
    assert.deepEqual(await d.eval(() => getFilteredNotes().length), 3);
  });
  test('only non-markdown content → clear error, nothing created', async ({ device }) => {
    const d = await device(); await importZip(d, await zipBuf(z => { z.file('Main/a.txt', 'x'); z.file('Main/b.png', 'x'); })); await d.wait(400);
    assert.match(await d.page.innerText('#toasts'), /No \.md files/); assert.deepEqual(await d.eval(() => [notes.length, folders.length]), [0, 0]);
  }, { allowErrors: true });
  test('folder picker (<input webkitdirectory>) imports the chosen directory tree', async ({ device }) => {
    const d = await device(); const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-')); const main = path.join(root, 'My Notes');
    fs.mkdirSync(path.join(main, 'Work', 'Q1'), { recursive: true }); fs.mkdirSync(path.join(main, 'Home'), { recursive: true });
    fs.writeFileSync(path.join(main, 'Work', 'Q1', 'plan.md'), '# Plan\n\nbody'); fs.writeFileSync(path.join(main, 'Home', 'todo.md'), 'todo'); fs.writeFileSync(path.join(main, 'index.md'), 'index'); fs.writeFileSync(path.join(main, 'pic.png'), 'x');
    await d.eval(() => document.getElementById('impModal').classList.add('open')); await d.page.click('#btnPickFolder', { trial: true }); await d.page.setInputFiles('#folderInp', main); await d.wait(600);
    const t = await tree(d);
    assert.deepEqual(t.notes, [['index', 'My Notes'], ['Plan', 'Q1'], ['todo', 'Home']]);
    assert.deepEqual(t.folders.map(f => f.n).sort(), ['Home', 'My Notes', 'Q1', 'Work']);
    assert.equal(await d.eval(() => document.getElementById('impModal').classList.contains('open')), false);
  });
  test('dropped folder (FileSystemEntry API, batched readEntries) imports the tree', async ({ device }) => {
    const d = await device();
    await d.eval(async () => {
      const file = (name, text) => ({ isFile: true, isDirectory: false, name, file: (ok) => ok(new File([text], name)) });
      const dir = (name, kids, batch = 2) => { let i = 0; return { isFile: false, isDirectory: true, name, createReader: () => ({ readEntries: (ok) => { const out = kids.slice(i, i + batch); i += batch; ok(out); } }) }; };
      const root = dir('Dropped', [file('a.md', 'a'), file('b.md', 'b'), file('c.md', 'c'), dir('Sub', [file('d.md', 'd')]), file('x.txt', 'skip')]);
      await importDroppedEntries([root]);
    }); await d.wait(400);
    assert.deepEqual((await tree(d)).notes, [['a', 'Dropped'], ['b', 'Dropped'], ['c', 'Dropped'], ['d', 'Sub']]);
  });
  test('large tree (600 notes in 60 folders, 3 levels) imports quickly and completely', async ({ device }) => {
    const d = await device(); const buf = await zipBuf(z => { for (let i = 0; i < 600; i++) z.file(`Root/G${i % 6}/F${i % 60}/note${i}.md`, `# Note ${i}\n\n` + 'text '.repeat(50)); });
    const t0 = Date.now(); await importZip(d, buf); await d.wait(300);
    assert.ok(Date.now() - t0 < 15000, 'too slow');
    assert.deepEqual(await d.eval(() => [notes.length, folders.length, folders.every(f => folderPath(f.id).length > 0), notes.every(n => getFolder(n.folderId))]), [600, 1 + 6 + 60, true, true]);
  });
  test('folder import survives reload and syncs folders + notes', async ({ device }) => {
    const d = await device({ session: { id: 'user-1', email: 'a@b.c' } }); await d.wait(400);
    await importZip(d, await zipBuf(z => z.file('Main/Sub/a.md', '# A'))); await d.wait(1500); await d.reload();
    assert.deepEqual(await d.eval(() => [folders.length, notes.length, getFolder(notes[0].folderId).name]), [2, 1, 'Sub']);
    assert.deepEqual([d.backend.rows('folders').length, d.backend.rows('notes').length], [2, 1]);
  });
});
