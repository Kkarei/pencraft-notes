/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/editor/editor-header-events.js
 * Date strip, Save, Close, Tab, Caps handlers
 *
 * Layer     : app-core/editor
 * Old file  : index.html lines 6520–6573   (old line = new line + +6509)
 * DOM ids   : btnCaps, btnClose, btnSave, btnTab
 * React     : Handlers of `<NoteHeader/>` and `<DateStrip/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L6520–L6573) ── */
dtInp.addEventListener('input', () => {
  if (!cur) return;
  const n = getNote(cur);
  if (!n) return;
  n.dateTime = dtFromLocalInput(dtInp.value);
  // Manual edit implies the user wants this exact value preserved → switch to Fixed
  if (n.dateMode !== 'fixed') {
    n.dateMode = 'fixed';
    refreshDtUI();
  }
  scheduleSave();
});

/* Toggle between Auto-updating and Fixed date/time */
dtToggle.addEventListener('click', () => {
  if (!cur) return;
  const n = getNote(cur);
  if (!n) return;
  const goingAuto = (n.dateMode || 'auto') !== 'auto';
  n.dateMode = goingAuto ? 'auto' : 'fixed';
  if (goingAuto) n.dateTime = Date.now();
  refreshDtUI();
  scheduleSave();
  toast(goingAuto ? 'Date set to auto-update' : 'Date locked', 'info');
});

/* Save & close */
$('btnSave').addEventListener('click', saveAndClose);

/* Close note — return to home screen without discarding */
$('btnClose').addEventListener('click', () => { if (dirty) commitSave(); saveAndClose(); });

/* ── Tab indent ── */
$('btnTab').addEventListener('click', () => {
  editor.focus();
  document.execCommand('insertHTML', false, '&nbsp;&nbsp;&nbsp;&nbsp;');
});

/* ── Caps toggle ── */
$('btnCaps').addEventListener('click', () => {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
    toast('Select text first', 'info'); return;
  }
  const range = sel.getRangeAt(0);
  const text  = range.toString();
  if (!text) return;
  // If any char is uppercase, convert whole selection to lower; else to upper
  const hasUpper = /[A-Z]/.test(text);
  const converted = hasUpper ? text.toLowerCase() : text.toUpperCase();
  document.execCommand('insertText', false, converted);
  scheduleSave();
});

