/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/io/import.js
 * Import md/txt/pdf/docx + bulk zip import
 *
 * Layer     : app-core/io
 * Old file  : index.html lines 6319–6464   (old line = new line + +6308)
 * Functions : importFile, importZipFile, importFolderFiles, importDroppedEntries, importTree, readText, importPDF, importDOCX, esc2
 * React     : `lib/import` + `<ImportDialog/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L6319–L6464) ── */
/* ═══════════════════════════════
   IMPORT
═══════════════════════════════ */
async function importFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();

  if (ext === 'zip') {
    try {
      await importZipFile(file);
    } catch (e) {
      console.error(e);
      toast(`Import failed: ${e.message}`, 'err');
    }
    return;
  }

  let title   = file.name.replace(/\.[^.]+$/, '');
  let content = '';

  try {
    if (ext === 'md') {
      const text = await readText(file);
      const m = text.match(/^#\s+(.+)/m);
      if (m) title = m[1].trim();
      content = (typeof marked !== 'undefined')
        ? marked.parse(text)
        : `<pre>${esc2(text)}</pre>`;
    }

    else if (ext === 'txt') {
      const text = await readText(file);
      content = text.split('\n').map(l =>
        l.trim() ? `<p>${esc2(l)}</p>` : ''
      ).filter(Boolean).join('');
    }

    else if (ext === 'pdf') {
      content = await importPDF(file);
    }

    else if (ext === 'doc' || ext === 'docx') {
      content = await importDOCX(file);
    }

    else {
      toast('Unsupported file type', 'err'); return;
    }

    const note = {
      id: uid(), title, content: sanitizeHtml(content), created: Date.now(), modified: Date.now(),
      dateTime: Date.now(), dateMode: 'auto',
      folderId: currentView.type === 'folder' ? currentView.id : null,
      archived: false, deletedAt: null, tags: [], pinned: false,
    };
    notes.unshift(note);
    persist();
    renderList();
    renderFolderTree();
    openNote(note.id);
    toast(`Imported "${title}" ✓`, 'ok');
  } catch (e) {
    console.error(e);
    toast(`Import failed: ${e.message}`, 'err');
  }
}

/* ═══════════════════════════════
   BULK IMPORT — folders, or a .zip of a folder, of Markdown notes
   The directory structure is recreated as app folders (nested to any depth).
═══════════════════════════════ */
async function importZipFile(file) {
  if (typeof JSZip === 'undefined') throw new Error('ZIP library not loaded — check connection');
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  await importTree(Object.values(zip.files).map(f => ({ path: f.name, isDir: f.dir, read: () => f.async('string') })));
}

/* Folder chosen with <input webkitdirectory>: every File carries webkitRelativePath ("Main/Sub/a.md") */
async function importFolderFiles(fileList) {
  try {
    await importTree(Array.from(fileList).map(f => ({ path: f.webkitRelativePath || f.name, read: () => readText(f) })));
  } catch (e) { console.error(e); toast(`Import failed: ${e.message}`, 'err'); }
}

/* Folder dropped onto the import dialog (FileSystemEntry API) */
async function importDroppedEntries(entries) {
  try {
    const items = [];
    const walk = async (entry, prefix) => {
      if (entry.isFile) {
        const file = await new Promise((res, rej) => entry.file(res, rej));
        items.push({ path: prefix + entry.name, read: () => readText(file) });
      } else if (entry.isDirectory) {
        items.push({ path: prefix + entry.name, isDir: true });
        const reader = entry.createReader();
        let batch;
        do {                                           // readEntries returns at most ~100 entries per call
          batch = await new Promise((res, rej) => reader.readEntries(res, rej));
          for (const child of batch) await walk(child, prefix + entry.name + '/');
        } while (batch.length);
      }
    };
    for (const e of entries) await walk(e, '');
    await importTree(items);
  } catch (e) { console.error(e); toast(`Import failed: ${e.message}`, 'err'); }
}

/* items: [{ path:'Main/Sub/note.md', isDir?:bool, read?:() => Promise<string> }]
   - folders are created from the path (existing folders with the same name under the same parent are reused,
     so importing twice doesn't duplicate the folder tree);
   - hidden/system entries (.git, .obsidian, .DS_Store, __MACOSX …) and non-Markdown files are skipped;
   - everything lands inside the folder you are currently viewing (or the top level). */
async function importTree(items) {
  const MD = /\.(md|markdown)$/i;
  const parts = p => String(p).replace(/\\/g, '/').split('/').map(s => s.trim()).filter(s => s && s !== '.');
  const mdEntries = [], dirEntries = [];
  let skipped = 0;
  for (const it of items) {
    const segs = parts(it.path);
    if (!segs.length || segs.some(s => s === '..' || s === '__MACOSX' || s.startsWith('.'))) continue;
    if (it.isDir) { dirEntries.push(segs); continue; }
    if (!MD.test(segs[segs.length - 1])) { skipped++; continue; }
    mdEntries.push({ dirs: segs.slice(0, -1), file: segs[segs.length - 1], read: it.read });
  }
  if (!mdEntries.length) throw new Error('No .md files found');
  mdEntries.sort((a, b) => (a.dirs.join('/') + '/' + a.file).localeCompare(b.dirs.join('/') + '/' + b.file, undefined, { numeric: true }));

  const rootId = currentView.type === 'folder' ? currentView.id : null;
  const created = [], pathCache = new Map();
  const ensureFolder = (parentId, rawName) => {
    const name = rawName.slice(0, 60);
    let f = folders.find(x => (x.parentId || null) === (parentId || null) && x.name.toLowerCase() === name.toLowerCase() && !x.inVault && !folderInVaultChain(x.id));
    if (!f) {
      const sibs = folders.filter(x => (x.parentId || null) === (parentId || null));
      const now = Date.now();
      f = { id: uid(), name, parentId: parentId || null, color: null, icon: 'folder', pinned: false,
            order: sibs.length ? Math.max(...sibs.map(s => s.order || 0)) + 1 : 0, created: now, modified: now };
      folders.push(f); created.push(f);
    }
    return f;
  };
  const ensurePath = dirs => {
    let parent = rootId, key = '';
    for (const d of dirs) {
      key += '/' + d.toLowerCase();
      let id = pathCache.get(key);
      if (!id) { id = ensureFolder(parent, d).id; pathCache.set(key, id); }
      parent = id;
    }
    return parent;
  };
  dirEntries.forEach(ensurePath);                      // keep empty folders from a zip too

  const now = Date.now(), imported = [];
  for (let i = 0; i < mdEntries.length; i++) {
    const e = mdEntries[i];
    const text = await e.read();
    let title = e.file.replace(/\.(md|markdown)$/i, '');
    const m = text.match(/^#\s+(.+)/m);
    if (m) title = m[1].trim();
    const content = (typeof marked !== 'undefined') ? marked.parse(text) : `<pre>${esc2(text)}</pre>`;
    const ts = now - i;                                // stagger so list order mirrors path order
    imported.push({
      id: uid(), title, content: sanitizeHtml(content), created: ts, modified: ts,
      dateTime: ts, dateMode: 'auto',
      folderId: e.dirs.length ? ensurePath(e.dirs) : rootId, archived: false, deletedAt: null, tags: [], pinned: false,
    });
    if (i % 25 === 24) await new Promise(r => setTimeout(r));   // let the UI breathe on big imports
  }

  notes = imported.concat(notes);                      // one allocation instead of N unshifts
  if (created.length) {
    persistFolders();
    created.filter(f => (f.parentId || null) === (rootId || null)).forEach(f => expandedFolders.add(f.id));
    persistFolderUI();
  }
  persist();
  renderList();
  const tops = created.filter(f => (f.parentId || null) === (rootId || null));
  if (tops.length === 1) setView({ type: 'folder', id: tops[0].id });    // show the imported tree
  else { renderFolderTree(); if (imported.length === 1) openNote(imported[0].id); }
  const fl = created.length ? ` in ${created.length} new folder${created.length === 1 ? '' : 's'}` : '';
  const sk = skipped ? ` (${skipped} non-Markdown file${skipped === 1 ? '' : 's'} skipped)` : '';
  toast(`Imported ${imported.length} note${imported.length === 1 ? '' : 's'}${fl}${sk} ✓`, 'ok');
}

function readText(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload  = e => res(e.target.result);
    fr.onerror = () => rej(new Error('Could not read file'));
    fr.readAsText(file, 'utf-8');
  });
}

async function importPDF(file) {
  if (typeof pdfjsLib === 'undefined') throw new Error('PDF.js not loaded — check internet connection');
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  let out = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page  = await pdf.getPage(i);
    const items = (await page.getTextContent()).items;
    const text  = items.map(it => it.str).join(' ');
    if (text.trim()) out += `<p>${esc2(text.trim())}</p>`;
  }
  return out || '<p>(No text found in PDF)</p>';
}

async function importDOCX(file) {
  if (typeof mammoth === 'undefined') throw new Error('Mammoth.js not loaded — check internet connection');
  const buf    = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer: buf });
  if (result.messages?.length) console.warn('mammoth warnings:', result.messages);
  return result.value || '';
}

function esc2(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

