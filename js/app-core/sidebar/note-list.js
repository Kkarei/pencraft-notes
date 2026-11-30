/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/sidebar/note-list.js
 * Sidebar note list: filtering + render
 *
 * Layer     : app-core/sidebar
 * Old file  : index.html lines 4992–5138   (old line = new line + +4980)
 * Functions : getFilteredNotes, renderList, updateNoteCount
 * DOM ids   : sbCount
 * React     : `<NoteList/>` + `useFilteredNotes()` selector.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L4992–L5138) ── */
/* ═══════════════════════════════
   RENDER
═══════════════════════════════ */

/* Notes for the current sidebar view (or global search results) */
function getFilteredNotes() {
  const q = searchInp.value.toLowerCase().trim();
  if (q) {
    /* Global search: title, content, or any ancestor folder name */
    return notes.filter(n => {
      if (n.deletedAt) return false;
      if (n.title.toLowerCase().includes(q)) return true;
      if (notePlainLower(n).includes(q)) return true;
      return folderPath(n.folderId).some(f => f.name.toLowerCase().includes(q));
    });
  }
  switch (currentView.type) {
    case 'folder':
      return notes.filter(n => (n.folderId||null) === currentView.id && !n.deletedAt && !n.archived);
    case 'unfiled':
      return notes.filter(n => !n.folderId && !n.deletedAt && !n.archived);
    case 'recent':
      return notes.filter(n => !n.deletedAt && !n.archived)
                   .slice().sort((a,b) => (b.modified||0) - (a.modified||0)).slice(0, 30);
    case 'archive':
      return notes.filter(n => n.archived && !n.deletedAt);
    case 'trash':
      return notes.filter(n => !!n.deletedAt);
    case 'favorites':
      /* Favorites — notes the user has starred via the note context menu.
         Excludes trashed/archived notes, consistent with the 'all' view. */
      return notes.filter(n => n.pinned && !n.deletedAt && !n.archived);
    default: // 'all'
      return notes.filter(n => !n.deletedAt && !n.archived);
  }
}

/* Rendering every note as DOM (≈12 elements + 2 SVGs each) was ~95% of renderList's time and made typing,
   search and every autosave janky with thousands of notes. Rows are now rendered in pages; the rest
   load as the "Show more" row scrolls into view. All row interactions use delegation, so nothing else changes. */
