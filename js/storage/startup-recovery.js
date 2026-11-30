/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/storage/startup-recovery.js
 * Startup validation + Recovery Mode UI
 *
 * Layer     : storage
 * Old file  : index.html lines 9920–10122   (old line = new line + +9906)
 * Functions : runStartupValidation, enterRecoveryMode
 * DOM ids   : recBtnDiag, recBtnFresh, recBtnLocalStorage, recBtnPrevSnapshot, recBtnRetry,
 *             recBtnSnapshot, recFooter, recLocalStorageDesc, recPrevSnapshotDesc, recReason,
 *             recSnapshotDesc, recoveryModal
 * React     : `<RecoveryModal/>` + `useStartupValidation()`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L9920–L10122) ── */
/* ═══════════════════════════════
   INIT
═══════════════════════════════ */

/* ── Startup validation ────────────────────────────────────────
   Checks for the specific failure mode that causes "empty notebook":
   notes array loaded as [] when idbStorage signals it expected data.
   If triggered, Recovery Mode is activated BEFORE the UI renders,
   so the user is never silently shown a blank app.
──────────────────────────────────────────────────────────────── */
async function runStartupValidation() {
  /* Request persistent storage on first install to protect against eviction */
  if (idbStorage.isFirstInstall) {
    idbStorage.markFirstInstallDone();
    if (navigator.storage && navigator.storage.persist) {
      const granted = await navigator.storage.persist().catch(() => false);
      if (!granted) {
        setTimeout(() =>
          showHealthBanner('Persistent storage not granted — data may be lost under OS storage pressure'), 3000);
      }
    }
    return; // first install → empty notebook is expected, no recovery needed
  }

  const hydrateErr = idbStorage.hydrateErr;
  const loadedNotes = notes; // already parsed by loadNotes() above

  /* Case 1: IDB/shadow both flagged a problem but we still got data via shadow */
  if (hydrateErr && loadedNotes.length > 0) {
    showHealthBanner('Restored from emergency backup — ' + hydrateErr);
    return;
  }

  /* Case 2: known install, notes array is empty, and storage had an error */
  if (hydrateErr && loadedNotes.length === 0) {
    await enterRecoveryMode(hydrateErr, 'Storage error prevented notes from loading.');
    return;
  }

  /* Case 3: no explicit error, but known install + zero notes
     This is the original bug: IDB silently returned nothing. */
  if (!hydrateErr && loadedNotes.length === 0 && !idbStorage.isFirstInstall) {
    const snaps = await idbStorage.getSnapshots();
    if (snaps.length > 0 && snaps[0].noteCount > 0) {
      await enterRecoveryMode(
        'Notes loaded as empty but storage has ' + snaps.length + ' snapshots with notes.',
        'IDB may have been cleared by the browser or a failed upgrade.'
      );
      return;
    }
    /* No snapshots with notes either — probably a genuine first install that
       lost its first-install marker. Let the app start normally. */
  }
}

