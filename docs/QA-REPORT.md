# QA report — tests, defects, performance

**Method:** 219 automated tests (Playwright, headless Chromium) over every area of the app, static analysis
(TypeScript `checkJs`, load-order / DOM-id / manifest lints), a CPU-profiled benchmark at 500 / 2 000 / 5 000 notes,
and an original-vs-new behavioural diff. Result: **219 / 219 passing**; original-vs-new UI parity: identical on all
20 compared steps.

## Defects found and fixed

### Security / privacy
| # | Defect | Fix |
|---|--------|-----|
| 1 | **Stored XSS.** Note HTML was parsed with a detached `<div>.innerHTML` (`plain()`), fired `onerror`/`onload` handlers, and `openNote` assigned raw HTML to the editor. Reachable via Markdown/DOCX import, cloud pulls and Drive restores. | `plain()` uses an inert `<template>`; new `sanitizeHtml()` applied on open, import, cloud pull and Drive merge. |
| 2 | Print/PDF export wrote raw note HTML (incl. `<script>`) into a **same-origin popup**. | Content sanitised before embedding. |
| 3 | **Vault notes visible on Home** while locked (root-level notes bypassed the vault filter). | Home filters `noteIsVaulted`. |
| 4 | Vault notes **flashed in the sidebar list on every startup** until the next re-render. | List re-rendered after vault hooks install. |
| 5 | A vaulted note open in the editor **stayed readable after locking**. | Locking closes it (saving first). |
| 6 | **Export All included Vault notes while locked** (and trashed notes). | Locked vault notes and trash excluded from every bulk export. |
| 7 | Moving a **folder** to the Vault left its notes (and subfolders) **in the cloud**. | Whole subtree removed from Supabase. |
| 8 | `idbStorage.clear()` wiped only `kv`; **snapshots survived Log Out / account switch** and Recovery Mode could offer the previous account's notes to the next user. | `clear()` also empties snapshots and all shadow keys. |
| 9 | Vault unlock allowed **unlimited guesses**. | 5 failures → persisted, escalating lock (30 s … 15 min), survives reload. |

### Correctness / data loss
| # | Defect | Fix |
|---|--------|-----|
| 10 | **Regression introduced by the file split** (found by the new tests): a saved view pointing at a deleted folder crashed boot (`updateSbNavState is not defined`) because function hoisting no longer spans files. | Helpers moved before `initial-load.js`; `tools/check-load-order.js` now catches the whole class. |
| 11 | Account-switch prompt shown **twice** (`INITIAL_SESSION` and `getSession()` both ran the owner check). | Concurrent checks share one run. |
| 12 | Closing/reloading right after an edit could **lose the last write** — the older IndexedDB value beat the newer shadow copy. | Sequence markers; the shadow wins when IDB never confirmed. Small keys (tasks, vault, sync owner) are shadowed too. |
| 13 | Untitled multi-paragraph notes got titles/previews/search text like `firstsecond` (paragraph breaks dropped). | `plain()` keeps block breaks. |
| 14 | Folder **parent cycles hung the tab** (`folderPath`) or overflowed the stack; `moveFolderContentsTo` into a descendant created one; backups/sync could import them. | Cycle-safe walks, guard, and `repairFolderTree()` on load / pull / Drive merge (also re-roots orphans). |
| 15 | Priority sort ranked **Critical as Normal** (`PRIO_ORD[x] \|\| 2` with Critical = 0). | `??`. |
| 16 | Money Manager balance became **NaN** with a non-numeric amount. | Safe parse. |
| 17 | Tasks linked to MAP action items **by text**: identical items collided. | Linked by id (legacy tasks adopted). |
| 18 | `duplicateNote` shared the `tags` array with the original and copied sync bookkeeping. | Copied properly. |
| 19 | **Ctrl+B/I/U/S/N failed with Caps Lock on**; Ctrl+S in the title field opened the browser's Save dialog. | Case-insensitive; handled in title. |

## Performance (headless Chromium, ms; lower is better)
| Operation | 2 000 notes before → after | 5 000 notes before → after |
|---|---|---|
| Sidebar list render | 162 → 8 (20×) | 459 → 10 (45×) |
| Home screen render | 152 → 14 (11×) | 474 → 6 (83×) |
| Search, per keystroke | 283 → 8 (37×) | 756 → 13 (59×) |
| Open a note | 202 → 18 (11×) | 561 → 8 (68×) |
| Autosave (commit) | 186 → 58 (3×) | 351 → 51 (7×) |
| Boot with data | 1 058 → 471 | 1 671 → 496 |

What changed: per-note plain-text cache; sidebar list and Home render in pages of 150 / 120 with an
observer-driven "Show more"; title-sort keys and folder paths computed once per render; one filter pass instead of
two; opening a note no longer rewrites the whole notes array; bursts of `persist()` coalesce into one IndexedDB write.
Caveat: the *first* search after load pays a one-time text-extraction per note (cached afterwards).

