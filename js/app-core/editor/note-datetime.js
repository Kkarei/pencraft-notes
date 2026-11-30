/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/editor/note-datetime.js
 * Note date/time strip helpers
 *
 * Layer     : app-core/editor
 * Old file  : index.html lines 4633–4655   (old line = new line + +4622)
 * Functions : dtToLocalInput, dtFromLocalInput, refreshDtUI
 * React     : `<NoteDateStrip/>`
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L4633–L4655) ── */
/* ── Date/Time helpers ── */
function dtToLocalInput(ts) {
  const d = new Date(ts);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`
       + `T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function dtFromLocalInput(v) {
  const t = new Date(v).getTime();
  return isNaN(t) ? Date.now() : t;
}
function refreshDtUI() {
  const n = cur ? getNote(cur) : null;
  if (!n) return;
  dtInp.value = dtToLocalInput(n.dateTime || n.modified || Date.now());
  const auto = (n.dateMode || 'auto') === 'auto';
  dtToggle.classList.toggle('auto', auto);
  dtToggle.querySelector('.dt-mode-txt').textContent = auto ? 'Auto' : 'Fixed';
  dtToggle.title = auto
    ? 'Auto-updating on edit — click to keep fixed'
    : 'Fixed date/time — click to auto-update on edit';
}

