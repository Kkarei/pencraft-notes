/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/sidebar/sidebar-events.js
 * Hamburger, note-list clicks/long-press, sort, select-bar, search
 *
 * Layer     : app-core/sidebar
 * Old file  : index.html lines 6603–6712   (old line = new line + +6589)
 * State     : sortSel
 * DOM ids   : btnHamburger, btnHamburgerWelcome, bulkDelDesc, bulkDelModal, cancelBulkDel,
 *             confirmBulkDel, sbOverlay, selAll, selArchive, selCancel, selDel, selExport,
 *             selMove, selRestore, sortSel
 * React     : Handlers inside `<Sidebar/>`, `<NoteList/>`, `<SelectionBar/>`, `<SearchBox/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L6603–L6712) ── */
$('btnHamburger').addEventListener('click', () => toggleSidebar());
$('btnHamburgerWelcome').addEventListener('click', () => toggleSidebar());
$('sbOverlay').addEventListener('click', () => toggleSidebar(false));

/* Notes list */
notesList.addEventListener('click', e => {
  const restoreBtn = e.target.closest('[data-restore]');
  const archiveBtn = e.target.closest('[data-archive]');
  const delForever = e.target.closest('[data-delforever]');
  const del        = e.target.closest('[data-del]');
  const item       = e.target.closest('.note-item');

  if (restoreBtn && !selMode) { e.stopPropagation(); restoreNoteUI(restoreBtn.dataset.restore); return; }
  if (archiveBtn && !selMode) { e.stopPropagation(); toggleArchiveNoteUI(archiveBtn.dataset.archive); return; }
  if (delForever && !selMode) { e.stopPropagation(); showDelModal(delForever.dataset.delforever); return; }
  if (del        && !selMode) { e.stopPropagation(); softDeleteNoteUI(del.dataset.del); return; }

  if (!item) return;
  const id = item.dataset.id;
  if (!id) return;

  /* Ctrl/Shift-click enters selection mode */
  if (!selMode && (e.ctrlKey || e.metaKey || e.shiftKey)) {
    enterSelMode(id);
    return;
  }
  if (selMode) {
    toggleSel(id);
    return;
  }
  if (id !== cur) openNote(id);
});

/* Long-press (touch) opens the note context menu */
notesList.addEventListener('touchstart', e => {
  const item = e.target.closest('.note-item');
  if (!item) return;
  const touch = e.touches[0];
  clearTimeout(lpTimer);
  lpTimer = setTimeout(() => {
    if (!selMode) {
      if (navigator.vibrate) try { navigator.vibrate(15); } catch(_){}
      openNoteCtxMenu(item.dataset.id, touch.clientX, touch.clientY);
    }
  }, 500);
}, { passive: true });
['touchend','touchmove','touchcancel'].forEach(ev =>
  notesList.addEventListener(ev, () => clearTimeout(lpTimer), { passive: true }));

/* Right-click opens the note context menu */
notesList.addEventListener('contextmenu', e => {
  const item = e.target.closest('.note-item');
  if (!item) return;
  e.preventDefault();
  openNoteCtxMenu(item.dataset.id, e.clientX, e.clientY);
});

/* Sort */
const sortSel = $('sortSel');
if (sortSel) {
  sortSel.value = sortMode;
  sortSel.addEventListener('change', () => {
    sortMode = sortSel.value;
    idbStorage.setItem('pencraft_sort', sortMode);
    renderList();
    renderFolderTree(); // apply sort to the folder tree as well
  });
}

/* Selection toolbar */
$('selCancel').addEventListener('click', exitSelMode);
$('selAll').addEventListener('click', () => {
  getFilteredNotes().forEach(n => selected.add(n.id));
  if (selected.size === 0) exitSelMode(); else renderList();
});
$('selMove').addEventListener('click', bulkMoveSelected);
$('selArchive').addEventListener('click', bulkArchiveSelected);
$('selRestore').addEventListener('click', bulkRestoreSelected);
$('selExport').addEventListener('click', () => {
  if (!selected.size) return;
  exportNotesAsZip(Array.from(selected));
});
$('selDel').addEventListener('click', () => {
  if (!selected.size) return;
  if (currentView.type === 'trash') {
    bulkDelConfirmTarget = 'sidebar';
    $('bulkDelDesc').textContent =
      `${selected.size} note${selected.size === 1 ? '' : 's'} will be permanently deleted. This action cannot be undone.`;
    $('bulkDelModal').classList.add('open');
    return;
  }
  bulkSoftDeleteSelected();
});
$('cancelBulkDel').addEventListener('click', () => $('bulkDelModal').classList.remove('open'));
$('confirmBulkDel').addEventListener('click', () => {
  $('bulkDelModal').classList.remove('open');
  if (bulkDelConfirmTarget === 'home') {
    /* Triggered from the Home selection bar's Delete button while in Trash. */
    const ids = Array.from(homeSelected);
    permanentlyDeleteNotes(ids);
    toast(`${ids.length} note${ids.length === 1 ? '' : 's'} permanently deleted`);
    exitHomeSelMode();
    renderFolderTree();
  } else {
    bulkPermanentDeleteSelected();
  }
});

/* Search */
searchInp.addEventListener('input', () => { renderList(); renderFolderTree(); });
