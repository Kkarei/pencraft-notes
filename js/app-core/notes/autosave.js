/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/notes/autosave.js
 * Debounced auto-save + save indicator + word/char stats
 *
 * Layer     : app-core/notes
 * Old file  : index.html lines 5717–5742   (old line = new line + +5706)
 * Functions : scheduleSave, setSave, updateStats
 * React     : `useAutosave()` + `<SaveIndicator/>` / `<StatusBar/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L5717–L5742) ── */
/* ═══════════════════════════════
   AUTO-SAVE & STATUS
═══════════════════════════════ */
function scheduleSave() {
  dirty = true;
  setSave('unsaved');
  clearTimeout(timer);
  timer = setTimeout(() => {
    setSave('saving');
    setTimeout(commitSave, 280);
  }, 1600);
}

function setSave(st) {
  saveInd.className = `save-ind ${st}`;
  saveTxt.textContent = st === 'saving' ? 'Saving…' : st === 'saved' ? 'All saved' : 'Unsaved changes';
}

function updateStats() {
  const t = plain(editor.innerHTML);
  const w = words(t);
  const c = t.replace(/\s/g, '').length;
  wcEl.textContent = `${w} word${w !== 1 ? 's' : ''}`;
  ccEl.textContent = `${c} char${c !== 1 ? 's' : ''}`;
}

