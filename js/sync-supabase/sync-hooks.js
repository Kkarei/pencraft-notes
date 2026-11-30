/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/sync-supabase/sync-hooks.js
 * Wraps persist / favorite / delete / backup panel for sync
 *
 * Layer     : sync-supabase
 * Old file  : index.html lines 11066–11095   (old line = new line + +11049)
 * State     : _origPersistForSync, _origToggleFavoriteForSync, _origPermanentlyDeleteForSync,
 *             _origOpenBackupPanelForSync
 * Wraps     : persist (defined in app-core/notes/note-store.js), toggleFavoriteNoteUI (defined in
 *             app-core/notes/note-ops.js), permanentlyDeleteNotes (defined in app-
 *             core/folders/folder-system.js), openBackupPanel (defined in app-core/shell/tool-
 *             panels.js)
 *             ↑ reassigns functions defined elsewhere — this is a layered hook; see docs/MODULE-MAP.md → Wrap inventory
 * React     : Become store subscriptions / middleware, not wrappers.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L11066–L11095) ── */
	/* ── Hooks into existing app behaviour — additive wraps only,
	   nothing above changes how the app already works. ── */
	const _origPersistForSync = persist;
	persist = function() {
	  _origPersistForSync();
	  queueBackgroundSync();
	};

	const _origToggleFavoriteForSync = toggleFavoriteNoteUI;
	toggleFavoriteNoteUI = function(id) {
	  _origToggleFavoriteForSync(id);
	  syncDirtyIds.add(id);
	};

	const _origPermanentlyDeleteForSync = permanentlyDeleteNotes;
	permanentlyDeleteNotes = function(ids) {
	  const removedIds = ids.slice();
	  _origPermanentlyDeleteForSync(ids);
	  if (sbClient && syncState.account) {
		sbClient.from('notes').delete().in('id', removedIds)
		  .then(({ error }) => { if (error) console.warn('[Sync] remote delete failed', error); });
	  }
	};

	const _origOpenBackupPanelForSync = openBackupPanel;
	openBackupPanel = function() {
	  _origOpenBackupPanelForSync();
	  renderCloudSyncCard();
	};

