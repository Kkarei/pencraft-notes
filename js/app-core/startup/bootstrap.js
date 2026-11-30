/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/app-core/startup/bootstrap.js
 * Final paint, sync init, periodic refresh, ready log
 *
 * Layer     : app-core/startup
 * Old file  : index.html lines 11793–11811   (old line = new line + +11783)
 * React     : App root effect (`<App/>` `useEffect`).
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L11793–L11811) ── */


	/* Initial paint with vault row */
	renderFolderTree();
	renderList();     /* initial-load rendered before the vault hooks existed — redo it so Vault notes can't flash in the list */

	showWelcome();
	updateSbNavState();
	initSync();
	initDriveSync()

	/* Refresh note list dates periodically */
	setInterval(() => {
	  if (notes.length) { renderList(); if (cur === null) renderHome(); }
	  /* Opportunistic snapshot every 10 minutes if notes exist */
	  maybeSnapshot('periodic');
	}, 60000);

	console.log('%cPencraft Notes loaded ✓', 'color:#c89038;font-weight:bold;font-size:14px;');

