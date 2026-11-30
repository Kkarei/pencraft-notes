/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/editor/editor-events.js
 * Title + editor input/key handlers
 *
 * Layer     : app-core/editor
 * Old file  : index.html lines 6713–6735   (old line = new line + +6703)
 * React     : `<Editor/>` (contentEditable component).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L6713–L6735) ── */

/* Title */
titleInp.addEventListener('input', scheduleSave);
titleInp.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); editor.focus(); }
  if ((e.ctrlKey || e.metaKey) && (e.key || '').toLowerCase() === 's') { e.preventDefault(); commitSave(); toast('Note saved ✓', 'ok'); }   // was only wired inside the editor → browser "Save page" dialog
});

/* Editor */
document.execCommand('defaultParagraphSeparator', false, 'p');

editor.addEventListener('input', () => { updateStats(); scheduleSave(); });
editor.addEventListener('keyup',  syncToolbar);
editor.addEventListener('mouseup', syncToolbar);
editor.addEventListener('keydown', e => {
  const meta = e.ctrlKey || e.metaKey;
  if (!meta) return;
  const key = (e.key || '').toLowerCase();      // Caps Lock / Shift deliver 'B' not 'b' — shortcuts used to silently fail
  if (key === 'b') { e.preventDefault(); execFmt('bold'); }
  if (key === 'i') { e.preventDefault(); execFmt('italic'); }
  if (key === 'u') { e.preventDefault(); execFmt('underline'); }
  if (key === 's') { e.preventDefault(); commitSave(); toast('Note saved ✓', 'ok'); }
  if (key === 'n') { e.preventDefault(); createNote(); }
});

