/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/storage/storage-health.js
 * Storage health banner + periodic snapshot trigger
 *
 * Layer     : storage
 * Old file  : index.html lines 4667–4693   (old line = new line + +4654)
 * Functions : showHealthBanner, maybeSnapshot
 * State     : inRecoveryMode, lastSnapshotTs
 * DOM ids   : storageHealthBanner
 * React     : `<StorageHealthBanner/>` + `useSnapshots()`
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L4667–L4693) ── */
/* ═══════════════════════════════
   STORAGE HEALTH & RECOVERY UI
═══════════════════════════════ */

/* Show a persistent banner for non-fatal storage warnings */
function showHealthBanner(msg) {
  const el = document.getElementById('storageHealthBanner');
  if (!el) return;
  el.textContent = '⚠ ' + msg + ' — click to dismiss';
  el.classList.add('visible');
  el.onclick = () => el.classList.remove('visible');
}
/* Expose for the inner idbStorage IIFE's deferred error callbacks */
window.__pcShowHealthBanner = showHealthBanner;

/* Safe recovery-mode flag — autosave checks this before writing */
let inRecoveryMode = false;

/* Snapshot throttle — don't snapshot more than once per 2 minutes */
let lastSnapshotTs = 0;
function maybeSnapshot(reason) {
  const now = Date.now();
  if (now - lastSnapshotTs < 120_000) return;
  lastSnapshotTs = now;
  idbStorage.writeSnapshot(reason).catch(() => {});
}

