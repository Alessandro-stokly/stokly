// STOKLY — archivio locale (IndexedDB).
// I dati restano solo su questo dispositivo. Ogni operazione che tocca più
// archivi usa un'unica transazione: si salva tutto oppure niente.

import { COST_SOURCES, DATA_SCHEMA_VERSION, DEFAULT_PREFS, UserError } from './core.js';
import { MIGRATIONS } from './migrations.js';
import { appendHistory, diffPrices } from './priceHistory.js';

export const DB_NAME = 'stokly-db';
export const DEMO_DB_NAME = 'stokly-db-demo';
// Versione della struttura di IndexedDB (archivi e indici). Resta 1 apposta: i dati si aggiornano
// con le migrazioni di migrations.js (schema dei dati), senza cambiare la versione di IndexedDB,
// così la 1.0.0 continua a poter aprire l'archivio se si torna indietro.
export const DB_VERSION = 1;
export const MAX_PHOTOS = 4;

export const ALL_STORES = ['products', 'sales', 'expenses', 'photos', 'settings'];

// Errori dell'archivio: il messaggio è già scritto per l'utente (UserError); `cause` conserva l'errore tecnico originale.
export class StorageError extends UserError {
  constructor(message, cause) {
    super(message, cause);
    this.name = 'StorageError';
  }
}

export function friendlyError(error) {
  if (error instanceof StorageError) return error;
  const name = error?.name ?? '';
  if (name === 'QuotaExceededError') {
    return new StorageError('Memoria del dispositivo esaurita. Libera spazio o rimuovi qualche foto, poi riprova.', error);
  }
  if (name === 'ConstraintError') return new StorageError('Esiste già un elemento uguale: nessun dato è stato modificato.', error);
  if (name === 'InvalidStateError' || name === 'SecurityError') {
    return new StorageError('Il browser non permette di salvare. Se sei in navigazione privata, apri STOKLY in una finestra normale.', error);
  }
  // Qualunque altro errore del browser: niente testo tecnico all'utente (resta in `cause`, e quindi nella console).
  const generic = new StorageError('L’operazione sui dati non è riuscita. Riprova; se succede ancora, chiudi e riapri STOKLY.', error);
  generic.code = 'generico';
  return generic;
}

