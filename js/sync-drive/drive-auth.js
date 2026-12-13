/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/sync-drive/drive-auth.js
 * Google Drive config, state, token handling
 *
 * Layer     : sync-drive
 * Old file  : index.html lines 11444–11562   (old line = new line + +11427)
 * Functions : loadDriveMeta, saveDriveMeta, updateDriveUiIfOpen, driveErrorMessage, driveHttpError,
 *             initDriveSync, getDriveAccessToken, driveApi, fetchDriveEmail, connectDrive,
 *             disconnectDrive, buildDriveSnapshot
 * State     : driveConfigured, DRIVE_FILE_NAME, DRIVE_META_KEY, driveState, driveTokenClient,
 *             driveAccessToken, driveAccessTokenExpiry, driveTokenReq, driveTokenValid
 * DOM ids   : backupPanel
 * React     : `useDriveAuth()`.
 * EDITED    : Line 3: GOOGLE_CLIENT_ID moved verbatim to js/config.js
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin source ── */
	/* GOOGLE DRIVE — sign-in, token handling and the Drive REST helper.
	   Backup/restore/merge lives in drive-backup.js, the card in drive-ui.js.
	   How it fits together:
	   • Google's token flow gives a 1-hour access token and no refresh token (that needs a server). So
	     "connected" means "this device has been authorised before"; after an hour the next *click* renews
	     it (one quick popup, no account chooser). Anything automatic only runs while the token is valid. */

	/* GOOGLE_CLIENT_ID now lives in js/config.js */
	const driveConfigured  = GOOGLE_CLIENT_ID !== 'YOUR_GOOGLE_CLIENT_ID';
	const DRIVE_FILE_NAME  = 'pencraft-backup.json';
	const DRIVE_META_KEY   = 'pencraft_drive_meta_v1';

	const driveState = {
	  status: driveConfigured ? 'not_connected' : 'unconfigured',
	  // unconfigured | not_connected | connecting | connected | syncing | sync_failed
	  account:         null,  // { email }
	  lastBackupAt:    null,
	  error:           null,
	  autoBackup:      true,  // back up automatically after changes, while Google access is valid
	  remoteStamp:     0,     // exportedAt of the Drive file as this device last wrote/read it
	  backedUpVersion: null,  // idbStorage.dataVersion covered by the last backup (this session)
	};

	let driveTokenClient       = null;
	let driveAccessToken       = null;
	let driveAccessTokenExpiry = 0;
	let driveTokenReq          = null;   // the one in-flight token request, shared by every caller
	const driveTokenValid = () => !!driveAccessToken && Date.now() < driveAccessTokenExpiry - 30000;

	function loadDriveMeta() {
	  try {
		const raw = JSON.parse(idbStorage.getItem(DRIVE_META_KEY) || 'null');
		if (raw) {
		  driveState.lastBackupAt = raw.lastBackupAt || null;
		  driveState.autoBackup   = raw.autoBackup !== false;
		  driveState.remoteStamp  = raw.remoteStamp || 0;
		  if (raw.account) { driveState.account = raw.account; driveState.status = 'connected'; }
		}
	  } catch {}
	}
	function saveDriveMeta() {
	  try {
		idbStorage.setItem(DRIVE_META_KEY, JSON.stringify({
		  lastBackupAt: driveState.lastBackupAt, account: driveState.account,
		  autoBackup: driveState.autoBackup, remoteStamp: driveState.remoteStamp,
		}));
	  } catch {}
	}

	function updateDriveUiIfOpen() {
	  if ($('backupPanel') && $('backupPanel').classList.contains('panel-open')) renderDriveCard();
	}

	/* Turn Google/Drive error codes into something a person can act on. */
	function driveErrorMessage(code) {
	  switch (code) {
		case 'popup_closed':          return 'The Google sign-in window was closed before it finished.';
		case 'popup_failed_to_open':  return 'Your browser blocked the Google sign-in window — allow pop-ups for this site and try again.';
		case 'access_denied':         return 'Google access was not granted. Pencraft needs permission to use its hidden app-data folder in your Drive.';
		case 'unknown': case undefined: case '': return 'Google sign-in failed — please try again.';
		default: return `Google sign-in failed (${code}).`;
	  }
	}
	function driveHttpError(res, data, fallback) {
	  const e = (data && data.error) || {};
	  const reason = e.errors && e.errors[0] && e.errors[0].reason;
	  if (res.status === 401) return 'Google access expired — press “Back up to Drive” to renew it.';
	  if (reason === 'accessNotConfigured' || /has not been used|is disabled/i.test(e.message || ''))
		return 'The Google Drive API is not enabled for your Google Cloud project (see docs/GOOGLE-DRIVE-SETUP.md).';
	  if (res.status === 403 && reason === 'insufficientPermissions') return 'Pencraft does not have permission to use Drive appdata — disconnect and connect again.';
	  if (res.status === 403 && /rate|quota/i.test(reason || '')) return 'Google Drive is rate-limiting requests — try again in a minute.';
	  return e.message || fallback;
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
		  callback: () => {},   // replaced per request in getDriveAccessToken()
		  /* Fired when the popup is blocked or closed. Without this the promise never settled and the
		     card stayed on "Connecting…" forever. */
		  error_callback: (err) => { if (driveTokenReq) driveTokenReq.reject(new Error(driveErrorMessage(err && err.type))); },
		});
		renderDriveCard();
	  })();
	}

	/* Resolve a valid access token. Reuses it while unexpired; otherwise asks Google ONCE even if several
	   callers need one at the same time (a second request used to overwrite the first one's callback, leaving
	   it pending forever). Must be triggered by a click, or the browser may block the popup. */
	function getDriveAccessToken() {
	  if (driveTokenValid()) return Promise.resolve(driveAccessToken);
	  if (driveTokenReq) return driveTokenReq.promise;
	  if (!driveTokenClient) return Promise.reject(new Error('Google Drive is still loading — try again in a moment'));
	  const req = {};
	  req.promise = new Promise((resolve, reject) => { req.resolve = resolve; req.reject = reject; });
	  const timer = setTimeout(() => req.reject(new Error('Google sign-in timed out — please try again.')), 120000);
	  const finish = () => { clearTimeout(timer); if (driveTokenReq === req) driveTokenReq = null; };
	  req.promise.then(finish, finish);
	  driveTokenReq = req;
	  driveTokenClient.callback = (resp) => {
		if (resp.error) { req.reject(new Error(driveErrorMessage(resp.error))); return; }
		driveAccessToken       = resp.access_token;
		driveAccessTokenExpiry = Date.now() + (resp.expires_in || 3600) * 1000;
		req.resolve(driveAccessToken);
	  };
	  /* First time: let the user pick an account. Renewals: hint the known account and skip the chooser. */
	  const email = driveState.account && driveState.account.email;
	  const cfg = (email && email.includes('@')) ? { prompt: '', login_hint: email } : { prompt: 'select_account' };
	  try { driveTokenClient.requestAccessToken(cfg); } catch (e) { req.reject(e); }
	  return req.promise;
	}

	/* fetch() against the Drive API with the bearer token. A 401 means the token was revoked/expired early:
	   drop it and, for user-initiated calls (renew:true), get a new one and retry once. */
	async function driveApi(url, init = {}, opts = {}) {
	  const send = async () => {
		const token = await getDriveAccessToken();
		return fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } });
	  };
	  let res = await send();
	  if (res.status === 401) {
		driveAccessToken = null; driveAccessTokenExpiry = 0;
		if (opts.renew !== false) res = await send();
	  }
	  return res;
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
		driveState.backedUpVersion = null;
		saveDriveMeta();
		toast('Google Drive connected ✓', 'ok');
	  } catch (e) {
		driveState.status = driveState.account ? 'sync_failed' : 'not_connected';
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
	  driveState.remoteStamp = 0; driveState.backedUpVersion = null;
	  saveDriveMeta();
	  updateDriveUiIfOpen();
	  toast('Google Drive disconnected — your notes are still saved on this device', 'ok');
	}

	/* Same vault-exclusion logic as the Supabase side, for the same reason. Per-note sync bookkeeping
	   (lastSyncedAt) belongs to one device/account and is not part of a backup. */
	function buildDriveSnapshot() {
	  return {
		exportedAt: Date.now(),
		notes:   notes.filter(n => !noteIsVaulted(n)).map(({ lastSyncedAt, ...rest }) => rest),
		folders: folders.filter(f => !folderInVaultChain(f.id)),
		tasks, maps, trackers,
	  };
	}
