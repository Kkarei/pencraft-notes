/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/shell/sidebar-nav-state.js
 * Sidebar navigation hub: active item + badge counts
 *
 * Layer     : app-core/shell
 * NOTE      : split out of sidebar-nav.js and loaded BEFORE startup/initial-load.js (setView → updateSbNavState runs at startup).
 * React     : derived state inside `<SidebarNavHub/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
function updateSbNavState() {
  const nav = $('sbNav');
  if (!nav) return;
  nav.querySelectorAll('[data-nav-view]').forEach(item => {
    item.classList.toggle('active', item.dataset.navView === currentView.type);
  });
  const favCount   = notes.filter(n => n.pinned && !n.deletedAt && !n.archived && !noteIsVaulted(n)).length;
  const trashCount = notes.filter(n => !!n.deletedAt && !noteIsVaulted(n)).length;
  const favEl   = $('navFavCount');   if (favEl)   favEl.textContent   = favCount   ? String(favCount)   : '';
  const trashEl = $('navTrashCount'); if (trashEl) trashEl.textContent = trashCount ? String(trashCount) : '';
  const todoEl = $('navTodoCount'); if (todoEl) todoEl.textContent = tasks.length    ? String(tasks.length)    : '';
  const mapEl  = $('navMapCount');  if (mapEl)  mapEl.textContent  = maps.length     ? String(maps.length)     : '';
  const mmEl   = $('navMMCount');   if (mmEl)   mmEl.textContent   = trackers.length ? String(trackers.length) : '';
}
