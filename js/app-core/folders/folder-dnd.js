/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/folders/folder-dnd.js
 * Sidebar drag & drop (notes ↔ folders)
 *
 * Layer     : app-core/folders
 * Old file  : index.html lines 9200–9308   (old line = new line + +9188)
 * Functions : clearDragOverStates
 * DOM ids   : fsBody
 * React     : `useDragDrop()` (dnd-kit / react-dnd).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L9200–L9308) ── */
/* ── Drag & drop: notes ↔ folders, folder reorder/nest ── */
notesList.addEventListener('dragstart', e => {
  const item = e.target.closest('.note-item');
  if (!item) return;
  dragData = { kind: 'note', id: item.dataset.id };
  item.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', item.dataset.id);
});
notesList.addEventListener('dragend', e => {
  const item = e.target.closest('.note-item');
  if (item) item.classList.remove('dragging');
  dragData = null;
});

$('fsBody').addEventListener('dragstart', e => {
  const frow = e.target.closest('.folder-row');
  if (!frow) return;
  dragData = { kind: 'folder', id: frow.dataset.fid };
  frow.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', frow.dataset.fid);
});
$('fsBody').addEventListener('dragend', e => {
  const frow = e.target.closest('.folder-row');
  if (frow) frow.classList.remove('dragging');
  dragData = null;
});

function clearDragOverStates() {
  $('fsBody').querySelectorAll('.drag-over, .drag-line-before, .drag-line-after').forEach(el =>
    el.classList.remove('drag-over', 'drag-line-before', 'drag-line-after'));
}
$('fsBody').addEventListener('dragover', e => {
  if (!dragData) return;
  const frow = e.target.closest('.folder-row, .fav-row');
  const vrow = e.target.closest('.view-row[data-view]');
  if (frow) {
    if (dragData.kind === 'note') {
      e.preventDefault();
      clearDragOverStates();
      frow.classList.add('drag-over');
    } else if (dragData.kind === 'folder' && frow.classList.contains('folder-row') && dragData.id !== frow.dataset.fid) {
      e.preventDefault();
      clearDragOverStates();
      const r = frow.getBoundingClientRect();
      const ratio = (e.clientY - r.top) / r.height;
      if (ratio < 0.25) frow.classList.add('drag-line-before');
      else if (ratio > 0.75) frow.classList.add('drag-line-after');
      else frow.classList.add('drag-over');
    }
  } else if (vrow && dragData.kind === 'note' && ['unfiled','archive','trash'].includes(vrow.dataset.view)) {
    e.preventDefault();
    clearDragOverStates();
    vrow.classList.add('drag-over');
  }
});
$('fsBody').addEventListener('dragleave', e => {
  const t = e.target.closest('.folder-row, .fav-row, .view-row');
  if (t && !t.contains(e.relatedTarget)) clearDragOverStates();
});
$('fsBody').addEventListener('drop', e => {
  if (!dragData) return;
  e.preventDefault();
  clearDragOverStates();
  const frow = e.target.closest('.folder-row, .fav-row');
  const vrow = e.target.closest('.view-row[data-view]');

  if (frow) {
    const targetId = frow.dataset.fid;
    if (dragData.kind === 'note') {
      moveNotesToFolder([dragData.id], targetId);
      toast('Note moved ✓', 'ok');
      if (cur === dragData.id) refreshOpenNoteMetaBar();
      renderList(); renderFolderTree();
    } else if (dragData.kind === 'folder' && frow.classList.contains('folder-row') && dragData.id !== targetId) {
      const r = frow.getBoundingClientRect();
      const ratio = (e.clientY - r.top) / r.height;
      if (ratio < 0.25)      reorderFolder(dragData.id, targetId, 'before');
      else if (ratio > 0.75) reorderFolder(dragData.id, targetId, 'after');
      else                    moveFolder(dragData.id, targetId);
      renderFolderTree();
    }
  } else if (vrow && dragData.kind === 'note') {
    const id = dragData.id;
    if (vrow.dataset.view === 'unfiled') {
      moveNotesToFolder([id], null);
      toast('Note unfiled ✓', 'ok');
      if (cur === id) refreshOpenNoteMetaBar();
    } else if (vrow.dataset.view === 'archive') {
      setNotesArchived([id], true);
      toast('Note archived ✓', 'ok');
      if (cur === id) {
        cur = null; dirty = false;
        showWelcome();
      }
    } else if (vrow.dataset.view === 'trash') {
      softDeleteNotes([id]);
      toast('Moved to Trash ↺');
      if (cur === id) {
        cur = null; dirty = false;
        showWelcome();
      }
    }
    renderList(); renderFolderTree();
  }
  dragData = null;
});

