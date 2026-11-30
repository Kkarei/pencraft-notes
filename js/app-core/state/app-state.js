/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/state/app-state.js
 * Constants + shared mutable state (notes, folders, view, selection…)
 *
 * Layer     : app-core/state
 * Old file  : index.html lines 4575–4617   (old line = new line + +4560)
 * State     : KEY, FOLDERS_KEY, FOLDER_UI_KEY, TRASH_DAYS, TRASH_MS, notes, cur, timer, dirty,
 *             sortMode, selMode, selected, homeSelMode, homeSelected, lpTimer, folders,
 *             expandedFolders, folderUiState, currentView, homeViewMode, homeIconScale,
 *             ICON_SCALE_MIN, ICON_SCALE_MAX, dragData, ctxTarget, pendingFolderDel,
 *             pendingMoveIds
 * React     : Becomes the store (Zustand/Redux/useReducer): notes, folders, view, selection slices.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L4575–L4617) ── */
/* ══════════════════════════════════════════════════
   PENCRAFT NOTES  ·  v1.0
══════════════════════════════════════════════════ */

/* ── PDF.js setup ── */
if (typeof pdfjsLib !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

/* ── Constants ── */
const KEY  = 'pencraft_v2';
const FOLDERS_KEY   = 'pencraft_folders_v1';
const FOLDER_UI_KEY = 'pencraft_folder_ui_v1';
const TRASH_DAYS    = 30;
const TRASH_MS      = TRASH_DAYS * 24 * 60 * 60 * 1000;

/* ── State ── */
let notes   = [];
let cur     = null;   // current note id
let timer   = null;   // auto-save timer
let dirty   = false;
let sortMode = idbStorage.getItem('pencraft_sort') || 'modified-desc';
let selMode  = false;
let selected = new Set();
/* Home-screen selection — completely independent from sidebar selMode */
let homeSelMode  = false;
let homeSelected = new Set();
let lpTimer  = null;  // long-press timer

/* ── Folder-system state ── */
let folders         = [];                 // {id,name,parentId,color,icon,pinned,order,created,modified}
let expandedFolders = new Set();          // folder ids currently expanded in the tree
let folderUiState   = { sectionCollapsed: false };
let currentView     = { type: 'home' };   // {type:'home'|'all'|'folder'|'unfiled'|'recent'|'archive'|'trash', id?}
let homeViewMode    = idbStorage.getItem('pencraft_home_view')  || 'grid'; // 'grid' | 'list'
let homeIconScale   = parseInt(idbStorage.getItem('pencraft_icon_scale') || '1', 10); // 1-5
const ICON_SCALE_MIN = 1, ICON_SCALE_MAX = 5;
let dragData        = null;               // {kind:'note'|'folder', id} — active drag payload
let ctxTarget       = null;               // {kind:'note'|'folder', id} — active context-menu target
let pendingFolderDel = null;              // folder id pending in the delete-safety modal
let pendingMoveIds   = null;              // note ids OR {folderId} pending in the move-to modal

