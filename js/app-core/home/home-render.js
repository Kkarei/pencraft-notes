/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/home/home-render.js
 * Home screen rendering (tiles, breadcrumb, quick access)
 *
 * Layer     : app-core/home
 * Old file  : index.html lines 9309–9664   (old line = new line + +9293)
 * Functions : closeHomeSearch, folderTileSvg, noteIconSvg, homeBreadcrumbHtml, renderQuickAccess,
 *             homeFolderTileHtml, homeFolderRowHtml, homeNoteCardHtml, homeNoteRowHtml,
 *             homeEmptyStateHtml, getHomeViewData, renderHome
 * State     : NOTE_ICON_PATH, QUICK_ACCESS
 * DOM ids   : homeBodyEl, homeCrumbbar, homeDesktop, homeIconMinus, homeIconPlus, homeViewGrid,
 *             homeViewList, wsInp, wsResults
 * React     : `<HomeScreen/>` (`<Breadcrumb/>`, `<QuickAccess/>`, `<FolderTile/>`, `<NoteCard/>`).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L9309–L9664) ── */
/* ═══════════════════════════════════════════════════════
   HOME / DESKTOP SCREEN
═══════════════════════════════════════════════════════ */

/* Close the quick-search dropdown on the Home topbar */
function closeHomeSearch() {
  const drop = $('wsResults');
  if (drop) { drop.classList.remove('open'); drop.innerHTML = ''; }
  if ($('wsInp')) $('wsInp').value = '';
}

