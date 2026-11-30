/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/folders/folder-system.js
 * Folder data, persistence, tree helpers, CRUD, views, trash/archive ops
 *
 * Layer     : app-core/folders
 * Old file  : index.html lines 5392–5716   (old line = new line + +5372)
 * Functions : folderIconSvg, folderColorVal, loadFolders, persistFolders, loadFolderUI,
 *             persistFolderUI, getFolder, folderChildren, sortFolders, folderDescendantIds,
 *             isFolderOrDescendant, folderPath, folderPathStr, folderNoteCount,
 *             validateFolderName, createFolder, renameFolder, setFolderColor, setFolderIcon,
 *             toggleFolderPin, moveFolder, reorderFolder, folderHasContents, deleteFolderRecord,
 *             moveFolderContentsTo, deleteFolderCascade, toggleFolderExpand, expandAllFolders,
 *             collapseAllFolders, setView, moveNotesToFolder, softDeleteNotes, restoreNotes,
 *             permanentlyDeleteNotes, setNotesArchived, duplicateNote, purgeExpiredTrash,
 *             daysLeftInTrash
 * State     : FOLDER_COLORS, FOLDER_ICON_PATHS
 * React     : `foldersSlice` (data, CRUD, tree selectors); view routing → `viewSlice`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L5392–L5716) ── */
/* ═══════════════════════════════════════════════════════
   FOLDER SYSTEM — data, persistence & operations
═══════════════════════════════════════════════════════ */

/* Curated palette / icon set (kept small & purposeful) */
const FOLDER_COLORS = {
  blue:   '#5b8dd6',
  green:  'var(--green)',
  purple: '#9b7bd6',
  orange: '#d68a4a',
  red:    'var(--red)',
  gold:   'var(--gold)',
};
const FOLDER_ICON_PATHS = {
  folder:    '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>',
  book:      '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15z"/>',
  journal:   '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15z"/><line x1="9" y1="7" x2="15" y2="7"/><line x1="9" y1="11" x2="15" y2="11"/>',
  bible:     '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15z"/><line x1="12" y1="7" x2="12" y2="13"/><line x1="9" y1="10" x2="15" y2="10"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  star:      '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  heart:     '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
};
function folderIconSvg(icon, w) {
  const path = FOLDER_ICON_PATHS[icon] || FOLDER_ICON_PATHS.folder;
  const s = w || 13;
  return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
}
function folderColorVal(color) { return FOLDER_COLORS[color] || 'var(--txt3)'; }

/* ── Persistence ── */
function loadFolders() {
  try { folders = JSON.parse(idbStorage.getItem(FOLDERS_KEY) || '[]'); }
  catch { folders = []; }
  repairFolderTree();
}
/* Corrupt / synced / restored data can contain parent cycles or parents that no longer exist.
   Both make folders unreachable (or hang the UI), so detach the offending folder to the root. */
function repairFolderTree() {
  const byId = new Map(folders.map(f => [f.id, f]));
  let fixed = 0;
  for (const f of folders) {
    if (f.parentId && !byId.has(f.parentId)) { f.parentId = null; fixed++; continue; }
    const seen = new Set([f.id]);
    let p = f.parentId ? byId.get(f.parentId) : null;
    while (p) {
      if (p.id === f.id) { f.parentId = null; fixed++; break; }     // f is part of a cycle: break it here
      if (seen.has(p.id)) break;                                      // f only leads into a cycle; that cycle is fixed on its own turn
      seen.add(p.id);
      p = p.parentId ? byId.get(p.parentId) : null;
    }
  }
  if (fixed) { console.warn('[Folders] repaired', fixed, 'broken parent link(s)'); try { idbStorage.setItem(FOLDERS_KEY, JSON.stringify(folders)); } catch {} }
  return fixed;
}
function persistFolders() {
  try { idbStorage.setItem(FOLDERS_KEY, JSON.stringify(folders)); }
  catch { toast('Storage full — folder change not saved', 'err'); }
}
function loadFolderUI() {
  try {
    const raw = JSON.parse(idbStorage.getItem(FOLDER_UI_KEY) || 'null') || {};
    expandedFolders = new Set(raw.expanded || []);
    folderUiState.sectionCollapsed = !!raw.sectionCollapsed;
    if (raw.view && raw.view.type) currentView = raw.view;
  } catch {}
}
function persistFolderUI() {
  try {
    idbStorage.setItem(FOLDER_UI_KEY, JSON.stringify({
      expanded: Array.from(expandedFolders),
      sectionCollapsed: folderUiState.sectionCollapsed,
      view: currentView,
    }));
  } catch {}
}

