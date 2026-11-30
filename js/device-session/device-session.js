/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/device-session/device-session.js
 * Log Out & Clear Device + risk assessment
 *
 * Layer     : device-session
 * Old file  : index.html lines 11719–11792   (old line = new line + +11706)
 * Functions : computeLogoutRisk, logoutAndClearDevice
 * State     : btnLogoutDeviceEl
 * DOM ids   : btnLogoutDevice
 * React     : `useDeviceSession()` + `<LogoutDialog/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L11719–L11792) ── */
	/* LOGOUT FUNCTION */
	
	async function computeLogoutRisk() {
	  const vaultNoteCount   = notes.filter(n => noteIsVaulted(n)).length;
	  const vaultFolderCount = folders.filter(f => folderInVaultChain(f.id)).length;
	  const hasVaultContent  = vaultNoteCount > 0 || vaultFolderCount > 0;
	  const isConnected = typeof sbClient !== 'undefined' && !!sbClient && !!(syncState && syncState.account);

	  let pendingCount;
	  if (isConnected && typeof pendingSyncNotes === 'function') {
		pendingCount =
		  pendingSyncNotes().length + pendingSyncFolders().length +
		  pendingSyncTasks().length + pendingSyncMaps().length + pendingSyncTrackers().length;
	  } else {
		pendingCount = notes.length + folders.length + tasks.length + maps.length + trackers.length;
	  }
	  return { hasVaultContent, vaultNoteCount, vaultFolderCount, pendingCount, isConnected };
	}

	async function logoutAndClearDevice() {
	  // Save whatever's being actively edited before we assess risk or sync.
	  if (typeof dirty !== 'undefined' && dirty && typeof commitSave === 'function') commitSave();

	  const risk = await computeLogoutRisk();

	  let msg;
	  if (risk.isConnected) {
		msg =
		  `Log out and clear this device?\n\n` +
		  `Your synced notes, folders, tasks, achievement plans, and expense trackers are safe in your account — ` +
		  `signing back in with Google will bring them back.\n\n`;
		if (risk.hasVaultContent) {
		  msg +=
			`⚠ Your Vault is never backed up to the cloud, by design. ${risk.vaultNoteCount} note(s) and ` +
			`${risk.vaultFolderCount} folder(s) in it will be permanently deleted and cannot be recovered.\n\n`;
		}
		msg += `If you're offline right now, anything not already synced will be lost too. This device's local copy will be wiped completely.`;
	  } else {
		msg =
		  `Log out and clear this device?\n\n` +
		  `⚠ You're not connected to cloud backup right now. Nothing here is backed up anywhere — ` +
		  `all ${risk.pendingCount} item(s) on this device (notes, folders, tasks, plans, trackers, and anything ` +
		  `in the Vault) will be permanently deleted with no way to recover them.`;
	  }
	  if (!confirm(msg)) return;
	  if (prompt('Type LOGOUT to confirm — this cannot be undone:') !== 'LOGOUT') return;

	  toast('Logging out…', 'info');

	  if (risk.isConnected && typeof syncNow === 'function') {
		try { await syncNow(false); } catch (e) { console.warn('[Logout] final sync failed, continuing anyway', e); }
	  }

	  try {
		if (typeof sbClient !== 'undefined' && sbClient && syncState && syncState.account) {
		  await sbClient.auth.signOut();
		}
	  } catch (e) { console.warn('[Logout] Supabase sign-out failed', e); }

	  try {
		if (typeof driveAccessToken !== 'undefined' && driveAccessToken && typeof disconnectDrive === 'function') {
		  disconnectDrive();
		}
	  } catch (e) { console.warn('[Logout] Drive disconnect failed', e); }

	  try { await idbStorage.clear(); } catch (e) { console.warn('[Logout] idbStorage clear failed', e); }
	  try { localStorage.clear(); } catch (e) { console.warn('[Logout] localStorage clear failed', e); }

	  location.reload();
	}

	const btnLogoutDeviceEl = $('btnLogoutDevice');
	if (btnLogoutDeviceEl) btnLogoutDeviceEl.addEventListener('click', logoutAndClearDevice);

