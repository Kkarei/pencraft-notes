/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/vault/vault-ui.js
 * Vault setup / unlock / settings modals
 *
 * Layer     : app-core/vault
 * Old file  : index.html lines 10373–10511   (old line = new line + +10356)
 * Functions : vOpen, vClose, vClearInputs, vErr, openVaultSetup, openVaultUnlock,
 *             openVaultSettings
 * DOM ids   : vCpCancel, vCpCur, vCpNew1, vCpNew2, vCpSave, vCqA, vCqCancel, vCqCur, vCqQ,
 *             vCqSave, vForgotBtn, vRecoverA, vRecoverCancel, vRecoverGo, vRecoverPw1,
 *             vRecoverPw2, vRecoverQ, vSetChangePw, vSetChangeQ, vSetClose, vSetLockNow, vSetupA,
 *             vSetupAck, vSetupCancel, vSetupPw1, vSetupPw2, vSetupQ, vSetupSave, vUnlockCancel,
 *             vUnlockGo, vUnlockPw
 * React     : `<VaultSetupModal/>`, `<VaultUnlockModal/>`, `<VaultSettings/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L10373–L10511) ── */
/* ── Modal helpers ── */
function vOpen(id)  { $(id).classList.add('open'); }
function vClose(id) { $(id).classList.remove('open'); }
function vClearInputs(...ids) { ids.forEach(i => { const el = $(i); if (el) el.value = ''; }); }
function vErr(id, msg) { const el = $(id); if (el) el.textContent = msg || ''; }

/* ── Setup ── */
function openVaultSetup() {
  vClearInputs('vSetupPw1','vSetupPw2','vSetupQ','vSetupA');
  $('vSetupAck').checked = false;
  vErr('vSetupErr');
  vOpen('vaultSetupModal');
  setTimeout(() => $('vSetupPw1').focus(), 50);
}
$('vSetupCancel').addEventListener('click', () => { vClose('vaultSetupModal'); pendingVaultAfterSetup = null; });
$('vSetupSave').addEventListener('click', async () => {
  const pw1 = $('vSetupPw1').value, pw2 = $('vSetupPw2').value;
  const q = $('vSetupQ').value.trim(), a = $('vSetupA').value.trim();
  if (pw1.length < 4) return vErr('vSetupErr','Password must be at least 4 characters.');
  if (pw1 !== pw2)    return vErr('vSetupErr','Passwords do not match.');
  if (!q)             return vErr('vSetupErr','Recovery question is required.');
  if (!a)             return vErr('vSetupErr','Recovery answer is required.');
  if (!$('vSetupAck').checked) return vErr('vSetupErr','Please acknowledge the warning.');
  vault.pwHash = await sha256(pw1);
  vault.aHash  = await sha256(a.toLowerCase());
  vault.q = q;
  vault.enabled = true;
  vault.unlocked = true;
  saveVault();
  vClearInputs('vSetupPw1','vSetupPw2','vSetupA');
  vClose('vaultSetupModal');
  toast('Vault created ✓', 'ok');
  renderFolderTree();
  const cb = pendingVaultAfterSetup; pendingVaultAfterSetup = null;
  if (cb) cb(); else _origSetView({ type:'vault' });
  vaultBumpIdle();
});

/* ── Unlock ── */
function openVaultUnlock() {
  if (vault.locked) { toast('Vault is locked. Reload the app to retry.', 'err'); return; }
  vClearInputs('vUnlockPw');
  vErr('vUnlockErr');
  vOpen('vaultUnlockModal');
  setTimeout(() => $('vUnlockPw').focus(), 50);
}
$('vUnlockCancel').addEventListener('click', () => vClose('vaultUnlockModal'));
$('vUnlockGo').addEventListener('click', async () => {
  const pw = $('vUnlockPw').value;
  const wait = vault.lockUntil - Date.now();
  if (wait > 0) { vErr('vUnlockErr', `Too many attempts. Try again in ${Math.ceil(wait/1000)}s.`); return; }
  const h = await sha256(pw);
  if (h !== vault.pwHash) {
    vault.unlockFails++;
    if (vault.unlockFails >= 5) vault.lockUntil = Date.now() + Math.min(15*60*1000, 30000 * 2 ** (vault.unlockFails - 5));
    saveVault();
    vErr('vUnlockErr', vault.lockUntil > Date.now() ? 'Too many attempts. Please wait before trying again.' : `Incorrect password. (${5 - vault.unlockFails} attempt${5 - vault.unlockFails===1?'':'s'} left before a temporary lock)`);
    return;
  }
  vault.unlockFails = 0; vault.lockUntil = 0; saveVault();
  vault.unlocked = true;
  vClearInputs('vUnlockPw');
  vClose('vaultUnlockModal');
  renderFolderTree();
  _origSetView({ type:'vault' });
  toast('Vault unlocked ✓', 'ok');
  vaultBumpIdle();
});
$('vUnlockPw').addEventListener('keydown', e => { if (e.key==='Enter') $('vUnlockGo').click(); });
$('vForgotBtn').addEventListener('click', () => {
  vClose('vaultUnlockModal');
  $('vRecoverQ').textContent = vault.q || 'Recovery question';
  vClearInputs('vRecoverA','vRecoverPw1','vRecoverPw2');
  vErr('vRecoverErr');
  vOpen('vaultRecoverModal');
});
$('vRecoverCancel').addEventListener('click', () => vClose('vaultRecoverModal'));
$('vRecoverGo').addEventListener('click', async () => {
  if (vault.failRec >= 5) { vault.locked = true; vErr('vRecoverErr','Too many attempts. Reload the app to retry.'); return; }
  const a = $('vRecoverA').value.trim().toLowerCase();
  const p1 = $('vRecoverPw1').value, p2 = $('vRecoverPw2').value;
  if (p1.length < 4) return vErr('vRecoverErr','New password must be at least 4 characters.');
  if (p1 !== p2)     return vErr('vRecoverErr','Passwords do not match.');
  const h = await sha256(a);
  if (h !== vault.aHash) {
    vault.failRec++;
    const left = 5 - vault.failRec;
    if (left <= 0) { vault.locked = true; vErr('vRecoverErr','Too many attempts. Reload the app to retry.'); }
    else vErr('vRecoverErr', `Incorrect answer. ${left} attempt${left===1?'':'s'} remaining.`);
    return;
  }
  vault.pwHash = await sha256(p1);
  saveVault();
  vault.failRec = 0; vault.unlockFails = 0; vault.lockUntil = 0;
  vault.unlocked = true;
  vClearInputs('vRecoverA','vRecoverPw1','vRecoverPw2');
  vClose('vaultRecoverModal');
  renderFolderTree();
  _origSetView({ type:'vault' });
  toast('Password reset ✓ Vault unlocked', 'ok');
  vaultBumpIdle();
});

/* ── Settings ── */
function openVaultSettings() { vOpen('vaultSettingsModal'); }
$('vSetClose').addEventListener('click', () => vClose('vaultSettingsModal'));
$('vSetLockNow').addEventListener('click', () => { vClose('vaultSettingsModal'); vaultLockNow(); });
$('vSetChangePw').addEventListener('click', () => {
  vClose('vaultSettingsModal');
  vClearInputs('vCpCur','vCpNew1','vCpNew2'); vErr('vCpErr');
  vOpen('vaultChangePwModal');
});
$('vCpCancel').addEventListener('click', () => vClose('vaultChangePwModal'));
$('vCpSave').addEventListener('click', async () => {
  const cur = await sha256($('vCpCur').value);
  if (cur !== vault.pwHash) return vErr('vCpErr','Current password is incorrect.');
  const p1 = $('vCpNew1').value, p2 = $('vCpNew2').value;
  if (p1.length < 4) return vErr('vCpErr','New password must be at least 4 characters.');
  if (p1 !== p2)     return vErr('vCpErr','Passwords do not match.');
  vault.pwHash = await sha256(p1); saveVault();
  vClearInputs('vCpCur','vCpNew1','vCpNew2');
  vClose('vaultChangePwModal');
  toast('Password changed ✓','ok');
});
$('vSetChangeQ').addEventListener('click', () => {
  vClose('vaultSettingsModal');
  vClearInputs('vCqCur','vCqQ','vCqA'); vErr('vCqErr');
  $('vCqQ').value = vault.q || '';
  vOpen('vaultChangeQModal');
});
$('vCqCancel').addEventListener('click', () => vClose('vaultChangeQModal'));
$('vCqSave').addEventListener('click', async () => {
  const cur = await sha256($('vCqCur').value);
  if (cur !== vault.pwHash) return vErr('vCqErr','Current password is incorrect.');
  const q = $('vCqQ').value.trim(), a = $('vCqA').value.trim();
  if (!q || !a) return vErr('vCqErr','Question and answer are required.');
  vault.q = q; vault.aHash = await sha256(a.toLowerCase()); saveVault();
  vClearInputs('vCqCur','vCqA');
  vClose('vaultChangeQModal');
  toast('Recovery info updated ✓','ok');
});

/* ── Lock on page hide ── */
window.addEventListener('pagehide', () => { vault.unlocked = false; });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') vaultBumpIdle();
});