/* ── Tree helpers ── */
function getFolder(id) { return folders.find(f => f.id === id); }
function folderChildren(parentId) {
  const list = folders.filter(f => (f.parentId || null) === (parentId || null));
  return sortFolders(list);
}
/* Sort folders according to the active sortMode so the sidebar tree
   and home grid stay in sync with the notes list. */
function sortFolders(list) {
  const nameOf = f => (f.name || '').toLowerCase();
  const sizeOf = f => folderNoteCount(f.id);
  const cmps = {
    'modified-desc': (a,b) => (b.modified||0) - (a.modified||0),
    'modified-asc':  (a,b) => (a.modified||0) - (b.modified||0),
    'created-desc':  (a,b) => (b.created||0)  - (a.created||0),
    'created-asc':   (a,b) => (a.created||0)  - (b.created||0),
    'title-asc':     (a,b) => nameOf(a).localeCompare(nameOf(b)),
    'title-desc':    (a,b) => nameOf(b).localeCompare(nameOf(a)),
    'size-desc':     (a,b) => sizeOf(b) - sizeOf(a),
    'size-asc':      (a,b) => sizeOf(a) - sizeOf(b),
  };
  /* Manual order (drag-reorder) wins only for the default sort mode */
  if (!cmps[sortMode] || sortMode === 'modified-desc') {
    return list.slice().sort((a,b) =>
      (a.order||0) - (b.order||0) || nameOf(a).localeCompare(nameOf(b))
    );
  }
  return list.slice().sort(cmps[sortMode]);
}
function folderDescendantIds(id) {
  const out = new Set();
  /* `seen` makes this safe on corrupt / synced data that contains a parent cycle (previously: stack overflow) */
  const walk = pid => folderChildren(pid).forEach(c => { if (out.has(c.id) || c.id === id) return; out.add(c.id); walk(c.id); });
  walk(id);
  return out;
}
function isFolderOrDescendant(rootId, candidateId) {
  return rootId === candidateId || folderDescendantIds(rootId).has(candidateId);
}
function folderPath(folderId) {
  const path = [];
  let f = getFolder(folderId);
  const seen = new Set();   /* a parent cycle in corrupt/synced data used to loop forever and freeze the tab */
  while (f && !seen.has(f.id)) { seen.add(f.id); path.unshift(f); f = f.parentId ? getFolder(f.parentId) : null; }
  return path;
}
function folderPathStr(folderId) {
  return folderPath(folderId).map(f => f.name).join(' › ');
}
/* Direct (non-recursive) count of live notes — used for sidebar badges */
function folderNoteCount(folderId) {
  return notes.filter(n => (n.folderId||null) === folderId && !n.deletedAt && !n.archived).length;
}

/* ── Validation ── */
function validateFolderName(name) {
  const trimmed = (name || '').trim();
  if (!trimmed) return { ok: false, msg: 'Folder name cannot be empty.' };
  if (trimmed.length > 60) return { ok: false, msg: 'Folder name is too long (max 60 characters).' };
  return { ok: true, value: trimmed };
}

