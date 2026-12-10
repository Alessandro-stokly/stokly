// STOKLY — archivio locale (IndexedDB).
// I dati restano solo su questo dispositivo. Ogni operazione che tocca più
// archivi usa un'unica transazione: si salva tutto oppure niente.

import {
  APP_VERSION, CATEGORIES, CONDITIONS, CURRENCIES, DEFAULT_PREFS, EXPENSE_CATEGORIES, MAX_CENTS, STATUSES,
  isValidISODate, todayISO,
} from './core.js';

export const DB_NAME = 'stokly-db';
export const DEMO_DB_NAME = 'stokly-db-demo';
export const DB_VERSION = 1;
export const BACKUP_FORMAT = 1;
export const MAX_PHOTOS = 4;

const ALL_STORES = ['products', 'sales', 'expenses', 'photos', 'settings'];

export class StorageError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'StorageError';
    this.cause = cause;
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
  return new StorageError(`Salvataggio non riuscito${error?.message ? `: ${error.message}` : '.'}`, error);
}

export function newId(prefix) {
  const random = globalThis.crypto?.randomUUID?.()
    ?? Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${random}`;
}

// Trasforma una richiesta IndexedDB in una Promise.
const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

// Versionamento dello schema: le versioni future aggiungeranno nuovi blocchi qui,
// senza cancellare i dati esistenti.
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

export function openDatabase(name = DB_NAME) {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new StorageError('Questo browser non supporta il salvataggio locale (IndexedDB).'));
      return;
    }
    let request;
    try {
      request = indexedDB.open(name, DB_VERSION);
    } catch (error) {
      reject(friendlyError(error));
      return;
    }
    request.onupgradeneeded = (event) => upgrade(request.result, event.oldVersion);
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

const now = () => new Date().toISOString();

// Segna il momento dell'ultima modifica (serve per il promemoria del backup).
async function touch(settings) {
  const record = await done(settings.get('preferences'));
  await done(settings.put({ key: 'preferences', value: { ...DEFAULT_PREFS, ...record?.value, lastChangeAt: now() } }));
}

class Database {
  constructor(db) {
    this.db = db;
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
      const [products, sales, expenses, prefs] = await Promise.all([
        done(s.products.getAll()), done(s.sales.getAll()), done(s.expenses.getAll()), done(s.settings.get('preferences')),
      ]);
      return { products, sales, expenses, prefs: { ...DEFAULT_PREFS, ...prefs?.value } };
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
  saveProduct(product, photos) {
    return this.transaction(['products', 'sales', 'photos', 'settings'], 'readwrite', async (s) => {
      const sale = await done(s.sales.index('productId').get(product.id));
      if (!sale && product.status === 'venduto') {
        throw new StorageError('Per segnare un articolo come venduto, registra la vendita.');
      }
      const record = { ...product, status: sale ? 'venduto' : product.status, updatedAt: now() };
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

  saveSale(input) {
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
      const sale = {
        ...input,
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

  exportData() {
    return this.transaction(ALL_STORES, 'readonly', async (s) => {
      const [products, sales, expenses, photos, prefs] = await Promise.all([
        done(s.products.getAll()), done(s.sales.getAll()), done(s.expenses.getAll()), done(s.photos.getAll()),
        done(s.settings.get('preferences')),
      ]);
      return {
        app: 'STOKLY',
        formatVersion: BACKUP_FORMAT,
        appVersion: APP_VERSION,
        exportedAt: now(),
        preferences: { ...DEFAULT_PREFS, ...prefs?.value },
        products, sales, expenses, photos,
      };
    });
  }

  // Sostituisce tutto con i dati già validati. Se qualcosa va storto, restano quelli di prima.
  replaceAll(data) {
    return this.transaction(ALL_STORES, 'readwrite', async (s) => {
      const requests = ALL_STORES.map((name) => done(s[name].clear()));
      for (const item of data.products) requests.push(done(s.products.add(item)));
      for (const item of data.sales) requests.push(done(s.sales.add(item)));
      for (const item of data.expenses) requests.push(done(s.expenses.add(item)));
      for (const item of data.photos) requests.push(done(s.photos.add(item)));
      requests.push(done(s.settings.put({ key: 'preferences', value: { ...DEFAULT_PREFS, ...data.preferences } })));
      await Promise.all(requests);
    });
  }

  clearAll() {
    return this.transaction(ALL_STORES, 'readwrite', (s) => Promise.all(ALL_STORES.map((name) => done(s[name].clear()))));
  }
}

/* ------------------------------------------------------------------ */
/* Controllo di un file di backup prima dell'importazione              */
/* ------------------------------------------------------------------ */

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isAmount = (value) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_CENTS;
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const isId = (value) => typeof value === 'string' && /^[\w-]{1,80}$/.test(value);
const stamp = (value) => (typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : now());

export function isImageDataURL(value) {
  if (typeof value !== 'string') return false;
  const match = /^data:image\/(jpeg|png|webp);base64,/.exec(value);
  return Boolean(match) && /^[A-Za-z0-9+/]+={0,2}$/.test(value.slice(match[0].length));
}

export function validateBackup(raw) {
  const errors = [];
  const warnings = [];
  const fail = (message) => ({ ok: false, errors: [message], warnings, data: null });

  if (!isObject(raw) || raw.app !== 'STOKLY') return fail('Questo file non è un backup di STOKLY.');
  if (!Number.isInteger(raw.formatVersion) || raw.formatVersion < 1) return fail('Il formato del backup non è riconosciuto.');
  if (raw.formatVersion > BACKUP_FORMAT) return fail('Il backup viene da una versione più recente di STOKLY: aggiorna prima l’app.');
  for (const [key, label] of [['products', 'articoli'], ['sales', 'vendite'], ['expenses', 'spese']]) {
    if (!Array.isArray(raw[key])) return fail(`Il backup è incompleto: manca l’elenco ${label}.`);
  }

  const money = (value, label, fallback) => {
    if (value === undefined && fallback !== undefined) return fallback;
    if (!isAmount(value)) errors.push(`${label}: importo non valido.`);
    return value;
  };

  const productIds = new Set();
  const products = raw.products.map((p, index) => {
    const label = `Articolo ${index + 1}`;
    if (!isObject(p) || !isId(p.id)) { errors.push(`${label}: identificativo mancante o non valido.`); return null; }
    if (productIds.has(p.id)) errors.push(`${label}: identificativo duplicato.`);
    productIds.add(p.id);
    const name = text(p.name, 120).trim();
    if (!name) errors.push(`${label}: nome mancante.`);
    if (!STATUSES.some((s) => s.id === p.status)) errors.push(`${label}: stato non valido.`);
    const known = CATEGORIES.some((c) => c.id === p.category);
    if (!known) warnings.push(`${name || label}: categoria sconosciuta, impostata su «Altro».`);
    return {
      id: p.id,
      name,
      brand: text(p.brand, 80),
      category: known ? p.category : 'altro',
      description: text(p.description, 5000),
      purchasePriceCents: money(p.purchasePriceCents, label),
      purchaseFeesCents: money(p.purchaseFeesCents, label, 0),
      expectedPriceCents: p.expectedPriceCents === null || p.expectedPriceCents === undefined ? null : money(p.expectedPriceCents, label),
      purchaseDate: isValidISODate(p.purchaseDate) ? p.purchaseDate : '',
      marketplace: text(p.marketplace, 60),
      size: text(p.size, 60),
      color: text(p.color, 60),
      condition: CONDITIONS.some((c) => c.id === p.condition) ? p.condition : '',
      defects: text(p.defects, 1000),
      status: p.status,
      thumb: isImageDataURL(p.thumb) ? p.thumb : '',
      photoCount: 0,
      createdAt: stamp(p.createdAt),
      updatedAt: stamp(p.updatedAt),
    };
  }).filter(Boolean);

  const saleIds = new Set();
  const soldProducts = new Set();
  const sales = raw.sales.map((s, index) => {
    const label = `Vendita ${index + 1}`;
    if (!isObject(s) || !isId(s.id)) { errors.push(`${label}: identificativo mancante o non valido.`); return null; }
    if (saleIds.has(s.id)) errors.push(`${label}: identificativo duplicato.`);
    saleIds.add(s.id);
    if (!productIds.has(s.productId)) errors.push(`${label}: l’articolo collegato non è nel backup.`);
    if (soldProducts.has(s.productId)) errors.push(`${label}: lo stesso articolo risulta venduto due volte.`);
    soldProducts.add(s.productId);
    if (!isValidISODate(s.date)) errors.push(`${label}: data non valida.`);
    return {
      id: s.id,
      productId: s.productId,
      date: s.date,
      salePriceCents: money(s.salePriceCents, label),
      feesCents: money(s.feesCents, label, 0),
      shippingCents: money(s.shippingCents, label, 0),
      otherCents: money(s.otherCents, label, 0),
      marketplace: text(s.marketplace, 60),
      notes: text(s.notes, 1000),
      previousStatus: ['da-pubblicare', 'pubblicato', 'archiviato'].includes(s.previousStatus) ? s.previousStatus : 'pubblicato',
      createdAt: stamp(s.createdAt),
      updatedAt: stamp(s.updatedAt),
    };
  }).filter(Boolean);

  const expenseIds = new Set();
  const expenses = raw.expenses.map((e, index) => {
    const label = `Spesa ${index + 1}`;
    if (!isObject(e) || !isId(e.id)) { errors.push(`${label}: identificativo mancante o non valido.`); return null; }
    if (expenseIds.has(e.id)) errors.push(`${label}: identificativo duplicato.`);
    expenseIds.add(e.id);
    if (!isValidISODate(e.date)) errors.push(`${label}: data non valida.`);
    return {
      id: e.id,
      date: e.date,
      category: EXPENSE_CATEGORIES.some((c) => c.id === e.category) ? e.category : 'altro',
      description: text(e.description, 200),
      amountCents: money(e.amountCents, label),
      createdAt: stamp(e.createdAt),
      updatedAt: stamp(e.updatedAt),
    };
  }).filter(Boolean);

  const photos = [];
  const withPhotos = new Set();
  let droppedPhotos = 0;
  for (const record of Array.isArray(raw.photos) ? raw.photos : []) {
    if (!isObject(record) || !productIds.has(record.productId) || withPhotos.has(record.productId) || !Array.isArray(record.items)) {
      droppedPhotos += 1;
      continue;
    }
    const items = record.items.filter(isImageDataURL).slice(0, MAX_PHOTOS);
    droppedPhotos += record.items.length - items.length;
    if (items.length) {
      photos.push({ productId: record.productId, items });
      withPhotos.add(record.productId);
    }
  }
  if (droppedPhotos) warnings.push(`${droppedPhotos} foto non valide verranno ignorate.`);

  // Coerenza tra stato dell'articolo e vendite.
  for (const product of products) {
    const record = photos.find((r) => r.productId === product.id);
    product.photoCount = record?.items.length ?? 0;
    if (!record) product.thumb = '';
    if (soldProducts.has(product.id)) {
      product.status = 'venduto';
    } else if (product.status === 'venduto') {
      product.status = 'pubblicato';
      warnings.push(`${product.name}: segnato «Venduto» ma senza vendita, torna «Pubblicato».`);
    }
  }

  const source = isObject(raw.preferences) ? raw.preferences : {};
  const preferences = { ...DEFAULT_PREFS };
  if (CURRENCIES.some((c) => c.id === source.currency)) preferences.currency = source.currency;
  if (typeof source.feePercent === 'number' && source.feePercent >= 0 && source.feePercent <= 100) preferences.feePercent = source.feePercent;
  for (const key of ['feeFixedCents', 'shippingCents', 'targetProfitCents']) {
    if (isAmount(source[key])) preferences[key] = source[key];
  }
  preferences.marketplace = text(source.marketplace, 60);
  if ([0, 3, 7, 14, 30].includes(source.backupReminderDays)) preferences.backupReminderDays = source.backupReminderDays;
  const exportedAt = typeof raw.exportedAt === 'string' && !Number.isNaN(Date.parse(raw.exportedAt)) ? raw.exportedAt : null;
  preferences.lastBackupAt = exportedAt;
  preferences.lastChangeAt = exportedAt;

  if (errors.length) return { ok: false, errors, warnings, data: null };
  return {
    ok: true,
    errors,
    warnings,
    data: {
      products, sales, expenses, photos, preferences,
      exportedAt: exportedAt ?? `${todayISO()}T00:00:00.000Z`,
      demo: raw.demo === true,
    },
  };
}
