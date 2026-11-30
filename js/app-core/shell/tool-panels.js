/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/shell/tool-panels.js
 * Backup & Sync / Statistics / Settings panels
 *
 * Layer     : app-core/shell
 * Old file  : index.html lines 10601–10738   (old line = new line + +10585)
 * Functions : openBackupPanel, closeBackupPanel, estimateStorageUsed, fmtBytes, renderStatsPanel,
 *             openStatsPanel, closeStatsPanel, syncSettingsTheme, openSettingsPanel,
 *             closeSettingsPanel
 * DOM ids   : backupPanel, btnBackupClose, btnBackupNow, btnRestoreBackup, btnSettingsBackup,
 *             btnSettingsClose, btnSettingsStats, btnSettingsVault, btnStatsClose,
 *             btnViewSnapshots, impModal, panelOverlay, settingsPanel, statsBody, statsPanel
 * React     : `<BackupSyncPanel/>`, `<StatsPanel/>`, `<SettingsPanel/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L10601–L10738) ── */
/* ── Backup & Sync panel ──
   "Backup Now" / "Restore Backup" reuse the existing export-as-zip and
   import flows, so the actual backup logic lives in exactly one place. */
function openBackupPanel() {
  $('backupPanel').classList.add('panel-open');
  $('panelOverlay').classList.add('open');
}
function closeBackupPanel() {
  $('backupPanel').classList.remove('panel-open');
  if (!anyToolPanelOpen()) $('panelOverlay').classList.remove('open');
}
$('btnBackupClose').addEventListener('click', closeBackupPanel);
$('btnBackupNow').addEventListener('click', () => {
  exportAllNotesAsZip();
  /* Also write a snapshot immediately */
  idbStorage.writeSnapshot('manual-backup').then(() =>
    toast('Snapshot saved ✓', 'ok')).catch(() => {});
});
$('btnRestoreBackup').addEventListener('click', () => {
  closeBackupPanel();
  $('impModal').classList.add('open');
});
$('btnViewSnapshots').addEventListener('click', async () => {
  const snaps = await idbStorage.getSnapshots();
  if (!snaps.length) { toast('No snapshots yet — they are created automatically as you work', 'info'); return; }
  const lines = snaps.map((s, i) =>
    `${i + 1}. ${new Date(s.ts).toLocaleString()} — ${s.noteCount} note${s.noteCount === 1 ? '' : 's'} (${s.reason})`
  ).join('\n');
  const choice = prompt(
    `${snaps.length} snapshot${snaps.length === 1 ? '' : 's'} available:\n\n${lines}\n\nEnter a number to restore that snapshot, or Cancel:`
  );
  if (!choice || !choice.trim()) return;
  const idx = parseInt(choice.trim(), 10) - 1;
  const snap = snaps[idx];
  if (!snap) { toast('Invalid snapshot number', 'err'); return; }
  if (!confirm(`Restore snapshot from ${new Date(snap.ts).toLocaleString()} (${snap.noteCount} notes)?\n\nCurrent notes will be overwritten.`)) return;
  if (snap.data.notes)   idbStorage.setItem('pencraft_v2', snap.data.notes);
  if (snap.data.folders) idbStorage.setItem('pencraft_folders_v1', snap.data.folders);
  if (snap.data.tasks)   idbStorage.setItem('pencraft_tasks_v1', snap.data.tasks);
  if (snap.data.maps)    idbStorage.setItem('pencraft_maps_v1', snap.data.maps);
  if (snap.data.mm)      idbStorage.setItem('pencraft_mm_v1', snap.data.mm);
  loadNotes(); migrateNoteFields(); loadTasks(); loadMaps(); loadTrackers(); loadFolders(); loadFolderUI();
  purgeExpiredTrash(); renderList(); renderFolderTree();
  closeBackupPanel();
  toast(`Restored ${notes.length} note${notes.length === 1 ? '' : 's'} from snapshot ✓`, 'ok');
  showWelcome(); updateSbNavState();
});

/* ── Statistics panel ──
   Figures are read straight from the same in-memory arrays the rest of
   the app uses, so they always match the live data — nothing is tracked
   separately. Storage is estimated from everything idbStorage holds. */
function estimateStorageUsed() {
  let bytes = 0;
  try {
    for (let i = 0; i < idbStorage.length; i++) {
      const v = idbStorage.getItem(idbStorage.key(i));
      if (v) bytes += new Blob([v]).size;
    }
  } catch (_) {}
  return bytes;
}
function fmtBytes(b) {
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
  return (b / (1024 * 1024)).toFixed(2) + ' MB';
}
function renderStatsPanel() {
  const body = $('statsBody');
  if (!body) return;
  const totalNotes    = notes.filter(n => !n.deletedAt).length;
  const totalFolders  = folders.length;
  const totalTodos    = tasks.length;
  const totalMaps     = maps.length;
  const totalExpenses = trackers.reduce((s, t) => s + (t.expenses ? t.expenses.length : 0), 0);
  const lastNote = notes.filter(n => !n.deletedAt).slice().sort((a, b) => (b.modified||0) - (a.modified||0))[0];
  body.innerHTML = `
    <div class="stat-grid">
      <div class="stat-card"><div class="stat-val">${totalNotes}</div><div class="stat-lbl">Total Notes</div></div>
      <div class="stat-card"><div class="stat-val">${totalFolders}</div><div class="stat-lbl">Total Folders</div></div>
      <div class="stat-card"><div class="stat-val">${totalTodos}</div><div class="stat-lbl">Total To-Dos</div></div>
      <div class="stat-card"><div class="stat-val">${totalMaps}</div><div class="stat-lbl">Achievement Plans</div></div>
      <div class="stat-card"><div class="stat-val">${totalExpenses}</div><div class="stat-lbl">Expense Entries</div></div>
      <div class="stat-card"><div class="stat-val">${fmtBytes(estimateStorageUsed())}</div><div class="stat-lbl">Storage Used</div></div>
      <div class="stat-card stat-full">
        <div class="stat-lbl" style="margin-bottom:6px">Last Modified Note</div>
        <div style="font-size:13.5px;color:var(--txt);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${lastNote ? esc(noteTitle(lastNote)) : '—'}</div>
        ${lastNote ? `<div style="font-size:11.5px;color:var(--txt3);margin-top:2px">${ago(lastNote.modified)}</div>` : ''}
      </div>
    </div>`;
}
function openStatsPanel() {
  renderStatsPanel();
  $('statsPanel').classList.add('panel-open');
  $('panelOverlay').classList.add('open');
}
function closeStatsPanel() {
  $('statsPanel').classList.remove('panel-open');
  if (!anyToolPanelOpen()) $('panelOverlay').classList.remove('open');
}
$('btnStatsClose').addEventListener('click', closeStatsPanel);

/* ── Settings panel ──
   Consolidates the existing theme switcher plus quick shortcuts into
   Vault and Backup & Sync — Settings didn't exist as its own page before. */
function syncSettingsTheme() {
  const activeTheme = document.documentElement.getAttribute('data-theme') || 'dark';
  document.querySelectorAll('.set-theme-opt').forEach(b =>
    b.classList.toggle('active', b.dataset.setTheme === activeTheme));
}
document.querySelectorAll('.set-theme-opt').forEach(btn => {
  btn.addEventListener('click', () => { applyTheme(btn.dataset.setTheme); syncSettingsTheme(); });
});
function openSettingsPanel() {
  syncSettingsTheme();
  $('settingsPanel').classList.add('panel-open');
  $('panelOverlay').classList.add('open');
}
function closeSettingsPanel() {
  $('settingsPanel').classList.remove('panel-open');
  if (!anyToolPanelOpen()) $('panelOverlay').classList.remove('open');
}
$('btnSettingsClose').addEventListener('click', closeSettingsPanel);
$('btnSettingsVault').addEventListener('click', () => {
  closeSettingsPanel();
  if (cur) saveAndClose();
  setView({ type: 'vault' });
  if (window.innerWidth <= 680) toggleSidebar(false);
});
$('btnSettingsBackup').addEventListener('click', () => { closeSettingsPanel(); openBackupPanel(); });
$('btnSettingsStats').addEventListener('click',  () => { closeSettingsPanel(); openStatsPanel();  });

/* Clicking the shared overlay closes every tool panel, including the 3
   new ones (the original listener only knew about Todo/MAP/Money). */
$('panelOverlay').addEventListener('click', () => {
  closeBackupPanel(); closeStatsPanel(); closeSettingsPanel();
});

