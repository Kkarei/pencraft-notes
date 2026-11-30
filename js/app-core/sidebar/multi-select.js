/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/sidebar/multi-select.js
 * Sidebar + home multi-select mode and bulk actions
 *
 * Layer     : app-core/sidebar
 * Old file  : index.html lines 5252–5391   (old line = new line + +5237)
 * Functions : enterSelMode, exitSelMode, enterHomeSelMode, exitHomeSelMode, toggleHomeSel,
 *             updateHomeSelBar, toggleSel, updateSelBar, bulkMoveSelected, bulkArchiveSelected,
 *             bulkRestoreSelected, bulkSoftDeleteSelected, bulkPermanentDeleteSelected, esc
 * DOM ids   : homeDesktop, homeSelBar, homeSelCount, selArchive, selBar, selCount, selDel,
 *             selMove, selRestore
 * React     : `useSelection()` + `<SelectionBar/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L5252–L5391) ── */
/* ═══════════════════════════════
   MULTI-SELECT
═══════════════════════════════ */
function enterSelMode(initialId) {
  selMode = true;
  selected.clear();
  if (initialId) selected.add(initialId);
  $('selBar').classList.add('open');
  if (window.innerWidth <= 680) toggleSidebar(true);
  renderList();
}
function exitSelMode() {
  selMode = false;
  selected.clear();
  $('selBar').classList.remove('open');
  renderList();
  if ($('homeDesktop')) renderHome();
}

/* ── Home-screen selection (independent from sidebar) ── */
function enterHomeSelMode(initialId) {
  homeSelMode = true;
  homeSelected.clear();
  if (initialId) homeSelected.add(initialId);
  $('homeSelBar').classList.add('open');
  renderHome();
}
function exitHomeSelMode() {
  homeSelMode = false;
  homeSelected.clear();
  $('homeSelBar').classList.remove('open');
  renderHome();
}
function toggleHomeSel(id) {
  if (homeSelected.has(id)) homeSelected.delete(id);
  else homeSelected.add(id);
  if (homeSelected.size === 0) { exitHomeSelMode(); return; }
  updateHomeSelBar();
  renderHome();
}
function updateHomeSelBar() {
  const c = homeSelected.size;
  $('homeSelCount').textContent = `${c} selected`;
}
function toggleSel(id) {
  if (selected.has(id)) selected.delete(id);
  else selected.add(id);
  if (selected.size === 0) { exitSelMode(); return; }
  renderList();
}
function updateSelBar() {
  const c = selected.size;
  const el = $('selCount');
  if (el) el.textContent = `${c} selected`;

  const inTrash   = currentView.type === 'trash';
  const inArchive = currentView.type === 'archive';

  const moveBtn    = $('selMove');
  const archiveBtn = $('selArchive');
  const restoreBtn = $('selRestore');
  const delBtn     = $('selDel');

  if (moveBtn)    moveBtn.style.display    = inTrash ? 'none' : '';
  if (restoreBtn) restoreBtn.style.display = inTrash ? '' : 'none';
  if (archiveBtn) {
    archiveBtn.style.display = inTrash ? 'none' : '';
    const lbl = archiveBtn.querySelector('.sb-lbl');
    if (lbl) lbl.textContent = inArchive ? 'Unarchive' : 'Archive';
  }
  if (delBtn) {
    const lbl = delBtn.querySelector('.sb-lbl');
    if (lbl) lbl.textContent = inTrash ? 'Delete Forever' : 'Delete';
  }
}

/* Move selected notes — opens the folder picker */
function bulkMoveSelected() {
  if (!selected.size) return;
  openMoveModal(Array.from(selected));
}

/* Archive / unarchive selected notes (label adapts to current view) */
function bulkArchiveSelected() {
  if (!selected.size) return;
  const ids = Array.from(selected);
  const archiving = currentView.type !== 'archive';
  setNotesArchived(ids, archiving);
  if (cur && ids.includes(cur) && archiving) {
    cur = null; dirty = false;
    showWelcome();
  } else if (cur && ids.includes(cur)) {
    refreshOpenNoteMetaBar();
  }
  toast(`${ids.length} note${ids.length === 1 ? '' : 's'} ${archiving ? 'archived' : 'unarchived'} ✓`, 'ok');
  exitSelMode();
  renderFolderTree();
}

/* Restore selected notes from Trash */
function bulkRestoreSelected() {
  if (!selected.size) return;
  const ids = Array.from(selected);
  restoreNotes(ids);
  if (cur && ids.includes(cur)) refreshOpenNoteMetaBar();
  toast(`${ids.length} note${ids.length === 1 ? '' : 's'} restored ✓`, 'ok');
  exitSelMode();
  renderFolderTree();
}

/* Primary bulk-delete: moves to Trash (no confirmation needed — recoverable) */
function bulkSoftDeleteSelected() {
  const ids = Array.from(selected);
  softDeleteNotes(ids);
  if (cur && ids.includes(cur)) {
    cur = null; dirty = false;
    showWelcome();
  }
  toast(`${ids.length} note${ids.length === 1 ? '' : 's'} moved to Trash ↺`);
  exitSelMode();
  renderFolderTree();
}

/* Permanent bulk-delete — only reachable from the Trash view, behind a confirm modal */
function bulkPermanentDeleteSelected() {
  const ids = Array.from(selected);
  permanentlyDeleteNotes(ids);
  if (cur && ids.includes(cur)) {
    cur = null; dirty = false;
    showWelcome();
  }
  toast(`${ids.length} note${ids.length === 1 ? '' : 's'} permanently deleted`);
  exitSelMode();
  renderFolderTree();
}

function esc(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

