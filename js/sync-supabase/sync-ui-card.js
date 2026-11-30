/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/sync-supabase/sync-ui-card.js
 * Cloud Backup card in Backup & Sync panel
 *
 * Layer     : sync-supabase
 * Old file  : index.html lines 11096–11161   (old line = new line + +11084)
 * Functions : fmtSyncTime, renderCloudSyncCard
 * DOM ids   : btnConnectGoogle, btnSyncDisconnect, btnSyncNow, cloudSyncCard
 * React     : `<CloudSyncCard/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L11096–L11161) ── */
	/* ── Cloud Backup card in the Backup & Sync panel ── */
	function fmtSyncTime(ts) {
	  if (!ts) return 'Never';
	  return new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
	}
	function renderCloudSyncCard() {
	  const el = $('cloudSyncCard');
	  if (!el) return;

	  const headerHtml = `<h4>
		  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>
		  Cloud Backup
		</h4>`;

	  if (!sbClient) {
		el.innerHTML = headerHtml + `<p>Not configured yet — add your Supabase URL and anon key in the code to turn this on. Everything else in Pencraft works exactly the same either way.</p>`;
		return;
	  }

	  if (['connected', 'syncing', 'offline', 'sync_failed'].includes(syncState.status)) {
		const pendingCount = pendingSyncNotes().length;
		const syncedCount  = Math.max(0, syncableNotes().length - pendingCount);
		const statusLabel  = {
		  connected:   'Connected',
		  syncing:     'Syncing…',
		  offline:     'Offline — will resume automatically',
		  sync_failed: 'Sync failed — will retry',
		}[syncState.status];
		el.innerHTML = headerHtml + `
		  <p>
			<strong style="color:var(--txt)">${esc(syncState.account.email)}</strong><br>
			Status: ${esc(statusLabel)}<br>
			Last sync: ${fmtSyncTime(syncState.lastSyncAt)}<br>
			Synced notes: ${syncedCount} &nbsp;·&nbsp; Pending: ${pendingCount}
		  </p>
		  <div style="display:flex;gap:8px">
			<button class="bk-btn prim" id="btnSyncNow" style="flex:1">Sync Now</button>
			<button class="bk-btn" id="btnSyncDisconnect" style="flex:1">Disconnect</button>
		  </div>`;
		$('btnSyncNow').addEventListener('click', () => syncNow(false));
		$('btnSyncDisconnect').addEventListener('click', disconnectSync);
		return;
	  }

	  if (syncState.status === 'connecting') {
		el.innerHTML = headerHtml + `<p>Connecting…</p>`;
		return;
	  }

	  el.innerHTML = headerHtml + `
		<p>
		  Status: Not Connected<br>
		  Your notes are currently stored only on this device.
		</p>
		<p style="margin-bottom:8px">Sign in to:</p>
		<ul style="font-size:12px;color:var(--txt3);line-height:1.8;margin:0 0 12px 18px;padding:0">
		  <li>Backup your notes</li>
		  <li>Sync across multiple devices</li>
		  <li>Restore after reinstalling</li>
		  <li>Protect against device loss</li>
		</ul>
		<button class="bk-btn prim" id="btnConnectGoogle">Continue with Google</button>
		${syncState.error ? `<p style="color:var(--red);margin-top:8px">${esc(syncState.error)}</p>` : ''}`;
	  $('btnConnectGoogle').addEventListener('click', connectWithGoogle);
	}
	
