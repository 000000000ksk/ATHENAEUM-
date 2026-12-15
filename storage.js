/**
 * @file js/core/storage.js
 * @role IndexedDB（athenaeum_db_v3）のCRUDラッパー・永続保護(storage.persist)・localStorage フォールバックキー定義
 * @depends なし
 * @provides DB_NAME, LS_FALLBACK, openNamedDB, idbTx, idbGetAll, idbPut, idbDelete, idbPutMany,
 *           initStoragePersistence, requestStoragePersist, getStorageHealth, markBackupExported, bumpUnsavedEdits
 * @do-not-break DB_NAME(athenaeum_db_v3), store名(works, questions), LS_FALLBACK(athenaeum_v3_ls)
 */
"use strict";

/* === 3. PERSISTENCE === */
const DB_NAME = "athenaeum_db_v3", LS_FALLBACK = "athenaeum_v3_ls";
const LS_LAST_BACKUP = "athenaeum_last_backup_v1", LS_UNSAVED_EDITS = "athenaeum_unsaved_edits_v1";
let _persistedCache = null;

const bumpUnsavedEdits = (delta = 1) => {
  try {
    const cur = Number(localStorage.getItem(LS_UNSAVED_EDITS) || "0") || 0;
    localStorage.setItem(LS_UNSAVED_EDITS, String(Math.max(0, cur + delta)));
  } catch {}
};

const markBackupExported = () => {
  const now = new Date().toISOString();
  try {
    localStorage.setItem(LS_LAST_BACKUP, now);
    localStorage.setItem(LS_UNSAVED_EDITS, "0");
  } catch {}
  return now;
};

const initStoragePersistence = async () => {
  try {
    if (!navigator.storage || !navigator.storage.persisted) return null;
    const already = await navigator.storage.persisted();
    _persistedCache = !!already;
    if (!already && navigator.storage.persist) {
      const granted = await navigator.storage.persist();
      _persistedCache = !!granted;
    }
    return _persistedCache;
  } catch {
    return null;
  }
};

const requestStoragePersist = async () => {
  try {
    if (!navigator.storage || !navigator.storage.persist) return { supported: false, persisted: false };
    const granted = await navigator.storage.persist();
    _persistedCache = !!granted;
    return { supported: true, persisted: _persistedCache };
  } catch {
    return { supported: !!(navigator.storage && navigator.storage.persist), persisted: false };
  }
};

const getStorageHealth = async () => {
  const supported = !!(navigator.storage && navigator.storage.persisted);
  let persisted = _persistedCache;
  let usageBytes = null, quotaBytes = null;
  try {
    if (supported) persisted = !!(await navigator.storage.persisted());
    _persistedCache = persisted;
  } catch {}
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      if (typeof est?.usage === "number") usageBytes = est.usage;
      if (typeof est?.quota === "number") quotaBytes = est.quota;
    }
  } catch {}
  let lastBackupAt = null, unsavedEdits = 0;
  try {
    lastBackupAt = localStorage.getItem(LS_LAST_BACKUP) || null;
    unsavedEdits = Number(localStorage.getItem(LS_UNSAVED_EDITS) || "0") || 0;
  } catch {}
  return { supported, persisted, usageBytes, quotaBytes, lastBackupAt, unsavedEdits };
};

const openNamedDB = () => new Promise(res => {
  try {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains("works")) db.createObjectStore("works", { keyPath:"id" });
      if (!db.objectStoreNames.contains("questions")) db.createObjectStore("questions", { keyPath:"id" });
    };
    req.onsuccess = () => res(req.result); req.onerror = () => res(null);
  } catch { res(null); }
});
const idbTx = (db, store, mode, fn) => new Promise(res => {
  if (!db || !db.objectStoreNames.contains(store)) return res(null);
  try {
    const tx = db.transaction(store, mode), st = tx.objectStore(store), out = fn(st);
    if (out && "onsuccess" in out) { out.onsuccess = () => res(out.result); out.onerror = () => res(null); }
    else { tx.oncomplete = () => res(true); tx.onerror = () => res(null); }
  } catch { res(null); }
});
const idbGetAll = (db, s) => idbTx(db, s, "readonly", st => st.getAll()).then(r => r || []);
const idbPut = (db, s, i) => idbTx(db, s, "readwrite", st => { st.put(i); }).then(r => { if (r) bumpUnsavedEdits(1); return r; });
const idbDelete = (db, s, k) => idbTx(db, s, "readwrite", st => { st.delete(k); }).then(r => { if (r) bumpUnsavedEdits(1); return r; });
const idbPutMany = (db, s, items) => idbTx(db, s, "readwrite", st => { items.forEach(i => st.put(i)); });

// 起動時に静かに永続保護を確認・要求
if (typeof window !== "undefined") {
  setTimeout(() => { initStoragePersistence(); }, 0);
}
