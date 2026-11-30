/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/sync-drive/drive-ui.js
 * Drive card in Backup & Sync panel
 *
 * Layer     : sync-drive
 * Old file  : index.html lines 11664–11718   (old line = new line + +11649)
 * Functions : fmtDriveTime, renderDriveCard
 * State     : _origOpenBackupPanelForDrive
 * Wraps     : openBackupPanel (defined in app-core/shell/tool-panels.js)
 *             ↑ reassigns functions defined elsewhere — this is a layered hook; see docs/MODULE-MAP.md → Wrap inventory
 * DOM ids   : btnConnectDrive, btnDriveBackup, btnDriveDisconnect, btnDriveRestore, driveSyncCard
 * React     : `<DriveCard/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L11664–L11718) ── */
	function fmtDriveTime(ts) {
	  if (!ts) return 'Never';
	  return new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
	}
	function renderDriveCard() {
	  const el = $('driveSyncCard');
	  if (!el) return;
	  const headerHtml = `<h4>
		  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>
		  Google Drive Sync
		</h4>`;

	  if (!driveConfigured) {
		el.innerHTML = headerHtml + `<p>Not configured yet — add your Google OAuth Client ID in the code to turn this on.</p>`;
		return;
	  }

	  if (driveState.status === 'connected' || driveState.status === 'syncing' || driveState.status === 'sync_failed') {
		el.innerHTML = headerHtml + `
		  <p>
			<strong style="color:var(--txt)">${esc(driveState.account.email)}</strong><br>
			Status: ${driveState.status === 'syncing' ? 'Backing up…' : (driveState.status === 'sync_failed' ? 'Failed — try again' : 'Connected')}<br>
			Last backup: ${fmtDriveTime(driveState.lastBackupAt)}
		  </p>
		  <div style="display:flex;gap:8px;margin-bottom:8px">
			<button class="bk-btn prim" id="btnDriveBackup" style="flex:1">Backup Now</button>
			<button class="bk-btn" id="btnDriveRestore" style="flex:1">Restore</button>
		  </div>
		  <button class="bk-btn" id="btnDriveDisconnect" style="width:100%">Disconnect</button>
		  ${driveState.error ? `<p style="color:var(--red);margin-top:8px">${esc(driveState.error)}</p>` : ''}`;
		$('btnDriveBackup').addEventListener('click', backupToDrive);
		$('btnDriveRestore').addEventListener('click', restoreFromDrive);
		$('btnDriveDisconnect').addEventListener('click', disconnectDrive);
		return;
	  }

	  if (driveState.status === 'connecting') {
		el.innerHTML = headerHtml + `<p>Connecting…</p>`;
		return;
	  }

	  el.innerHTML = headerHtml + `
		<p>Keep a backup of your notes, folders, tasks, achievement plans, and expense trackers in your own Google Drive — hidden from the regular Drive view, only Pencraft can read it.</p>
		<button class="bk-btn prim" id="btnConnectDrive">Connect Google Drive</button>
		${driveState.error ? `<p style="color:var(--red);margin-top:8px">${esc(driveState.error)}</p>` : ''}`;
	  $('btnConnectDrive').addEventListener('click', connectDrive);
	}

	const _origOpenBackupPanelForDrive = openBackupPanel;
	openBackupPanel = function() {
	  _origOpenBackupPanelForDrive();
	  renderDriveCard();
	};
	
	
