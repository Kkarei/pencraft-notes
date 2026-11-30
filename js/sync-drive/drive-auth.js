/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/sync-drive/drive-auth.js
 * Google Drive config, state, token handling
 *
 * Layer     : sync-drive
 * Old file  : index.html lines 11444–11562   (old line = new line + +11427)
 * Functions : loadDriveMeta, saveDriveMeta, updateDriveUiIfOpen, initDriveSync,
 *             getDriveAccessToken, fetchDriveEmail, connectDrive, disconnectDrive,
 *             buildDriveSnapshot
 * State     : GOOGLE_CLIENT_ID, driveConfigured, DRIVE_FILE_NAME, DRIVE_META_KEY, driveState,
 *             driveTokenClient, driveAccessToken, driveAccessTokenExpiry
 * DOM ids   : backupPanel
 * React     : `useDriveAuth()`.
 * EDITED    : Line 3: GOOGLE_CLIENT_ID moved verbatim to js/config.js
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L11444–L11562) ── */
	/* GOOGLE DRIVE FUNCTION */
	
	/* GOOGLE_CLIENT_ID now lives in js/config.js */
	const driveConfigured  = GOOGLE_CLIENT_ID !== 'YOUR_GOOGLE_CLIENT_ID';
	const DRIVE_FILE_NAME  = 'pencraft-backup.json';
	const DRIVE_META_KEY   = 'pencraft_drive_meta_v1';

	const driveState = {
	  status: driveConfigured ? 'not_connected' : 'unconfigured',
	  // unconfigured | not_connected | connecting | connected | syncing | sync_failed
	  account:      null,  // { email }
	  lastBackupAt: null,
	  error:        null,
	};

	let driveTokenClient       = null;
	let driveAccessToken       = null;
	let driveAccessTokenExpiry = 0;

	function loadDriveMeta() {
	  try {
		const raw = JSON.parse(idbStorage.getItem(DRIVE_META_KEY) || 'null');
		if (raw) {
		  driveState.lastBackupAt = raw.lastBackupAt || null;
		  if (raw.account) { driveState.account = raw.account; driveState.status = 'connected'; }
		}
	  } catch {}
	}
	function saveDriveMeta() {
	  try { idbStorage.setItem(DRIVE_META_KEY, JSON.stringify({ lastBackupAt: driveState.lastBackupAt, account: driveState.account })); } catch {}
	}

	function updateDriveUiIfOpen() {
	  if ($('backupPanel') && $('backupPanel').classList.contains('panel-open')) renderDriveCard();
	}

	function initDriveSync() {
	  if (!driveConfigured) { renderDriveCard(); return; }
	  loadDriveMeta();
	  (function waitForGis() {
		if (typeof google === 'undefined' || !google.accounts || !google.accounts.oauth2) {
		  setTimeout(waitForGis, 300);
		  return;
		}
		driveTokenClient = google.accounts.oauth2.initTokenClient({
		  client_id: GOOGLE_CLIENT_ID,
		  scope: 'https://www.googleapis.com/auth/drive.appdata email profile',
		  callback: () => {}, // replaced per-request in getDriveAccessToken()
		});
		renderDriveCard();
	  })();
	}

	/* Resolve a valid access token, reusing it while unexpired and only
	   prompting the user again once it's genuinely stale. */
	function getDriveAccessToken() {
	  return new Promise((resolve, reject) => {
		if (!driveTokenClient) { reject(new Error('Google Drive is still loading — try again in a moment')); return; }
		if (driveAccessToken && Date.now() < driveAccessTokenExpiry - 30000) { resolve(driveAccessToken); return; }
		driveTokenClient.callback = (resp) => {
		  if (resp.error) { reject(new Error(resp.error)); return; }
		  driveAccessToken       = resp.access_token;
		  driveAccessTokenExpiry = Date.now() + (resp.expires_in || 3600) * 1000;
		  resolve(driveAccessToken);
		};
		driveTokenClient.requestAccessToken({ prompt: 'select_account' });
	  });
	}

	async function fetchDriveEmail(token) {
	  try {
		const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
		  headers: { Authorization: `Bearer ${token}` },
		});
		if (!res.ok) return null;
		const info = await res.json();
		return info.email || null;
	  } catch { return null; }
	}

	async function connectDrive() {
	  if (!driveConfigured) return;
	  driveState.status = 'connecting'; driveState.error = null;
	  updateDriveUiIfOpen();
	  try {
		const token = await getDriveAccessToken();
		const email = await fetchDriveEmail(token);
		driveState.account = { email: email || 'Connected' };
		driveState.status  = 'connected';
		saveDriveMeta();
		toast('Google Drive connected ✓', 'ok');
	  } catch (e) {
		driveState.status = 'sync_failed';
		driveState.error  = e.message;
	  }
	  updateDriveUiIfOpen();
	}

	function disconnectDrive() {
	  if (driveAccessToken && typeof google !== 'undefined' && google.accounts && google.accounts.oauth2) {
		google.accounts.oauth2.revoke(driveAccessToken, () => {});
	  }
	  driveAccessToken = null; driveAccessTokenExpiry = 0;
	  driveState.account = null; driveState.status = 'not_connected'; driveState.error = null;
	  saveDriveMeta();
	  updateDriveUiIfOpen();
	  toast('Google Drive disconnected — your notes are still saved on this device', 'ok');
	}

	/* Same vault-exclusion logic as the Supabase side, for the same reason. */
	function buildDriveSnapshot() {
	  return {
		exportedAt: Date.now(),
		notes:   notes.filter(n => !noteIsVaulted(n)),
		folders: folders.filter(f => !folderInVaultChain(f.id)),
		tasks, maps, trackers,
	  };
	}

