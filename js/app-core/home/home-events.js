/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/home/home-events.js
 * Home navigation, context menus, DnD, selection bar, view toggles
 *
 * Layer     : app-core/home
 * Old file  : index.html lines 9665–9919   (old line = new line + +9650)
 * Functions : clearHomeDragOver, updateGoTop
 * State     : homeLpTimer, goTopBtn
 * DOM ids   : bulkDelDesc, bulkDelModal, goTopBtn, homeBodyEl, homeBrand, homeCrumbbar,
 *             homeDesktop, homeIconMinus, homeIconPlus, homeSelAll, homeSelArchive, homeSelCancel,
 *             homeSelDelete, homeSelExport, homeSelMove, homeViewGrid, homeViewList
 * React     : Handlers inside `<HomeScreen/>`; selection bar → `<HomeSelectionBar/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L9665–L9919) ── */
/* ── Navigation: breadcrumb, quick-access, folder & note tiles ── */
$('homeCrumbbar').addEventListener('click', e => {
  const btn = e.target.closest('.home-crumb');
  if (!btn || btn.disabled) return;
  if (btn.dataset.crumb === 'home') setView({ type: 'home' });
  else if (btn.dataset.crumb === 'vault') setView({ type: 'vault', id: null });
  else if (btn.dataset.crumbFolder) setView({ type: 'folder', id: btn.dataset.crumbFolder });
  else if (btn.dataset.crumbVaultFolder) setView({ type: 'vault', id: btn.dataset.crumbVaultFolder });
});
$('homeBrand').addEventListener('click', () => {
  if (cur) saveAndClose();
  setView({ type: 'home' });
});
$('homeDesktop').addEventListener('click', e => {
  /* Folder ⋮ menu button */
  const fMenuBtn = e.target.closest('[data-fmenu-id]');
  if (fMenuBtn) {
    e.stopPropagation();
    const r = fMenuBtn.getBoundingClientRect();
    openFolderCtxMenu(fMenuBtn.dataset.fmenuId, r.right, r.bottom + 4);
    return;
  }
  /* Note ⋮ menu button */
  const menuBtn = e.target.closest('[data-menu-id]');
  if (menuBtn) {
    e.stopPropagation();
    const r = menuBtn.getBoundingClientRect();
    openNoteCtxMenu(menuBtn.dataset.menuId, r.right, r.bottom + 4);
    return;
  }
  const quick = e.target.closest('.home-quick');
  if (quick) {
    if (quick.dataset.view === 'newFolder') {
      openFolderModal({ mode: 'create', parentId: currentView.type === 'folder' ? currentView.id : null });
    } else {
      setView({ type: quick.dataset.view });
    }
    return;
  }
  const folder = e.target.closest('[data-fid]');
  if (folder) {
    setView(currentView.type === 'vault'
      ? { type: 'vault', id: folder.dataset.fid }
      : { type: 'folder', id: folder.dataset.fid });
    return;
  }
  const note = e.target.closest('[data-id]');
  if (note) {
    if (homeSelMode) { toggleHomeSel(note.dataset.id); return; }
    if (e.ctrlKey || e.metaKey || e.shiftKey) { enterHomeSelMode(note.dataset.id); return; }
    openNote(note.dataset.id);
    return;
  }
});
/* Keyboard activation (Enter / Space) for focusable tiles */
$('homeDesktop').addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target.closest('[data-view], [data-fid], [data-id]');
  if (!el) return;
  e.preventDefault();
  el.click();
});

/* ── Context menus: right-click / long-press on folder & note tiles ── */
$('homeDesktop').addEventListener('contextmenu', e => {
  const folder = e.target.closest('[data-fid]');
  if (folder) { e.preventDefault(); openFolderCtxMenu(folder.dataset.fid, e.clientX, e.clientY); return; }
  const note = e.target.closest('[data-id]');
  if (note) { e.preventDefault(); openNoteCtxMenu(note.dataset.id, e.clientX, e.clientY); }
});
let homeLpTimer = null;
$('homeDesktop').addEventListener('touchstart', e => {
  if (e.target.closest('[data-menu-id]')) return;
  if (e.target.closest('[data-fmenu-id]')) return; /* folder ⋮ btn handles itself */
  const folder = e.target.closest('[data-fid]');
  const noteEl = !folder && e.target.closest('[data-id]');
  if (!folder && !noteEl) return;
  const touch = e.touches[0];
  clearTimeout(homeLpTimer);
  homeLpTimer = setTimeout(() => {
    if (navigator.vibrate) try { navigator.vibrate(15); } catch(_){}
    if (folder) openFolderCtxMenu(folder.dataset.fid, touch.clientX, touch.clientY);
    else if (!homeSelMode) enterHomeSelMode(noteEl.dataset.id);
    else openNoteCtxMenu(noteEl.dataset.id, touch.clientX, touch.clientY);
  }, 500);
}, { passive: true });
['touchend','touchmove','touchcancel'].forEach(ev =>
  $('homeDesktop').addEventListener(ev, () => clearTimeout(homeLpTimer), { passive: true }));

/* ── Drag & drop: notes → folders/quick-access, folders → folders (nest) ── */
$('homeDesktop').addEventListener('dragstart', e => {
  const note = e.target.closest('.home-note-card[data-id], .home-row[data-id]');
  if (note) {
    dragData = { kind: 'note', id: note.dataset.id };
    note.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', note.dataset.id);
    return;
  }
  const folder = e.target.closest('.home-folder-tile[data-fid], .home-row[data-fid]');
  if (folder) {
    dragData = { kind: 'folder', id: folder.dataset.fid };
    folder.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', folder.dataset.fid);
  }
});
$('homeDesktop').addEventListener('dragend', () => {
  $('homeDesktop').querySelectorAll('.dragging').forEach(el => el.classList.remove('dragging'));
  dragData = null;
});
function clearHomeDragOver() {
  $('homeDesktop').querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
}
$('homeDesktop').addEventListener('dragover', e => {
  if (!dragData) return;
  const folder = e.target.closest('[data-fid]');
  const quick  = e.target.closest('.home-quick');
  if (folder) {
    if (dragData.kind === 'note') { e.preventDefault(); clearHomeDragOver(); folder.classList.add('drag-over'); }
    else if (dragData.kind === 'folder' && dragData.id !== folder.dataset.fid) {
      e.preventDefault(); clearHomeDragOver(); folder.classList.add('drag-over');
    }
  } else if (quick && dragData.kind === 'note' && ['unfiled','archive','trash'].includes(quick.dataset.view)) {
    e.preventDefault(); clearHomeDragOver(); quick.classList.add('drag-over');
  }
});
$('homeDesktop').addEventListener('dragleave', e => {
  const t = e.target.closest('[data-fid], .home-quick');
  if (t && !t.contains(e.relatedTarget)) t.classList.remove('drag-over');
});
$('homeDesktop').addEventListener('drop', e => {
  if (!dragData) return;
  e.preventDefault();
  clearHomeDragOver();
  const folder = e.target.closest('[data-fid]');
  const quick  = e.target.closest('.home-quick');

  if (folder) {
    const targetId = folder.dataset.fid;
    if (dragData.kind === 'note') {
      moveNotesToFolder([dragData.id], targetId);
      if (cur === dragData.id) refreshOpenNoteMetaBar();
      toast('Note moved ✓', 'ok');
      renderList(); renderFolderTree();
    } else if (dragData.kind === 'folder' && dragData.id !== targetId) {
      if (moveFolder(dragData.id, targetId)) { toast('Folder moved ✓', 'ok'); renderFolderTree(); }
    }
  } else if (quick && dragData.kind === 'note') {
    const id = dragData.id;
    if (quick.dataset.view === 'unfiled') {
      moveNotesToFolder([id], null);
      toast('Note unfiled ✓', 'ok');
      if (cur === id) refreshOpenNoteMetaBar();
    } else if (quick.dataset.view === 'archive') {
      setNotesArchived([id], true);
      toast('Note archived ✓', 'ok');
      if (cur === id) { cur = null; dirty = false; showWelcome(); }
    } else if (quick.dataset.view === 'trash') {
      softDeleteNotes([id]);
      toast('Moved to Trash ↺');
      if (cur === id) { cur = null; dirty = false; showWelcome(); }
    }
    renderList(); renderFolderTree();
  }
  dragData = null;
});

/* ── Home selection bar ── */
$('homeSelCancel').addEventListener('click', exitHomeSelMode);
$('homeSelAll').addEventListener('click', () => {
  const data = getHomeViewData();
  if (!data) return;
  data.notesToShow.forEach(n => homeSelected.add(n.id));
  if (homeSelected.size === 0) { exitHomeSelMode(); return; }
  updateHomeSelBar();
  renderHome();
});
$('homeSelMove').addEventListener('click', () => {
  if (!homeSelected.size) return;
  openMoveModal(Array.from(homeSelected));
  exitHomeSelMode();
});
$('homeSelArchive').addEventListener('click', () => {
  if (!homeSelected.size) return;
  setNotesArchived(Array.from(homeSelected), true);
  toast(`${homeSelected.size} note${homeSelected.size === 1 ? '' : 's'} archived ✓`, 'ok');
  exitHomeSelMode();
  renderFolderTree();
});
$('homeSelExport').addEventListener('click', () => {
  if (!homeSelected.size) return;
  exportNotesAsZip(Array.from(homeSelected));
  exitHomeSelMode();
});
$('homeSelDelete').addEventListener('click', () => {
  if (!homeSelected.size) return;
  const ids = Array.from(homeSelected);
  if (currentView.type === 'trash') {
    /* Permanent delete needs confirmation — reuse the existing bulk-delete
       confirm modal, flagged so its handler knows to act on homeSelected. */
    bulkDelConfirmTarget = 'home';
    $('bulkDelDesc').textContent =
      `${ids.length} note${ids.length === 1 ? '' : 's'} will be permanently deleted. This action cannot be undone.`;
    $('bulkDelModal').classList.add('open');
    return;
  }
  softDeleteNotes(ids);
  toast(`${ids.length} note${ids.length === 1 ? '' : 's'} moved to Trash ↺`);
  exitHomeSelMode();
  renderFolderTree();
});

/* ── Grid / List view toggle ── */
$('homeViewGrid').addEventListener('click', () => {
  homeViewMode = 'grid';
  idbStorage.setItem('pencraft_home_view', homeViewMode);
  renderHome();
});
$('homeViewList').addEventListener('click', () => {
  homeViewMode = 'list';
  idbStorage.setItem('pencraft_home_view', homeViewMode);
  renderHome();
});

/* ── Icon size ─/+ ── */
$('homeIconMinus').addEventListener('click', () => {
  if (homeIconScale <= ICON_SCALE_MIN) return;
  homeIconScale--;
  idbStorage.setItem('pencraft_icon_scale', homeIconScale);
  renderHome();
});
$('homeIconPlus').addEventListener('click', () => {
  if (homeIconScale >= ICON_SCALE_MAX) return;
  homeIconScale++;
  idbStorage.setItem('pencraft_icon_scale', homeIconScale);
  renderHome();
});

/* ── Go-to-top button ── */
const goTopBtn = $('goTopBtn');
function updateGoTop() {
  const el = $('homeBodyEl');
  if (!el) return;
  const scrollable = el.scrollHeight > el.clientHeight + 50;
  const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 150;
  const scrolledDown = el.scrollTop > 120;
  goTopBtn.classList.toggle('visible', scrollable && nearBottom && scrolledDown);
}
$('homeBodyEl').addEventListener('scroll', updateGoTop, { passive: true });
goTopBtn.addEventListener('click', () => {
  $('homeBodyEl').scrollTo({ top: 0, behavior: 'smooth' });
  setTimeout(updateGoTop, 400);
});

