/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/folders/folder-ui.js
 * Folder menus, editor/move/delete modals, context menus
 *
 * Layer     : app-core/folders
 * Old file  : index.html lines 8782–9199   (old line = new line + +8762)
 * Functions : positionMenu, closeAllFolderMenus, renderFolderPickers, openFolderModal,
 *             moveTreeItemHtml, buildMoveTree, openMoveModal, openMoveFolderModal,
 *             requestDeleteFolder, openNoteCtxMenu, openFolderCtxMenu
 * State     : folderModalState, moveModalMode, moveModalIds, moveModalSelected, fsLpTimer
 * DOM ids   : btnNewFolderRoot, btnToggleAllFolders, cancelFolderDel, cancelFolderModal,
 *             cancelMove, confirmMove, folderColorSwatches, folderCtxMenu, folderCtxPinLabel,
 *             folderDelModal, folderDelTitle, folderIconGrid, folderModal, folderModalTitle,
 *             folderNameInp, fsBody, fsToggle, moveModal, moveModalDesc, moveModalTitle, moveTree,
 *             noteCtxArchiveLabel, noteCtxDeleteLabel, noteCtxExportMenu, noteCtxFavLabel,
 *             noteCtxMenu, optDeleteContents, optMoveContents, saveFolderModal
 * React     : `<FolderEditorModal/>`, `<MoveToFolderModal/>`, `<FolderDeleteModal/>`, `<ContextMenu/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L8782–L9199) ── */
/* ═══════════════════════════════════════════════════════
   FOLDER SYSTEM — UI wiring (tree, menus, drag & drop, modals)
═══════════════════════════════════════════════════════ */

/* ── Generic context-menu helpers ── */
function positionMenu(menu, x, y) {
  menu.classList.add('open');
  const r = menu.getBoundingClientRect();
  let left = x, top = y;
  if (left + r.width  > window.innerWidth  - 8) left = window.innerWidth  - r.width  - 8;
  if (top  + r.height > window.innerHeight - 8) top  = window.innerHeight - r.height - 8;
  menu.style.left = Math.max(8, left) + 'px';
  menu.style.top  = Math.max(8, top)  + 'px';
}
function closeAllFolderMenus() {
  $('folderCtxMenu').classList.remove('open');
  $('noteCtxMenu').classList.remove('open');
  $('noteCtxExportMenu').classList.remove('open');
  ctxTarget = null;
}
document.addEventListener('mousedown', e => {
  if (!e.target.closest('#folderCtxMenu') && !e.target.closest('#noteCtxMenu') && !e.target.closest('#noteCtxExportMenu')) {
    closeAllFolderMenus();
  }
});
document.addEventListener('scroll', closeAllFolderMenus, true);

/* ── Folder tree: view/folder selection, expand toggle, section collapse ── */
$('fsBody').addEventListener('click', e => {
  const toggle = e.target.closest('[data-toggle]');
  if (toggle) { e.stopPropagation(); toggleFolderExpand(toggle.dataset.toggle); return; }
  const view = e.target.closest('[data-view]');
  if (view) { setView({ type: view.dataset.view }); return; }
  const frow = e.target.closest('[data-fid]');
  if (frow) { setView({ type: 'folder', id: frow.dataset.fid }); return; }
});
/* Keyboard activation for tree rows/arrows (Enter / Space, Arrow Left/Right to collapse/expand) */
$('fsBody').addEventListener('keydown', e => {
  const row = e.target.closest('.folder-row[data-fid]');
  if (row && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    const fid = row.dataset.fid;
    if (row.querySelector('.folder-arrow:not(.no-children)')) {
      const isExpanded = expandedFolders.has(fid);
      if (e.key === 'ArrowRight' && !isExpanded) { e.preventDefault(); toggleFolderExpand(fid); }
      if (e.key === 'ArrowLeft'  &&  isExpanded) { e.preventDefault(); toggleFolderExpand(fid); }
    }
    return;
  }
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target.closest('[data-toggle], [data-view], [data-fid]');
  if (!el) return;
  e.preventDefault();
  el.click();
});
$('fsToggle').addEventListener('click', () => {
  folderUiState.sectionCollapsed = !folderUiState.sectionCollapsed;
  persistFolderUI();
  renderFolderTree();
});
$('btnToggleAllFolders').addEventListener('click', () => {
  if (expandedFolders.size > 0) collapseAllFolders(); else expandAllFolders();
});
$('btnNewFolderRoot').addEventListener('click', () => {
  const parentId = currentView.type === 'folder' ? currentView.id : null;
  openFolderModal({ mode: 'create', parentId });
});

/* ── Folder Editor Modal (create / rename + color & icon) ── */
let folderModalState = null; // {mode:'create'|'edit', parentId?, folderId?, color, icon}
function renderFolderPickers() {
  const colorWrap = $('folderColorSwatches');
  colorWrap.innerHTML = `<div class="color-swatch none${!folderModalState.color ? ' sel' : ''}" data-color="" title="No color">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    </div>` +
    Object.keys(FOLDER_COLORS).map(key =>
      `<div class="color-swatch${folderModalState.color === key ? ' sel' : ''}" data-color="${key}" title="${key}" style="background:${folderColorVal(key)}"></div>`
    ).join('');
  colorWrap.querySelectorAll('.color-swatch').forEach(el => el.addEventListener('click', () => {
    folderModalState.color = el.dataset.color || null;
    renderFolderPickers();
  }));

  const iconWrap = $('folderIconGrid');
  iconWrap.innerHTML = Object.keys(FOLDER_ICON_PATHS).map(key =>
    `<div class="icon-opt${folderModalState.icon === key ? ' sel' : ''}" data-icon="${key}" title="${key}">${folderIconSvg(key, 15)}</div>`
  ).join('');
  iconWrap.querySelectorAll('.icon-opt').forEach(el => el.addEventListener('click', () => {
    folderModalState.icon = el.dataset.icon;
    renderFolderPickers();
  }));
}
function openFolderModal({ mode, parentId, folderId }) {
  if (mode === 'edit') {
    const f = getFolder(folderId);
    if (!f) return;
    folderModalState = { mode, folderId, color: f.color, icon: f.icon || 'folder' };
    $('folderModalTitle').textContent = 'Edit Folder';
    $('folderNameInp').value = f.name;
    $('saveFolderModal').textContent = 'Save';
  } else {
    folderModalState = { mode: 'create', parentId: parentId || null, color: null, icon: 'folder' };
    $('folderModalTitle').textContent = 'New Folder';
    $('folderNameInp').value = '';
    $('saveFolderModal').textContent = 'Create';
  }
  renderFolderPickers();
  $('folderModal').classList.add('open');
  setTimeout(() => $('folderNameInp').focus(), 50);
}
$('cancelFolderModal').addEventListener('click', () => $('folderModal').classList.remove('open'));
$('saveFolderModal').addEventListener('click', () => {
  if (!folderModalState) return;
  const name = $('folderNameInp').value;
  if (folderModalState.mode === 'edit') {
    if (!renameFolder(folderModalState.folderId, name)) return;
    setFolderColor(folderModalState.folderId, folderModalState.color);
    setFolderIcon(folderModalState.folderId, folderModalState.icon);
    toast('Folder updated ✓', 'ok');
    renderFolderTree();
    renderList();
  } else {
    const f = createFolder(name, folderModalState.parentId, { color: folderModalState.color, icon: folderModalState.icon });
    if (!f) return;
    toast('Folder created ✓', 'ok');
    setView({ type: 'folder', id: f.id });
  }
  $('folderModal').classList.remove('open');
  folderModalState = null;
});
$('folderNameInp').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); $('saveFolderModal').click(); }
});

/* ── Move-to-folder Modal (notes, single folder, or a folder's contents) ── */
let moveModalMode     = null;  // 'notes' | 'folder' | 'folderContents'
let moveModalIds      = null;  // note id[] OR a folder id (string)
let moveModalSelected;         // chosen folderId (null = root/Unfiled); undefined = none chosen yet
function moveTreeItemHtml(label, folderId, depth, disabled, iconHtml) {
  const sel = moveModalSelected === folderId ? ' sel' : '';
  return `<div class="move-tree-item${sel}${disabled ? ' disabled' : ''}" data-target="${folderId === null ? '' : folderId}" style="padding-left:${8 + depth*16}px">
    ${iconHtml}
    <span class="mt-name">${esc(label)}</span>
    <svg class="mt-check" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>
  </div>`;
}
function buildMoveTree(excludeIds) {
  let html = moveTreeItemHtml('Unfiled (No Folder)', null, 0, false, folderIconSvg('folder', 13));
  const walk = (parentId, depth) => folderChildren(parentId).map(f => {
    const disabled = !!(excludeIds && excludeIds.has(f.id));
    const colorStyle = f.color ? ` style="color:${folderColorVal(f.color)}"` : '';
    let row = moveTreeItemHtml(f.name, f.id, depth, disabled, `<span class="folder-icon"${colorStyle}>${folderIconSvg(f.icon)}</span>`);
    if (!disabled) row += walk(f.id, depth + 1).join('');
    return row;
  });
  html += walk(null, 0).join('');
  return html;
}
function openMoveModal(noteIds) {
  moveModalMode = 'notes';
  moveModalIds  = noteIds;
  const folderIds = new Set(noteIds.map(id => (getNote(id) || {}).folderId || null));
  moveModalSelected = folderIds.size === 1 ? [...folderIds][0] : undefined;
  $('moveModalTitle').textContent = noteIds.length === 1 ? 'Move note' : `Move ${noteIds.length} notes`;
  $('moveModalDesc').textContent  = 'Choose a destination folder.';
  $('moveTree').innerHTML = buildMoveTree(null);
  $('confirmMove').textContent = 'Move';
  $('moveModal').classList.add('open');
}
function openMoveFolderModal(folderId) {
  moveModalMode = 'folder';
  moveModalIds  = folderId;
  const f = getFolder(folderId);
  moveModalSelected = f ? (f.parentId || null) : null;
  $('moveModalTitle').textContent = `Move "${f ? f.name : ''}"`;
  $('moveModalDesc').textContent  = 'Choose a new parent folder.';
  const exclude = new Set([folderId, ...folderDescendantIds(folderId)]);
  $('moveTree').innerHTML = buildMoveTree(exclude);
  $('confirmMove').textContent = 'Move';
  $('moveModal').classList.add('open');
}
$('moveTree').addEventListener('click', e => {
  const item = e.target.closest('.move-tree-item');
  if (!item || item.classList.contains('disabled')) return;
  moveModalSelected = item.dataset.target || null;
  $('moveTree').querySelectorAll('.move-tree-item').forEach(el => el.classList.remove('sel'));
  item.classList.add('sel');
});
$('cancelMove').addEventListener('click', () => {
  $('moveModal').classList.remove('open');
  pendingFolderDel = null;
});
$('confirmMove').addEventListener('click', () => {
  if (moveModalSelected === undefined) { toast('Choose a destination', 'err'); return; }
  if (moveModalMode === 'notes') {
    const n = moveNotesToFolder(moveModalIds, moveModalSelected);
    toast(`${n} note${n === 1 ? '' : 's'} moved ✓`, 'ok');
    if (selMode) exitSelMode();
    if (cur && moveModalIds.includes(cur)) refreshOpenNoteMetaBar();
    renderList(); renderFolderTree();
  } else if (moveModalMode === 'folder') {
    if (moveFolder(moveModalIds, moveModalSelected)) {
      toast('Folder moved ✓', 'ok');
      renderFolderTree(); renderList();
    }
  } else if (moveModalMode === 'folderContents') {
    const wasViewing = currentView.type === 'folder' && currentView.id === moveModalIds;
    moveFolderContentsTo(moveModalIds, moveModalSelected);
    if (wasViewing) setView(moveModalSelected ? { type: 'folder', id: moveModalSelected } : { type: 'all' });
    else { renderFolderTree(); renderList(); }
    toast('Folder contents moved ✓', 'ok');
    pendingFolderDel = null;
  }
  $('moveModal').classList.remove('open');
});

/* ── Folder deletion safety ── */
function requestDeleteFolder(folderId) {
  const f = getFolder(folderId);
  if (!f) return;
  if (!folderHasContents(folderId)) {
    const wasViewing = currentView.type === 'folder' && currentView.id === folderId;
    deleteFolderRecord(folderId);
    if (wasViewing) setView({ type: 'all' }); else { renderFolderTree(); renderList(); }
    toast('Folder deleted', 'ok');
    return;
  }
  pendingFolderDel = folderId;
  $('folderDelTitle').textContent = `Delete "${f.name}"?`;
  $('folderDelModal').classList.add('open');
}
$('cancelFolderDel').addEventListener('click', () => {
  $('folderDelModal').classList.remove('open');
  pendingFolderDel = null;
});
$('optMoveContents').addEventListener('click', () => {
  const folderId = pendingFolderDel;
  if (!folderId) return;
  $('folderDelModal').classList.remove('open');
  const f = getFolder(folderId);
  moveModalMode = 'folderContents';
  moveModalIds  = folderId;
  moveModalSelected = f ? (f.parentId || null) : null;
  $('moveModalTitle').textContent = `Move contents of "${f ? f.name : ''}"`;
  $('moveModalDesc').textContent  = 'Notes and subfolders inside will move here, then this folder is removed.';
  const exclude = new Set([folderId, ...folderDescendantIds(folderId)]);
  $('moveTree').innerHTML = buildMoveTree(exclude);
  $('confirmMove').textContent = 'Move & Delete Folder';
  $('moveModal').classList.add('open');
});
$('optDeleteContents').addEventListener('click', () => {
  const folderId = pendingFolderDel;
  if (!folderId) return;
  $('folderDelModal').classList.remove('open');
  const affected = new Set([folderId, ...folderDescendantIds(folderId)]);
  const wasViewingAffected = currentView.type === 'folder' && affected.has(currentView.id);
  const trashed = deleteFolderCascade(folderId);
  if (wasViewingAffected) setView({ type: 'all' }); else { renderFolderTree(); renderList(); }
  toast(`Folder deleted${trashed ? ` — ${trashed} note${trashed === 1 ? '' : 's'} moved to Trash` : ''}`, 'ok');
  pendingFolderDel = null;
});

/* ── Note context menu (incl. export submenu) ── */
function openNoteCtxMenu(id, x, y) {
  const n = getNote(id);
  if (!n) return;
  ctxTarget = { kind: 'note', id };
  const menu = $('noteCtxMenu');
  const inTrash = !!n.deletedAt;
  menu.querySelector('[data-nctx="restore"]').style.display = inTrash ? '' : 'none';
  menu.querySelector('[data-nctx="archive"]').style.display = inTrash ? 'none' : '';
  menu.querySelector('[data-nctx="favorite"]').style.display = inTrash ? 'none' : '';
  ['rename','duplicate','move','exportSub'].forEach(k => {
    menu.querySelector(`[data-nctx="${k}"]`).style.display = inTrash ? 'none' : '';
  });
  $('noteCtxArchiveLabel').textContent = n.archived ? 'Unarchive' : 'Archive';
  $('noteCtxFavLabel').textContent = n.pinned ? 'Remove from Favorites' : 'Add to Favorites';
  $('noteCtxDeleteLabel').textContent  = inTrash ? 'Delete Forever' : 'Delete';
  $('noteCtxExportMenu').classList.remove('open');
  positionMenu(menu, x, y);
}
$('noteCtxMenu').addEventListener('click', e => {
  const item = e.target.closest('.ctx-item');
  if (!item || !ctxTarget) return;
  const action = item.dataset.nctx;
  const id = ctxTarget.id;
  const n = getNote(id);
  if (!n) { closeAllFolderMenus(); return; }

  if (action === 'exportSub') {
    const sub = $('noteCtxExportMenu');
    if (sub.classList.contains('open')) { sub.classList.remove('open'); return; }
    const r = item.getBoundingClientRect();
    sub.classList.add('open');
    sub.style.left = '-9999px'; sub.style.top = '-9999px';
    const sr = sub.getBoundingClientRect();
    let left = r.right + 4, top = r.top;
    if (left + sr.width  > window.innerWidth  - 8) left = r.left - sr.width - 4;
    if (top  + sr.height > window.innerHeight - 8) top  = window.innerHeight - sr.height - 8;
    sub.style.left = Math.max(8, left) + 'px';
    sub.style.top  = Math.max(8, top)  + 'px';
    return;
  }

  closeAllFolderMenus();
  switch (action) {
    case 'open':
      openNote(id);
      break;
    case 'rename':
      openNote(id);
      setTimeout(() => { titleInp.focus(); titleInp.select(); }, 50);
      break;
    case 'duplicate': {
      const copy = duplicateNote(id);
      renderList(); renderFolderTree();
      if (copy) openNote(copy.id);
      toast('Note duplicated ✓', 'ok');
      break;
    }
    case 'move':
      openMoveModal([id]);
      break;
    case 'archive':
      toggleArchiveNoteUI(id);
      break;
    case 'favorite':
      toggleFavoriteNoteUI(id);
      break;
    case 'restore':
      restoreNoteUI(id);
      break;
    case 'select':
      /* Use home sel-mode when context menu was triggered from the home screen */
      if (welcome.style.display !== 'none') {
        enterHomeSelMode(id);
      } else if (!selMode) {
        enterSelMode(id);
      }
      break;
    case 'delete':
      if (n.deletedAt) showDelModal(id);
      else softDeleteNoteUI(id);
      break;
  }
});
$('noteCtxExportMenu').addEventListener('click', e => {
  const item = e.target.closest('.ctx-item');
  if (!item || !ctxTarget) return;
  exportNote(item.dataset.fmt, ctxTarget.id);
  closeAllFolderMenus();
});

/* ── Folder context menu ── */
function openFolderCtxMenu(id, x, y) {
  const f = getFolder(id);
  if (!f) return;
  ctxTarget = { kind: 'folder', id };
  $('folderCtxPinLabel').textContent = f.pinned ? 'Unpin from Favorites' : 'Pin to Favorites';
  positionMenu($('folderCtxMenu'), x, y);
}
$('folderCtxMenu').addEventListener('click', e => {
  const item = e.target.closest('.ctx-item');
  if (!item || !ctxTarget) return;
  const action = item.dataset.fctx;
  const id = ctxTarget.id;
  const f = getFolder(id);
  if (!f) { closeAllFolderMenus(); return; }
  closeAllFolderMenus();

  switch (action) {
    case 'newNote':
      setView({ type: 'folder', id });
      createNote();
      break;
    case 'newFolder':
      openFolderModal({ mode: 'create', parentId: id });
      break;
    case 'rename':
    case 'appearance':
      openFolderModal({ mode: 'edit', folderId: id });
      break;
    case 'move':
      openMoveFolderModal(id);
      break;
    case 'pin':
      toggleFolderPin(id);
      renderFolderTree();
      break;
    case 'exportZip':
      exportFolderAsZip(id);
      break;
    case 'delete':
      requestDeleteFolder(id);
      break;
  }
});

/* ── Folder tree: right-click & long-press for context menu ── */
$('fsBody').addEventListener('contextmenu', e => {
  const frow = e.target.closest('.folder-row, .fav-row');
  if (!frow) return;
  e.preventDefault();
  openFolderCtxMenu(frow.dataset.fid, e.clientX, e.clientY);
});
let fsLpTimer = null;
$('fsBody').addEventListener('touchstart', e => {
  const frow = e.target.closest('.folder-row, .fav-row');
  if (!frow) return;
  const touch = e.touches[0];
  clearTimeout(fsLpTimer);
  fsLpTimer = setTimeout(() => {
    if (navigator.vibrate) try { navigator.vibrate(15); } catch(_){}
    openFolderCtxMenu(frow.dataset.fid, touch.clientX, touch.clientY);
  }, 500);
}, { passive: true });
['touchend','touchmove','touchcancel'].forEach(ev =>
  $('fsBody').addEventListener(ev, () => clearTimeout(fsLpTimer), { passive: true }));