Remaining cost: `persist()` still serialises **all** notes (≈20–50 ms at 2–5 k notes; the data is 3–7 MB). Fixing
that needs one IndexedDB record per note — a storage-format migration, deliberately not done here.

## Not changed — recommendations
1. **The Vault is access gating, not encryption.** Notes stay plaintext in IndexedDB/localStorage/snapshots;
   the password is a single unsalted SHA-256 (and so is the recovery answer). Real protection needs WebCrypto
   (PBKDF2/Argon2 + AES-GCM) with a migration.
2. **Supply chain:** five render-blocking CDN scripts in `<head>` without SRI; Supabase is the floating
   `@supabase/supabase-js@2`. Pin versions, add `integrity`, and lazy-load marked/mammoth/pdf.js/JSZip on first use.
3. **Sync design limits:** pull overwrites a note that is open in the editor (no conflict UI); `lastSyncAt` uses the
   local clock so skewed devices can miss updates; per-note sequential upserts make a first sync of thousands of
   notes slow (batch them); Drive restore overwrites matching items without comparing timestamps.
4. Your open **account-switching bug** was not touched. Item 11 fixes one real defect on that path (double prompt), but
   whether the session resolving to the first account is a *different* issue still needs the `getUser()` / auth-event
   trace you described. The fake backend in `tests/harness.js` can reproduce event sequences once you capture them.
5. Escape closes Todo/MAP/Money panels but not Backup/Stats/Settings; the Vault password field is not inside a `<form>`
   (browser warning); `nextListPrefix` repeats `z.` after `z` in alphabetic lists.
6. Not verified here: real Google OAuth/Drive, real Supabase + RLS policies, PDF/DOCX import, drag-and-drop, other browsers.

## Addendum — folder import
Importing a zip used to flatten everything: only `.md` entries were kept and each was filed into one folder, ignoring the
path. `importTree()` now rebuilds the directory hierarchy (any depth) for **zips**, a **folder chosen with the new
“Import a folder…” button**, and a **folder dropped onto the import dialog**. Hidden/system entries and non-Markdown files
are skipped (and counted in the toast); existing folders with the same name under the same parent are reused (case-insensitive),
Vault folders are never merged into; imports land inside the folder you are viewing. 15 tests cover it.

## Addendum — updates never reached the browser (found while debugging "folder import still flattens")
The folder-import code was correct (verified with zips made by Info-ZIP, with/without directory entries, Windows
backslash paths, Unicode names — through the real import dialog), but **users kept running the old code**. With a host
that sends `Cache-Control: max-age=600` (GitHub Pages) the service worker precached the *previous* deploy's files from the
HTTP cache, so even repeated reloads never picked up a new version. Fixed:
- precache and page loads bypass the HTTP cache (`cache:'reload'` / `'no-cache'`);
- registration uses `updateViaCache:'none'` (so `js/manifest.js`, imported by `sw.js`, is always revalidated);
- a page controlled by an older worker saves and reloads itself once the new worker takes over; update checks also run on
  focus and hourly;
- the running build is shown in the import dialog ("App version …") and logged to the console.
Four tests simulate a 10-minute-cache host: offline boot from the precache, deploy propagation, self-reload, version label.

## Addendum — Backup & Sync labels and Google Drive
- **Labels:** the local cards are now **Export** (zip of Markdown to your device) and **Import** (files, zip or folder).
  The Drive card uses **Back up to Drive** / **Restore from Drive** so the two can't be confused.
- **Drive sign-in:** a closed or blocked Google popup used to leave the card on "Connecting…" forever (and a failed *first*
  connect crashed the card). Errors now surface with a fix-it message; simultaneous requests share one popup; renewal
  hints the known account and skips the chooser; a 401 renews the token and retries once.
- **Two devices no longer overwrite each other:** if another device wrote to Drive since this one last did, its changes are
  merged (newest edit wins) before upload. A network/permission failure while reading the remote file aborts instead of
  overwriting it; only a *corrupt* file is replaced.
- **Backups no longer carry per-device sync bookkeeping** (`lastSyncedAt`) and tolerate malformed snapshots.
- **Automatic backup** after a quiet interval, only while Google access is valid (never opens a popup); toggle persisted.
- Setup guide for the Google Client ID: `docs/GOOGLE-DRIVE-SETUP.md`. **Still required from you:** a Client ID in
  `js/config.js` — until then the card says "Not set up yet".
- Limits kept (documented): Google tokens last 1 hour and can't be renewed silently without a server; deletions don't
  travel through Drive; real Google/Drive was not exercised (the tests use a fake Google and Drive).
