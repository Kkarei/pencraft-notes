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
/* ── begin source ── */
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
	  const errHtml = driveState.error ? `<p style="color:var(--red);margin-top:8px">${esc(driveState.error)}</p>` : '';

	  if (!driveConfigured) {
		el.innerHTML = headerHtml + `<p>Not set up yet. To turn this on, create a free Google “OAuth Client ID” and paste it into <code>js/config.js</code> — step-by-step instructions are in <code>docs/GOOGLE-DRIVE-SETUP.md</code>.</p>`;
		return;
	  }

	  if (driveState.status === 'connecting') {
		el.innerHTML = headerHtml + `<p>Connecting… finish signing in in the Google window.</p>`;
		return;
	  }

	  if (driveState.account) {   // connected / syncing / failed
		const valid   = driveTokenValid();
		const syncing = driveState.status === 'syncing';
		const status  = syncing ? 'Backing up…'
		  : driveState.status === 'sync_failed' ? 'Last attempt failed'
		  : (valid ? 'Connected' : 'Connected — access renews when you press “Back up to Drive”');
		const pending = !syncing && driveHasUnbackedChanges() ? '<br><span style="color:var(--gold)">Changes not yet backed up</span>' : '';
		const auto = !driveState.autoBackup ? 'Automatic backup is off.'
		  : (valid ? 'Automatic backup is on — changes are backed up shortly after you make them.'
					: 'Automatic backup is paused until you renew access (Google limits access to 1 hour at a time).');
		el.innerHTML = headerHtml + `
		  <p>
			<strong style="color:var(--txt)">${esc(driveState.account.email)}</strong><br>
			Status: ${status}<br>
			Last backup: ${fmtDriveTime(driveState.lastBackupAt)}${pending}
		  </p>
		  <label style="display:flex;gap:8px;align-items:flex-start;font-size:12px;margin:0 0 4px;cursor:pointer">
			<input type="checkbox" id="chkDriveAuto" ${driveState.autoBackup ? 'checked' : ''} style="margin-top:2px">
			<span>Back up automatically after changes</span>
		  </label>
		  <p style="font-size:11px;margin:0 0 10px;opacity:.75">${auto}</p>
		  <div style="display:flex;gap:8px;margin-bottom:8px">
			<button class="bk-btn prim" id="btnDriveBackup" style="flex:1" ${syncing ? 'disabled' : ''}>Back up to Drive</button>
			<button class="bk-btn" id="btnDriveRestore" style="flex:1" ${syncing ? 'disabled' : ''}>Restore from Drive</button>
		  </div>
		  <button class="bk-btn" id="btnDriveDisconnect" style="width:100%">Disconnect</button>
		  ${errHtml}`;
		$('btnDriveBackup').addEventListener('click', () => backupToDrive());
		$('btnDriveRestore').addEventListener('click', restoreFromDrive);
		$('btnDriveDisconnect').addEventListener('click', disconnectDrive);
		$('chkDriveAuto').addEventListener('change', e => {
		  driveState.autoBackup = e.target.checked; driveState.backedUpVersion = null; saveDriveMeta(); renderDriveCard();
		});
		return;
	  }

	  el.innerHTML = headerHtml + `
		<p>Keep a copy of your notes, folders, tasks, achievement plans, and expense trackers in your own Google Drive — in a hidden app folder only Pencraft can read. Back up from one device and restore on another; backups from two devices are merged, never overwritten.</p>
		<button class="bk-btn prim" id="btnConnectDrive">Connect Google Drive</button>
		${errHtml}`;
	  $('btnConnectDrive').addEventListener('click', connectDrive);
	}

	const _origOpenBackupPanelForDrive = openBackupPanel;
	openBackupPanel = function() {
	  _origOpenBackupPanelForDrive();
	  renderDriveCard();
	};
	
	
