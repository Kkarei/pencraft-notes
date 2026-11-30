/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/sidebar/folder-tree.js
 * Sidebar folder tree rendering
 *
 * Layer     : app-core/sidebar
 * Old file  : index.html lines 5139–5251   (old line = new line + +5126)
 * Functions : sysIconSvg, viewRowHtml, favRowHtml, folderRowHtml, renderFolderTree
 * State     : SYS_VIEW_ICONS
 * DOM ids   : fsBody, fsToggle
 * React     : `<FolderTree/>` (recursive `<FolderRow/>`).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L5139–L5251) ── */
/* ── Sidebar folder tree ── */
const SYS_VIEW_ICONS = {
  home:    '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  all:     '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  recent:  '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  unfiled: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  archive: '<rect x="3" y="3" width="18" height="5" rx="1"/><path d="M4 8v11a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V8"/><line x1="10" y1="12" x2="14" y2="12"/>',
  trash:   '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  /* Folder icon with a "+" badge — used by the New Folder quick action */
  folder:  '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><line x1="12" y1="10.5" x2="12" y2="16.5"/><line x1="9" y1="13.5" x2="15" y2="13.5"/>',
};
function sysIconSvg(key, size) {
  const s = size || 13;
  return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SYS_VIEW_ICONS[key]}</svg>`;
}
function viewRowHtml(type, label, iconKey, count, active) {
  const hasCount = count !== null && count !== undefined;
  return `<div class="view-row${active ? ' active' : ''}" data-view="${type}" role="treeitem" tabindex="0" aria-selected="${active}" aria-label="${esc(label)}${hasCount ? `, ${count} item${count===1?'':'s'}` : ''}">
    ${sysIconSvg(iconKey)}
    <span class="row-name">${esc(label)}</span>
    ${hasCount ? `<span class="row-count">${count}</span>` : ''}
  </div>`;
}
function favRowHtml(f, active) {
  const colorStyle = f.color ? ` style="color:${folderColorVal(f.color)}"` : '';
  const count = folderNoteCount(f.id);
  return `<div class="fav-row${active ? ' active' : ''}" data-fid="${f.id}" data-fav="1" role="treeitem" tabindex="0" aria-selected="${active}" aria-label="${esc(f.name)} (favorite), ${count} note${count===1?'':'s'}">
    <span class="folder-icon"${colorStyle}>${folderIconSvg(f.icon)}</span>
    <span class="folder-name">${esc(f.name)}</span>
    <span class="row-count">${count}</span>
  </div>`;
}
function folderRowHtml(f, depth, isSearching) {
  const children = folderChildren(f.id);
  const hasKids  = children.length > 0;
  const expanded = expandedFolders.has(f.id);
  const active   = !isSearching && currentView.type === 'folder' && currentView.id === f.id;
  const colorStyle = f.color ? ` style="color:${folderColorVal(f.color)}"` : '';
  const count = folderNoteCount(f.id);
  let html = `<div class="folder-row${active ? ' active' : ''}" data-fid="${f.id}" draggable="true" role="treeitem" tabindex="0" aria-selected="${active}" aria-label="${esc(f.name)}, ${count} note${count===1?'':'s'}" style="padding-left:${4 + depth*16}px">
    <span class="folder-arrow${hasKids ? '' : ' no-children'}${expanded ? ' expanded' : ''}" data-toggle="${f.id}"${hasKids ? ` role="button" aria-expanded="${expanded}" aria-label="${expanded ? 'Collapse' : 'Expand'} ${esc(f.name)}"` : ''}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="9 18 15 12 9 6"/></svg>
    </span>
    <span class="folder-icon"${colorStyle}>${folderIconSvg(f.icon)}</span>
    <span class="folder-name">${esc(f.name)}</span>
    ${f.pinned ? `<span class="row-pin" title="Pinned to Favorites">${folderIconSvg('star',10)}</span>` : ''}
    <span class="row-count">${count}</span>
  </div>`;
  if (hasKids) {
    html += `<div class="folder-children${expanded ? '' : ' hidden'}" data-parent="${f.id}" role="group">`
          + children.map(c => folderRowHtml(c, depth + 1, isSearching)).join('')
          + `</div>`;
  }
  return html;
}
function renderFolderTree() {
  const fsBody = $('fsBody');
  if (!fsBody) return;
  const isSearching = !!searchInp.value.trim();

  /* Preserve keyboard focus across re-renders */
  let focusSel = null;
  const active = document.activeElement;
  if (active && fsBody.contains(active)) {
    if (active.classList.contains('folder-row')) focusSel = `.folder-row[data-fid="${active.dataset.fid}"]`;
    else if (active.classList.contains('fav-row')) focusSel = `.fav-row[data-fid="${active.dataset.fid}"]`;
    else if (active.classList.contains('view-row')) focusSel = `.view-row[data-view="${active.dataset.view}"]`;
  }

  const liveCount    = notes.filter(n => !n.deletedAt && !n.archived).length;
  const recentCount  = Math.min(30, liveCount);
  const unfiledCount = notes.filter(n => !n.folderId && !n.deletedAt && !n.archived).length;
  const archiveCount = notes.filter(n => n.archived && !n.deletedAt).length;
  const trashCount   = notes.filter(n => !!n.deletedAt).length;
  const isActiveView = t => !isSearching && currentView.type === t;

  let html = '';
  html += viewRowHtml('home',   'Home',         'home',   null,        isActiveView('home'));
  html += viewRowHtml('all',    'All Notes',    'all',    liveCount,   isActiveView('all'));
  html += viewRowHtml('recent', 'Recent Notes', 'recent', recentCount, isActiveView('recent'));

  const pinned = folders.filter(f => f.pinned).sort((a,b) => a.name.localeCompare(b.name));
  if (pinned.length) {
    html += `<div class="fs-section-label">Favorites</div>`;
    html += pinned.map(f => favRowHtml(f, !isSearching && currentView.type === 'folder' && currentView.id === f.id)).join('');
  }

  html += `<div class="fs-section-label">Folders</div>`;
  const roots = folderChildren(null);
  if (roots.length) {
    html += `<div class="folder-tree" role="group">` + roots.map(f => folderRowHtml(f, 0, isSearching)).join('') + `</div>`;
  } else {
    html += `<div class="fs-empty">No folders yet.<br>Tap + above to create one.</div>`;
  }

  html += `<div class="folders-divider"></div>`;
  html += viewRowHtml('unfiled', 'Unfiled Notes', 'unfiled', unfiledCount, isActiveView('unfiled'));
  html += viewRowHtml('archive', 'Archive',       'archive', archiveCount, isActiveView('archive'));
  html += viewRowHtml('trash',   'Trash',         'trash',   trashCount,   isActiveView('trash'));

  fsBody.innerHTML = html;
  fsBody.classList.toggle('collapsed', folderUiState.sectionCollapsed);
  $('fsToggle').classList.toggle('collapsed', folderUiState.sectionCollapsed);

  if (focusSel) {
    const toFocus = fsBody.querySelector(focusSel);
    if (toFocus) toFocus.focus({ preventScroll: true });
  }

  /* Keep the Home/Desktop screen in sync with any folder/note-structure change */
  renderHome();
}