const NOTE_LIST_PAGE = 150;
const _titleCollator = new Intl.Collator();
let _listMore = null, _listMoreObs = null;
function renderList() {
  const q = searchInp.value.toLowerCase().trim();
  let list = getFilteredNotes();

  const isTrash   = !q && currentView.type === 'trash';
  const isArchive = !q && currentView.type === 'archive';
  const isRecent  = !q && currentView.type === 'recent';
  const showPath  = !!q || currentView.type !== 'folder';

  if (isTrash) {
    list = list.slice().sort((a,b) => (b.deletedAt||0) - (a.deletedAt||0));
  } else if (!isRecent) {
    /* Sort */
    const sizeOf  = n => (n.title || '').length + (n.content || '').length;
    const tCache  = new Map();      // title keys computed once per note per render, not once per comparison
    const titleOf = n => { let t = tCache.get(n); if (t === undefined) { t = noteTitle(n).toLowerCase(); tCache.set(n, t); } return t; };
    const cmps = {
      'modified-desc': (a,b) => (b.modified||0) - (a.modified||0),
      'modified-asc':  (a,b) => (a.modified||0) - (b.modified||0),
      'created-desc':  (a,b) => (b.created||0)  - (a.created||0),
      'created-asc':   (a,b) => (a.created||0)  - (b.created||0),
      'title-asc':     (a,b) => _titleCollator.compare(titleOf(a), titleOf(b)),
      'title-desc':    (a,b) => _titleCollator.compare(titleOf(b), titleOf(a)),
      'size-desc':     (a,b) => sizeOf(b) - sizeOf(a),
      'size-asc':      (a,b) => sizeOf(a) - sizeOf(b),
    };
    list = list.slice().sort(cmps[sortMode] || cmps['modified-desc']);
  }

  notesList.classList.toggle('sel-mode', selMode);
  notesList.classList.toggle('trash-view', isTrash);
  notesList.classList.toggle('archive-view', isArchive);

  if (!list.length) {
    let msg;
    if (q)                                    msg = 'No notes match your search.';
    else if (currentView.type === 'folder')  msg = 'This folder is empty.<br>Drag notes here or create one.';
    else if (currentView.type === 'unfiled') msg = 'No unfiled notes — everything is organized!';
    else if (currentView.type === 'recent')  msg = 'No recent notes yet.';
    else if (currentView.type === 'archive') msg = 'Archive is empty.';
    else if (currentView.type === 'trash')   msg = 'Trash is empty.';
    else                                      msg = 'No notes yet.<br>Create one to begin!';
    notesList.innerHTML = `<div class="empty-list">${msg}</div>`;
    updateSelBar();
    updateNoteCount();
    return;
  }

  const pathCache = new Map();
  const rowHtml = n => {
    const prev  = notePlain(n).slice(0, 80).replace(/\s+/g, ' ').trim().slice(0, 55);
    const isSel = selected.has(n.id);
    let path = '';
    if (showPath && n.folderId) { path = pathCache.get(n.folderId); if (path === undefined) { path = folderPathStr(n.folderId); pathCache.set(n.folderId, path); } }

    let metaRight;
    if (isTrash) {
      const d = daysLeftInTrash(n);
      metaRight = `<div class="ni-date ni-trash-meta">${d === 0 ? 'Deletes today' : `${d}d left`}</div>`;
    } else {
      metaRight = `<div class="ni-date">${ago(n.modified)}</div>`;
    }

    let action2;
    if (isTrash) {
      action2 = `<button class="ni-restore" data-restore="${n.id}" title="Restore note">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><polyline points="3 3 3 8 8 8"/></svg>
      </button>`;
    } else {
      action2 = `<button class="ni-archive" data-archive="${n.id}" title="${n.archived ? 'Unarchive note' : 'Archive note'}">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="18" height="5" rx="1"/><path d="M4 8v11a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V8"/><line x1="10" y1="12" x2="14" y2="12"/></svg>
      </button>`;
    }

    const delAttr  = isTrash ? `data-delforever="${n.id}"` : `data-del="${n.id}"`;
    const delTitle = isTrash ? 'Delete forever' : 'Move to Trash';

    return `
    <div class="note-item${n.id === cur && !selMode ? ' active' : ''}${isSel ? ' selected' : ''}" data-id="${n.id}" draggable="true">
      <div class="ni-check" aria-hidden="true">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><polyline points="20 6 9 17 4 12"/></svg>
      </div>
      ${path ? `<div class="ni-path">${folderIconSvg('folder',10)}<span>${esc(path)}</span></div>` : ''}
      <div class="ni-title">${esc(noteTitle(n))}</div>
      <div class="ni-meta">
        <div class="ni-preview">${esc(prev || 'Empty note')}</div>
        ${metaRight}
      </div>
      ${action2}
      <button class="ni-del" ${delAttr} title="${delTitle}">
        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    </div>`;
  };
  notesList.innerHTML = list.slice(0, NOTE_LIST_PAGE).map(rowHtml).join('') + (list.length > NOTE_LIST_PAGE ? moreRowHtml(list.length - NOTE_LIST_PAGE) : '');
  _listMore = list.length > NOTE_LIST_PAGE ? { list, rowHtml, next: NOTE_LIST_PAGE } : null;
  watchListMore();
  updateSelBar();
  updateNoteCount(list.length);
}
function moreRowHtml(n) { return `<div class="list-more" id="listMore" role="button" tabindex="0">Show ${n} more…</div>`; }
function loadMoreNotes() {
  const m = _listMore, row = document.getElementById('listMore');
  if (!m || !row) return;
  const chunk = m.list.slice(m.next, m.next + NOTE_LIST_PAGE);
  row.insertAdjacentHTML('beforebegin', chunk.map(m.rowHtml).join(''));
  m.next += chunk.length;
  if (m.next >= m.list.length) { if (_listMoreObs) _listMoreObs.disconnect(); row.remove(); _listMore = null; }
  else row.textContent = `Show ${m.list.length - m.next} more…`;
}
function watchListMore() {
  if (_listMoreObs) _listMoreObs.disconnect();
  const row = document.getElementById('listMore');
  if (!row || typeof IntersectionObserver === 'undefined') return;
  _listMoreObs = _listMoreObs || new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) loadMoreNotes(); }, { rootMargin: '600px' });
  _listMoreObs.observe(row);
}
notesList.addEventListener('click', e => { if (e.target.closest('#listMore')) loadMoreNotes(); });

function updateNoteCount(known) {
  const el = $('sbCount');
  if (!el) return;
  const q = searchInp && searchInp.value ? searchInp.value.trim() : '';
  const shown = typeof known === 'number' ? known : getFilteredNotes().length;   /* renderList already has the count — don't filter everything twice */
  if (q) {
    el.innerHTML = `<strong>${shown}</strong> result${shown === 1 ? '' : 's'}`;
    return;
  }
  const noun = currentView.type === 'trash' ? 'item' : 'note';
  el.innerHTML = `<strong>${shown}</strong> ${noun}${shown === 1 ? '' : 's'}`;
}

