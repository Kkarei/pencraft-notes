/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/startup/initial-load.js
 * Initial data load + first render (runs at load)
 *
 * Layer     : app-core/startup
 * Old file  : index.html lines 10123–10141   (old line = new line + +10113)
 * React     : Store hydration on mount (`useEffect` / store init).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L10123–L10141) ── */
initTheme();
loadNotes();
migrateNoteFields();
loadTasks();
loadMaps();
loadTrackers();
loadFolders();
loadFolderUI();
purgeExpiredTrash();
renderList();
renderFolderTree();
updateTodoBadge();
updateMapBadge();
updateMMBadge();

/* Run startup validation asynchronously — if it triggers Recovery Mode
   the modal appears on top without blocking the initial paint */
runStartupValidation().catch(e => console.error('[SafeStorage] Startup validation failed:', e));

