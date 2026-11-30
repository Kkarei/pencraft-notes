/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/notes/note-store.js
 * Load/persist/migrate notes (IndexedDB-backed)
 *
 * Layer     : app-core/notes
 * Old file  : index.html lines 4694–4723   (old line = new line + +4683)
 * Functions : loadNotes, persist, migrateNoteFields
 * React     : `notesSlice` (load / persist / migrate).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L4694–L4723) ── */
/* ═══════════════════════════════
   STORAGE
═══════════════════════════════ */
function loadNotes() {
  try { notes = JSON.parse(idbStorage.getItem(KEY) || '[]'); }
  catch { notes = []; }
}
function persist() {
  if (inRecoveryMode) return; // never write during recovery
  try {
    idbStorage.setItem(KEY, JSON.stringify(notes));
    maybeSnapshot('persist');
  }
  catch { toast('Storage full — note not saved', 'err'); }
}

/* Trailing-edge persist for low-value changes (opening a note in auto-date mode only bumps its date).
   Rewriting the whole notes array on every open cost ~50-250ms with thousands of notes. Pending
   changes are flushed immediately when the page is hidden/closed so nothing is lost. */
let _persistTimer = null;
function persistSoon(ms) {
  if (_persistTimer) return;
  _persistTimer = setTimeout(() => { _persistTimer = null; persist(); }, ms || 1500);
}
function flushPersistSoon() { if (_persistTimer) { clearTimeout(_persistTimer); _persistTimer = null; persist(); } }
window.addEventListener('pagehide', flushPersistSoon);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushPersistSoon(); });

/* Ensure every note has the newer fields (folder system, trash, archive,
   tags). Run once after load so older notes keep working unchanged. */
function migrateNoteFields() {
  let changed = false;
  notes.forEach(n => {
    if (n.folderId === undefined)  { n.folderId  = null;  changed = true; }
    if (n.archived === undefined)  { n.archived  = false; changed = true; }
    if (n.deletedAt === undefined) { n.deletedAt = null;  changed = true; }
    if (!Array.isArray(n.tags))    { n.tags      = [];    changed = true; }
    if (n.pinned === undefined)    { n.pinned    = false; changed = true; }
  });
  if (changed) persist();
}

