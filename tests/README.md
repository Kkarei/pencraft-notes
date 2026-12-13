# Tests

End-to-end + integration tests that drive the real app in headless Chromium (Playwright). Everything is
isolated: each test gets a fresh browser context (= fresh IndexedDB/localStorage).

```bash
npm i && npx playwright install chromium
npm test                    # all tests (≈4–5 min with 3 workers)
node tests/run.js Vault     # only tests whose "suite › name" contains "Vault"
npm run bench               # performance benchmark (500 / 2000 / 5000 notes)
npm run lint                # manifest + load-order + DOM-id static checks
```
Set `PW_CHROMIUM=/path/to/chrome` to use an existing Chromium. Needs Node 18+.

## How it works
- `harness.js` serves the project from a local static server and gives each test a `device()`:
  - CDN libs are replaced locally (JSZip, marked); Google Fonts etc. are blocked.
  - **Fake Supabase backend** (`FakeBackend`) with auth events (incl. `INITIAL_SESSION` like supabase-js v2),
    per-user RLS, failure injection (`failNext`) and *sharing between devices* to test multi-device sync.
  - **Fake Google Drive** + token client for backup/restore tests (pass `driveClientId`).
  - `dev.seed({notes, folders, tasks, maps, trackers})` loads data through the app's own persistence.
  - Page errors / `console.error` fail a test unless it sets `{ allowErrors: true }`.
- App code is global script, so tests call app functions directly (`createFolder()`, `syncNow()` …) for
  data-layer assertions and use real clicks/typing for UI flows.

## Coverage (219 tests)
Boot · Notes (CRUD, trash/archive/favorites, search, sort, autosave, migration, XSS) · Folders (tree, move/reorder
cycles, cascade delete, persistence) · Storage (IDB, shadow copy, snapshots, recovery, durability, 3000-note load) ·
Vault (setup, unlock limiter, recovery, privacy across every list/export/sync path) · Sync (push/pull/conflict/
delete/vault exclusion/multi-device/failure/offline/account switch) · Drive (backup/restore/failure/corrupt) ·
Device session (logout) · Import/Export (md/txt/zip/doc/print, round-trip, sanitising) · Service worker (offline boot, deploy propagation, self-update) · Drive sign-in / merge / auto-backup / card · Folder import (nested zips, folder picker, dropped folders, hidden files, reuse, vault safety, 600-note tree) · Tasks · MAPs · Money
Manager · UI (selection, home, editor formatting, auto-lists, tables, calculator, themes, panels, shortcuts) ·
Regressions.

## Not covered (needs real services / manual check)
Real Google OAuth + Drive and real Supabase/RLS · PDF/DOCX *import* (pdf.js/mammoth are not loaded in tests) ·
visual layout/pixel diffs · drag-and-drop gestures · cross-browser (Chromium only) · screen readers.
