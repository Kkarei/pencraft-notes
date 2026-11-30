/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/vault/vault-helpers.js
 * Pure vault-flag helpers (is this note/folder inside the Vault?)
 *
 * Layer     : app-core/vault
 * NOTE      : split out of vault-core.js and loaded BEFORE startup/initial-load.js. Startup rendering calls these;
 * with the old single-closure hoisting that was free, with ordered files it must be an explicit load order.
 * React     : selectors on the folders/notes slices (`isVaulted(note)`).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
function folderInVaultChain(fid) {
  const seen = new Set();   /* parent cycles in corrupt/synced data must not recurse forever */
  while (fid && !seen.has(fid)) {
    seen.add(fid);
    const f = getFolder(fid);
    if (!f) return false;
    if (f.inVault) return true;
    fid = f.parentId;
  }
  return false;
}
function noteIsVaulted(n) {
  if (!n) return false;
  return !!n.inVault || folderInVaultChain(n.folderId);
}
/* Builds the folder path for browsing *inside* the vault — walks up from
   `folderId` via parentId (same chain folders always use) but stops once
   it reaches the top of this vaulted subtree, so non-vaulted ancestors
   never leak into the vault's breadcrumb. */
function vaultFolderPath(folderId) {
  const path = [];
  let f = getFolder(folderId);
  while (f) {
    path.unshift(f);
    if (!folderInVaultChain(f.parentId)) break;
    f = getFolder(f.parentId);
  }
  return path;
}
