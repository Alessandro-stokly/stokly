// STOKLY — copie di sicurezza interne.
// Prima di un ripristino o di un aggiornamento dei dati, STOKLY copia i dati attuali in un archivio
// separato («stokly-safety») dello stesso browser. Se qualcosa va storto si torna indietro.
//
// Attenzione: la copia sta nello stesso browser dei dati. Protegge da un ripristino sbagliato o da un
// aggiornamento fallito, NON da «cancella dati del sito» né dalla perdita del telefono: per quello serve
// il backup su file.

import { APP_VERSION } from './core.js';
import { ALL_STORES, StorageError, deleteDatabase, now, openStore } from './database.js';

export const SAFETY_DB = 'stokly-safety';
const KEEP = { migrazione: 2, ripristino: 2 }; // quante copie tenere per motivo (le più recenti)
const BATCH = { photos: 4, default: 100 };
const REASONS = { migrazione: 'Prima dell’aggiornamento dei dati', ripristino: 'Prima di un ripristino' };

export const reasonLabel = (reason) => REASONS[reason] ?? 'Copia di sicurezza';

// meta: una scheda per copia. records: i dati copiati, chiave «idCopia:archivio:chiave».
function upgrade(db) {
  db.createObjectStore('meta', { keyPath: 'id' });
  db.createObjectStore('records', { keyPath: 'rid' });
}

const openSafety = () => openStore(SAFETY_DB, 1, upgrade);
const keyOf = (store, value) => (store === 'photos' ? value.productId : store === 'settings' ? value.key : value.id);
const photoBytes = (value) => (value.items ?? []).reduce((n, item) => n + (typeof item === 'string' ? item.length : 0), 0);

/** Spazio libero stimato (null se il browser non lo dice). */
export async function freeSpace() {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return Number.isFinite(quota) && Number.isFinite(usage) ? quota - usage : null;
  } catch { return null; }
}

/** Dimensione approssimativa delle foto salvate (serve per sapere se c'è spazio per una copia). */
export async function photosBytes(db) {
  let bytes = 0;
  let after = null;
  for (;;) {
    const batch = await db.readBatch('photos', after, BATCH.photos);
    for (const record of batch.items) bytes += photoBytes(record);
    if (batch.done) break;
    after = batch.lastKey;
  }
  return bytes;
}

async function copyStore(db, safety, snap, store, onProgress, total) {
  let copied = 0;
  let bytes = 0;
  let after = null;
  for (;;) {
    const batch = await db.readBatch(store, after, BATCH[store] ?? BATCH.default);
    if (batch.items.length) {
      await safety.writeBatch('records', batch.items.map((value) => ({ rid: `${snap}:${store}:${keyOf(store, value)}`, snap, store, value })));
      copied += batch.items.length;
      if (store === 'photos') bytes += batch.items.reduce((n, v) => n + photoBytes(v), 0);
      onProgress?.({ store, copied, total });
    }
    if (batch.done) break;
    after = batch.lastKey;
  }
  return { copied, bytes };
}

const removeSnapshot = async (safety, id) => {
  await safety.deletePrefix('records', `${id}:`);
  await safety.deleteKey('meta', id);
};

