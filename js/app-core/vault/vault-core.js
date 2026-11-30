/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/vault/vault-core.js
 * Vault state, hashing, lock/idle, move-to/from-vault
 *
 * Layer     : app-core/vault
 * Old file  : index.html lines 10142–10203   (old line = new line + +10129)
 * Functions : saveVault, sha256, vaultLockNow, vaultBumpIdle, folderInVaultChain, noteIsVaulted,
 *             vaultFolderPath
 * State     : VAULT_KEY, VAULT_IDLE_MS, vault, vaultIdleTimer
 * React     : `vaultSlice` + crypto util.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L10142–L10203) ── */
/* ═══════════════════════════════
   VAULT — system folder, password-protected
═══════════════════════════════ */
const VAULT_KEY = 'pencraft_vault_v1';
const VAULT_IDLE_MS = 5 * 60 * 1000;
const vault = { enabled:false, pwHash:'', q:'', aHash:'', unlocked:false, failRec:0, locked:5 };
try { Object.assign(vault, JSON.parse(idbStorage.getItem(VAULT_KEY) || '{}')); } catch(_) {}
vault.unlocked = false;          // ALWAYS start locked
vault.locked = false;            // recovery lockout flag (per-session)
vault.failRec = 0;
vault.unlockFails = +vault.unlockFails || 0;   // persisted: reloading the page must not reset the guess limiter
vault.lockUntil   = +vault.lockUntil   || 0;
function saveVault() {
  idbStorage.setItem(VAULT_KEY, JSON.stringify({
    enabled:vault.enabled, pwHash:vault.pwHash, q:vault.q, aHash:vault.aHash,
    unlockFails:vault.unlockFails, lockUntil:vault.lockUntil
  }));
}
async function sha256(s) {
  const buf = new TextEncoder().encode(String(s||''));
  const h = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2,'0')).join('');
}
function vaultLockNow() {
  /* A vaulted note that is open in the editor must not stay readable after locking. */
  const open = cur && getNote(cur);
  if (open && noteIsVaulted(open)) saveAndClose();
  vault.unlocked = false;
  if (currentView.type === 'vault') _origSetView({ type: 'home' });
  renderFolderTree(); renderList();
  toast('Vault locked 🔒', 'ok');
}
let vaultIdleTimer = null;
function vaultBumpIdle() {
  if (!vault.unlocked) return;
  clearTimeout(vaultIdleTimer);
  vaultIdleTimer = setTimeout(vaultLockNow, VAULT_IDLE_MS);
}
['click','keydown','mousemove','touchstart','scroll'].forEach(ev =>
  document.addEventListener(ev, vaultBumpIdle, { passive: true }));

/* ── Helpers ── */
/* folderInVaultChain, noteIsVaulted, vaultFolderPath → app-core/vault/vault-helpers.js
   (moved earlier in the load order: initial-load.js needs them at startup) */

