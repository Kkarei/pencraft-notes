/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/notes/note-ops.js
 * Create/open/delete/archive/favorite/save note
 *
 * Layer     : app-core/notes
 * Old file  : index.html lines 4780–4991   (old line = new line + +4766)
 * Functions : createNote, openNote, showWelcome, renderNoteMetaBar, refreshOpenNoteMetaBar,
 *             getNote, deleteNote, softDeleteNoteUI, restoreNoteUI, toggleArchiveNoteUI,
 *             toggleFavoriteNoteUI, commitSave, saveAndClose
 * DOM ids   : goTopBtn, nmbDeleteForever, nmbMove, nmbRestore, nmbUnarchive, noteMetaBar
 * React     : `notesSlice` actions + `<NoteHeader/>` / `<NoteMetaBar/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L4780–L4991) ── */
/* ═══════════════════════════════
   NOTE OPERATIONS
═══════════════════════════════ */
function createNote() {
  const note = {
    id: uid(), title: '', content: '',
    created: Date.now(), modified: Date.now(),
    dateTime: Date.now(), dateMode: 'auto',
    folderId: currentView.type === 'folder' ? currentView.id : null,
    archived: false, deletedAt: null, tags: [], pinned: false,
  };
  notes.unshift(note);
  persist();
  renderList();
  renderFolderTree();
  openNote(note.id);
  titleInp.focus();
}

function openNote(id) {
  if (dirty) commitSave();
  cur = id;
  if (window.innerWidth <= 680) toggleSidebar(false);
  const n = getNote(id);
  if (!n) return;
  // Backward-compat for older notes
  if (!n.dateMode)  n.dateMode  = 'auto';
  if (!n.dateTime)  n.dateTime  = n.modified || Date.now();
  // Default behavior: when a note is opened (and will be edited), auto mode bumps the time
  if (n.dateMode === 'auto') {
    n.dateTime = Date.now();
    persistSoon();
  }
  titleInp.value = n.title;
  editor.innerHTML = sanitizeHtml(n.content);
  refreshDtUI();
  renderNoteMetaBar(n);
  welcome.style.display    = 'none';
  editorUI.style.display   = 'flex';
  editorUI.style.flexDirection = 'column';
  hideFab();
  /* Hide go-to-top while editor is open */
  const _goTop = $('goTopBtn');
  if (_goTop) _goTop.classList.remove('visible');
  renderList();
  updateStats();
  setSave('saved');
  dirty = false;
}

/* Show the Home/Desktop screen (hides the editor and re-renders the desktop) */
function showWelcome() {
  editorUI.style.display = 'none';
  welcome.style.display  = 'flex';
  showFab();
  renderHome();
  /* Trigger go-to-top state update after content renders */
  setTimeout(updateGoTop, 50);
}

/* Folder breadcrumb / archive / trash banner shown above the date strip */
function renderNoteMetaBar(n) {
  const bar = $('noteMetaBar');
  if (!bar) return;
  if (!n) { bar.className = 'note-meta-bar'; bar.innerHTML = ''; return; }

  if (n.deletedAt) {
    const d = daysLeftInTrash(n);
    bar.className = 'note-meta-bar show trash';
    bar.innerHTML = `
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
      <span class="nmb-text">In Trash — ${d === 0 ? 'deletes today' : `${d} day${d === 1 ? '' : 's'} left to restore`}</span>
      <span style="flex:1"></span>
      <button class="nmb-btn prim" id="nmbRestore">Restore</button>
      <button class="nmb-btn dng" id="nmbDeleteForever">Delete Forever</button>`;
    $('nmbRestore').addEventListener('click', () => restoreNoteUI(n.id));
    $('nmbDeleteForever').addEventListener('click', () => showDelModal(n.id));
    return;
  }

  if (n.archived) {
    bar.className = 'note-meta-bar show archive';
    bar.innerHTML = `
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="5" rx="1"/><path d="M4 8v11a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V8"/><line x1="10" y1="12" x2="14" y2="12"/></svg>
      <span class="nmb-text">Archived</span>
      <span style="flex:1"></span>
      <button class="nmb-btn prim" id="nmbUnarchive">Unarchive</button>`;
    $('nmbUnarchive').addEventListener('click', () => toggleArchiveNoteUI(n.id));
    return;
  }

  if (n.folderId) {
    const path = folderPath(n.folderId);
    bar.className = 'note-meta-bar show';
    bar.innerHTML = `
      <div class="nmb-path" id="nmbPath" title="${esc(folderPathStr(n.folderId))}">
        ${path.map((f,i) => `${i>0?'<span class="crumb-sep">›</span>':''}<span class="crumb" data-fid="${f.id}">${esc(f.name)}</span>`).join('')}
      </div>
      <button class="nmb-btn" id="nmbMove">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><line x1="12" y1="10" x2="12" y2="16"/><polyline points="9 13 12 10 15 13"/></svg>
        Move
      </button>`;
    bar.querySelector('#nmbPath').addEventListener('click', e => {
      const crumb = e.target.closest('.crumb');
      if (!crumb) return;
      if (dirty) commitSave();
      setView({ type: 'folder', id: crumb.dataset.fid });
    });
    $('nmbMove').addEventListener('click', () => openMoveModal([n.id]));
    return;
  }

  bar.className = 'note-meta-bar';
  bar.innerHTML = '';
}
function refreshOpenNoteMetaBar() {
  renderNoteMetaBar(cur ? getNote(cur) : null);
}

function getNote(id) { return notes.find(n => n.id === id); }

/* Permanent delete — only reachable from the Trash view */
function deleteNote(id) {
  permanentlyDeleteNotes([id]);
  if (cur === id) {
    cur   = null;
    dirty = false;
    showWelcome();
  }
  renderList();
  renderFolderTree();
  toast('Note permanently deleted');
}

/* Primary delete — moves a note to Trash (recoverable for 30 days) */
function softDeleteNoteUI(id) {
  softDeleteNotes([id]);
  if (cur === id) {
    cur   = null;
    dirty = false;
    showWelcome();
  }
  renderList();
  renderFolderTree();
  toast('Moved to Trash ↺');
}
function restoreNoteUI(id) {
  restoreNotes([id]);
  renderList();
  renderFolderTree();
  if (cur === id) refreshOpenNoteMetaBar();
  toast('Note restored ✓', 'ok');
}
function toggleArchiveNoteUI(id) {
  const n = getNote(id); if (!n) return;
  const archiving = !n.archived;
  setNotesArchived([id], archiving);
  if (cur === id && archiving) {
    cur   = null;
    dirty = false;
    showWelcome();
  } else if (cur === id) {
    refreshOpenNoteMetaBar();
  }
  renderList();
  renderFolderTree();
  toast(archiving ? 'Note archived ✓' : 'Note unarchived ✓', 'ok');
}

/* Toggle a note's favorite (pinned) status — powers the Favorites
   quick-access view. Does NOT touch n.modified, so favoriting a note
   doesn't bump it to the top of "Recent" or change its displayed
   last-edited time. */
function toggleFavoriteNoteUI(id) {
  const n = getNote(id); if (!n) return;
  n.pinned = !n.pinned;
  persist();
  renderList();
  renderFolderTree();
  toast(n.pinned ? 'Added to Favorites ★' : 'Removed from Favorites', 'ok');
}

function commitSave() {
  if (!cur) return;
  const n = getNote(cur);
  if (!n) return;
  n.title    = titleInp.value.trim();
  n.content  = editor.innerHTML;
  n.modified = Date.now();
  if ((n.dateMode || 'auto') === 'auto') {
    n.dateTime = Date.now();
    refreshDtUI();
  }
  persist();
  renderList();
  setSave('saved');
  dirty = false;
}

function saveAndClose() {
  if (!cur) return;
  clearTimeout(timer);
  commitSave();
  cur              = null;
  dirty            = false;
  titleInp.value   = '';
  editor.innerHTML = '';
  showWelcome();
  renderList();          // re-render so no note appears active in the sidebar
  toast('Note saved ✓', 'ok');
}

