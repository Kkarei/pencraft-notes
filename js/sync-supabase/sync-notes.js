/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/sync-supabase/sync-notes.js
 * Push/pull notes, Sync Now, background sync
 *
 * Layer     : sync-supabase
 * Old file  : index.html lines 10941–11065   (old line = new line + +10929)
 * Functions : pushNote, pullRemoteNotes, syncNow, queueBackgroundSync
 * State     : syncInFlight
 * React     : `lib/sync/notes` (push / pull / syncNow) driven by `useSync()`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L10941–L11065) ── */
	/* ── Push one note (upsert) ── */
	async function pushNote(n) {
	  const { data: userData } = await sbClient.auth.getUser();
	  if (!userData || !userData.user) return false;
	  const row = {
		id: n.id, user_id: userData.user.id,
		title: n.title || '', content: n.content || '',
		folder_id: n.folderId || null,
		archived: !!n.archived, pinned: !!n.pinned, tags: n.tags || [],
		date_time: n.dateTime || null, date_mode: n.dateMode || 'auto',
		created_at: n.created || Date.now(), updated_at: n.modified || Date.now(),
		deleted_at: n.deletedAt || null,
		sync_status: 'synced', last_synced_at: new Date().toISOString(),
	  };
	  const { error } = await sbClient.from('notes').upsert(row);
	  if (error) { console.error('[Sync] push failed for note', n.id, error); return false; }
	  n.lastSyncedAt = Date.now();
	  syncDirtyIds.delete(n.id);
	  return true;
	}

	/* ── Pull remote notes changed since the last sync and merge.
	   Remote only wins when its updated_at is strictly newer than the
	   local copy's modified — never silently deletes local data. ── */
	async function pullRemoteNotes() {
	  const { data: userData } = await sbClient.auth.getUser();
	  if (!userData || !userData.user) return;
	  let query = sbClient.from('notes').select('*').eq('user_id', userData.user.id);
	  if (syncState.lastSyncAt) query = query.gt('updated_at', syncState.lastSyncAt);
	  const { data, error } = await query;
	  if (error) { console.error('[Sync] pull failed', error); return; }
	  let changed = false;
	  (data || []).forEach(row => {
		const local = getNote(row.id);
		if (!local) {
		  notes.unshift({
			id: row.id, title: row.title || '', content: sanitizeHtml(row.content || ''),
			folderId: row.folder_id || null, archived: !!row.archived, pinned: !!row.pinned,
			tags: row.tags || [], dateTime: row.date_time || row.updated_at, dateMode: row.date_mode || 'auto',
			created: row.created_at, modified: row.updated_at, deletedAt: row.deleted_at || null,
			lastSyncedAt: Date.now(),
		  });
		  changed = true;
		} else if ((row.updated_at || 0) > (local.modified || 0)) {
		  Object.assign(local, {
			title: row.title, content: sanitizeHtml(row.content || ''), folderId: row.folder_id || null,
			archived: !!row.archived, pinned: !!row.pinned, tags: row.tags || [],
			modified: row.updated_at, deletedAt: row.deleted_at || null,
			lastSyncedAt: Date.now(),
		  });
		  changed = true;
		}
	  });
	  if (changed) { persist(); renderList(); renderFolderTree(); }
	}

	/* ── Full sync pass: push what's pending, then pull what's new ── */
	let syncInFlight = false;
	async function syncNow(isFirstSync) {
	  if (!sbClient || !syncState.account || syncInFlight) return;
	  syncInFlight = true;
	  syncState.status = 'syncing';
	  updateSyncUiIfOpen();
	  try {
		const pNotes = pendingSyncNotes();
		for (const n of pNotes) await pushNote(n);
		if (pNotes.length) persist();
		await pullRemoteNotes();

		const pFolders = pendingSyncFolders();
		for (const f of pFolders) await pushFolder(f);
		if (pFolders.length) persistFolders();
		await pullRemoteFolders();

		const pTasks = pendingSyncTasks();
		for (const t of pTasks) await pushTask(t);
		if (pTasks.length) persistTasks();
		await pullRemoteTasks();

		const pMaps = pendingSyncMaps();
		for (const m of pMaps) await pushMap(m);
		if (pMaps.length) persistMaps();
		await pullRemoteMaps();

		const pTrackers = pendingSyncTrackers();
		for (const t of pTrackers) await pushTracker(t);
		if (pTrackers.length) persistTrackers();
		await pullRemoteTrackers();

		syncState.lastSyncAt = Date.now();
		syncState.status = navigator.onLine ? 'connected' : 'offline';
		syncState.error  = null;
		saveSyncMeta();
		if (isFirstSync) toast('Cloud Backup Enabled ✓', 'ok');
	  } catch (e) {
		console.error('[Sync] syncNow failed', e);
		syncState.status = 'sync_failed';
		syncState.error  = e && e.message ? e.message : String(e);
	  }
	  syncInFlight = false;
	  updateSyncUiIfOpen();
	}

	/* Fire-and-forget background push, called from persist() below.
	   Never awaited by its caller — local saves never wait on this. */
	function queueBackgroundSync() {
	  if (!sbClient || !syncState.account || syncState.status === 'offline' || syncInFlight) return;
	  const pNotes = pendingSyncNotes(), pFolders = pendingSyncFolders(), pTasks = pendingSyncTasks(),
			pMaps = pendingSyncMaps(), pTrackers = pendingSyncTrackers();
	  if (!pNotes.length && !pFolders.length && !pTasks.length && !pMaps.length && !pTrackers.length) return;
	  Promise.resolve().then(async () => {
		for (const n of pNotes)    await pushNote(n);
		for (const f of pFolders)  await pushFolder(f);
		for (const t of pTasks)    await pushTask(t);
		for (const m of pMaps)     await pushMap(m);
		for (const t of pTrackers) await pushTracker(t);
		if (pNotes.length)    persist();
		if (pFolders.length)  persistFolders();
		if (pTasks.length)    persistTasks();
		if (pMaps.length)     persistMaps();
		if (pTrackers.length) persistTrackers();
		updateSyncUiIfOpen();
	  }).catch(e => console.warn('[Sync] background push failed', e));
	}