/* ── Folder CRUD ── */
function createFolder(name, parentId, opts) {
  const v = validateFolderName(name);
  if (!v.ok) { toast(v.msg, 'err'); return null; }
  parentId = parentId || null;
  const siblings = folderChildren(parentId);
  const dupe = siblings.some(f => f.name.toLowerCase() === v.value.toLowerCase());
  const now = Date.now();
  const folder = {
    id: uid(), name: v.value, parentId,
    color: (opts && opts.color) || null,
    icon:  (opts && opts.icon)  || 'folder',
    pinned: false,
    order: siblings.length ? Math.max(...siblings.map(f=>f.order||0)) + 1 : 0,
    created: now, modified: now,
  };
  folders.push(folder);
  persistFolders();
  if (parentId) expandedFolders.add(parentId);
  persistFolderUI();
  if (dupe) toast(`A folder named "${v.value}" already exists here`, 'info');
  return folder;
}
function renameFolder(id, name) {
  const f = getFolder(id); if (!f) return false;
  const v = validateFolderName(name);
  if (!v.ok) { toast(v.msg, 'err'); return false; }
  const dupe = folderChildren(f.parentId).some(s => s.id !== id && s.name.toLowerCase() === v.value.toLowerCase());
  f.name = v.value;
  f.modified = Date.now();
  persistFolders();
  if (dupe) toast(`A folder named "${v.value}" already exists here`, 'info');
  return true;
}
function setFolderColor(id, color) {
  const f = getFolder(id); if (!f) return;
  f.color = color || null;
  f.modified = Date.now();
  persistFolders();
}
function setFolderIcon(id, icon) {
  const f = getFolder(id); if (!f) return;
  f.icon = icon || 'folder';
  f.modified = Date.now();
  persistFolders();
}
function toggleFolderPin(id) {
  const f = getFolder(id); if (!f) return;
  f.pinned = !f.pinned;
  f.modified = Date.now();
  persistFolders();
}

/* Move a folder under newParentId — guards against circular nesting */
function moveFolder(id, newParentId) {
  const f = getFolder(id); if (!f) return false;
  newParentId = newParentId || null;
  if (newParentId === id) { toast("Can't move a folder into itself", 'err'); return false; }
  if (newParentId && isFolderOrDescendant(id, newParentId)) {
    toast("Can't move a folder into its own subfolder", 'err'); return false;
  }
  if ((f.parentId || null) === newParentId) return true; // already there
  const siblings = folderChildren(newParentId);
  f.parentId = newParentId;
  f.order = siblings.length ? Math.max(...siblings.map(s=>s.order||0)) + 1 : 0;
  f.modified = Date.now();
  persistFolders();
  if (newParentId) expandedFolders.add(newParentId);
  persistFolderUI();
  return true;
}

/* Reorder a folder relative to a sibling target ('before' | 'after' | 'inside') */
function reorderFolder(id, targetId, position) {
  const f = getFolder(id), t = getFolder(targetId);
  if (!f || !t || f.id === t.id) return;
  if (position === 'inside') { moveFolder(id, t.id); return; }
  if (isFolderOrDescendant(f.id, t.parentId)) return; // safety: don't create a cycle
  f.parentId = t.parentId || null;
  const siblings = folderChildren(f.parentId).filter(s => s.id !== f.id);
  const idx = siblings.findIndex(s => s.id === t.id);
  const insertAt = position === 'after' ? idx + 1 : idx;
  siblings.splice(insertAt, 0, f);
  siblings.forEach((s, i) => { s.order = i; s.modified = Date.now(); });
  persistFolders();
}

/* A folder "has contents" if it holds notes (live) or subfolders */
function folderHasContents(id) {
  return folders.some(f => f.parentId === id) ||
         notes.some(n => (n.folderId||null) === id && !n.deletedAt);
}

/* Remove an (empty) folder record only */
function deleteFolderRecord(id) {
  folders = folders.filter(f => f.id !== id);
  expandedFolders.delete(id);
  persistFolders();
  persistFolderUI();
}

/* Move all direct contents (notes + subfolders) of `id` into `targetId`, then remove `id` */
function moveFolderContentsTo(id, targetId) {
  let tid = targetId || null;
  /* Moving a folder's contents "into" one of its own descendants made the descendant its own parent
     (infinite loop). Fall back to the folder's parent instead. */
  if (tid && (tid === id || folderDescendantIds(id).has(tid))) { const self = getFolder(id); tid = (self && self.parentId) || null; }
  notes.forEach(n => { if ((n.folderId||null) === id) { n.folderId = tid; n.modified = Date.now(); } });
  folders.forEach(f => { if (f.parentId === id) { f.parentId = tid; f.modified = Date.now(); } });
  persist();
  deleteFolderRecord(id);
}

