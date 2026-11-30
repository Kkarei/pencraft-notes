/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/io/import.js
 * Import md/txt/pdf/docx + bulk zip import
 *
 * Layer     : app-core/io
 * Old file  : index.html lines 6319–6464   (old line = new line + +6308)
 * Functions : importFile, importZipFile, readText, importPDF, importDOCX, esc2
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
   BULK IMPORT — .zip of Markdown notes
═══════════════════════════════ */
async function importZipFile(file) {
  if (typeof JSZip === 'undefined') throw new Error('ZIP library not loaded — check connection');
  const buf  = await file.arrayBuffer();
  const zip  = await JSZip.loadAsync(buf);

  const entries = Object.values(zip.files)
    .filter(f => !f.dir && /\.(md|markdown)$/i.test(f.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  if (!entries.length) throw new Error('No .md files found in the ZIP');

  const now = Date.now();
  const imported = [];

  const targetFolderId = currentView.type === 'folder' ? currentView.id : null;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const text  = await entry.async('string');
    let title   = entry.name.split('/').pop().replace(/\.(md|markdown)$/i, '');
    const m = text.match(/^#\s+(.+)/m);
    if (m) title = m[1].trim();
    const content = (typeof marked !== 'undefined')
      ? marked.parse(text)
      : `<pre>${esc2(text)}</pre>`;
    // Stagger timestamps so list order mirrors the zip's alphabetical order
    const ts = now - i;
    const note = {
      id: uid(), title, content: sanitizeHtml(content), created: ts, modified: ts,
      dateTime: ts, dateMode: 'auto',
      folderId: targetFolderId, archived: false, deletedAt: null, tags: [], pinned: false,
    };
    notes.unshift(note);
    imported.push(note);
  }

  persist();
  renderList();
  renderFolderTree();
  if (imported.length) openNote(imported[0].id);
  toast(`Imported ${imported.length} note${imported.length === 1 ? '' : 's'} ✓`, 'ok');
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

