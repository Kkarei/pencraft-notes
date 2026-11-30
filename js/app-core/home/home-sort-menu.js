/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/home/home-sort-menu.js
 * Home screen sort dropdown
 *
 * Layer     : app-core/home
 * Old file  : index.html lines 6574–6602   (old line = new line + +6562)
 * Functions : openHomeSortMenu, closeHomeSortMenu, updateHomeSortMenu
 * DOM ids   : homeSortBtn, homeSortDrop, homeSortMenu
 * React     : `<HomeSortMenu/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L6574–L6602) ── */
/* ── Tools dropdown ── */
/* ── Home sort dropdown ── */
function openHomeSortMenu()  { $('homeSortDrop').classList.add('open'); updateHomeSortMenu(); }
function closeHomeSortMenu() { $('homeSortDrop').classList.remove('open'); }
function updateHomeSortMenu() {
  $('homeSortMenu').querySelectorAll('.home-sort-item').forEach(el => {
    el.classList.toggle('active', el.dataset.sort === sortMode);
  });
}
$('homeSortBtn').addEventListener('click', e => {
  e.stopPropagation();
  $('homeSortDrop').classList.contains('open') ? closeHomeSortMenu() : openHomeSortMenu();
});
$('homeSortMenu').addEventListener('click', e => {
  const item = e.target.closest('.home-sort-item');
  if (!item) return;
  sortMode = item.dataset.sort;
  idbStorage.setItem('pencraft_sort', sortMode);
  closeHomeSortMenu();
  renderHome();
  renderList();
  renderFolderTree(); // keep sidebar folder order in sync with the active sort

});
document.addEventListener('click', e => {
  if (!e.target.closest('#homeSortDrop')) closeHomeSortMenu();
});

/* Sidebar toggle */
