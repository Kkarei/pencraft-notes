/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/todo-maps/export-to-note.js
 * Export tasks / MAPs into a new note
 *
 * Layer     : app-core/todo-maps
 * Old file  : index.html lines 7953–8046   (old line = new line + +7940)
 * Functions : createNoteFromExport, linesToParas, taskExportMeta, buildTasksNoteContent,
 *             fmtMapDeadline, buildMapNoteContent, exportTasksToNote, exportMapToNote
 * State     : PRIO_LBL_EXPORT
 * React     : `lib/exportToNote`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L7953–L8046) ── */
/* ═══ EXPORT TO NEW NOTE (Tasks & MAPs) ═══ */
function createNoteFromExport(title, contentHtml) {
  if (dirty) commitSave();
  const note = {
    id: uid(), title: (title || '').trim(), content: contentHtml || '',
    created: Date.now(), modified: Date.now(),
    dateTime: Date.now(), dateMode: 'auto',
    folderId: currentView.type === 'folder' ? currentView.id : null,
    archived: false, deletedAt: null, tags: [], pinned: false,
  };
  notes.unshift(note);
  persist();
  renderList();
  renderFolderTree();
  closeTodoPanel();
  closeMapPanel();
  openNote(note.id);
  toast('Exported to new note ✓', 'ok');
}
const PRIO_LBL_EXPORT = { critical:'Critical', important:'Important', normal:'Normal', someday:'Someday' };
function linesToParas(text) {
  const t = (text || '').trim();
  if (!t) return '<p><br></p>';
  return t.split(/\r?\n/).map(l => `<p>${esc(l)}</p>`).join('');
}
function taskExportMeta(t) {
  const parts = [PRIO_LBL_EXPORT[t.priority] || 'Normal'];
  const due = fmtDue(t);
  if (due) parts.push('Due ' + due);
  if (t.sourceNoteTitle) parts.push('Note: ' + t.sourceNoteTitle);
  if (t.mapId) { const m = getMapById(t.mapId); if (m) parts.push('MAP: ' + mapTitle(m)); }
  return parts.join(' · ');
}
function buildTasksNoteContent() {
  const list = sortedTasks();
  const done = list.filter(t => t.complete);
  const rem  = list.filter(t => !t.complete);
  const d = new Date().toLocaleDateString(undefined, { year:'numeric', month:'long', day:'numeric' });
  let html = `<p><strong>Task List</strong></p>`;
  html += `<p>Exported ${esc(d)} · ${list.length} total · ${done.length} completed · ${rem.length} remaining</p><p><br></p>`;
  if (rem.length) {
    html += `<p><strong>Remaining (${rem.length})</strong></p>`;
    rem.forEach(t => {
      const meta = taskExportMeta(t);
      html += `<p>• ${esc(meta ? `${t.title} — ${meta}` : t.title)}</p>`;
    });
    html += '<p><br></p>';
  }
  if (done.length) {
    html += `<p><strong>Completed (${done.length})</strong></p>`;
    done.forEach(t => {
      const meta = taskExportMeta(t);
      html += `<p>• ${esc(meta ? `${t.title} — ${meta}` : t.title)} ✓</p>`;
    });
  }
  return html;
}
function fmtMapDeadline(dl) {
  if (!dl) return '';
  const d = new Date(dl);
  return isNaN(d) ? esc(dl) : esc(d.toLocaleString(undefined, { dateStyle:'long', timeStyle:'short' }));
}
function buildMapNoteContent(m) {
  const title = mapTitle(m);
  const pct = mapProgress(m);
  const st  = mapStatus(m);
  let html = `<p><strong>${esc(title)}</strong></p>`;
  html += `<p>Status: ${esc(st)} · Progress: ${pct}%</p><p><br></p>`;
  html += '<p><strong>Vision</strong></p>' + linesToParas(m.vision);
  html += '<p><strong>Mission</strong></p>' + linesToParas(m.mission);
  html += '<p><strong>Action Plan</strong></p>';
  if (m.actionPlan && m.actionPlan.length) {
    m.actionPlan.forEach((ap, i) => {
      html += `<p>${i + 1}. ${esc(ap.text)}${ap.done ? ' ✓' : ''}</p>`;
    });
  } else {
    html += '<p><br></p>';
  }
  if (m.deadline) {
    html += '<p><strong>Deadline</strong></p>';
    html += `<p>${fmtMapDeadline(m.deadline)}</p>`;
  }
  return html;
}
function exportTasksToNote() {
  if (!tasks.length) { toast('No tasks to export', 'err'); return; }
  const d = new Date().toLocaleDateString(undefined, { year:'numeric', month:'long', day:'numeric' });
  createNoteFromExport(`Tasks — ${d}`, buildTasksNoteContent());
}
function exportMapToNote(m) {
  if (!m) { toast('Nothing to export', 'err'); return; }
  createNoteFromExport(mapTitle(m), buildMapNoteContent(m));
}

