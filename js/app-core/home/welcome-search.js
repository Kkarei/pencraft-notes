/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/home/welcome-search.js
 * Welcome-screen search
 *
 * Layer     : app-core/home
 * Old file  : index.html lines 7758–7821   (old line = new line + +7747)
 * DOM ids   : btnSbSearch, wsInp, wsResults
 * React     : `<HomeSearch/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L7758–L7821) ── */
/* ═══════════════════════════════
   WELCOME SEARCH
═══════════════════════════════ */
$('wsInp').addEventListener('input', () => {
  const q   = $('wsInp').value.toLowerCase().trim();
  const box = $('wsResults');
  if (!q) { box.classList.remove('open'); box.innerHTML = ''; return; }

  const folderHits = folders.filter(f => f.name.toLowerCase().includes(q) && !folderInVaultChain(f.id)).slice(0, 4);
  const noteHits = notes.filter(n =>
    !n.deletedAt && !noteIsVaulted(n) && (
      noteTitle(n).toLowerCase().includes(q) ||
      notePlainLower(n).includes(q) ||
      folderPath(n.folderId).some(f => f.name.toLowerCase().includes(q))
    )
  ).slice(0, 7);

  if (!folderHits.length && !noteHits.length) {
    box.innerHTML = '<div class="ws-empty">Nothing found</div>';
    box.classList.add('open');
    return;
  }

  let html = '';
  if (folderHits.length) {
    html += folderHits.map(f => {
      const colorStyle = f.color ? ` style="color:${folderColorVal(f.color)}"` : '';
      const path = f.parentId ? folderPathStr(f.parentId) : 'Home';
      return `
      <div class="ws-item" data-folder-id="${f.id}">
        <div class="ni-path"><span${colorStyle}>${folderIconSvg(f.icon, 11)}</span><span>${esc(path)}</span></div>
        <div class="ws-item-title">${esc(f.name)}</div>
        <div class="ws-item-prev">Folder · ${folderNoteCount(f.id)} note${folderNoteCount(f.id)===1?'':'s'}</div>
      </div>`;
    }).join('');
  }
  if (noteHits.length) {
    html += noteHits.map(n => {
      const path = n.folderId ? folderPathStr(n.folderId) : '';
      return `
      <div class="ws-item" data-id="${n.id}">
        ${path ? `<div class="ni-path">${folderIconSvg('folder',10)}<span>${esc(path)}</span></div>` : ''}
        <div class="ws-item-title">${esc(noteTitle(n))}</div>
        <div class="ws-item-prev">${esc(notePlain(n).slice(0,100).replace(/\s+/g,' ').trim().slice(0,70)) || 'Empty note'}</div>
      </div>`;
    }).join('');
  }
  box.innerHTML = html;
  box.classList.add('open');
});
$('wsResults').addEventListener('click', e => {
  const folderItem = e.target.closest('[data-folder-id]');
  if (folderItem) { closeHomeSearch(); setView({ type: 'folder', id: folderItem.dataset.folderId }); return; }
  const item = e.target.closest('[data-id]');
  if (item) { closeHomeSearch(); openNote(item.dataset.id); }
});
$('wsInp').addEventListener('keydown', e => { if (e.key === 'Escape') closeHomeSearch(); });
document.addEventListener('mousedown', e => {
  if (!e.target.closest('.home-search')) closeHomeSearch();
});

/* Sidebar search button → focus the existing search input */
$('btnSbSearch').addEventListener('click', () => { searchInp.focus(); searchInp.select(); });