/* ── Recovery Mode ──────────────────────────────────────────────
   Shows the recovery UI. Autosave is blocked while active.
   Does NOT overwrite any existing data.
──────────────────────────────────────────────────────────────── */
async function enterRecoveryMode(technicalReason, friendlyContext) {
  inRecoveryMode = true;

  const modal    = document.getElementById('recoveryModal');
  const reasonEl = document.getElementById('recReason');
  const footerEl = document.getElementById('recFooter');
  reasonEl.textContent = (friendlyContext ? friendlyContext + '\n\n' : '') + 'Technical: ' + technicalReason;
  modal.classList.add('open');

  /* Populate snapshot buttons */
  const snaps = await idbStorage.getSnapshots();
  function fmtSnap(s) {
    const dt = new Date(s.ts).toLocaleString();
    return `${dt} · ${s.noteCount} note${s.noteCount === 1 ? '' : 's'} · ${s.reason}`;
  }
  const snapBtn  = document.getElementById('recBtnSnapshot');
  const prevBtn  = document.getElementById('recBtnPrevSnapshot');
  const snapDesc = document.getElementById('recSnapshotDesc');
  const prevDesc = document.getElementById('recPrevSnapshotDesc');
  const lsBtn    = document.getElementById('recBtnLocalStorage');
  const lsDesc   = document.getElementById('recLocalStorageDesc');

  if (snaps.length > 0) {
    snapDesc.textContent = fmtSnap(snaps[0]);
  } else {
    snapBtn.disabled = true;
    snapDesc.textContent = 'No snapshots available';
  }
  if (snaps.length > 1) {
    prevBtn.style.display = '';
    prevDesc.textContent  = fmtSnap(snaps[1]);
  }

  /* Check localStorage shadow */
  let shadowAvail = false;
  try {
    const sh = localStorage.getItem('shadow_pencraft_v2');
    if (sh) {
      const parsed = JSON.parse(sh);
      shadowAvail = parsed.length > 0;
      lsDesc.textContent = shadowAvail
        ? `${parsed.length} note${parsed.length === 1 ? '' : 's'} in emergency backup`
        : 'Emergency backup is empty';
    } else {
      lsDesc.textContent = 'No emergency backup found';
    }
  } catch { lsDesc.textContent = 'Emergency backup unreadable'; }
  if (!shadowAvail) lsBtn.disabled = true;

  /* ── Restore from snapshot ── */
  async function applySnapshot(snap) {
    if (!snap) return;
    if (!confirm(`Restore ${snap.noteCount} notes from ${new Date(snap.ts).toLocaleString()}?\n\nThe current (empty) state will be replaced. This cannot be undone.`)) return;
    inRecoveryMode = false;
    if (snap.data.notes)   { idbStorage.setItem('pencraft_v2',        snap.data.notes);   }
    if (snap.data.folders) { idbStorage.setItem('pencraft_folders_v1', snap.data.folders); }
    if (snap.data.tasks)   { idbStorage.setItem('pencraft_tasks_v1',   snap.data.tasks);  }
    if (snap.data.maps)    { idbStorage.setItem('pencraft_maps_v1',    snap.data.maps);   }
    if (snap.data.mm)      { idbStorage.setItem('pencraft_mm_v1',      snap.data.mm);     }
    loadNotes(); migrateNoteFields(); loadTasks(); loadMaps(); loadTrackers(); loadFolders(); loadFolderUI();
    purgeExpiredTrash(); renderList(); renderFolderTree();
    modal.classList.remove('open');
    toast(`Restored ${notes.length} note${notes.length === 1 ? '' : 's'} from snapshot ✓`, 'ok');
    showWelcome(); updateSbNavState();
  }

  snapBtn.onclick = async () => {
    await applySnapshot(snaps[0]);
  };
  prevBtn.onclick = async () => {
    await applySnapshot(snaps[1]);
  };

  /* ── Restore from localStorage shadow ── */
  lsBtn.onclick = async () => {
    if (!confirm('Restore notes from emergency backup?\n\nThe current (empty) state will be replaced.')) return;
    inRecoveryMode = false;
    const sh = localStorage.getItem('shadow_pencraft_v2');
    const sf = localStorage.getItem('shadow_pencraft_folders_v1');
    if (sh) idbStorage.setItem('pencraft_v2', sh);
    if (sf) idbStorage.setItem('pencraft_folders_v1', sf);
    loadNotes(); migrateNoteFields(); loadFolders(); loadFolderUI();
    purgeExpiredTrash(); renderList(); renderFolderTree();
    modal.classList.remove('open');
    toast(`Restored ${notes.length} note${notes.length === 1 ? '' : 's'} from emergency backup ✓`, 'ok');
    showWelcome(); updateSbNavState();
  };

  /* ── Retry loading ── */
  document.getElementById('recBtnRetry').onclick = async () => {
    modal.classList.remove('open');
    inRecoveryMode = false;
    loadNotes(); migrateNoteFields(); loadFolders();
    if (notes.length > 0) {
      renderList(); renderFolderTree(); showWelcome(); updateSbNavState();
      toast('Notes loaded successfully on retry ✓', 'ok');
    } else {
      inRecoveryMode = true;
      modal.classList.add('open');
      toast('Still unable to load notes', 'err');
    }
  };

  /* ── Export diagnostics ── */
  document.getElementById('recBtnDiag').onclick = async () => {
    const snapsAll = await idbStorage.getSnapshots().catch(() => []);
    const diag = {
      generatedAt:    new Date().toISOString(),
      appVersion:     'Pencraft Notes v1.0',
      browser:        navigator.userAgent,
      idbAvailable:   idbStorage.idbOk,
      hydrateError:   technicalReason,
      notesLoaded:    notes.length,
      snapshotCount:  snapsAll.length,
      snapshots:      snapsAll.map(s => ({ ts: new Date(s.ts).toISOString(), noteCount: s.noteCount, reason: s.reason })),
      shadowHasNotes: !!localStorage.getItem('shadow_pencraft_v2'),
      storageEstimate: null,
    };
    try {
      const est = await navigator.storage.estimate();
      diag.storageEstimate = { usage: est.usage, quota: est.quota };
    } catch {}
    const blob = new Blob([JSON.stringify(diag, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pencraft-diagnostics-${Date.now()}.json`;
    a.click(); URL.revokeObjectURL(a.href);
  };

  /* ── Start fresh (danger) ── */
  document.getElementById('recBtnFresh').onclick = () => {
    if (!confirm('Are you absolutely sure?\n\nThis will start with an empty notebook. Any unrecovered notes will be permanently gone.\n\nType CONFIRM below to proceed.')) return;
    const answer = prompt('Type CONFIRM to start fresh:');
    if (answer !== 'CONFIRM') return;
    inRecoveryMode = false;
    idbStorage.markFirstInstallDone();
    modal.classList.remove('open');
    showWelcome(); updateSbNavState();
    toast('Started fresh with empty notebook', 'info');
  };

  footerEl.textContent = 'Recovery Mode active — autosave is disabled. Your stored data has not been modified.';
}

