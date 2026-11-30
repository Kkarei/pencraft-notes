/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/sync-supabase/sync-auth.js
 * Owner tracking, Google sign-in, owner-mismatch handling
 *
 * Layer     : sync-supabase
 * Old file  : index.html lines 10836–10940   (old line = new line + +10823)
 * Functions : getSyncOwner, setSyncOwner, handleAuthenticatedUser, initSync, connectWithGoogle,
 *             disconnectSync
 * State     : SYNC_OWNER_KEY
 * React     : `useSyncAuth()`; owner mismatch → `<AccountSwitchDialog/>`.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L10836–L10940) ── */
	const SYNC_OWNER_KEY = 'pencraft_sync_owner_v1';

	function getSyncOwner() {
	  try { return idbStorage.getItem(SYNC_OWNER_KEY); } catch { return null; }
	}
	function setSyncOwner(userId) {
	  try { idbStorage.setItem(SYNC_OWNER_KEY, userId); } catch {}
	}

	/* supabase-js v2 emits INITIAL_SESSION *and* initSync() calls getSession() — both used to run the owner
	   check, so an account switch showed two confirm() prompts. Concurrent calls now share one run. */
	let _authRun = null;
	function handleAuthenticatedUser(userId, email) {
	  if (_authRun && _authRun.userId === userId) return _authRun.promise;
	  const promise = _handleAuthenticatedUser(userId, email).finally(() => { if (_authRun && _authRun.promise === promise) _authRun = null; });
	  _authRun = { userId, promise };
	  return promise;
	}
	async function _handleAuthenticatedUser(userId, email) {
	  const owner = getSyncOwner();
	  console.log('[Sync] signed in as', email, '| this device currently belongs to:', owner || '(nobody yet)');
	  if (owner && owner !== userId) {
		console.log('[Sync] owner mismatch — prompting to switch');
		const risk = await computeLogoutRisk();
		let msg =
		  `Signed in as ${email}, but this device currently has local data from a different account.\n\n` +
		  `Continuing will clear this device and load ${email}'s notes instead — nothing already synced is lost.\n\n`;
		if (risk.hasVaultContent) {
		  msg +=
			`⚠ This device's Vault is never backed up to the cloud. ${risk.vaultNoteCount} note(s) and ` +
			`${risk.vaultFolderCount} folder(s) in it belong to the previous account and will be permanently deleted.\n\n`;
		}
		msg += `Press OK to continue as ${email}, or Cancel to stay signed out and leave this device as it is.`;
		if (!confirm(msg)) {
		  console.log('[Sync] switch cancelled — signing back out');
		  await sbClient.auth.signOut();
		  syncState.account = null;
		  syncState.status  = 'not_connected';
		  updateSyncUiIfOpen();
		  return false;
		}
		console.log('[Sync] switch confirmed — clearing local app data (keeping the new session) and reloading');
		try { await idbStorage.clear(); } catch (e) { console.warn('[Sync] clear failed', e); }
		// Deliberately NOT clearing localStorage here — that would also wipe
		// the Supabase session we just established for the NEW account, forcing
		// a second manual "Continue with Google" click after reload.
		location.reload();
		return false;
	  }
	  console.log('[Sync] no mismatch — proceeding as', email);
	  setSyncOwner(userId);
	  return true;
	}

	/* ── Auth lifecycle ── */
	async function initSync() {
	  if (!sbClient) { renderCloudSyncCard(); return; }
	  loadSyncMeta();
	  sbClient.auth.onAuthStateChange(async (event, session) => {
		if (session && session.user) {
		  const ok = await handleAuthenticatedUser(session.user.id, session.user.email);
		  if (!ok) return;
		  syncState.account = { email: session.user.email };
		  if (syncState.status !== 'syncing') syncState.status = navigator.onLine ? 'connected' : 'offline';
		  updateSyncUiIfOpen();
		  if (event === 'SIGNED_IN') syncNow(true);
		} else {
		  syncState.account = null;
		  syncState.status  = 'not_connected';
		  updateSyncUiIfOpen();
		}
	  });
	  const { data } = await sbClient.auth.getSession();
	  if (data && data.session) {
		const ok = await handleAuthenticatedUser(data.session.user.id, data.session.user.email);
		if (ok) {
		  syncState.account = { email: data.session.user.email };
		  syncState.status  = navigator.onLine ? 'connected' : 'offline';
		}
	  }
	  updateSyncUiIfOpen();
	  window.addEventListener('online',  () => { if (syncState.account) syncNow(); });
	  window.addEventListener('offline', () => { if (syncState.account) { syncState.status = 'offline'; updateSyncUiIfOpen(); } });
	}

	async function connectWithGoogle() {
	  if (!sbClient) return;
	  syncState.status = 'connecting'; syncState.error = null;
	  updateSyncUiIfOpen();
	  const { error } = await sbClient.auth.signInWithOAuth({
		provider: 'google',
		options: {
		  redirectTo: window.location.href,
		  queryParams: { prompt: 'select_account' },
		},
	  });
	  if (error) {
		syncState.status = 'sync_failed';
		syncState.error  = error.message;
		updateSyncUiIfOpen();
	  }
	  // On success the page navigates to Google and back; onAuthStateChange
	  // above picks up the resulting session when it returns.
	}

	async function disconnectSync() {
	  if (!sbClient) return;
	  await sbClient.auth.signOut();
	  syncState.account = null;
	  syncState.status  = 'not_connected';
	  updateSyncUiIfOpen();
	  toast('Disconnected — your notes are still saved on this device', 'ok');
	}

