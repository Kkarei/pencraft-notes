/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/sync-supabase/sync-delete-and-vault-hooks.js
 * Delete propagation + vault interactions for sync
 *
 * Layer     : sync-supabase
 * Old file  : index.html lines 11364–11443   (old line = new line + +11341)
 * State     : _origDeleteFolderRecordForSync, _origDeleteFolderCascadeForSync,
 *             _origDeleteTaskForSync, _origDeleteMapByIdForSync, _origDeleteTrackerForSync,
 *             _origMoveFolderToVaultForSync, _origRestoreFolderFromVaultForSync,
 *             _origMoveNoteToVaultForSync, _origRestoreNoteFromVaultForSync
 * Wraps     : deleteFolderRecord (defined in app-core/folders/folder-system.js),
 *             deleteFolderCascade (defined in app-core/folders/folder-system.js), deleteTask
 *             (defined in app-core/todo-maps/tasks-maps-data.js), deleteMapById (defined in app-
 *             core/todo-maps/tasks-maps-data.js), deleteTracker (defined in app-core/money-
 *             manager/money-manager.js), moveFolderToVault (defined in app-core/vault/vault-
 *             actions.js), restoreFolderFromVault (defined in app-core/vault/vault-actions.js),
 *             moveNoteToVault (defined in app-core/vault/vault-actions.js), restoreNoteFromVault
 *             (defined in app-core/vault/vault-actions.js)
 *             ↑ reassigns functions defined elsewhere — this is a layered hook; see docs/MODULE-MAP.md → Wrap inventory
 * React     : Store middleware for delete propagation.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L11364–L11443) ── */
	/* ── Delete propagation — mirrors the notes pattern for each type ── */
	const _origDeleteFolderRecordForSync = deleteFolderRecord;
	deleteFolderRecord = function(id) {
	  _origDeleteFolderRecordForSync(id);
	  folderDirty.markDeleted(id);
	  if (sbClient && syncState.account) {
		sbClient.from('folders').delete().eq('id', id)
		  .then(({ error }) => { if (error) console.warn('[Sync] remote folder delete failed', error); });
	  }
	};
	const _origDeleteFolderCascadeForSync = deleteFolderCascade;
	deleteFolderCascade = function(id) {
	  const idsToDelete = [id, ...folderDescendantIds(id)]; // capture before the original removes them
	  const result = _origDeleteFolderCascadeForSync(id);
	  idsToDelete.forEach(fid => folderDirty.markDeleted(fid));
	  if (sbClient && syncState.account) {
		sbClient.from('folders').delete().in('id', idsToDelete)
		  .then(({ error }) => { if (error) console.warn('[Sync] remote folder cascade delete failed', error); });
	  }
	  return result;
	};
	const _origDeleteTaskForSync = deleteTask;
	deleteTask = function(id) {
	  _origDeleteTaskForSync(id);
	  taskDirty.markDeleted(id);
	  if (sbClient && syncState.account) {
		sbClient.from('tasks').delete().eq('id', id)
		  .then(({ error }) => { if (error) console.warn('[Sync] remote task delete failed', error); });
	  }
	};
	const _origDeleteMapByIdForSync = deleteMapById;
	deleteMapById = function(id) {
	  _origDeleteMapByIdForSync(id);
	  mapDirty.markDeleted(id);
	  if (sbClient && syncState.account) {
		sbClient.from('achievement_plans').delete().eq('id', id)
		  .then(({ error }) => { if (error) console.warn('[Sync] remote MAP delete failed', error); });
	  }
	};
	const _origDeleteTrackerForSync = deleteTracker;
	deleteTracker = function(id) {
	  _origDeleteTrackerForSync(id);
	  trackerDirty.markDeleted(id);
	  if (sbClient && syncState.account) {
		sbClient.from('expense_trackers').delete().eq('id', id)
		  .then(({ error }) => { if (error) console.warn('[Sync] remote tracker delete failed', error); });
	  }
	};

	/* ── Vault fixes — folders (new) and notes (retroactive fix) ── */
	const _origMoveFolderToVaultForSync = moveFolderToVault;
	moveFolderToVault = function(id) {
	  const subtree = [id, ...folderDescendantIds(id)];            // the whole vaulted subtree leaves the cloud
	  const noteIds = notes.filter(n => subtree.includes(n.folderId)).map(n => n.id);
	  _origMoveFolderToVaultForSync(id);
	  subtree.forEach(fid => folderDirty.markDeleted(fid));
	  if (sbClient && syncState.account) {
		sbClient.from('folders').delete().in('id', subtree)
		  .then(({ error }) => { if (error) console.warn('[Sync] remote folder delete (vault) failed', error); });
		if (noteIds.length) sbClient.from('notes').delete().in('id', noteIds)
		  .then(({ error }) => { if (error) console.warn('[Sync] remote note delete (vault folder) failed', error); });
	  }
	};
	const _origRestoreFolderFromVaultForSync = restoreFolderFromVault;
	restoreFolderFromVault = function(id) {
	  _origRestoreFolderFromVaultForSync(id);
	  folderDirty.markDeleted(id); // forces this folder to be seen as pending again on next sync
	};
	const _origMoveNoteToVaultForSync = moveNoteToVault;
	moveNoteToVault = function(id) {
	  _origMoveNoteToVaultForSync(id);
	  if (sbClient && syncState.account) {
		sbClient.from('notes').delete().eq('id', id)
		  .then(({ error }) => { if (error) console.warn('[Sync] remote note delete (vault) failed', error); });
	  }
	};
	const _origRestoreNoteFromVaultForSync = restoreNoteFromVault;
	restoreNoteFromVault = function(id) {
	  _origRestoreNoteFromVaultForSync(id);
	  const n = getNote(id);
	  if (n) n.lastSyncedAt = 0; // forces this note to be seen as pending again on next sync
	};
	
	
