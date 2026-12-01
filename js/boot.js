/* ═══════════════════════════════════════════════════════════════════════════════════════
 * js/boot.js — application loader
 *
 * Why a loader instead of plain <script src> tags?
 *   The app used to be ONE async function that ran to completion in a single task. Separate
 *   <script> fetches would let async continuations (e.g. runStartupValidation) interleave
 *   between files, before later files have defined the functions they call. So we:
 *     1. fetch every file in parallel (served from the service-worker cache when offline),
 *     2. run the first file (storage) and await IndexedDB hydration,
 *     3. run every remaining file synchronously, in manifest order, in the same task.
 *   Each file is run as a classic <script> with a //# sourceURL, so DevTools shows real file
 *   names, breakpoints persist, and stack traces point at js/<layer>/<file>.js:<line>.
 *
 * Debug helpers:   window.__PENCRAFT_BOOT__  →  { version, files:[…], failed, readyMs }
 * ═══════════════════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var M = self.PENCRAFT_MANIFEST;
  var boot = window.__PENCRAFT_BOOT__ = {
    version: M.version, files: [], failed: null, readyMs: null, fetchMs: null, hydrateMs: null, runMs: null, t0: performance.now()
  };

  var vEl = document.getElementById('appVersion');
  if (vEl) vEl.textContent = 'App version ' + M.version;   // lets you confirm which build is actually running
  console.info('Pencraft version', M.version);

  var lastError = null;
  window.addEventListener('error', function (e) { lastError = e; });

  function fetchText(path) {
    return fetch(path).then(function (r) {
      if (!r.ok) throw new Error(path + ' → HTTP ' + r.status);
      return r.text();
    });
  }

  function runScript(path, code) {
    var s = document.createElement('script');
    s.text = code + '\n//# sourceURL=' + new URL(path, document.baseURI).href;
    lastError = null;
    document.head.appendChild(s);          // executes synchronously
    s.parentNode.removeChild(s);
    if (lastError) {                       // script errors surface as window 'error' events
      var err = lastError.error || new Error(lastError.message);
      lastError = null;
      throw err;
    }
    boot.files.push(path);
  }

  async function main() {
    var texts = await Promise.all(M.js.map(fetchText));
    boot.fetchMs = Math.round(performance.now() - boot.t0);
    var tRun = performance.now();
    for (var i = 0; i < M.js.length; i++) {
      var path = M.js[i];
      try {
        runScript(path, texts[i]);
      } catch (err) {
        boot.failed = { file: path, error: err };
        console.error('Pencraft init failed in ' + path + ':', err);
        return;                            // same as before: a throw aborts the rest of init
      }
      if (path === M.storageGate) { var tH = performance.now(); await idbStorageReady; boot.hydrateMs = Math.round(performance.now() - tH); }   // only await in the loop; the rest runs in one task
    }
    boot.readyMs = Math.round(performance.now() - boot.t0);
    boot.runMs = boot.readyMs - boot.fetchMs - (boot.hydrateMs || 0);
  }

  main().catch(function (e) {
    boot.failed = boot.failed || { file: '(loader)', error: e };
    console.error('Pencraft init failed:', e);
  });
})();