/* Colorful two-tone "desktop" folder icon, with the folder's chosen glyph centered on top */
function folderTileSvg(folder) {
  const color = folder.color ? folderColorVal(folder.color) : 'var(--txt3)';
  const icon  = folder.icon || 'folder';
  const glyph = (icon !== 'folder' && FOLDER_ICON_PATHS[icon]) ? FOLDER_ICON_PATHS[icon] : '';
  return `<svg viewBox="0 0 24 24" fill="none">
    <path d="M2 6.2A1.7 1.7 0 0 1 3.7 4.5h4.46c.4 0 .79.15 1.08.43L10.8 6.4H20.3A1.7 1.7 0 0 1 22 8.1v1.4H2z" fill="${color}" opacity=".55"/>
    <path d="M2 8.9A1.6 1.6 0 0 1 3.6 7.3h16.8A1.6 1.6 0 0 1 22 8.9v9.5a2.6 2.6 0 0 1-2.6 2.6H4.6A2.6 2.6 0 0 1 2 18.4z" fill="${color}"/>
    ${glyph ? `<g transform="translate(5.6,8.4) scale(0.55)" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" opacity=".95">${glyph}</g>` : ''}
  </svg>`;
}

/* Note/document icon, tinted with the note's folder color (if filed) */
const NOTE_ICON_PATH = '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/>';
function noteIconSvg(note) {
  const f = note.folderId ? getFolder(note.folderId) : null;
  const color = (f && f.color) ? folderColorVal(f.color) : 'var(--txt3)';
  return `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${NOTE_ICON_PATH}</svg>`;
}

/* Breadcrumb for the Home/Desktop screen */
function homeBreadcrumbHtml() {
  const homeCrumb = isCurrent => `<button class="home-crumb${isCurrent ? ' current' : ''}"${isCurrent ? ' disabled' : ' data-crumb="home"'}>
    ${sysIconSvg('home', 13)} Home
  </button>`;

  if (currentView.type === 'home') return homeCrumb(true);

  if (currentView.type === 'folder') {
    const path = folderPath(currentView.id);
    let html = homeCrumb(false);
    path.forEach((f, i) => {
      const isLast = i === path.length - 1;
      html += `<span class="home-crumb-sep">›</span>`;
      html += `<button class="home-crumb${isLast ? ' current' : ''}"${isLast ? ' disabled' : ` data-crumb-folder="${f.id}"`}>${esc(f.name)}</button>`;
    });
    return html;
  }

  if (currentView.type === 'vault') {
    const fid = (currentView.id && getFolder(currentView.id)) ? currentView.id : null;
    let html = homeCrumb(false) + `<span class="home-crumb-sep">›</span>`;
    if (!fid) {
      html += `<button class="home-crumb current" disabled>Vault</button>`;
      return html;
    }
    html += `<button class="home-crumb" data-crumb="vault">Vault</button>`;
    vaultFolderPath(fid).forEach((f, i, path) => {
      const isLast = i === path.length - 1;
      html += `<span class="home-crumb-sep">›</span>`;
      html += `<button class="home-crumb${isLast ? ' current' : ''}"${isLast ? ' disabled' : ` data-crumb-vault-folder="${f.id}"`}>${esc(f.name)}</button>`;
    });
    return html;
  }

  const labels = { all: 'All Notes', recent: 'Recent Notes', unfiled: 'Unfiled Notes', archive: 'Archive', trash: 'Trash', favorites: 'Favorites', vault: 'Vault' };
  const label = labels[currentView.type] || 'Notes';
  return homeCrumb(false) + `<span class="home-crumb-sep">›</span><button class="home-crumb current" disabled>${esc(label)}</button>`;
}

/* Quick-access shortcuts shown on the Home root */
const QUICK_ACCESS = [
  { type: 'all',       label: 'All Notes',  cls: 'qa-all',       icon: 'all'     },
  { type: 'recent',   label: 'Recent',     cls: 'qa-recent',    icon: 'recent'  },
  { type: 'unfiled',  label: 'Unfiled',    cls: 'qa-unfiled',   icon: 'unfiled' },
  { type: 'archive',  label: 'Archive',    cls: 'qa-archive',   icon: 'archive' },
  { type: 'trash',    label: 'Trash',      cls: 'qa-trash',     icon: 'trash'   },
  { type: 'newFolder',label: 'New Folder', cls: 'qa-newfolder', icon: 'folder'  },
];
function renderQuickAccess() {
  const counts = {
    all:     notes.filter(n => !n.deletedAt && !n.archived).length,
    recent:  Math.min(30, notes.filter(n => !n.deletedAt && !n.archived).length),
    unfiled: notes.filter(n => !n.folderId && !n.deletedAt && !n.archived).length,
    archive: notes.filter(n => n.archived && !n.deletedAt).length,
    trash:   notes.filter(n => !!n.deletedAt).length,
    newFolder: null,
  };
  return `<div class="home-section"><div class="home-quickrow">
    ${QUICK_ACCESS.map(qa => {
      const count = counts[qa.type];
      const label = qa.type === 'newFolder'
        ? `<div class="home-quick-label">${qa.label}</div><div class="home-quick-count">+</div>`
        : `<div class="home-quick-label">${qa.label}</div><div class="home-quick-count">${count}</div>`;
      return `
      <div class="home-quick${qa.type === 'newFolder' ? ' qa-action' : ''}" data-view="${qa.type}" tabindex="0" role="button" aria-label="${qa.label}">
        <div class="home-quick-ico ${qa.cls}">${sysIconSvg(qa.icon, 20)}</div>
        ${label}
      </div>`;
    }).join('')}
  </div></div>`;
}

/* Folder tile (grid) / row (list) */
function homeFolderTileHtml(f, opts) {
  const count = folderNoteCount(f.id, opts && opts.vaultMode);
  const menuBtn = `<button class="hf-menu" data-fmenu-id="${f.id}" title="More options" aria-label="More options">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
    </button>`;
  return `<div class="home-folder-tile" data-fid="${f.id}" draggable="true" tabindex="0" role="button" aria-label="${esc(f.name)} folder, ${count} note${count===1?'':'s'}">
    ${f.pinned ? `<span class="hf-pin" title="Pinned to Favorites">${folderIconSvg('star',11)}</span>` : ''}
    <div class="hf-icon">${folderTileSvg(f)}</div>
    <div class="hf-foot">
      <div class="hf-name">${esc(f.name)}</div>
      ${menuBtn}
    </div>
    <div class="hf-count">${count} note${count===1?'':'s'}</div>
  </div>`;
}
function homeFolderRowHtml(f, opts) {
  const count = folderNoteCount(f.id, opts && opts.vaultMode);
  return `<div class="home-row" data-fid="${f.id}" draggable="true" tabindex="0" role="button" aria-label="${esc(f.name)} folder, ${count} note${count===1?'':'s'}">
    <div class="hr-icon">${folderTileSvg(f)}</div>
    <div class="hr-main">
      <div class="hr-title">${esc(f.name)}</div>
      <div class="hr-sub">${count} note${count===1?'':'s'}</div>
    </div>
    ${f.pinned ? `<span class="hr-pin" title="Pinned to Favorites">${folderIconSvg('star',12)}</span>` : ''}
    <button class="hf-row-menu" data-fmenu-id="${f.id}" title="More options" aria-label="More options">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
    </button>
  </div>`;
}

/* Note card (grid) / row (list) */
function homeNoteCardHtml(n, opts) {
  const title = esc(noteTitle(n));
  const prev  = esc(notePlain(n).slice(0, 200).replace(/\s+/g, ' ').trim().slice(0, 140));
  const active = n.id === cur ? ' active' : '';
  let foot;
  if (opts.showTrashDays) {
    const d = daysLeftInTrash(n);
    foot = `<span class="hnc-trash">${d === 0 ? 'Deletes today' : `${d}d left`}</span>`;
  } else if (opts.showPath && n.folderId) {
    foot = `<span class="hnc-path">${folderIconSvg('folder',10)}<span>${esc(folderPathStr(n.folderId))}</span></span>`;
  } else {
    foot = `<span>${ago(n.modified)}</span>`;
  }
  const isSel  = homeSelMode && homeSelected.has(n.id);
  return `<div class="home-note-card${active}${isSel ? ' selected' : ''}" data-id="${n.id}" draggable="true" tabindex="0" role="button" aria-label="${title}">
    <button class="hnc-menu" data-menu-id="${n.id}" title="More options" aria-label="More options">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
    </button>
    <div class="hnc-sel-check" style="position:absolute;top:8px;left:8px${isSel ? '' : ';display:none'}">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><polyline points="20 6 9 17 4 12"/></svg>
    </div>
    <div class="hnc-title">${n.pinned ? `<span class="hnc-fav-badge" title="Favorited"><svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span>` : ''}${title}</div>
    <div class="hnc-prev">${prev || 'Empty note'}</div>
    <div class="hnc-foot">${foot}</div>
  </div>`;
}
function homeNoteRowHtml(n, opts) {
  const title = esc(noteTitle(n));
  const prev  = esc(notePlain(n).slice(0, 140).replace(/\s+/g, ' ').trim().slice(0, 90));
  const active = n.id === cur ? ' active' : '';
  let meta;
  if (opts.showTrashDays) {
    const d = daysLeftInTrash(n);
    meta = `<span class="hr-meta hnc-trash">${d === 0 ? 'Deletes today' : `${d}d left`}</span>`;
  } else {
    meta = `<span class="hr-meta">${ago(n.modified)}</span>`;
  }
  const sub = (opts.showPath && n.folderId)
    ? `${folderIconSvg('folder',10)}<span>${esc(folderPathStr(n.folderId))}</span>`
    : `<span>${prev || 'Empty note'}</span>`;
  const isSel = homeSelMode && homeSelected.has(n.id);
  return `<div class="home-row${active}${isSel ? ' selected' : ''}" data-id="${n.id}" draggable="true" tabindex="0" role="button" aria-label="${title}">
    <div class="hr-sel-check"${isSel ? '' : ' style="display:none"'}>
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5"><polyline points="20 6 9 17 4 12"/></svg>
    </div>
    <div class="hr-icon">${noteIconSvg(n)}</div>
    <div class="hr-main">
      <div class="hr-title">${n.pinned ? `<span class="hr-fav-badge" title="Favorited"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></span>` : ''}${title}</div>
      <div class="hr-sub">${sub}</div>
    </div>
    ${meta}
    <button class="hr-menu" data-menu-id="${n.id}" title="More options" aria-label="More options">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
    </button>
  </div>`;
}

/* Empty-state messaging, tailored to the current view */
function homeEmptyStateHtml() {
  const ico = `<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="11" y1="7" x2="11" y2="11"/><line x1="11" y1="15" x2="11.01" y2="15"/></svg>`;
  let title, body;
  switch (currentView.type) {
    case 'home':
      title = 'Welcome to your desktop';
      body  = 'Create folders to organize your work, or tap the + button to start a new note.';
      break;
    case 'folder':
      title = 'This folder is empty';
      body  = 'Drag notes here, or tap the + button to create one inside this folder.';
      break;
    case 'recent':
      title = 'No recent notes';
      body  = 'Notes you create or edit will show up here.';
      break;
    case 'unfiled':
      title = 'Nothing unfiled';
      body  = 'Every note is neatly tucked into a folder.';
      break;
    case 'archive':
      title = 'Archive is empty';
      body  = 'Notes you archive will appear here, safely out of the way.';
      break;
    case 'trash':
      title = 'Trash is empty';
      body  = 'Deleted notes stay here for 30 days before they are gone for good.';
      break;
    case 'favorites':
      title = 'No favorites yet';
      body  = 'Star a note from its menu to pin it here for quick access.';
      break;
    case 'vault':
      title = 'Vault is empty';
      body  = 'Move notes here from the note menu to keep them password-protected.';
      break;
    default:
      title = 'No notes yet';
      body  = 'Tap the + button to create your first note.';
  }
  return `<div class="home-empty">
    <div class="home-empty-ico">${ico}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(body)}</p>
  </div>`;
}

/* Main render: builds the breadcrumb + desktop grid/list for the current view */
/* Pure: decide which folders/notes belong on the desktop for the current view.
   Returns null if the current view points at a folder that no longer exists
   (caller should redirect Home in that case). */
function getHomeViewData() {
  /* Shared sort comparator that respects the user's chosen sortMode */
  const sizeOf  = n => (n.title||'').length + (n.content||'').length;
  const titleOf = n => noteTitle(n).toLowerCase();
  const sortCmps = {
    'modified-desc': (a,b) => (b.modified||0) - (a.modified||0),
    'modified-asc':  (a,b) => (a.modified||0) - (b.modified||0),
    'created-desc':  (a,b) => (b.created||0)  - (a.created||0),
    'created-asc':   (a,b) => (a.created||0)  - (b.created||0),
    'title-asc':     (a,b) => titleOf(a).localeCompare(titleOf(b)),
    'title-desc':    (a,b) => titleOf(b).localeCompare(titleOf(a)),
    'size-desc':     (a,b) => sizeOf(b) - sizeOf(a),
    'size-asc':      (a,b) => sizeOf(a) - sizeOf(b),
  };
  const cmp = sortCmps[sortMode] || sortCmps['modified-desc'];

  let foldersToShow = [];
  let notesToShow   = [];
  let showQuickAccess    = false;
  let showPathOnNotes    = false;
  let showTrashDays      = false;
  let folderSectionLabel = 'Folders';

  if (currentView.type === 'home') {
    showQuickAccess = true;
    foldersToShow = folderChildren(null);
    notesToShow   = notes.filter(n => !n.folderId && !n.deletedAt && !n.archived && !noteIsVaulted(n)).slice().sort(cmp);   /* vaulted root notes must not show on Home */
  } else if (currentView.type === 'folder') {
    const f = getFolder(currentView.id);
    if (!f) return null;
    folderSectionLabel = 'Subfolders';
    foldersToShow = folderChildren(f.id);
    notesToShow   = getFilteredNotes().slice().sort(cmp);
  } else if (currentView.type === 'vault') {
    /* Browse vaulted folders the same way as the regular folder tree —
       fid is null at the vault root, or a vaulted folder's id once the
       user has navigated into it. Falls back to root if that folder was
       restored/removed out from under the current view. */
    const fid = (currentView.id && getFolder(currentView.id)) ? currentView.id : null;
    folderSectionLabel = fid ? 'Subfolders' : 'Folders';
    foldersToShow = folderChildren(fid);
    notesToShow   = getFilteredNotes().slice().sort(cmp);
  } else {
    notesToShow = getFilteredNotes();
    showTrashDays   = currentView.type === 'trash';
    showPathOnNotes = currentView.type !== 'unfiled';
    if (currentView.type === 'trash') {
      notesToShow = notesToShow.slice().sort((a,b) => (b.deletedAt||0) - (a.deletedAt||0));
    } else if (currentView.type === 'recent') {
      notesToShow = notesToShow.slice().sort((a,b) => (b.modified||0) - (a.modified||0));
    } else {
      notesToShow = notesToShow.slice().sort(cmp);
    }
  }

  return { foldersToShow, notesToShow, showQuickAccess, showPathOnNotes, showTrashDays, folderSectionLabel };
}

/* Main render: builds the breadcrumb + desktop grid/list for the current view */
function renderHome() {
  const desktop = $('homeDesktop');
  if (!desktop) return;

  const data = getHomeViewData();
  if (!data) { setView({ type: 'home' }); return; }

  /* Apply icon scale: map 1-5 → compact/comfortable/large sizes.
     Set on homeBodyEl (not homeDesktop) — homeDesktop.innerHTML is replaced every render. */
  const scalePx = [56, 72, 96, 120, 150][homeIconScale - 1];
  const noteMin = [130, 155, 180, 220, 260][homeIconScale - 1];
  $('homeBodyEl').style.setProperty('--home-icon-px', scalePx + 'px');
  $('homeBodyEl').style.setProperty('--home-note-min', noteMin + 'px');
  $('homeIconMinus').disabled = homeIconScale <= ICON_SCALE_MIN;
  $('homeIconPlus').disabled  = homeIconScale >= ICON_SCALE_MAX;
  const { foldersToShow, notesToShow, showQuickAccess, showPathOnNotes, showTrashDays, folderSectionLabel } = data;

  $('homeCrumbbar').innerHTML = homeBreadcrumbHtml();
  $('homeViewGrid').classList.toggle('active', homeViewMode === 'grid');
  $('homeViewList').classList.toggle('active', homeViewMode === 'list');

  const isGrid = homeViewMode === 'grid';
  const vaultMode = currentView.type === 'vault';
  let html = '';

  if (showQuickAccess) html += renderQuickAccess();

  if (foldersToShow.length) {
    html += `<div class="home-section">
      <div class="home-section-label">${folderSectionLabel}</div>
      <div class="home-folders ${isGrid ? 'grid' : 'list'}">
        ${foldersToShow.map(f => isGrid ? homeFolderTileHtml(f, {vaultMode}) : homeFolderRowHtml(f, {vaultMode})).join('')}
      </div>
    </div>`;
  }

  if (notesToShow.length) {
    const noteOpts = { showPath: showPathOnNotes, showTrashDays };
    const homeNoteRow = n => isGrid ? homeNoteCardHtml(n, noteOpts) : homeNoteRowHtml(n, noteOpts);
    html += `<div class="home-section">
      ${currentView.type === 'home' || currentView.type === 'folder' ? `<div class="home-section-label">Notes</div>` : ''}
      <div class="home-notes ${isGrid ? 'grid' : 'list'}">
        ${notesToShow.slice(0, HOME_NOTE_PAGE).map(homeNoteRow).join('')}${notesToShow.length > HOME_NOTE_PAGE ? homeMoreHtml(notesToShow.length - HOME_NOTE_PAGE) : ''}
      </div>
    </div>`;
    _homeMore = notesToShow.length > HOME_NOTE_PAGE ? { list: notesToShow, fn: homeNoteRow, next: HOME_NOTE_PAGE } : null;
  } else { _homeMore = null; }

  if (!foldersToShow.length && !notesToShow.length) html += homeEmptyStateHtml();

  desktop.innerHTML = html;
  desktop.classList.toggle('home-sel-mode', homeSelMode);
  watchHomeMore();
}
/* Same paging as the sidebar list: a tile per note for thousands of root notes made every Home render ~65ms+ */
const HOME_NOTE_PAGE = 120;
let _homeMore = null, _homeMoreObs = null;
function homeMoreHtml(n) { return `<div class="list-more home-more" id="homeMore" role="button" tabindex="0">Show ${n} more…</div>`; }
function loadMoreHome() {
  const m = _homeMore, row = document.getElementById('homeMore');
  if (!m || !row) return;
  const chunk = m.list.slice(m.next, m.next + HOME_NOTE_PAGE);
  row.insertAdjacentHTML('beforebegin', chunk.map(m.fn).join(''));
  m.next += chunk.length;
  if (m.next >= m.list.length) { if (_homeMoreObs) _homeMoreObs.disconnect(); row.remove(); _homeMore = null; }
  else row.textContent = `Show ${m.list.length - m.next} more…`;
}
function watchHomeMore() {
  if (_homeMoreObs) _homeMoreObs.disconnect();
  const row = document.getElementById('homeMore');
  if (!row || typeof IntersectionObserver === 'undefined') return;
  _homeMoreObs = _homeMoreObs || new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) loadMoreHome(); }, { rootMargin: '600px' });
  _homeMoreObs.observe(row);
}
$('homeDesktop').addEventListener('click', e => { if (e.target.closest('#homeMore')) loadMoreHome(); });

