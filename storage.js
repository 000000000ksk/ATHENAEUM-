/**
 * @file js/core/storage.js
 * @role IndexedDB（athenaeum_db_v3）のCRUDラッパーと localStorage フォールバックキー定義
 * @depends なし
 * @provides DB_NAME, LS_FALLBACK, openNamedDB, idbTx, idbGetAll, idbPut, idbDelete, idbPutMany
 * @do-not-break DB_NAME(athenaeum_db_v3), store名(works, questions), LS_FALLBACK(athenaeum_v3_ls)
 */
"use strict";

/* === 3. PERSISTENCE === */
const DB_NAME = "athenaeum_db_v3", LS_FALLBACK = "athenaeum_v3_ls";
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
const idbPut = (db, s, i) => idbTx(db, s, "readwrite", st => { st.put(i); });
const idbDelete = (db, s, k) => idbTx(db, s, "readwrite", st => { st.delete(k); });
const idbPutMany = (db, s, items) => idbTx(db, s, "readwrite", st => { items.forEach(i => st.put(i)); });

