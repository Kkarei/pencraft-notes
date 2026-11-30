#!/usr/bin/env node
/* Performance benchmark:  node tests/perf/bench.js [--json=out.json] [sizes...]
   Seeds N notes (≈2 KB each) + folders, then times the operations a user triggers constantly. */
const { Harness } = require('../harness');
const fs = require('fs');
const args = process.argv.slice(2); const jsonOut = (args.find(a => a.startsWith('--json=')) || '').split('=')[1];
const sizes = args.filter(a => /^\d+$/.test(a)).map(Number); if (!sizes.length) sizes.push(500, 2000, 5000);

async function measure(h, N) {
  const d = await h.device(); const F = Math.max(10, Math.round(N / 25));
  await d.eval(([N, F]) => {
    const lorem = 'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor. ';
    folders = Array.from({ length: F }, (_, i) => ({ id: 'f' + i, name: 'Folder ' + i, parentId: i % 5 === 0 ? null : 'f' + (i - (i % 5)), color: null, icon: 'folder', pinned: false, order: i, created: i, modified: i }));
    notes = Array.from({ length: N }, (_, i) => ({ id: 'n' + i, title: 'Note title ' + i, content: '<h2>Heading ' + i + '</h2><p>' + lorem.repeat(8) + '</p><p>' + lorem.repeat(8) + '</p><ul><li>a</li><li>b</li></ul>', created: i, modified: Date.now() - i * 1000, dateTime: i, dateMode: 'manual', folderId: i % 3 ? 'f' + (i % F) : null, archived: false, deletedAt: null, tags: [], pinned: i % 17 === 0 }));
    persist(); persistFolders(); expandAllFolders();
  }, [N, F]);
  await d.wait(1500);
  const bytes = await d.eval(() => idbStorage.getItem(KEY).length);
  const t = await d.eval(() => {
    const time = (fn, n = 5) => { fn(); const s = performance.now(); for (let i = 0; i < n; i++) fn(); return +((performance.now() - s) / n).toFixed(2); };
    const r = {};
    setView({ type: 'all' });
    r.renderList = time(() => renderList());
    r.renderFolderTree = time(() => renderFolderTree());
    r.renderHome = time(() => renderHome());
    r.search_per_keystroke = time(() => { searchInp.value = 'ipsum'; renderList(); searchInp.value = ''; });
    r.getFilteredNotes_search = time(() => { searchInp.value = 'zzzzqq'; getFilteredNotes(); searchInp.value = ''; });
    r.persist = time(() => persist(), 3);
    r.openNote = time(() => openNote('n10'), 3);
    r.commitSave = time(() => { editor.innerHTML += '<p>x</p>'; commitSave(); }, 3);
    r.sortChange = time(() => { sortMode = 'title-asc'; renderList(); sortMode = 'modified-desc'; }, 3);
    r.folderNoteCount_all = time(() => folders.forEach(f => folderNoteCount(f.id)), 3);
    r.setView_folder = time(() => setView({ type: 'folder', id: 'f5' }), 3);
    return r;
  });
  const heap = await d.eval(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null);
  await d.page.reload(); const t0 = Date.now(); await d.ready(); const reloadMs = await d.eval(() => __PENCRAFT_BOOT__.readyMs);
  const firstPaint = await d.eval(() => Math.round(performance.now()));
  await d.close();
  return { N, folders: F, dataMB: +(bytes / 1048576).toFixed(2), bootMs: reloadMs, heapMB: heap, ...t };
}
(async () => {
  const h = await Harness.start(); const out = [];
  for (const N of sizes) { const r = await measure(h, N); out.push(r); console.log(JSON.stringify(r)); }
  await h.stop();
  console.log('\n' + ['N', 'dataMB', 'bootMs', 'renderList', 'folderTree', 'home', 'search/key', 'persist', 'openNote', 'commitSave', 'heapMB'].join('\t'));
  out.forEach(r => console.log([r.N, r.dataMB, r.bootMs, r.renderList, r.renderFolderTree, r.renderHome, r.search_per_keystroke, r.persist, r.openNote, r.commitSave, r.heapMB].join('\t')));
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1));
})();