export function newId(prefix) {
  const random = globalThis.crypto?.randomUUID?.()
    ?? Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${random}`;
}

// Trasforma una richiesta IndexedDB in una Promise.
export const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

// Struttura di IndexedDB: le versioni future aggiungeranno nuovi blocchi qui,
// senza cancellare i dati esistenti. (I dati si aggiornano con migrations.js.)
function upgrade(db, oldVersion) {
  if (oldVersion < 1) {
    const products = db.createObjectStore('products', { keyPath: 'id' });
    products.createIndex('createdAt', 'createdAt');
    const sales = db.createObjectStore('sales', { keyPath: 'id' });
    sales.createIndex('productId', 'productId', { unique: true }); // una sola vendita per articolo
    sales.createIndex('date', 'date');
    db.createObjectStore('expenses', { keyPath: 'id' });
    db.createObjectStore('photos', { keyPath: 'productId' });
    db.createObjectStore('settings', { keyPath: 'key' });
  }
}

/**
 * Apre l'archivio e, se i dati sono di uno schema più vecchio, li aggiorna.
 * beforeMigrate(database) viene chiamata prima di toccare dati esistenti (serve per la copia di sicurezza):
 * se lancia un errore la migrazione non parte e i dati restano com'erano.
 */
export async function openDatabase(name = DB_NAME, { beforeMigrate } = {}) {
  const database = await openRaw(name);
  try {
    database.migration = await database.ensureSchema({ beforeMigrate });
  } catch (error) {
    database.close();
    throw friendlyError(error);
  }
  return database;
}

const openRaw = (name) => openStore(name, DB_VERSION, upgrade);

/** Apre un archivio IndexedDB qualsiasi (anche quello delle copie di sicurezza) con la stessa gestione degli errori. */
export function openStore(name, version, upgradeFn) {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new StorageError('Questo browser non supporta il salvataggio locale (IndexedDB).'));
      return;
    }
    let request;
    try {
      request = indexedDB.open(name, version);
    } catch (error) {
      reject(friendlyError(error));
      return;
    }
    request.onupgradeneeded = (event) => upgradeFn(request.result, event.oldVersion);
    request.onblocked = () => reject(new StorageError('Chiudi le altre schede di STOKLY e riapri l’app.'));
    request.onerror = () => reject(friendlyError(request.error));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        globalThis.dispatchEvent?.(new Event('stokly:db-outdated'));
      };
      resolve(new Database(db));
    };
  });
}

export function deleteDatabase(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(friendlyError(request.error));
    request.onblocked = () => resolve(); // verrà eliminato appena le altre schede si chiudono
  });
}

export const now = () => new Date().toISOString();

// Segna il momento dell'ultima modifica e quante ce ne sono dall'ultimo backup (promemoria del backup).
async function touch(settings) {
  const record = await done(settings.get('preferences'));
  const current = { ...DEFAULT_PREFS, ...record?.value };
  await done(settings.put({
    key: 'preferences',
    value: { ...current, lastChangeAt: now(), changesSinceBackup: (current.changesSinceBackup || 0) + 1 },
  }));
}

export class Database {
  constructor(db) {
    this.db = db;
    this.migration = { migrated: false };
  }

  /* ---- schema dei dati e migrazioni ---------------------------------- */

  async getSetting(key) {
    return this.transaction(['settings'], 'readonly', (s) => done(s.settings.get(key)));
  }

  // Controlla lo schema dei dati e, se serve, esegue le migrazioni in un'unica transazione.
  async ensureSchema({ beforeMigrate } = {}) {
    const record = await this.getSetting('schema');
    const stored = record?.version ?? null;
    if (stored === DATA_SCHEMA_VERSION) return { migrated: false, version: stored };
    if (stored !== null && stored > DATA_SCHEMA_VERSION) {
      throw new StorageError('I dati sono stati salvati da una versione più recente di STOKLY. Aggiorna l’app prima di aprirli.');
    }
    const counts = await this.countAll();
    const hasData = counts.products + counts.sales + counts.expenses + counts.photos > 0;
    if (!hasData) { // archivio vuoto (o solo preferenze): niente da migrare
      await this.transaction(['settings'], 'readwrite', (s) => done(s.settings.put({
        key: 'schema', version: DATA_SCHEMA_VERSION, createdAt: now(), from: null,
      })));
      return { migrated: false, fresh: true, version: DATA_SCHEMA_VERSION };
    }
    // Dati esistenti senza il segnaposto dello schema = STOKLY 1.0.0 (schema 1).
    const from = stored ?? 1;
    try {
      if (beforeMigrate) await beforeMigrate(this, { from, to: DATA_SCHEMA_VERSION });
    } catch (error) {
      const reason = error?.userFacing === true ? ` ${error.message}` : '';
      const failure = new StorageError(`Non riesco a salvare la copia di sicurezza prima dell’aggiornamento dei dati, quindi non li tocco.${reason}`, error);
      failure.code = 'no-safety-copy';
      throw failure;
    }
    try {
      return await this.migrate(from);
    } catch (error) {
      if (error?.userFacing === true && error.code !== 'generico') throw error; // messaggio già specifico
      throw new StorageError('Non sono riuscito ad aggiornare i dati alla nuova versione. I tuoi dati non sono stati modificati: riprova.', error);
    }
  }

  migrate(from) {
    const stamp = now();
    return this.transaction(['products', 'sales', 'settings'], 'readwrite', async (s) => {
      let [products, sales] = await Promise.all([done(s.products.getAll()), done(s.sales.getAll())]);
      const originalCounts = { products: products.length, sales: sales.length };
      const reports = [];
      for (const step of MIGRATIONS.filter((m) => m.from >= from)) {
        const result = step.run({ products, sales }, stamp);
        products = result.products;
        sales = result.sales;
        reports.push({ from: step.from, to: step.to, ...result.report });
      }
      await Promise.all([...products.map((p) => done(s.products.put(p))), ...sales.map((x) => done(s.sales.put(x)))]);
      const after = { products: await done(s.products.count()), sales: await done(s.sales.count()) };
      if (after.products !== originalCounts.products || after.sales !== originalCounts.sales) {
        throw new StorageError('Aggiornamento dei dati annullato: i conteggi non coincidono. I tuoi dati non sono stati modificati.');
      }
      const report = reports[reports.length - 1] ?? {};
      await done(s.settings.put({ key: 'schema', version: DATA_SCHEMA_VERSION, migratedAt: stamp, from, report }));
      return { migrated: true, from, version: DATA_SCHEMA_VERSION, report, at: stamp };
    });
  }

  countAll() {
    return this.transaction(ALL_STORES, 'readonly', async (s) => {
      const entries = await Promise.all(ALL_STORES.map(async (name) => [name, await done(s[name].count())]));
      return Object.fromEntries(entries);
    });
  }

  close() {
    this.db.close();
  }

  transaction(names, mode, work) {
    return new Promise((resolve, reject) => {
      let result;
      let failure = null;
      let tx;
      try {
        tx = this.db.transaction(names, mode);
      } catch (error) {
        reject(friendlyError(error));
        return;
      }
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure ?? friendlyError(tx.error));
      const stores = Object.fromEntries(names.map((n) => [n, tx.objectStore(n)]));
      const fail = (error) => {
        failure = friendlyError(error);
        try { tx.abort(); } catch { /* la transazione è già chiusa */ }
      };
      try {
        Promise.resolve(work(stores)).then((value) => { result = value; }, fail);
      } catch (error) {
        fail(error);
      }
    });
  }

  loadAll() {
    return this.transaction(['products', 'sales', 'expenses', 'settings'], 'readonly', async (s) => {
      const [products, sales, expenses, prefs, schema] = await Promise.all([
        done(s.products.getAll()), done(s.sales.getAll()), done(s.expenses.getAll()),
        done(s.settings.get('preferences')), done(s.settings.get('schema')),
      ]);
      return { products, sales, expenses, prefs: { ...DEFAULT_PREFS, ...prefs?.value }, schema: schema ?? null };
    });
  }

  savePrefs(changes) {
    return this.transaction(['settings'], 'readwrite', async (s) => {
      const record = await done(s.settings.get('preferences'));
      const value = { ...DEFAULT_PREFS, ...record?.value, ...changes };
      await done(s.settings.put({ key: 'preferences', value }));
      return value;
    });
  }

  getPhotos(productId) {
    return this.transaction(['photos'], 'readonly', async (s) => (await done(s.photos.get(productId)))?.items ?? []);
  }

  // photos: undefined = lascia le foto come sono.
  // Se cambia un prezzo, lo storico dell'articolo registra prima/dopo/data (solo modifiche reali).
  // Lo storico si legge sempre dall'archivio: un modulo con dati vecchi non può cancellarlo.
  saveProduct(product, photos, { origin = 'modifica' } = {}) {
    return this.transaction(['products', 'sales', 'photos', 'settings'], 'readwrite', async (s) => {
      const sale = await done(s.sales.index('productId').get(product.id));
      if (!sale && product.status === 'venduto') {
        throw new StorageError('Per segnare un articolo come venduto, registra la vendita.');
      }
      const existing = await done(s.products.get(product.id));
      const stamp = now();
      const entries = diffPrices(existing ?? null, product, { at: stamp, origin });
      const record = {
        ...product,
        status: sale ? 'venduto' : product.status,
        priceHistory: appendHistory(existing?.priceHistory, entries),
        updatedAt: stamp,
      };
      await done(s.products.put(record));
      if (photos !== undefined) {
        if (photos.length) await done(s.photos.put({ productId: product.id, items: photos.slice(0, MAX_PHOTOS) }));
        else await done(s.photos.delete(product.id));
      }
      await touch(s.settings);
      return record;
    });
  }

  // Elimina l'articolo insieme alle sue foto e all'eventuale vendita collegata.
  deleteProduct(id) {
    return this.transaction(['products', 'sales', 'photos', 'settings'], 'readwrite', async (s) => {
      const sale = await done(s.sales.index('productId').get(id));
      if (sale) await done(s.sales.delete(sale.id));
      await done(s.photos.delete(id));
      await done(s.products.delete(id));
      await touch(s.settings);
    });
  }

  // Ogni vendita conserva i costi di acquisto del momento in cui è registrata (vedi COST_SOURCES):
  //  - nuova vendita, o vendita spostata su un altro articolo → si fissano i costi attuali dell'articolo («registrato»);
  //  - modifica di una vendita esistente → i costi già salvati restano com'erano, anche se l'articolo nel frattempo è cambiato;
  //  - refreshCosts = true (scelta esplicita dell'utente) → si fissano di nuovo i costi attuali dell'articolo.
  saveSale(input, { refreshCosts = false } = {}) {
    return this.transaction(['products', 'sales', 'settings'], 'readwrite', async (s) => {
      const product = await done(s.products.get(input.productId));
      if (!product) throw new StorageError('L’articolo collegato non esiste più.');
      const linked = await done(s.sales.index('productId').get(input.productId));
      if (linked && linked.id !== input.id) throw new StorageError('Questo articolo ha già una vendita registrata.');

      const existing = await done(s.sales.get(input.id));
      if (existing && existing.productId !== input.productId) {
        // La vendita è stata spostata: l'articolo precedente torna disponibile.
        const previous = await done(s.products.get(existing.productId));
        if (previous) await done(s.products.put({ ...previous, status: existing.previousStatus, updatedAt: now() }));
      }

      const sameProduct = existing && existing.productId === input.productId;
      const statusBefore = product.status === 'venduto' ? 'pubblicato' : product.status;
      const hasSnapshot = sameProduct && COST_SOURCES.some((c) => c.id === existing.costSource);
      const costs = sameProduct && !refreshCosts
        ? (hasSnapshot
          ? {
            purchasePriceCents: existing.purchasePriceCents, purchaseFeesCents: existing.purchaseFeesCents,
            costSource: existing.costSource, costCapturedAt: existing.costCapturedAt,
          }
          // vendita scritta da una versione vecchia, senza costi salvati: costi attuali, ma solo «stimati»
          : {
            purchasePriceCents: product.purchasePriceCents ?? 0, purchaseFeesCents: product.purchaseFeesCents ?? 0,
            costSource: 'stimato', costCapturedAt: now(),
          })
        : {
          purchasePriceCents: product.purchasePriceCents ?? 0, purchaseFeesCents: product.purchaseFeesCents ?? 0,
          costSource: 'registrato', costCapturedAt: now(),
        };
      const sale = {
        ...input,
        ...costs,
        previousStatus: sameProduct ? existing.previousStatus : statusBefore,
        createdAt: existing?.createdAt ?? now(),
        updatedAt: now(),
      };
      await done(s.sales.put(sale));
      await done(s.products.put({ ...product, status: 'venduto', updatedAt: now() }));
      await touch(s.settings);
      return sale;
    });
  }

  // Elimina la vendita e rimette l'articolo nello stato che aveva prima.
  deleteSale(id) {
    return this.transaction(['products', 'sales', 'settings'], 'readwrite', async (s) => {
      const sale = await done(s.sales.get(id));
      if (!sale) return null;
      await done(s.sales.delete(id));
      const product = await done(s.products.get(sale.productId));
      if (product) await done(s.products.put({ ...product, status: sale.previousStatus, updatedAt: now() }));
      await touch(s.settings);
      return sale.previousStatus;
    });
  }

  saveExpense(expense) {
    return this.transaction(['expenses', 'settings'], 'readwrite', async (s) => {
      await done(s.expenses.put({ ...expense, updatedAt: now() }));
      await touch(s.settings);
    });
  }

  deleteExpense(id) {
    return this.transaction(['expenses', 'settings'], 'readwrite', async (s) => {
      await done(s.expenses.delete(id));
      await touch(s.settings);
    });
  }

  /* ---- Sostituzione dei dati e primitive a blocchi ------------------- */

  // Sostituisce tutto con dati già validati, in un'unica transazione (demo e dati piccoli).
  // Se qualcosa va storto, restano quelli di prima.
  replaceAll(data) {
    return this.transaction(ALL_STORES, 'readwrite', async (s) => {
      const requests = ALL_STORES.map((name) => done(s[name].clear()));
      for (const item of data.products) requests.push(done(s.products.add(item)));
      for (const item of data.sales) requests.push(done(s.sales.add(item)));
      for (const item of data.expenses) requests.push(done(s.expenses.add(item)));
      for (const item of data.photos ?? []) requests.push(done(s.photos.add(item)));
      requests.push(done(s.settings.put({ key: 'preferences', value: { ...DEFAULT_PREFS, ...data.preferences } })));
      requests.push(done(s.settings.put({ key: 'schema', version: DATA_SCHEMA_VERSION, createdAt: now(), from: null })));
      await Promise.all(requests);
    });
  }

  // Primo passo di un ripristino «a blocchi»: svuota tutto e scrive i dati senza foto, insieme a un
  // segnaposto che dice «ripristino in corso» (serve a tornare indietro se l'operazione si interrompe).
  replaceSmall(data, { marker = null, schemaVersion = DATA_SCHEMA_VERSION } = {}) {
    return this.transaction(ALL_STORES, 'readwrite', async (s) => {
      const requests = ALL_STORES.map((name) => done(s[name].clear()));
      for (const item of data.products) requests.push(done(s.products.add(item)));
      for (const item of data.sales) requests.push(done(s.sales.add(item)));
      for (const item of data.expenses) requests.push(done(s.expenses.add(item)));
      requests.push(done(s.settings.put({ key: 'preferences', value: { ...DEFAULT_PREFS, ...data.preferences } })));
      requests.push(done(s.settings.put({ key: 'schema', version: schemaVersion, createdAt: now(), from: null })));
      if (marker) requests.push(done(s.settings.put({ key: 'restore', ...marker })));
      await Promise.all(requests);
    });
  }

  // Legge al massimo `limit` record di un archivio dopo la chiave `after` (null = dall'inizio).
  // prefix: legge solo le chiavi testuali che iniziano così (serve alle copie di sicurezza).
  readBatch(store, after = null, limit = 25, prefix = null) {
    return this.transaction([store], 'readonly', (s) => new Promise((resolve, reject) => {
      const items = [];
      let lastKey = null;
      let range = null;
      if (prefix !== null) range = IDBKeyRange.bound(after ?? prefix, `${prefix}\uffff`, after !== null, false);
      else if (after !== null) range = IDBKeyRange.lowerBound(after, true);
      const request = s[store].openCursor(range);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) { resolve({ items, lastKey, done: true }); return; }
        items.push(cursor.value);
        lastKey = cursor.key;
        if (items.length >= limit) resolve({ items, lastKey, done: false });
        else cursor.continue();
      };
    }));
  }

  writeBatch(store, items) {
    return this.transaction([store], 'readwrite', (s) => Promise.all(items.map((item) => done(s[store].put(item)))));
  }

  // Elimina tutte le chiavi testuali che iniziano con `prefix`.
  deletePrefix(store, prefix) {
    return this.transaction([store], 'readwrite', (s) => done(s[store].delete(IDBKeyRange.bound(prefix, `${prefix}\uffff`))));
  }

  deleteKey(store, key) {
    return this.transaction([store], 'readwrite', (s) => done(s[store].delete(key)));
  }

  removeSetting(key) {
    return this.transaction(['settings'], 'readwrite', (s) => done(s.settings.delete(key)));
  }

  putSetting(record) {
    return this.transaction(['settings'], 'readwrite', (s) => done(s.settings.put(record)));
  }

  clearAll() {
    return this.transaction(ALL_STORES, 'readwrite', async (s) => {
      await Promise.all(ALL_STORES.map((name) => done(s[name].clear())));
      await done(s.settings.put({ key: 'schema', version: DATA_SCHEMA_VERSION, createdAt: now(), from: null }));
    });
  }
}
