/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/shell/theme.js
 * Light / Dark / Reading theme switcher (+ delete-confirm modal)
 *
 * Layer     : app-core/shell
 * Old file  : index.html lines 7024–7113   (old line = new line + +7010)
 * Functions : applyTheme, initTheme, showDelModal
 * State     : THEME_KEY, THEME_ICONS, THEME_LABELS, pendingDel, dropZone, fileInp
 * DOM ids   : btnDel, btnExportAllSb, btnImportSb, btnTheme, cancelDel, cancelImp, confirmDel,
 *             delModal, dropZone, fileInp, impModal, themeMenu
 * React     : `ThemeProvider` + `useTheme()`; delete-confirm → `<ConfirmDialog/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L7024–L7113) ── */
/* ═══════════════════════════════
   THEME SYSTEM — Light / Dark / Reading
═══════════════════════════════ */
const THEME_KEY = 'pencraft_theme';
const THEME_ICONS = {
  light: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  dark:  `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  reading: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5A2.5 2.5 0 0 1 4.5 2H12v18H4.5A2.5 2.5 0 0 0 2 22z"/><path d="M22 4.5A2.5 2.5 0 0 0 19.5 2H12v18h7.5a2.5 2.5 0 0 1 2.5 2z"/></svg>`
};
const THEME_LABELS = { light: 'Light mode', dark: 'Dark mode', reading: 'Reading mode' };
function applyTheme(theme) {
  if (!THEME_ICONS[theme]) theme = 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  try { idbStorage.setItem(THEME_KEY, theme); } catch {}
  $('btnTheme').innerHTML = THEME_ICONS[theme];
  $('btnTheme').title = THEME_LABELS[theme] + ' (click to change)';
  $('themeMenu').querySelectorAll('.theme-item').forEach(item => {
    item.classList.toggle('active', item.dataset.theme === theme);
  });
}
function initTheme() {
  let saved = 'dark';
  try { saved = idbStorage.getItem(THEME_KEY) || 'dark'; } catch {}
  applyTheme(saved);
}
$('btnTheme').addEventListener('click', e => {
  e.stopPropagation();
  $('themeMenu').classList.toggle('open');
});
document.addEventListener('click', () => $('themeMenu').classList.remove('open'));
$('themeMenu').addEventListener('click', e => {
  const item = e.target.closest('.theme-item');
  if (!item) return;
  applyTheme(item.dataset.theme);
  $('themeMenu').classList.remove('open');
});

/* Delete */
let pendingDel = null;
function showDelModal(id) {
  pendingDel = id;
  const linked = tasks.filter(t => t.sourceNoteId === id);
  const desc   = $('delModal').querySelector('.modal-desc');
  if (linked.length) {
    desc.innerHTML = `This note has <strong>${linked.length} linked task${linked.length > 1 ? 's' : ''}</strong>. The task${linked.length > 1 ? 's' : ''} will remain but lose their note link. This will permanently delete the note — this action cannot be undone.`;
  } else {
    desc.textContent = 'This will permanently delete the note. This action cannot be undone.';
  }
  $('delModal').classList.add('open');
}
$('btnDel').addEventListener('click', () => {
  if (!cur) return;
  const n = getNote(cur);
  if (n && n.deletedAt) showDelModal(cur);   // already in Trash → permanent delete
  else softDeleteNoteUI(cur);                // otherwise → move to Trash
});
$('cancelDel').addEventListener('click', () => { $('delModal').classList.remove('open'); pendingDel = null; });
$('confirmDel').addEventListener('click', () => {
  if (pendingDel) { deleteNote(pendingDel); $('delModal').classList.remove('open'); pendingDel = null; }
});

/* Import */
$('btnImportSb').addEventListener('click', () => $('impModal').classList.add('open'));
$('cancelImp').addEventListener('click',   () => $('impModal').classList.remove('open'));

/* Bulk export — all notes */
$('btnExportAllSb').addEventListener('click', exportAllNotesAsZip);

const dropZone = $('dropZone');
const fileInp  = $('fileInp');

dropZone.addEventListener('click', () => fileInp.click());
dropZone.addEventListener('dragover',  e => { e.preventDefault(); dropZone.classList.add('over'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('over'));
dropZone.addEventListener('drop', e => {
  e.preventDefault(); dropZone.classList.remove('over');
  /* A dropped folder shows up as a directory entry — import the whole tree (entries must be read synchronously here) */
  const entries = Array.from(e.dataTransfer.items || []).map(it => it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean);
  if (entries.some(en => en.isDirectory)) { $('impModal').classList.remove('open'); importDroppedEntries(entries); return; }
  const f = e.dataTransfer.files[0];
  if (f) { $('impModal').classList.remove('open'); importFile(f); }
});
const folderInp = $('folderInp');
$('btnPickFolder').addEventListener('click', () => folderInp.click());
folderInp.addEventListener('change', e => {
  const fs = e.target.files;
  if (fs && fs.length) { $('impModal').classList.remove('open'); importFolderFiles(fs); }
  folderInp.value = '';
});
fileInp.addEventListener('change', e => {
  const f = e.target.files[0];
  if (f) { $('impModal').classList.remove('open'); importFile(f); }
  fileInp.value = '';
});

/* Close modals on overlay click */
document.querySelectorAll('.overlay').forEach(ov => {
  ov.addEventListener('click', e => { if (e.target === ov) ov.classList.remove('open'); });
});

