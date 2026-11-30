/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/home/fab-menu.js
 * Floating action button speed-dial (+ New button handler)
 *
 * Layer     : app-core/home
 * Old file  : index.html lines 6465–6519   (old line = new line + +6451)
 * Functions : openFabMenu, closeFabMenu, showFab, hideFab
 * State     : fabScrim
 * DOM ids   : btnNew, fabExpense, fabExpenseCount, fabMap, fabMapCount, fabNote, fabNoteCount,
 *             fabTodo, fabTodoCount, fabWrap, homeFab
 * React     : `<FabSpeedDial/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L6465–L6519) ── */
/* ═══════════════════════════════
   EVENT HANDLERS
═══════════════════════════════ */

/* New note */
$('btnNew').addEventListener('click', createNote);

/* ── FAB speed-dial ── */
/* Inject scrim element once */
const fabScrim = document.createElement('div');
fabScrim.className = 'fab-scrim';
fabScrim.id = 'fabScrim';
document.body.appendChild(fabScrim);

function openFabMenu() {
  /* Refresh counts */
  const liveNotes = notes.filter(n => !n.deletedAt && !n.archived).length;
  $('fabNoteCount').textContent    = liveNotes;
  $('fabTodoCount').textContent    = tasks.length;
  $('fabMapCount').textContent     = maps.length;
  $('fabExpenseCount').textContent = trackers.length;
  $('fabWrap').classList.add('fab-open');
  $('homeFab').setAttribute('aria-expanded', 'true');
  fabScrim.classList.add('open');
}
function closeFabMenu() {
  $('fabWrap').classList.remove('fab-open');
  $('homeFab').setAttribute('aria-expanded', 'false');
  fabScrim.classList.remove('open');
}
function showFab()  { $('fabWrap').classList.add('fab-visible'); $('fabWrap').removeAttribute('aria-hidden'); }
function hideFab()  { closeFabMenu(); $('fabWrap').classList.remove('fab-visible'); $('fabWrap').setAttribute('aria-hidden','true'); }

$('homeFab').addEventListener('click', e => {
  e.stopPropagation();
  $('fabWrap').classList.contains('fab-open') ? closeFabMenu() : openFabMenu();
});
/* Scrim click closes menu */
fabScrim.addEventListener('click', closeFabMenu);

/* Menu item actions */
$('fabNote').addEventListener('click', e => {
  e.stopPropagation(); closeFabMenu(); createNote();
});
$('fabTodo').addEventListener('click', e => {
  e.stopPropagation(); closeFabMenu(); openTodoPanel();
});
$('fabMap').addEventListener('click', e => {
  e.stopPropagation(); closeFabMenu(); openMapPanel();
});
$('fabExpense').addEventListener('click', e => {
  e.stopPropagation(); closeFabMenu(); openMMPanel();
});

/* Date/Time field — user-edited timestamp */
