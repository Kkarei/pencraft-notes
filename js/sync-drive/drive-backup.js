/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/sync-drive/drive-backup.js
 * Drive snapshot backup / restore / merge
 *
 * Layer     : sync-drive
 * Old file  : index.html lines 11563–11663   (old line = new line + +11552)
 * Functions : findDriveBackupFileId, backupToDrive, mergeDriveSnapshot, restoreFromDrive
 * React     : `lib/drive` (snapshot / backup / restore / merge).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L11563–L11663) ── */
	async function findDriveBackupFileId(token) {
	  const res = await fetch(
		'https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name)&q=' +
		  encodeURIComponent(`name='${DRIVE_FILE_NAME}'`),
		{ headers: { Authorization: `Bearer ${token}` } }
	  );
	  const data = await res.json();
	  if (!res.ok) throw new Error((data.error && data.error.message) || 'Drive list failed');
	  return (data.files && data.files[0]) ? data.files[0].id : null;
	}

	async function backupToDrive() {
	  if (!driveConfigured) return;
	  driveState.status = 'syncing'; updateDriveUiIfOpen();
	  try {
		const token    = await getDriveAccessToken();
		const fileId   = await findDriveBackupFileId(token);
		const snapshot = buildDriveSnapshot();
		const boundary = 'pencraft' + Date.now();
		const metadata = fileId ? { name: DRIVE_FILE_NAME } : { name: DRIVE_FILE_NAME, parents: ['appDataFolder'] };
		const body =
		  `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
		  `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(snapshot)}\r\n--${boundary}--`;
		const url = fileId
		  ? `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart`
		  : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;
		const res = await fetch(url, {
		  method: fileId ? 'PATCH' : 'POST',
		  headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
		  body,
		});
		if (!res.ok) {
		  const d = await res.json().catch(() => ({}));
		  throw new Error((d.error && d.error.message) || 'Drive upload failed');
		}
		driveState.lastBackupAt = Date.now();
		driveState.status = 'connected';
		driveState.error  = null;
		saveDriveMeta();
		toast('Backed up to Google Drive ✓', 'ok');
	  } catch (e) {
		console.error('[Drive] backup failed', e);
		driveState.status = 'sync_failed';
		driveState.error  = e.message;
	  }
	  updateDriveUiIfOpen();
	}

	function mergeDriveSnapshot(snapshot) {
	  (snapshot.notes || []).forEach(remote => {
		remote.content = sanitizeHtml(remote.content || '');
		const local = getNote(remote.id);
		if (!local) notes.unshift(remote); else Object.assign(local, remote);
	  });
	  (snapshot.folders || []).forEach(remote => {
		const local = getFolder(remote.id);
		if (!local) folders.push(remote); else Object.assign(local, remote);
	  });
	  (snapshot.tasks || []).forEach(remote => {
		const local = getTask(remote.id);
		if (!local) tasks.push(remote); else Object.assign(local, remote);
	  });
	  (snapshot.maps || []).forEach(remote => {
		const local = getMapById(remote.id);
		if (!local) maps.push(remote); else Object.assign(local, remote);
	  });
	  (snapshot.trackers || []).forEach(remote => {
		const local = getTracker(remote.id);
		if (!local) trackers.push(remote); else Object.assign(local, remote);
	  });
	  repairFolderTree();   /* a backup may carry parent cycles / dangling parents */
	  persist(); persistFolders(); persistTasks(); persistMaps(); persistTrackers();
	  renderList(); renderFolderTree(); renderTaskList(); updateTodoBadge();
	  renderMapList(); updateMapBadge(); renderMMDashboard(); updateMMBadge();
	}

	async function restoreFromDrive() {
	  if (!driveConfigured) return;
	  try {
		const token  = await getDriveAccessToken();
		const fileId = await findDriveBackupFileId(token);
		if (!fileId) { toast('No backup found on Google Drive yet', 'err'); return; }
		const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
		  headers: { Authorization: `Bearer ${token}` },
		});
		if (!res.ok) throw new Error('Drive download failed');
		const snapshot = await res.json();
		const summary =
		  `Restore from Google Drive?\n\n` +
		  `${(snapshot.notes||[]).length} notes, ${(snapshot.folders||[]).length} folders, ` +
		  `${(snapshot.tasks||[]).length} tasks, ${(snapshot.maps||[]).length} MAPs, ` +
		  `${(snapshot.trackers||[]).length} trackers.\n\n` +
		  `This merges into what's on this device — matching items are overwritten with the ` +
		  `Drive version, nothing already here is deleted.`;
		if (!confirm(summary)) return;
		mergeDriveSnapshot(snapshot);
		toast('Restored from Google Drive ✓', 'ok');
	  } catch (e) {
		console.error('[Drive] restore failed', e);
		toast('Restore failed: ' + e.message, 'err');
	  }
	}

