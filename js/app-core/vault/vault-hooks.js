/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/vault/vault-hooks.js
 * Wraps core functions so vaulted content stays hidden
 *
 * Layer     : app-core/vault
 * Old file  : index.html lines 10204–10309   (old line = new line + +10184)
 * State     : _origGetFiltered, _origFolderChildren, _origFolderNoteCount, _origSetView,
 *             _origRenderFolderTree, _origOpenNoteCtx, _origOpenFolderCtx
 * Wraps     : getFilteredNotes (defined in app-core/sidebar/note-list.js), folderChildren (defined
 *             in app-core/folders/folder-system.js), folderNoteCount (defined in app-
 *             core/folders/folder-system.js), setView (defined in app-core/folders/folder-
 *             system.js), renderFolderTree (defined in app-core/sidebar/folder-tree.js),
 *             openNoteCtxMenu (defined in app-core/folders/folder-ui.js), openFolderCtxMenu
 *             (defined in app-core/folders/folder-ui.js)
 *             ↑ reassigns functions defined elsewhere — this is a layered hook; see docs/MODULE-MAP.md → Wrap inventory
 * DOM ids   : folderCtxMenu, fsBody, noteCtxMenu
 * React     : Become selectors (`selectVisibleNotes`, …). No wrapping in React.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L10204–L10309) ── */
/* ── Patch core filters so vaulted content stays hidden ── */
const _origGetFiltered = getFilteredNotes;
getFilteredNotes = function() {
  if (currentView.type === 'vault') {
    if (!vault.unlocked) return [];
    const q   = searchInp.value.toLowerCase().trim();
    const fid = currentView.id || null;
    let list;
    if (fid) {
      /* Inside a vaulted folder — everything here is vaulted by
         inheritance, regardless of whether each note is individually
         flagged inVault (moveNoteToVault doesn't move folderId). */
      list = notes.filter(n => (n.folderId||null) === fid && !n.deletedAt && !n.archived);
    } else {
      /* Vault root — only notes vaulted directly whose folder (if any)
         isn't itself vaulted; folder-vaulted notes surface when you
         browse into that folder instead, to avoid showing them twice. */
      list = notes.filter(n => n.inVault && !n.deletedAt && !n.archived && !folderInVaultChain(n.folderId));
    }
    if (q) list = list.filter(n =>
      n.title.toLowerCase().includes(q) || notePlainLower(n).includes(q));
    return list;
  }
  return _origGetFiltered().filter(n => !noteIsVaulted(n));
};
const _origFolderChildren = folderChildren;
folderChildren = function(parentId) {
  if (currentView.type === 'vault' && vault.unlocked) {
    const fid = parentId || null;
    if (!fid) {
      /* Vault root — only the top-level vaulted folders (their ancestor
         chain isn't itself vaulted); nested vaulted folders surface once
         you've navigated into their vaulted parent. */
      return sortFolders(folders.filter(f => f.inVault && !folderInVaultChain(f.parentId)));
    }
    return _origFolderChildren(fid); // already inside a vaulted folder — all children qualify
  }
  const all = _origFolderChildren(parentId);
  return all.filter(f => !f.inVault);
};
const _origFolderNoteCount = folderNoteCount;
folderNoteCount = function(fid, vaultAware) {
  if (vaultAware) {
    return notes.filter(n => (n.folderId||null) === fid && !n.deletedAt && !n.archived).length;
  }
  return notes.filter(n => (n.folderId||null) === fid
    && !n.deletedAt && !n.archived && !noteIsVaulted(n)).length;
};

/* ── Patch setView to gate the Vault ── */
const _origSetView = setView;
setView = function(view) {
  if (view && view.type === 'vault') {
    if (!vault.enabled) { openVaultSetup(); return; }
    if (!vault.unlocked) { openVaultUnlock(); return; }
  }
  _origSetView(view);
  if (view && view.type === 'vault') vaultBumpIdle();
};

/* ── Patch renderFolderTree to append Vault row + Settings ── */
const _origRenderFolderTree = renderFolderTree;
renderFolderTree = function() {
  _origRenderFolderTree();
  const fsBody = $('fsBody');
  if (!fsBody) return;
  const isSearching = !!searchInp.value.trim();
  const active = !isSearching && currentView.type === 'vault';
  const row = document.createElement('div');
  row.className = 'view-row vault-row ' + (vault.unlocked?'unlocked-ind':'locked-ind') + (active?' active':'');
  row.dataset.view = 'vault';
  row.setAttribute('role','treeitem');
  row.setAttribute('tabindex','0');
  row.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><span class="row-name">Vault</span>`;
  fsBody.appendChild(row);
  if (vault.unlocked) {
    const settings = document.createElement('div');
    settings.className = 'view-row';
    settings.style.cssText = 'font-size:11px;color:var(--txt3);padding-left:24px';
    settings.innerHTML = `<span class="row-name">⚙ Vault Settings</span>`;
    settings.addEventListener('click', openVaultSettings);
    fsBody.appendChild(settings);
  }
};

/* ── Show/Hide vault context menu items dynamically ── */
const _origOpenNoteCtx = openNoteCtxMenu;
openNoteCtxMenu = function(id, x, y) {
  _origOpenNoteCtx(id, x, y);
  const n = getNote(id); if (!n) return;
  const inTrash = !!n.deletedAt;
  const inV = noteIsVaulted(n);
  const menu = $('noteCtxMenu');
  menu.querySelector('[data-vctx="noteToVault"]').style.display = (!inTrash && !inV) ? '' : 'none';
  menu.querySelector('[data-vctx="noteFromVault"]').style.display = (!inTrash && inV) ? '' : 'none';
};
const _origOpenFolderCtx = openFolderCtxMenu;
openFolderCtxMenu = function(id, x, y) {
  _origOpenFolderCtx(id, x, y);
  const f = getFolder(id); if (!f) return;
  const inV = !!f.inVault || folderInVaultChain(f.parentId);
  const menu = $('folderCtxMenu');
  menu.querySelector('[data-vctx="folderToVault"]').style.display = inV ? 'none' : '';
  menu.querySelector('[data-vctx="folderFromVault"]').style.display = (f.inVault) ? '' : 'none';
};

