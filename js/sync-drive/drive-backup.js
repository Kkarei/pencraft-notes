/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/sync-drive/drive-backup.js
 * Drive snapshot backup / restore / merge
 *
 * Layer     : sync-drive
 * Old file  : index.html lines 11563–11663   (old line = new line + +11552)
 * Functions : findDriveBackupFileId, downloadDriveSnapshot, backupToDrive, mergeDriveSnapshot,
 *             restoreFromDrive, driveAutoTick, driveHasUnbackedChanges
 * State     : driveBusy, _driveTickSeen
 * React     : `lib/drive` (snapshot / backup / restore / merge).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin source ── */

	/* ── Drive REST: one JSON snapshot in the hidden appDataFolder ── */
	async function findDriveBackupFileId(opts) {
	  const res = await driveApi(
		'https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name)&q=' +
		encodeURIComponent(`name='${DRIVE_FILE_NAME}'`), {}, opts);
	  const data = await res.json().catch(() => ({}));
	  if (!res.ok) throw new Error(driveHttpError(res, data, 'Drive list failed'));
	  return (data.files && data.files[0]) ? data.files[0].id : null;
	}

	/* Returns the parsed snapshot, or null if the file exists but is not valid JSON (corrupt). */
	async function downloadDriveSnapshot(fileId, opts) {
	  const res = await driveApi(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {}, opts);
	  if (!res.ok) throw new Error(driveHttpError(res, await res.json().catch(() => ({})), 'Drive download failed'));
	  const text = await res.text();
	  try { const snap = JSON.parse(text); return (snap && typeof snap === 'object') ? snap : null; } catch { return null; }
	}

	let driveBusy = false;

	/* Back up to Drive. A manual call (button) may open the Google popup to renew access; an automatic call
	   (opts.auto) never does — it only runs while the token is valid.
	   Safety: if the Drive file was written by ANOTHER device since this one last wrote/read it, its changes are
	   merged into this device first (newest wins), so two devices never overwrite each other's notes. */
	async function backupToDrive(opts = {}) {
	  if (!driveConfigured || driveBusy) return;
	  const auto = !!opts.auto;
	  if (auto && !driveTokenValid()) return;
	  driveBusy = true;
	  driveState.status = 'syncing'; driveState.error = null; updateDriveUiIfOpen();
	  try {
		const api = { renew: !auto };
		const fileId = await findDriveBackupFileId(api);
		let merged = 0;
		if (fileId) {
		  const remote = await downloadDriveSnapshot(fileId, api);   // network/permission errors abort; a corrupt file is replaced
		  if (remote && remote.exportedAt && remote.exportedAt !== driveState.remoteStamp) merged = mergeDriveSnapshot(remote, { preferNewer: true });
		}
		const version  = idbStorage.dataVersion;
		const snapshot = buildDriveSnapshot();
		const boundary = 'pencraft' + Date.now();
		const metadata = fileId ? { name: DRIVE_FILE_NAME } : { name: DRIVE_FILE_NAME, parents: ['appDataFolder'] };
		const body =
		  `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
		  `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(snapshot)}\r\n--${boundary}--`;
		const url = fileId
		  ? `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart`
		  : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;
		const res = await driveApi(url, {
		  method: fileId ? 'PATCH' : 'POST',
		  headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
		  body,
		}, api);
		if (!res.ok) throw new Error(driveHttpError(res, await res.json().catch(() => ({})), 'Drive upload failed'));
		driveState.lastBackupAt    = Date.now();
		driveState.remoteStamp     = snapshot.exportedAt;
		driveState.backedUpVersion = version;
		driveState.status = 'connected';
		driveState.error  = null;
		saveDriveMeta();
		if (!auto) toast(merged ? `Backed up to Google Drive ✓ — merged ${merged} change${merged === 1 ? '' : 's'} from another device` : 'Backed up to Google Drive ✓', 'ok');
	  } catch (e) {
		console.error('[Drive] backup failed', e);
		driveState.status = 'sync_failed';
		driveState.error  = e.message;
		if (!auto) toast('Backup failed: ' + e.message, 'err');
	  } finally { driveBusy = false; }
	  updateDriveUiIfOpen();
	}

	/* Merge a Drive snapshot into local data. Returns how many items were added or changed.
	   opts.preferNewer — used before uploading: only replace a local item when the Drive copy was modified more
	   recently, and never overwrite tasks (they carry no timestamp).
	   Without it (an explicit Restore) the Drive version overwrites matching items. Nothing is ever deleted. */
	function mergeDriveSnapshot(snapshot, opts = {}) {
	  const arr   = x => Array.isArray(x) ? x : [];
	  const newer = (r, l) => !opts.preferNewer || (r.modified || 0) > (l.modified || 0);
	  let changed = 0;
	  arr(snapshot.notes).forEach(r => {
		if (!r || !r.id) return;
		const { lastSyncedAt, ...remote } = r;                   // another device's sync bookkeeping is meaningless here
		remote.content = sanitizeHtml(remote.content || '');
		const local = getNote(remote.id);
		if (!local) { notes.unshift(remote); changed++; } else if (newer(remote, local)) { Object.assign(local, remote); changed++; }
	  });
	  arr(snapshot.folders).forEach(remote => {
		if (!remote || !remote.id) return;
		const local = getFolder(remote.id);
		if (!local) { folders.push(remote); changed++; } else if (newer(remote, local)) { Object.assign(local, remote); changed++; }
	  });
	  arr(snapshot.tasks).forEach(remote => {
		if (!remote || !remote.id) return;
		const local = getTask(remote.id);
		if (!local) { tasks.push(remote); changed++; } else if (!opts.preferNewer) { Object.assign(local, remote); changed++; }
	  });
	  arr(snapshot.maps).forEach(remote => {
		if (!remote || !remote.id) return;
		const local = getMapById(remote.id);
		if (!local) { maps.push(remote); changed++; } else if (newer(remote, local)) { Object.assign(local, remote); changed++; }
	  });
	  arr(snapshot.trackers).forEach(remote => {
		if (!remote || !remote.id) return;
		const local = getTracker(remote.id);
		if (!local) { trackers.push(remote); changed++; } else if (newer(remote, local)) { Object.assign(local, remote); changed++; }
	  });
	  if (!changed) return 0;
	  repairFolderTree();   /* a backup may carry parent cycles / dangling parents */
	  persist(); persistFolders(); persistTasks(); persistMaps(); persistTrackers();
	  renderList(); renderFolderTree(); renderTaskList(); updateTodoBadge();
	  renderMapList(); updateMapBadge(); renderMMDashboard(); updateMMBadge();
	  return changed;
	}

	async function restoreFromDrive() {
	  if (!driveConfigured || driveBusy) return;
	  try {
		const fileId = await findDriveBackupFileId();
		if (!fileId) { toast('No backup found on Google Drive yet', 'err'); return; }
		const snapshot = await downloadDriveSnapshot(fileId);
		if (!snapshot) throw new Error('the backup file on Drive is damaged or empty');
		const n = k => (Array.isArray(snapshot[k]) ? snapshot[k] : []).length;
		const when = snapshot.exportedAt ? ` from ${new Date(snapshot.exportedAt).toLocaleString()}` : '';
		const summary =
		  `Restore from Google Drive${when}?\n\n` +
		  `${n('notes')} notes, ${n('folders')} folders, ${n('tasks')} tasks, ${n('maps')} MAPs, ${n('trackers')} trackers.\n\n` +
		  `This merges into what's on this device — matching items are overwritten with the ` +
		  `Drive version, nothing already here is deleted.`;
		if (!confirm(summary)) return;
		mergeDriveSnapshot(snapshot);
		driveState.remoteStamp = snapshot.exportedAt || 0; saveDriveMeta();
		toast('Restored from Google Drive ✓', 'ok');
	  } catch (e) {
		console.error('[Drive] restore failed', e);
		toast('Restore failed: ' + e.message, 'err');
	  }
	}

	/* ── Automatic backup ──
	   Every 20 s: if notes/folders/tasks/MAPs/trackers changed, wait for one quiet interval (no further change),
	   then back up — but only while Google access is still valid. Google issues 1-hour tokens, so after that a
	   single click on "Back up to Drive" renews it; automatic runs never open a popup. */
	let _driveTickSeen = null;
	function driveAutoTick() {
	  updateDriveUiIfOpen();
	  if (!driveConfigured || driveBusy || !driveState.autoBackup || !driveState.account || !driveTokenValid()) return;
	  const v = idbStorage.dataVersion;
	  if (driveState.backedUpVersion === null) { driveState.backedUpVersion = v; _driveTickSeen = v; return; }   // baseline for this session
	  if (v === driveState.backedUpVersion) return;
	  if (v !== _driveTickSeen) { _driveTickSeen = v; return; }          // still changing — wait for a quiet interval
	  backupToDrive({ auto: true });
	}
	setInterval(driveAutoTick, 20000);

	/* True when something other than tasks (which carry no timestamp) changed after the last backup. */
	function driveHasUnbackedChanges() {
	  const t = driveState.lastBackupAt || 0;
	  return notes.some(n => (n.modified || 0) > t && !noteIsVaulted(n)) ||
			 folders.some(f => (f.modified || 0) > t && !folderInVaultChain(f.id)) ||
			 maps.some(m => (m.modified || 0) > t) || trackers.some(x => (x.modified || 0) > t);
	}
