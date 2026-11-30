/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/shell/sidebar-toggle.js
 * Mobile sidebar open/close
 *
 * Layer     : app-core/shell
 * Old file  : index.html lines 4656–4666   (old line = new line + +4644)
 * Functions : toggleSidebar
 * DOM ids   : sbOverlay
 * React     : `useSidebar()` + `<SidebarBackdrop/>`
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L4656–L4666) ── */
/* ═══════════════════════════════
   SIDEBAR TOGGLE
═══════════════════════════════ */
function toggleSidebar(force) {
  const sb   = document.querySelector('.sidebar');
  const ov   = $('sbOverlay');
  const open = force !== undefined ? force : !sb.classList.contains('sb-open');
  sb.classList.toggle('sb-open', open);
  ov.classList.toggle('open', open);
}

