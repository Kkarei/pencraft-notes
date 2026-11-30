/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/home/home-selection-trash.js
 * Home selection bar adapts to Trash view
 *
 * Layer     : app-core/home
 * Old file  : index.html lines 10739–10785   (old line = new line + +10723)
 * Functions : updateHomeSelBarMode
 * State     : _origEnterHomeSelMode, bulkDelConfirmTarget, _origRenderFolderTreeForNav
 * Wraps     : enterHomeSelMode (defined in app-core/sidebar/multi-select.js), renderFolderTree
 *             (defined in app-core/sidebar/folder-tree.js)
 *             ↑ reassigns functions defined elsewhere — this is a layered hook; see docs/MODULE-MAP.md → Wrap inventory
 * DOM ids   : homeSelArchive, homeSelDelete, homeSelMove, homeSelRestore
 * React     : Part of `<HomeSelectionBar/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L10739–L10785) ── */
/* ── Home selection bar: adapt for the Trash view ──
   Move/Archive/Delete were written for the normal note views. Now that
   Trash is one tap away from the sidebar, bulk-selecting there needs
   Restore + a permanent Delete instead — Archive/Move make no sense
   for already-deleted notes. */
function updateHomeSelBarMode() {
  const inTrash    = currentView.type === 'trash';
  const moveBtn    = $('homeSelMove');
  const archiveBtn = $('homeSelArchive');
  const restoreBtn = $('homeSelRestore');
  const deleteBtn  = $('homeSelDelete');
  if (moveBtn)    moveBtn.style.display    = inTrash ? 'none' : '';
  if (archiveBtn) archiveBtn.style.display = inTrash ? 'none' : '';
  if (restoreBtn) restoreBtn.style.display = inTrash ? '' : 'none';
  if (deleteBtn)  deleteBtn.textContent    = inTrash ? 'Delete Forever' : 'Delete';
}
const _origEnterHomeSelMode = enterHomeSelMode;
enterHomeSelMode = function(initialId) {
  _origEnterHomeSelMode(initialId);
  updateHomeSelBarMode();
};
$('homeSelRestore').addEventListener('click', () => {
  if (!homeSelected.size) return;
  const ids = Array.from(homeSelected);
  restoreNotes(ids);
  toast(`${ids.length} note${ids.length === 1 ? '' : 's'} restored ✓`, 'ok');
  exitHomeSelMode();
  renderFolderTree();
});
/* Tracks which selection set the shared bulkDelModal confirm button
   should act on — it's now reachable from both the legacy sidebar
   selection (`selected`) and the Home selection bar (`homeSelected`). */
let bulkDelConfirmTarget = 'sidebar';

/* renderFolderTree() already runs after essentially every data mutation
   (create/delete/archive/favorite/restore/move/etc.) throughout the app,
   so it's the most reliable single hook for keeping the nav badges fresh
   — far more reliable than chasing down every individual mutation call
   site. Wrapping it (rather than editing its body) matches the same
   layered-patch pattern the Vault feature already uses on this exact
   function. */
const _origRenderFolderTreeForNav = renderFolderTree;
renderFolderTree = function() {
  _origRenderFolderTreeForNav();
  updateSbNavState();
};

