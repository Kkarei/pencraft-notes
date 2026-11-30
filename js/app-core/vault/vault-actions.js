/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/vault/vault-actions.js
 * Vault menu actions
 *
 * Layer     : app-core/vault
 * Old file  : index.html lines 10310–10372   (old line = new line + +10297)
 * Functions : ensureVaultEnabled, moveNoteToVault, restoreNoteFromVault, moveFolderToVault,
 *             restoreFolderFromVault
 * State     : pendingVaultAfterSetup
 * React     : `vaultSlice` actions.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L10310–L10372) ── */
/* ── Vault actions on menu items ── */
document.addEventListener('click', e => {
  const item = e.target.closest('[data-vctx]');
  if (!item || !ctxTarget) return;
  const action = item.dataset.vctx;
  const id = ctxTarget.id;
  closeAllFolderMenus();
  if (action === 'noteToVault')      moveNoteToVault(id);
  else if (action === 'noteFromVault') restoreNoteFromVault(id);
  else if (action === 'folderToVault')  moveFolderToVault(id);
  else if (action === 'folderFromVault') restoreFolderFromVault(id);
}, true);

function ensureVaultEnabled(cb) {
  if (!vault.enabled) { pendingVaultAfterSetup = cb; openVaultSetup(); return false; }
  return true;
}
let pendingVaultAfterSetup = null;

function moveNoteToVault(id) {
  if (!ensureVaultEnabled(() => moveNoteToVault(id))) return;
  const n = getNote(id); if (!n) return;
  n.originalFolderId = n.folderId || null;
  n.inVault = true;
  n.vaultedAt = Date.now();
  n.modified = Date.now();
  persist(); renderList(); renderFolderTree();
  toast('Note moved to Vault 🔒', 'ok');
}
function restoreNoteFromVault(id) {
  const n = getNote(id); if (!n) return;
  const orig = n.originalFolderId;
  n.folderId = (orig && getFolder(orig)) ? orig : null;
  n.inVault = false;
  delete n.vaultedAt;
  delete n.originalFolderId;
  n.modified = Date.now();
  persist(); renderList(); renderFolderTree();
  toast('Note restored ✓', 'ok');
}
function moveFolderToVault(id) {
  if (!ensureVaultEnabled(() => moveFolderToVault(id))) return;
  const f = getFolder(id); if (!f) return;
  f.originalParentId = f.parentId || null;
  f.inVault = true;
  f.vaultedAt = Date.now();
  persistFolders();
  if (currentView.type === 'folder' && currentView.id === id) _origSetView({ type:'home' });
  renderList(); renderFolderTree();
  toast('Folder moved to Vault 🔒', 'ok');
}
function restoreFolderFromVault(id) {
  const f = getFolder(id); if (!f) return;
  const orig = f.originalParentId;
  f.parentId = (orig && getFolder(orig) && !getFolder(orig).inVault) ? orig : null;
  f.inVault = false;
  delete f.vaultedAt;
  delete f.originalParentId;
  persistFolders();
  renderList(); renderFolderTree();
  toast('Folder restored ✓', 'ok');
}