async function allMeta(safety) {
  const { items } = await safety.readBatch('meta', null, 1000);
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function pruneSafetyCopies(safety) {
  const kept = {};
  for (const meta of await allMeta(safety)) {
    if (meta.status !== 'completa') { await removeSnapshot(safety, meta.id); continue; }
    kept[meta.reason] = (kept[meta.reason] ?? 0) + 1;
    if (kept[meta.reason] > (KEEP[meta.reason] ?? 1)) await removeSnapshot(safety, meta.id);
  }
}

/**
 * Copia i dati attuali (a blocchi, senza caricarli tutti in memoria) e controlla che la copia sia completa.
 * Restituisce la scheda della copia. Se non riesce, non lascia nulla a metà e lancia un errore chiaro.
 */
export async function createSafetyCopy(db, reason, { includePhotos = true, onProgress } = {}) {
  const safety = await openSafety();
  const id = `${Date.now().toString(36)}-${reason}`;
  try {
    const counts = await db.countAll();
    if (includePhotos && counts.photos) {
      const free = await freeSpace();
      const needed = await photosBytes(db);
      if (free !== null && free < needed * 1.1 + 5_000_000) {
        throw new StorageError('Non c’è abbastanza spazio sul dispositivo per la copia di sicurezza. Libera spazio oppure salva prima un backup su file.');
      }
    }
    // L'archivio 1.0.0 non ha il segnaposto dello schema: la sua copia resta marcata come schema 1.
    const schemaRecord = await db.getSetting('schema');
    const meta = {
      id, reason, createdAt: now(), appVersion: APP_VERSION, schemaVersion: schemaRecord?.version ?? 1,
      status: 'incompleta', includesPhotos: includePhotos, counts, copied: {}, bytes: 0,
    };
    await safety.writeBatch('meta', [meta]);

    for (const store of ALL_STORES) {
      if (store === 'photos' && !includePhotos) continue;
      const result = await copyStore(db, safety, id, store, onProgress, counts[store]);
      meta.copied[store] = result.copied;
      meta.bytes += result.bytes;
    }
    const after = await db.countAll();
    for (const store of ALL_STORES) {
      if (store === 'photos' && !includePhotos) continue;
      if (meta.copied[store] !== after[store]) {
        throw new StorageError('I dati sono cambiati mentre li copiavo. Non è successo nulla ai tuoi dati: riprova.');
      }
    }
    meta.status = 'completa';
    await safety.writeBatch('meta', [meta]);
    await pruneSafetyCopies(safety);
    return meta;
  } catch (error) {
    await removeSnapshot(safety, id).catch(() => {});
    throw error instanceof StorageError ? error : new StorageError('Non sono riuscito a salvare la copia di sicurezza. Libera un po’ di spazio sul dispositivo e riprova.', error);
  } finally {
    safety.close();
  }
}

/** Elenco delle copie complete, la più recente per prima. Un archivio assente = nessuna copia. */
export async function listSafetyCopies() {
  let safety;
  try { safety = await openSafety(); } catch { return []; }
  try {
    return (await allMeta(safety)).filter((m) => m.status === 'completa');
  } finally { safety.close(); }
}

export async function deleteSafetyCopy(id) {
  const safety = await openSafety();
  try { await removeSnapshot(safety, id); } finally { safety.close(); }
}

/** Elimina tutte le copie di sicurezza (usata quando l'utente cancella tutti i dati). */
export const deleteAllSafetyCopies = () => deleteDatabase(SAFETY_DB);

async function readAll(safety, id, store) {
  const out = [];
  let after = null;
  for (;;) {
    const batch = await safety.readBatch('records', after, 200, `${id}:${store}:`);
    out.push(...batch.items.map((row) => row.value));
    if (batch.done) break;
    after = batch.lastKey;
  }
  return out;
}

/** Rilegge una copia nello stato in cui era. L'app va ricaricata dopo (i dati possono essere di uno schema più vecchio). */
export async function restoreSafetyCopy(db, id, { onProgress } = {}) {
  const safety = await openSafety();
  try {
    const meta = (await allMeta(safety)).find((m) => m.id === id);
    if (!meta || meta.status !== 'completa') throw new StorageError('Questa copia di sicurezza non è più disponibile.');

    const products = await readAll(safety, id, 'products');
    const sales = await readAll(safety, id, 'sales');
    const expenses = await readAll(safety, id, 'expenses');
    const settings = await readAll(safety, id, 'settings');
    const preferences = settings.find((r) => r.key === 'preferences')?.value ?? {};
    await db.replaceSmall({ products, sales, expenses, preferences }, { schemaVersion: meta.schemaVersion });

    if (meta.includesPhotos) {
      let after = null;
      let copied = 0;
      for (;;) {
        const batch = await safety.readBatch('records', after, BATCH.photos, `${id}:photos:`);
        if (batch.items.length) {
          await db.writeBatch('photos', batch.items.map((row) => row.value));
          copied += batch.items.length;
          onProgress?.({ store: 'photos', copied, total: meta.counts.photos });
        }
        if (batch.done) break;
        after = batch.lastKey;
      }
    }
    return meta;
  } finally { safety.close(); }
}
