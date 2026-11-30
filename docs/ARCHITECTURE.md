# Pencraft architecture

Pencraft used to be one 11,800-line `index.html`. It is now split into **ordered modules** with identical behaviour
(verified; see “What was verified”). No build step, no framework.

## Layout

```
index.html            shell: <head>, <link> CSS, the markup (all panels/modals), loader <script>s
sw.js                 service worker (precache list comes from js/manifest.js)
css/NN-*.css          19 stylesheets, one per component group — ORDER IS SEMANTIC (cascade)
js/manifest.js        single source of truth for load order + cache version
js/boot.js            loader (see below)
js/config.js          Supabase URL / anon key, Google client id
js/storage/           IndexedDB layer, storage health banner, startup validation + Recovery Mode
js/app-core/          the app, grouped by component (state, notes, sidebar, folders, editor, io, home,
                      todo-maps, money-manager, vault, shell, startup, shared)
js/sync-supabase/     Google sign-in, per-record sync, delete propagation
js/sync-drive/        Google Drive snapshot backup
js/device-session/    Log Out & Clear Device
docs/MODULE-MAP.md    generated: every file’s functions, state, DOM ids, wraps, cross-file uses
tools/                static checks + generators (manifest, load order, DOM ids, module map, tsc config)
tests/                Playwright suite (169 tests), fake Supabase/Drive backends, benchmark — see tests/README.md
docs/QA-REPORT.md     what testing found, what was fixed, performance before/after, open issues
```

Every JS file starts with a header: purpose, old `index.html` line range and the **line offset** (so old stack
traces / bug reports map to the new file), what it defines, what it wraps, DOM ids it touches, and its React target.

## Boot sequence (and why there is a loader instead of plain `<script src>` tags)

All code is classic global-scope script, so files share state exactly like the old single closure did.
The old closure ran to completion in **one task**. Separate `<script>` fetches would let async work
(e.g. `runStartupValidation()`) resume between files, *before* later files define the functions it calls. So `boot.js`:

1. fetches every file in parallel (from the SW cache when offline);
2. runs `config.js` + `storage/idb-storage.js`, then awaits `idbStorageReady` (IndexedDB hydration);
3. runs every other file synchronously, in manifest order, in the same task.

Each file runs with `//# sourceURL`, so DevTools lists real files and breakpoints persist. If a file throws,
boot stops (as the old init did) and logs `Pencraft init failed in <file>`. Inspect `window.__PENCRAFT_BOOT__`.

## Conventions (unchanged)
- IndexedDB (`idbStorage`) is the source of truth; local saves never wait on the network.
- Vault data never goes to the cloud. Disconnect keeps local data; Log Out wipes it.
- Features are layered by wrapping functions (`const _orig = fn; fn = function(){ _orig(); … }`).
  Current wraps are listed in `docs/MODULE-MAP.md` → *Wrap inventory*. Order of files = order wraps are applied.
- Tasks/MAPs/trackers use content-snapshot dirty tracking.

## Quality gates (run before every deploy)
```bash
npm run lint    # manifest ↔ disk ↔ <link> order · load-time use of later-defined functions · DOM ids exist
npm test        # 169 end-to-end/integration tests
```
`check-load-order` exists because the old single closure got *function hoisting* for free: a load-time call into a
function defined in a later file now throws. It shipped once (boot crash when the saved view pointed at a deleted
folder); the lint catches the whole class.

## Rules for adding code
1. Put it in the layer/file that owns the concern; add new files to `js/manifest.js` at the right position.
2. A file may only use names defined in **earlier** files at load time. Calls inside functions/handlers are fine.
3. Untrusted HTML (imports, cloud pulls, Drive restores) goes through `sanitizeHtml()`; never `innerHTML` raw note content.
   Use `notePlain(n)` (cached, inert) instead of parsing `n.content` yourself.
4. Anything that renders a *list of notes* must stay paged (see `NOTE_LIST_PAGE`, `HOME_NOTE_PAGE`).
5. `npm run lint && npm test`, then bump `version` in `js/manifest.js` (names the service-worker cache).

## Conventions (unchanged)
- IndexedDB (`idbStorage`) is the source of truth; local saves never wait on the network.
- Vault data never goes to the cloud. Disconnect keeps local data; Log Out wipes it (now including snapshots).
- Features are layered by wrapping functions; the current wraps are listed in `docs/MODULE-MAP.md`.
- Tasks/MAPs/trackers use content-snapshot dirty tracking.

## React conversion path
Files map 1:1 to the “React target” column in `docs/MODULE-MAP.md`. Suggested order: `shared/utils` → store
slices (`app-state`, `note-store`, `folder-system`, `tasks-maps-data`) → leaf panels (calculator, calendar,
money manager) → sidebar/home → editor. Vault/sync *hooks* become selectors/middleware, not wrappers.

## Where behaviour differs from the original single file
The split itself changed nothing (byte-identical code, same UI behaviour — compared step by step against the
original). The QA pass afterwards deliberately changed behaviour to fix defects; every change, with its test, is in
`docs/QA-REPORT.md`. Structural differences: `storage/idb-storage.js` exposes `idbStorageReady` instead of using
top-level `await`; Supabase/Drive config lives in `js/config.js`; `sw.js` versions its cache from the manifest.
