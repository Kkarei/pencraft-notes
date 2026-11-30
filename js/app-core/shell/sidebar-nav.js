/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/shell/sidebar-nav.js
 * Sidebar navigation hub state + panel-close hooks
 *
 * Layer     : app-core/shell
 * Old file  : index.html lines 10512–10600   (old line = new line + +10494)
 * Functions : updateSbNavState, anyToolPanelOpen
 * State     : _origCloseTodoPanel, _origCloseMapPanel, _origCloseMMPanel
 * Wraps     : closeTodoPanel (defined in app-core/todo-maps/todo-panel.js), closeMapPanel (defined
 *             in app-core/todo-maps/map-panel.js), closeMMPanel (defined in app-core/money-
 *             manager/money-manager.js)
 *             ↑ reassigns functions defined elsewhere — this is a layered hook; see docs/MODULE-MAP.md → Wrap inventory
 * DOM ids   : navBackupBtn, navFavCount, navMMBtn, navMMCount, navMapBtn, navMapCount,
 *             navSettingsBtn, navStatsBtn, navTodoBtn, navTodoCount, navTrashCount, sbNav
 * React     : `<Sidebar/>` nav hub + `usePanels()`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L10512–L10600) ── */
/* ═══════════════════════════════════════════════════════════════
   SIDEBAR NAVIGATION HUB — wiring for the redesigned sidebar
   Powers the Main / Quick Access / Productivity / System nav items
   added to #sbNav, the new Backup & Sync / Statistics / Settings
   panels, and a small Trash-mode fix for the Home selection bar
   (bulk restore + permanent delete), needed now that Trash is one
   tap away from the sidebar instead of buried in the old note list.
═══════════════════════════════════════════════════════════════ */

/* Keep the new nav's highlighted item + Favorites/Trash/Productivity
   counts in sync with the current view and data. Cheap to call often. */
/* updateSbNavState → app-core/shell/sidebar-nav-state.js (needed at startup, loaded earlier) */

/* Navigate to a setView()-backed view (Home/Favorites/Recent/Trash/Vault).
   Mirrors the existing #homeBrand "Go to Home" pattern: save & close the
   open note first (if any) so we land back on the desktop, then switch. */
$('sbNav').addEventListener('click', e => {
  const item = e.target.closest('[data-nav-view]');
  if (!item) return;
  if (cur) saveAndClose();
  setView({ type: item.dataset.navView });
  if (window.innerWidth <= 680) toggleSidebar(false);
});

/* True if any tool panel — existing or new — is open. Decides whether
   the shared panel overlay should stay visible. */
function anyToolPanelOpen() {
  return ['todoPanel','mapPanel','mmPanel','backupPanel','statsPanel','settingsPanel'].some(id => {
    const el = $(id);
    return el && el.classList.contains('panel-open');
  });
}

/* Productivity tools — each closes the System panels first so only one
   tool panel is ever open at a time, no matter where it was opened from. */
$('navTodoBtn').addEventListener('click', () => {
  closeMMPanel(); closeBackupPanel(); closeStatsPanel(); closeSettingsPanel();
  openTodoPanel();
  if (window.innerWidth <= 680) toggleSidebar(false);
});
$('navMapBtn').addEventListener('click', () => {
  closeMMPanel(); closeBackupPanel(); closeStatsPanel(); closeSettingsPanel();
  openMapPanel();
  if (window.innerWidth <= 680) toggleSidebar(false);
});
$('navMMBtn').addEventListener('click', () => {
  closeBackupPanel(); closeStatsPanel(); closeSettingsPanel();
  openMMPanel();
  if (window.innerWidth <= 680) toggleSidebar(false);
});
$('navBackupBtn').addEventListener('click', () => {
  closeTodoPanel(); closeMapPanel(); closeMMPanel(); closeStatsPanel(); closeSettingsPanel();
  openBackupPanel();
  if (window.innerWidth <= 680) toggleSidebar(false);
});
$('navStatsBtn').addEventListener('click', () => {
  closeTodoPanel(); closeMapPanel(); closeMMPanel(); closeBackupPanel(); closeSettingsPanel();
  openStatsPanel();
  if (window.innerWidth <= 680) toggleSidebar(false);
});
$('navSettingsBtn').addEventListener('click', () => {
  closeTodoPanel(); closeMapPanel(); closeMMPanel(); closeBackupPanel(); closeStatsPanel();
  openSettingsPanel();
  if (window.innerWidth <= 680) toggleSidebar(false);
});

/* Refresh nav badges whenever a productivity panel is closed, so counts
   (incomplete tasks aside — these show totals) stay current without
   needing to touch the original close functions' bodies. */
const _origCloseTodoPanel = closeTodoPanel;
closeTodoPanel = function() { _origCloseTodoPanel(); updateSbNavState(); };
const _origCloseMapPanel = closeMapPanel;
closeMapPanel = function() { _origCloseMapPanel(); updateSbNavState(); };
const _origCloseMMPanel = closeMMPanel;
closeMMPanel = function() { _origCloseMMPanel(); updateSbNavState(); };

