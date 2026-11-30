/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/sync-supabase/sync-state.js
 * Supabase client, sync state/meta, pending-note helpers
 *
 * Layer     : sync-supabase
 * Old file  : index.html lines 10786–10835   (old line = new line + +10770)
 * Functions : loadSyncMeta, saveSyncMeta, syncableNotes, noteChangeTimestamp, pendingSyncNotes,
 *             updateSyncUiIfOpen
 * State     : SUPABASE_URL, SUPABASE_ANON_KEY, syncConfigured, sbClient, SYNC_META_KEY, syncState,
 *             syncDirtyIds
 * DOM ids   : backupPanel
 * React     : `SyncProvider` state (`useSync()`).
 * EDITED    : Lines 1-2: SUPABASE_URL / SUPABASE_ANON_KEY moved verbatim to js/config.js
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L10786–L10835) ── */
	/* SUPABASE_URL and SUPABASE_ANON_KEY now live in js/config.js */
	/* (moved verbatim — line kept so old line numbers still map) */
	
	const syncConfigured = SUPABASE_URL !== 'YOUR_SUPABASE_URL' && SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';
	const sbClient = (syncConfigured && typeof supabase !== 'undefined')
	  ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
	  : null;

	const SYNC_META_KEY = 'pencraft_sync_meta_v1';

	const syncState = {
	  status:  syncConfigured ? 'not_connected' : 'unconfigured',
	  // unconfigured | not_connected | connecting | connected | syncing | offline | sync_failed
	  account:    null,   // { email }
	  lastSyncAt: null,   // epoch ms
	  error:      null,
	};

	// Notes flagged by a mutation that doesn't otherwise bump n.modified
	// (currently just favorite/unfavorite — see the wrap below). Cleared
	// once that note is successfully pushed.
	const syncDirtyIds = new Set();

	function loadSyncMeta() {
	  try {
		const raw = JSON.parse(idbStorage.getItem(SYNC_META_KEY) || 'null');
		if (raw && raw.lastSyncAt) syncState.lastSyncAt = raw.lastSyncAt;
	  } catch {}
	}
	function saveSyncMeta() {
	  try { idbStorage.setItem(SYNC_META_KEY, JSON.stringify({ lastSyncAt: syncState.lastSyncAt })); } catch {}
	}

	/* Notes eligible for sync — never the Vault. */
	function syncableNotes() { return notes.filter(n => !noteIsVaulted(n)); }

	/* A note "needs pushing" if it's never been synced, or has changed
	   (n.modified — set on every edit/move/archive) or been trashed/
	   restored (n.deletedAt, which doesn't bump n.modified) more
	   recently than we last synced it, or was flagged dirty explicitly. */
	function noteChangeTimestamp(n) { return Math.max(n.modified || 0, n.deletedAt || 0); }
	function pendingSyncNotes() {
	  return syncableNotes().filter(n =>
		!n.lastSyncedAt || noteChangeTimestamp(n) > n.lastSyncedAt || syncDirtyIds.has(n.id));
	}

	function updateSyncUiIfOpen() {
	  if ($('backupPanel') && $('backupPanel').classList.contains('panel-open')) renderCloudSyncCard();
	}
	
