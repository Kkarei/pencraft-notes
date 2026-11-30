const { suite, assert } = require('../harness');
const JSZip = require('jszip'); const fs = require('fs');
suite('Import/Export', (test) => {
  test('toMarkdown: headings, emphasis, lists, links, code, quotes', async ({ device }) => {
    const d = await device();
    const md = await d.eval(() => toMarkdown('<h1>T</h1><h2>S</h2><p>a <b>bold</b> and <i>it</i> <a href="https://x.y">link</a></p><ul><li>one</li><li>two</li></ul><ol><li>first</li><li>second</li></ol><blockquote>q</blockquote><pre><code>code()</code></pre><p>inline <code>c</code></p><hr>'));
    for (const re of [/# T/, /## S/, /\*\*bold\*\*/, /\*it\*|_it_/, /\[link\]\(https:\/\/x\.y\)/, /- one/, /- two/, /1\. first/, /2\. second/, /> q/, /```[\s\S]*code\(\)[\s\S]*```/, /`c`/, /---/]) assert.match(md, re);
  });
  test('toMarkdown preserves paragraph separation and line breaks', async ({ device }) => {
    const d = await device(); const md = await d.eval(() => toMarkdown('<p>one</p><p>two<br>three</p>'));
    assert.match(md, /one\s*\n+\s*two/); assert.match(md, /two\s*\n\s*three/);
  });
  test('export md/txt produce correctly named files with content', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ id: 'E', title: 'My: Note/1?', content: '<h2>Head</h2><p>body</p>' }] });
    let dl = d.page.waitForEvent('download'); await d.eval(() => exportNote('md', 'E')); let w = await dl;
    assert.equal(w.suggestedFilename(), 'My Note1.md'); assert.match(fs.readFileSync(await w.path(), 'utf8'), /# My: Note\/1\?[\s\S]*## Head[\s\S]*body/);
    dl = d.page.waitForEvent('download'); await d.eval(() => exportNote('txt', 'E')); w = await dl; assert.match(fs.readFileSync(await w.path(), 'utf8'), /body/);
  });
  test('export .doc is well-formed HTML and escapes the title', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ id: 'E', title: '<script>alert(1)</script>', content: '<p>x</p>' }] });
    const html = await d.eval(() => buildWordDoc(getNote('E'))); assert.doesNotMatch(html, /<script>alert/); assert.match(html, /&lt;script&gt;/);
  });
  test('print/PDF document does not carry executable markup from note content', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ id: 'E', title: 't', content: '<p>ok</p><img src=x onerror="alert(1)"><script>alert(2)</script>' }] });
    const html = await d.eval(() => buildPrintDoc(getNote('E')).replace(/<script>window\.onload[\s\S]*?<\/script>/, ''));
    assert.doesNotMatch(html, /onerror|<script>alert/i, 'raw note HTML written into a same-origin popup');
  });
  test('zip export: unique names for duplicate titles; contents match', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'Dup', content: '<p>1</p>' }, { title: 'Dup', content: '<p>2</p>' }, { title: 'Other', content: '<p>3</p>' }] });
    const dl = d.page.waitForEvent('download'); await d.eval(() => exportNotesAsZip(notes.map(n => n.id))); const w = await dl;
    const zip = await JSZip.loadAsync(fs.readFileSync(await w.path()));
    assert.deepEqual(Object.keys(zip.files).sort(), ['Dup (2).md', 'Dup.md', 'Other.md']);
  });
  test('export-all skips trashed notes', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ title: 'live' }, { title: 'dead', deletedAt: Date.now() }] });
    const dl = d.page.waitForEvent('download'); await d.eval(() => exportAllNotesAsZip()); const w = await dl;
    assert.deepEqual(Object.keys((await JSZip.loadAsync(fs.readFileSync(await w.path()))).files), ['live.md']);
  });
  test('folder export is recursive', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'A' }, { name: 'B', parentId: 'f0' }], notes: [{ title: 'a1', folderId: 'f0' }, { title: 'b1', folderId: 'f1' }, { title: 'out' }] });
    const dl = d.page.waitForEvent('download'); await d.eval(() => exportFolderAsZip('f0')); const w = await dl;
    assert.deepEqual(Object.keys((await JSZip.loadAsync(fs.readFileSync(await w.path()))).files).sort(), ['a1.md', 'b1.md']);
  });
  test('import .md uses first # heading as title and renders HTML', async ({ device }) => {
    const d = await device(); await d.eval(() => importFile(new File(['# Hello Title\n\nsome **bold** text\n\n- a\n- b'], 'whatever.md')));
    await d.wait(400); const n = await d.eval(() => notes[0]); assert.equal(n.title, 'Hello Title'); assert.match(n.content, /<strong>bold<\/strong>/); assert.match(n.content, /<li>a<\/li>/);
  });
  test('import .txt makes paragraphs and escapes HTML', async ({ device }) => {
    const d = await device(); await d.eval(() => importFile(new File(['line1\n\n<b>x</b>\nline3'], 'plain.txt'))); await d.wait(300);
    const c = await d.eval(() => notes[0].content); assert.match(c, /<p>line1<\/p><p>&lt;b&gt;x&lt;\/b&gt;<\/p><p>line3<\/p>/);
  });
  test('import into a folder view files the note there', async ({ device }) => {
    const d = await device(); await d.seed({ folders: [{ name: 'F' }] }); await d.eval(() => setView({ type: 'folder', id: 'f0' })); await d.eval(() => importFile(new File(['hi'], 'a.txt'))); await d.wait(300);
    assert.equal(await d.eval(() => notes[0].folderId), 'f0');
  });
  test('unsupported extension is rejected without creating a note', async ({ device }) => {
    const d = await device(); await d.eval(() => importFile(new File(['x'], 'a.exe'))); await d.wait(300); assert.equal(await d.eval(() => notes.length), 0);
  });
  test('zip import creates one note per .md, ignores other files', async ({ device }) => {
    const z = new JSZip(); z.file('a.md', '# Alpha\n\nx'); z.file('sub/b.md', 'no heading'); z.file('c.txt', 'skip'); const buf = await z.generateAsync({ type: 'nodebuffer' });
    const d = await device(); await d.eval(async (b) => { await importFile(new File([new Uint8Array(b)], 'bulk.zip')); }, [...buf]); await d.wait(500);
    assert.deepEqual(await d.eval(() => notes.map(n => n.title).sort()), ['Alpha', 'b']);
  });
  test('zip with no markdown files reports an error', async ({ device }) => {
    const z = new JSZip(); z.file('x.txt', 'a'); const buf = await z.generateAsync({ type: 'nodebuffer' });
    const d = await device(); await d.eval(async (b) => { await importFile(new File([new Uint8Array(b)], 'e.zip')); }, [...buf]); await d.wait(400);
    assert.match(await d.page.innerText('#toasts'), /No \.md files/); assert.equal(await d.eval(() => notes.length), 0);
  }, { allowErrors: true });
  test('imported Markdown cannot smuggle script handlers into the note', async ({ device }) => {
    const d = await device(); await d.eval(() => importFile(new File(['# t\n\n<img src=x onerror="window.__imp=1">\n\n<script>window.__imp2=1</script>\n\n[x](javascript:alert(1))'], 'evil.md'))); await d.wait(600);
    const c = await d.eval(() => notes[0].content); assert.doesNotMatch(c, /onerror|<script|javascript:/i, 'stored unsanitised: ' + c.slice(0, 120));
    assert.equal(await d.eval(() => window.__imp), undefined);
  });
  test('round trip: export md then import yields equivalent text', async ({ device }) => {
    const d = await device(); await d.seed({ notes: [{ id: 'R', title: 'Round', content: '<h2>H</h2><p>para <b>b</b></p><ul><li>x</li></ul>' }] });
    const dl = d.page.waitForEvent('download'); await d.eval(() => exportNote('md', 'R')); const w = await dl; const text = fs.readFileSync(await w.path(), 'utf8');
    await d.eval((t) => importFile(new File([t], 'Round.md')), text); await d.wait(400);
    const txt = await d.eval(() => plain(notes[0].content)); assert.match(txt, /para/); assert.match(txt, /x/); assert.equal(await d.eval(() => notes[0].title), 'Round');
  });
});