/* Recursively delete folder + subfolders; any notes inside move to Trash (recoverable) */
function deleteFolderCascade(id) {
  const ids = new Set([id, ...folderDescendantIds(id)]);
  let trashed = 0;
  notes.forEach(n => {
    if (ids.has(n.folderId||null) && !n.deletedAt) { n.deletedAt = Date.now(); n.archived = false; trashed++; }
  });
  folders = folders.filter(f => !ids.has(f.id));
  ids.forEach(fid => expandedFolders.delete(fid));
  persist();
  persistFolders();
  persistFolderUI();
  return trashed;
}

/* ── Expand / collapse ── */
function toggleFolderExpand(id) {
  if (expandedFolders.has(id)) expandedFolders.delete(id); else expandedFolders.add(id);
  persistFolderUI();
  renderFolderTree();
}
function expandAllFolders(rootId) {
  const ids = rootId ? [rootId, ...folderDescendantIds(rootId)] : folders.map(f=>f.id);
  ids.forEach(id => expandedFolders.add(id));
  persistFolderUI(); renderFolderTree();
}
function collapseAllFolders(rootId) {
  const ids = rootId ? [rootId, ...folderDescendantIds(rootId)] : folders.map(f=>f.id);
  ids.forEach(id => expandedFolders.delete(id));
  persistFolderUI(); renderFolderTree();
}

/* ── View management ── */
function setView(view) {
  if (homeSelMode) exitHomeSelMode();
  currentView = view;
  persistFolderUI();
  if (searchInp) searchInp.value = '';
  closeHomeSearch();
  if (selMode) exitSelMode(); else renderList();
  renderFolderTree();
  updateSbNavState();
}

/* ── Note ↔ folder, trash & archive operations ── */
function moveNotesToFolder(ids, folderId) {
  const fid = folderId || null;
  let n = 0;
  notes.forEach(note => { if (ids.includes(note.id)) { note.folderId = fid; note.modified = Date.now(); n++; } });
  persist();
  return n;
}
function softDeleteNotes(ids) {
  const set = new Set(ids);
  notes.forEach(n => { if (set.has(n.id)) { n.deletedAt = Date.now(); n.archived = false; } });
  persist();
}
function restoreNotes(ids) {
  const set = new Set(ids);
  notes.forEach(n => { if (set.has(n.id)) n.deletedAt = null; });
  persist();
}
function permanentlyDeleteNotes(ids) {
  const set = new Set(ids);
  tasks.forEach(t => { if (set.has(t.sourceNoteId)) { t.sourceNoteId = null; t.sourceNoteTitle = ''; } });
  persistTasks();
  notes = notes.filter(n => !set.has(n.id));
  persist();
}
function setNotesArchived(ids, archived) {
  const set = new Set(ids);
  notes.forEach(n => { if (set.has(n.id)) { n.archived = !!archived; n.modified = Date.now(); } });
  persist();
}
function duplicateNote(id) {
  const n = getNote(id); if (!n) return null;
  const copy = Object.assign({}, n, {
    id: uid(),
    title: noteTitle(n) + ' (copy)',
    created: Date.now(), modified: Date.now(),
    deletedAt: null, archived: false,
    tags: Array.isArray(n.tags) ? n.tags.slice() : [],     /* don't share the array with the original */
  });
  delete copy.lastSyncedAt;                                  /* sync bookkeeping belongs to the original */
  notes.unshift(copy);
  persist();
  return copy;
}

/* Auto-purge notes that have sat in Trash longer than TRASH_DAYS */
function purgeExpiredTrash() {
  const now = Date.now();
  const expired = notes.filter(n => n.deletedAt && (now - n.deletedAt) > TRASH_MS).map(n => n.id);
  if (expired.length) permanentlyDeleteNotes(expired);
}
function daysLeftInTrash(n) {
  if (!n.deletedAt) return null;
  const left = TRASH_MS - (Date.now() - n.deletedAt);
  return Math.max(0, Math.ceil(left / 86400000));
}

