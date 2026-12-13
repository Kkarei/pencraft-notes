# Google Drive backup — setup

Pencraft can keep a copy of your data in a **hidden app folder in your own Google Drive** (only Pencraft can read it;
it does not show up in the normal Drive file list). For that Google needs to know *which app* is asking, which is the
"OAuth Client ID" below. It is free and takes about 10 minutes. The Client ID is not a secret (it is meant to be
visible in a web page); what protects your Drive is that Google asks *you* to approve the access.

## 1. Create the Client ID (Google Cloud Console)
Menu names in the console change from time to time — look for the words in **bold**.

1. Open <https://console.cloud.google.com/> and create a project (e.g. "Pencraft") or pick an existing one.
2. **APIs & Services → Library →** search **Google Drive API → Enable**.
   (Skipping this is the most common cause of "Drive API has not been used in project …".)
3. **OAuth consent screen** (also called *Google Auth Platform*): choose **External**, give the app a name
   ("Pencraft"), your e-mail as support/contact address, and save.
   - **Scopes:** add `…/auth/drive.appdata`, `…/auth/userinfo.email` and `…/auth/userinfo.profile`.
     (`drive.appdata` only allows access to this app's own hidden folder — nothing else in your Drive.)
   - **Audience / Publishing status:** while it says **Testing**, only the Google accounts you list under
     **Test users** can connect — add your own address. You can leave it in Testing for personal use; if you
     publish it, Google may show an "unverified app" notice depending on the scopes (as far as I know `drive.appdata`
     is classed as non-sensitive, but check the console's own message).
4. **Credentials → Create credentials → OAuth client ID →** type **Web application**.
   - **Authorized JavaScript origins:** the exact address people open the app at, e.g.
     `https://notes.example.com` (no path, no trailing slash). Add every address you use —
     `https://<user>.github.io` and your custom domain are *different* origins. For local testing add
     `http://localhost:8080` (match your port).
   - You do **not** need an "authorized redirect URI" (Pencraft uses Google's popup flow).
5. Copy the **Client ID** (ends in `.apps.googleusercontent.com`).

## 2. Put it in the app
Open `js/config.js` and replace the placeholder:

```js
const GOOGLE_CLIENT_ID = '1234567890-abcdefg.apps.googleusercontent.com';
```
Then bump `version` in `js/manifest.js` (so installed copies pick up the change) and deploy. The *Google Drive Sync*
card in **Backup & Sync** changes from "Not set up yet" to **Connect Google Drive**.

## 3. Connect
**Backup & Sync → Connect Google Drive**, choose your account, approve. If Google says the app isn't verified,
choose *Advanced → continue* (that is expected for your own app in Testing mode).

## How it behaves
- **Back up to Drive** uploads one file, `pencraft-backup.json`: notes, folders, tasks, MAPs and expense trackers.
  **Vault notes/folders are never included.**
- **Restore from Drive** *merges* the backup into this device (matching items are replaced by the Drive version;
  nothing already here is deleted). You are shown what it contains and asked first.
- **Two devices:** before uploading, Pencraft checks whether another device has written to Drive since this one last
  did; if so it merges that device's changes in first (newest edit wins), so devices don't overwrite each other.
  Tasks have no timestamp, so tasks you already have are never overwritten by this automatic merge.
  *Limit:* deletions don't travel through Drive — an item deleted on device A can come back if device B still has
  it and backs up later.
- **Automatic backup** (on by default, can be turned off): a short while after you stop changing things, Pencraft
  backs up by itself. Google only grants access for **1 hour** at a time and a web page can't renew it silently, so
  after an hour the card says automatic backup is *paused* — press **Back up to Drive** once (a quick Google window
  opens and closes) and it resumes. Pressing the button always works.
- **Disconnect** revokes Pencraft's access and forgets the account on this device; your notes stay here and the
  backup stays in your Drive until you remove it (Google Drive → Settings → *Manage apps* → Pencraft → delete hidden data).

## Troubleshooting
| What you see | Cause / fix |
|---|---|
| Card says "Not set up yet" | `GOOGLE_CLIENT_ID` is still the placeholder, or the old version is cached — check the version shown in the Import dialog. |
| Google window shows **Error 400: origin_mismatch** / "invalid request" | The page's address isn't in **Authorized JavaScript origins**. Add it exactly (scheme + host + port). |
| **"Access blocked … not completed the Google verification process"** | Publishing status is *Testing* and your account isn't a **Test user** — add it. |
| "The Google sign-in window was closed…" | The window was closed before finishing (or Google showed an error page — see the rows above). |
| "…blocked the Google sign-in window" | Allow pop-ups for this site; the connect/renew action must come from a click. |
| "The Google Drive API is not enabled…" | Step 1.2 — enable **Google Drive API** for the same project as the Client ID. |
| "Google access expired — press Back up to Drive" | Normal after an hour; press the button once. |
