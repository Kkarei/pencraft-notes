/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/storage/idb-storage.js
 * IndexedDB key-value store: cache, localStorage shadow, snapshots, write queue
 *
 * Layer     : storage
 * Old file  : index.html lines 4262–4574   (old line = new line + +4248)
 * State     : idbStorage
 * React     : Keep framework-free: a `storage` service. Expose through a `StorageProvider` + `useStoredValue(key)`.
 * EDITED    : Line 1: `const idbStorage = await (async function(){`  →  `let idbStorage; const idbStorageReady = (async function(){`
 * EDITED    : Line 312: `})();`  →  `})().then(function (api) { idbStorage = api; });`
 * EDITED    : Reason: top-level `await` cannot live in a classic script. js/boot.js awaits `idbStorageReady` before running the remaining files.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
/* ── begin original source (index.html L4262–L4574) ── */
let idbStorage; const idbStorageReady = (async function(){
  const DB_NAME  = 'pencraft_db';
  const DB_VER   = 2;
  const STORE    = 'kv';
  const SNAP_STORE = 'snapshots';
  const SNAP_MAX   = 8;
  const CRITICAL   = ['pencraft_v2', 'pencraft_folders_v1']; // keys with shadow copies
  const LEGACY_DB     = 'pencraft_kv';   // old pre-v2 database name
  const LEGACY_DB_VER = 1;

  const cache    = new Map();
  let db         = null;
  let idbOk      = false;
  let hydrateErr = null;
  let isFirstInstall = false;

  /* ── Open / upgrade the database ──
     PATCHED: no longer reaches into any other database from inside
     onupgradeneeded — that cross-database call was never awaited by
     anything, which is exactly what raced the app's own hydrate
     step. Store creation only; migration now happens later (see
     migrateLegacyDB below), fully awaited before hydrate finishes. */
  async function openDB() {
    if (db) return db;
    db = await new Promise((resolve, reject) => {
      const req = (window.indexedDB || self.indexedDB).open(DB_NAME, DB_VER);
      req.onupgradeneeded = ev => {
        const d = ev.target.result;
        if (!d.objectStoreNames.contains(STORE))      d.createObjectStore(STORE);
        if (!d.objectStoreNames.contains(SNAP_STORE)) d.createObjectStore(SNAP_STORE, { autoIncrement: true });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror   = () => reject(req.error);
    });
    return db;
  }

  /* ── Read all kv entries into cache ── */
  async function hydrateFromIDB(d) {
    await new Promise((res, rej) => {
      const tx  = d.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).openCursor();
      req.onsuccess = ev => {
        const c = ev.target.result;
        if (c) { cache.set(String(c.key), c.value); c.continue(); } else res();
      };
      req.onerror = () => rej(req.error);
    });
  }

  /* ── Write one key to IDB synchronously within a fresh transaction ── */
  async function idbPut(key, value) {
    const d = await openDB();
    await new Promise((res, rej) => {
      const tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = res;
      tx.onerror    = () => rej(tx.error);
    });
  }

  /* ── localStorage shadow for critical keys (belt-and-suspenders) ── */
  function lsShadowWrite(key, value) {
    if (!CRITICAL.includes(key) && String(value).length > 200000) return 0;   // small keys (tasks, vault, sync owner…) are shadowed too
    /* shadow_seq_<key> counts synchronous shadow writes; idb_seq_<key> is the last one IndexedDB confirmed.
       If they differ at startup, the tab died before the async IDB write landed (see Step 1b). */
    try {
      localStorage.setItem('shadow_' + key, value);
      const seq = (+localStorage.getItem('shadow_seq_' + key) || 0) + 1;
      localStorage.setItem('shadow_seq_' + key, String(seq));
      return seq;
    } catch { return 0; }
  }
  function lsShadowRead(key) {
    try { return localStorage.getItem('shadow_' + key); } catch { return null; }
  }

  /* ── NEW: fully-awaited migration from the old pencraft_kv database.
     Only ever called AFTER openDB() has already resolved, so `d` is
     a normal, fully-open connection here — never a versionchange
     transaction in progress. The caller awaits this before deciding
     whether notes are really missing. Old data is left in place in
     pencraft_kv even after a successful copy. ── */
  async function migrateLegacyDB(d) {
    const oldDb = await new Promise((resolve) => {
      const req = (window.indexedDB || self.indexedDB).open(LEGACY_DB, LEGACY_DB_VER);
      req.onsuccess = () => resolve(req.result);
      req.onerror   = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
    if (!oldDb) return false;
    if (!oldDb.objectStoreNames.contains('kv')) { oldDb.close(); return false; }

    const entries = await new Promise((resolve) => {
      const out = [];
      const req = oldDb.transaction('kv', 'readonly').objectStore('kv').openCursor();
      req.onsuccess = e => {
        const c = e.target.result;
        if (c) { out.push([c.key, c.value]); c.continue(); } else resolve(out);
      };
      req.onerror = () => resolve(out);
    });
    oldDb.close();
    if (!entries.length) return false;

    try {
      await new Promise((resolve, reject) => {
        const tx = d.transaction(STORE, 'readwrite');
        const st = tx.objectStore(STORE);
        entries.forEach(([k, v]) => st.put(v, k));
        tx.oncomplete = resolve;
        tx.onerror    = () => reject(tx.error);
      });
    } catch (e) {
      console.error('[Storage] Legacy migration write failed:', e);
      return false;
    }
    entries.forEach(([k, v]) => cache.set(String(k), v));
    console.log('[Storage] Migrated', entries.length, 'keys from pencraft_kv');
    return true;
  }

  /* ── Snapshot ring-buffer ── */
  async function writeSnapshot(reason) {
    if (!idbOk) return;
    try {
      const d    = await openDB();
      const snap = {
        ts:        Date.now(),
        reason:    reason || 'autosave',
        noteCount: (cache.get('pencraft_v2') ? JSON.parse(cache.get('pencraft_v2')).length : 0),
        data: {
          notes:   cache.get('pencraft_v2')        || null,
          folders: cache.get('pencraft_folders_v1') || null,
          tasks:   cache.get('pencraft_tasks_v1')   || null,
          maps:    cache.get('pencraft_maps_v1')    || null,
          mm:      cache.get('pencraft_mm_v1')      || null,
        }
      };
      await new Promise((res, rej) => {
        const tx = d.transaction(SNAP_STORE, 'readwrite');
        const st = tx.objectStore(SNAP_STORE);
        st.add(snap);
        /* Prune old snapshots beyond SNAP_MAX */
        const curReq = st.openCursor();
        let count = 0;
        const keys = [];
        curReq.onsuccess = e => {
          const c = e.target.result;
          if (c) { keys.push(c.primaryKey); count++; c.continue(); }
          else {
            const toDel = keys.slice(0, Math.max(0, keys.length - SNAP_MAX));
            toDel.forEach(k => st.delete(k));
          }
        };
        tx.oncomplete = res;
        tx.onerror    = () => rej(tx.error);
      });
    } catch(e) { console.warn('Snapshot write failed:', e); }
  }

  /* ── Read all snapshots (newest first) ── */
  async function getSnapshots() {
    if (!idbOk) return [];
    try {
      const d = await openDB();
      return await new Promise((res, rej) => {
        const tx   = d.transaction(SNAP_STORE, 'readonly');
        const snaps = [];
        tx.objectStore(SNAP_STORE).openCursor(null, 'prev').onsuccess = e => {
          const c = e.target.result;
          if (c) { snaps.push({ key: c.primaryKey, ...c.value }); c.continue(); } else res(snaps);
        };
        tx.onerror = () => rej(tx.error);
      });
    } catch { return []; }
  }

  /* ── HYDRATE: the critical startup sequence.
     PATCHED: every step below is awaited, in order. There is no
     path where the rest of the app can read `cache` before this
     whole sequence — including legacy migration — has settled. ── */
  try {
    /* Step 1: open + read IDB */
    const d = await openDB();
    await hydrateFromIDB(d);
    idbOk = true;

    /* Step 1b: closing the tab right after an edit could lose the last IndexedDB write while the
       synchronous localStorage shadow already had it — and the older IDB value used to win.
       If the shadow is ahead of what IDB confirmed, the shadow is the newer data. */
    const shadowKeys = [];
    try { for (let i = 0; i < localStorage.length; i++) { const m = (localStorage.key(i) || '').match(/^shadow_seq_(.+)$/); if (m) shadowKeys.push(m[1]); } } catch {}
    for (const k of shadowKeys) {
      try {
        const sSeq = +(localStorage.getItem('shadow_seq_' + k) || 0), iSeq = +(localStorage.getItem('idb_seq_' + k) || 0);
        const sh = lsShadowRead(k);
        if (sh && sSeq > iSeq && cache.get(k) !== sh) {
          console.warn('[Storage] last write to', k, 'never reached IndexedDB — recovered from the shadow copy');
          cache.set(k, sh); await idbPut(k, sh);
        }
        if (sSeq > iSeq) localStorage.setItem('idb_seq_' + k, String(sSeq));
      } catch {}
    }

    /* Step 2: if notes are missing, try the old pencraft_kv database.
       Fully awaited — this either finishes the copy or confirms
       there was nothing to copy before we move on. This replaces
       the old fire-and-forget migration that used to race step 1. */
    if (!cache.has('pencraft_v2')) {
      await migrateLegacyDB(d);
    }

    /* Step 3: migrate any remaining localStorage-only keys (legacy
       support, from an even older version that predates IndexedDB) */
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('pencraft') && !k.startsWith('shadow_') && !cache.has(k)) {
          const v = localStorage.getItem(k);
          if (v) { cache.set(k, v); try { await idbPut(k, v); } catch {} }
        }
      }
    } catch {}

    /* Step 4: still nothing? Fall back to the localStorage shadow.
       Only if that's ALSO empty do we call this a first install —
       and it's computed fresh from evidence every load, not a
       sticky flag that can be permanently wrong once set. */
    if (!cache.has('pencraft_v2')) {
      const shadow = lsShadowRead('pencraft_v2');
      if (shadow) {
        console.warn('[Storage] IDB empty but shadow exists — restoring from shadow');
        const shadowFolders = lsShadowRead('pencraft_folders_v1');
        cache.set('pencraft_v2', shadow);
        if (shadowFolders) cache.set('pencraft_folders_v1', shadowFolders);
        try { await idbPut('pencraft_v2', shadow); } catch {}
        if (shadowFolders) { try { await idbPut('pencraft_folders_v1', shadowFolders); } catch {} }
        hydrateErr = 'IDB was empty — restored from emergency backup. Your notes are safe.';
      } else {
        isFirstInstall = true;
      }
    }

  } catch(e) {
    idbOk = false;
    hydrateErr = 'IndexedDB could not be opened: ' + (e && e.message ? e.message : String(e));
    console.error('[Storage] IDB open failed:', e);
    /* Fall back: read from localStorage shadow for critical keys */
    try {
      for (const k of CRITICAL) {
        const s = lsShadowRead(k);
        if (s) cache.set(k, s);
      }
      /* Also scan plain localStorage for any pencraft_ keys */
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('pencraft') && !k.startsWith('shadow_') && !cache.has(k)) {
          cache.set(k, localStorage.getItem(k));
        }
      }
    } catch {}
  }

  /* ── Request persistent storage (prevents OS from evicting our IDB) ── */
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().then(granted => {
      if (!granted) console.warn('[Storage] Persistent storage not granted — IDB may be evicted under pressure.');
    }).catch(() => {});
  }

  /* ── Async write queue ── */
  let writeQ = Promise.resolve();
  /* Only the newest value per key needs to reach IndexedDB: a burst of persist() calls (bulk import,
     sync loops, rapid edits) used to write the whole multi-MB notes array once per call. */
  const pendingWrites = new Map();   // key -> { value, seq }
  function queueWrite(key, value) {
    const seq = lsShadowWrite(key, value); // always write shadow synchronously
    if (!idbOk) return;
    const alreadyQueued = pendingWrites.has(key);
    pendingWrites.set(key, { value, seq });
    if (alreadyQueued) return;       // the queued job will pick up the newest value
    writeQ = writeQ.then(async () => {
      const job = pendingWrites.get(key); pendingWrites.delete(key);
      if (!job) return;              // cancelled by removeItem()/clear()
      try {
        await idbPut(key, job.value);
        /* only record the confirmation while the shadow still exists (clear()/removeItem() may have run meanwhile) */
        if (job.seq && localStorage.getItem('shadow_' + key) !== null) { try { localStorage.setItem('idb_seq_' + key, String(job.seq)); } catch {} }
      } catch(e) {
        console.error('[Storage] IDB write failed for key', key, e);
        const msg = '[Storage] Storage write failed — your changes may not be saved. ' + (e && e.message ? e.message : '');
        setTimeout(() => {
          if (typeof window.__pcShowHealthBanner === 'function') window.__pcShowHealthBanner(msg);
          else console.warn(msg);
        }, 0);
      }
    });
  }
  function queueDelete(key) {
    pendingWrites.delete(key);
    try { localStorage.removeItem('shadow_' + key); localStorage.removeItem('shadow_seq_' + key); localStorage.removeItem('idb_seq_' + key); } catch {}
    if (!idbOk) return;
    writeQ = writeQ.then(async () => {
      try {
        const d = await openDB();
        await new Promise((res, rej) => {
          const tx = d.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).delete(key);
          tx.oncomplete = res; tx.onerror = () => rej(tx.error);
        });
      } catch(e) { console.warn('[Storage] IDB delete failed:', e); }
    });
  }

  const DATA_KEYS = new Set(['pencraft_v2', 'pencraft_folders_v1', 'pencraft_tasks_v1', 'pencraft_maps_v1', 'pencraft_mm_v1']);
  let dataVersion = 0;

  return {
    /* Public API — identical surface to before, nothing downstream needs to change */
    getItem(k)      { return cache.has(k) ? cache.get(k) : null; },
    setItem(k, v)   { const s = String(v); cache.set(k, s); if (DATA_KEYS.has(k)) dataVersion++; queueWrite(k, s); },
    removeItem(k)   { cache.delete(k); if (DATA_KEYS.has(k)) dataVersion++; queueDelete(k); },
    /* Bumps whenever notes/folders/tasks/MAPs/trackers are written — lets Drive auto-backup notice changes
       without wrapping persist() once more. */
    get dataVersion() { return dataVersion; },
    get length()    { return cache.size; },
    key(i)          { return Array.from(cache.keys())[i] ?? null; },
    clear()         {
      cache.clear(); pendingWrites.clear();
      try { Object.keys(localStorage).filter(k => /^(shadow_|idb_seq_)/.test(k)).forEach(k => localStorage.removeItem(k)); } catch {}
      if (!idbOk) return;
      writeQ = writeQ.then(async () => {
        try {
          const d = await openDB();
          await new Promise((res, rej) => {
            /* Snapshots are full copies of the notes — wiping only `kv` left the previous account's data
               behind (and Recovery Mode would offer it to the next person to sign in). */
            const tx = d.transaction([STORE, SNAP_STORE], 'readwrite');
            tx.objectStore(STORE).clear();
            tx.objectStore(SNAP_STORE).clear();
            tx.oncomplete = res; tx.onerror = () => rej(tx.error);
          });
        } catch {}
      });
	  return writeQ;
    },
    /* Extended API used by the persistence layer ── */
    get hydrateErr()       { return hydrateErr; },
    get idbOk()            { return idbOk; },
    get isFirstInstall()   { return isFirstInstall; },
    markFirstInstallDone() { isFirstInstall = false; },
    writeSnapshot,
    getSnapshots,
  };
})().then(function (api) { idbStorage = api; });

