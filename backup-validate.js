// STOKLY — controllo di un file di backup prima di importarlo.
// Il controllo funziona a pezzi (un articolo per volta), quindi vale sia per i file piccoli sia per quelli
// con centinaia di foto. Legge i backup della 1.0.0 (formato 1) e della 2.0 (formato 2).

import {
  CATEGORIES, COST_SOURCES, CONDITIONS, CURRENCIES, DEFAULT_PREFS, EXPENSE_CATEGORIES, MAX_CENTS, STATUSES,
  isValidISODate, todayISO,
} from './core.js';
import { migrateSaleToV2 } from './migrations.js';
import { sanitizeHistory } from './priceHistory.js';

export const BACKUP_FORMAT = 2; // 1 = STOKLY 1.0.0, 2 = STOKLY 2.0.0
export const MAX_PHOTOS = 4;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isAmount = (value) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_CENTS;
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const isId = (value) => typeof value === 'string' && /^[\w-]{1,80}$/.test(value);
const nowISO = () => new Date().toISOString();
const stamp = (value) => (typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : nowISO());

export function isImageDataURL(value) {
  if (typeof value !== 'string') return false;
  const match = /^data:image\/(jpeg|png|webp);base64,/.exec(value);
  return Boolean(match) && /^[A-Za-z0-9+/]+={0,2}$/.test(value.slice(match[0].length));
}

/** Foto valide di un record «photos» (al massimo 4, solo immagini). */
export const validPhotoItems = (record) => (Array.isArray(record?.items) ? record.items.filter(isImageDataURL).slice(0, MAX_PHOTOS) : []);

export class BackupValidator {
  constructor() {
    this.errors = [];
    this.warnings = [];
    this.header = {};
    this.products = [];
    this.sales = [];
    this.expenses = [];
    this.productIds = new Set();
    this.saleIds = new Set();
    this.expenseIds = new Set();
    this.soldProducts = new Set();
    this.photoCounts = new Map(); // productId -> numero di foto valide
    this.photoRecords = 0;
    this.droppedPhotos = 0;
    this.legacySales = [];
    this.keptPhotos = null; // se è un elenco, conserva i record (solo per file piccoli e test)
    this.seen = new Set(); // elenchi di primo livello incontrati (articoli, vendite, spese)
  }

  // Valori di primo livello (app, formatVersion, preferences...). Restituisce un messaggio se il file è da scartare subito.
  setHeader(key, value) {
    this.header[key] = value;
    if (key === 'app' && value !== 'STOKLY') return 'Questo file non è un backup di STOKLY.';
    if (key === 'formatVersion') {
      if (!Number.isInteger(value) || value < 1) return 'Il formato del backup non è riconosciuto.';
      if (value > BACKUP_FORMAT) return 'Il backup viene da una versione più recente di STOKLY: aggiorna prima l’app.';
    }
    return null;
  }

  money(value, label, fallback) {
    if (value === undefined && fallback !== undefined) return fallback;
    if (!isAmount(value)) this.errors.push(`${label}: importo non valido.`);
    return value;
  }

  addProduct(p) {
    const index = this.products.length + 1;
    const label = `Articolo ${index}`;
    if (!isObject(p) || !isId(p.id)) { this.errors.push(`${label}: identificativo mancante o non valido.`); this.products.push(null); return; }
    if (this.productIds.has(p.id)) this.errors.push(`${label}: identificativo duplicato.`);
    this.productIds.add(p.id);
    const name = text(p.name, 120).trim();
    if (!name) this.errors.push(`${label}: nome mancante.`);
    if (!STATUSES.some((s) => s.id === p.status)) this.errors.push(`${label}: stato non valido.`);
    const known = CATEGORIES.some((c) => c.id === p.category);
    if (!known) this.warnings.push(`${name || label}: categoria sconosciuta, impostata su «Altro».`);
    this.products.push({
      id: p.id,
      name,
      brand: text(p.brand, 80),
      category: known ? p.category : 'altro',
      description: text(p.description, 5000),
      purchasePriceCents: this.money(p.purchasePriceCents, label),
      purchaseFeesCents: this.money(p.purchaseFeesCents, label, 0),
      expectedPriceCents: p.expectedPriceCents === null || p.expectedPriceCents === undefined ? null : this.money(p.expectedPriceCents, label),
      purchaseDate: isValidISODate(p.purchaseDate) ? p.purchaseDate : '',
      marketplace: text(p.marketplace, 60),
      size: text(p.size, 60),
      color: text(p.color, 60),
      condition: CONDITIONS.some((c) => c.id === p.condition) ? p.condition : '',
      defects: text(p.defects, 1000),
      status: p.status,
      thumb: isImageDataURL(p.thumb) ? p.thumb : '',
      photoCount: 0,
      priceHistory: sanitizeHistory(p.priceHistory),
      createdAt: stamp(p.createdAt),
      updatedAt: stamp(p.updatedAt),
    });
  }

  addSale(s) {
    const index = this.sales.length + 1;
    const label = `Vendita ${index}`;
    if (!isObject(s) || !isId(s.id)) { this.errors.push(`${label}: identificativo mancante o non valido.`); this.sales.push(null); return; }
    if (this.saleIds.has(s.id)) this.errors.push(`${label}: identificativo duplicato.`);
    this.saleIds.add(s.id);
    if (this.soldProducts.has(s.productId)) this.errors.push(`${label}: lo stesso articolo risulta venduto due volte.`);
    this.soldProducts.add(s.productId);
    if (!isValidISODate(s.date)) this.errors.push(`${label}: data non valida.`);
    const sale = {
      id: s.id,
      productId: s.productId,
      date: s.date,
      salePriceCents: this.money(s.salePriceCents, label),
      feesCents: this.money(s.feesCents, label, 0),
      shippingCents: this.money(s.shippingCents, label, 0),
      otherCents: this.money(s.otherCents, label, 0),
      marketplace: text(s.marketplace, 60),
      notes: text(s.notes, 1000),
      previousStatus: ['da-pubblicare', 'pubblicato', 'archiviato'].includes(s.previousStatus) ? s.previousStatus : 'pubblicato',
      createdAt: stamp(s.createdAt),
      updatedAt: stamp(s.updatedAt),
    };
    // Costi fissati alla vendita (formato 2). Senza, la vendita è «vecchia» e si ricostruisce in finish().
    if (COST_SOURCES.some((c) => c.id === s.costSource)) {
      const known = s.costSource !== 'non-disponibile';
      sale.costSource = s.costSource;
      sale.purchasePriceCents = known ? this.money(s.purchasePriceCents, label) : null;
      sale.purchaseFeesCents = known ? this.money(s.purchaseFeesCents, label, 0) : null;
      sale.costCapturedAt = stamp(s.costCapturedAt);
    } else {
      this.legacySales.push(sale);
    }
    this.sales.push(sale);
  }

  addExpense(e) {
    const index = this.expenses.length + 1;
    const label = `Spesa ${index}`;
    if (!isObject(e) || !isId(e.id)) { this.errors.push(`${label}: identificativo mancante o non valido.`); this.expenses.push(null); return; }
    if (this.expenseIds.has(e.id)) this.errors.push(`${label}: identificativo duplicato.`);
    this.expenseIds.add(e.id);
    if (!isValidISODate(e.date)) this.errors.push(`${label}: data non valida.`);
    this.expenses.push({
      id: e.id,
      date: e.date,
      category: EXPENSE_CATEGORIES.some((c) => c.id === e.category) ? e.category : 'altro',
      description: text(e.description, 200),
      amountCents: this.money(e.amountCents, label),
      createdAt: stamp(e.createdAt),
      updatedAt: stamp(e.updatedAt),
    });
  }

  addPhoto(record) {
    this.photoRecords += 1;
    if (!isObject(record) || !isId(record.productId) || this.photoCounts.has(record.productId) || !Array.isArray(record.items)) {
      this.droppedPhotos += Array.isArray(record?.items) ? record.items.length : 1;
      return;
    }
    const items = validPhotoItems(record);
    this.droppedPhotos += record.items.length - items.length;
    if (!items.length) return;
    this.photoCounts.set(record.productId, items.length);
    if (this.keptPhotos) this.keptPhotos.push({ productId: record.productId, items });
  }

  finish() {
    const { errors, warnings, header } = this;
    const products = this.products.filter(Boolean);
    if (!isObject(header) || header.app !== 'STOKLY') return { ok: false, errors: ['Questo file non è un backup di STOKLY.'], warnings, data: null };
    if (!Number.isInteger(header.formatVersion) || header.formatVersion < 1) return { ok: false, errors: ['Il formato del backup non è riconosciuto.'], warnings, data: null };
    for (const [key, label] of [['products', 'articoli'], ['sales', 'vendite'], ['expenses', 'spese']]) {
      if (!this.seen.has(key)) return { ok: false, errors: [`Il backup è incompleto: manca l’elenco ${label}.`], warnings, data: null };
    }

    const sales = this.sales.filter(Boolean);
    for (const sale of sales) {
      if (!this.productIds.has(sale.productId)) errors.push(`Vendita «${sale.id}»: l’articolo collegato non è nel backup.`);
    }

    // Foto: contano solo quelle di articoli presenti.
    for (const [productId, count] of this.photoCounts) {
      if (!this.productIds.has(productId)) { this.droppedPhotos += count; this.photoCounts.delete(productId); }
    }
    if (this.droppedPhotos) warnings.push(`${this.droppedPhotos} foto non valide verranno ignorate.`);
    if (this.keptPhotos) this.keptPhotos = this.keptPhotos.filter((r) => this.photoCounts.has(r.productId));

    for (const product of products) {
      product.photoCount = this.photoCounts.get(product.id) ?? 0;
      if (!product.photoCount) product.thumb = '';
      if (this.soldProducts.has(product.id)) {
        product.status = 'venduto';
      } else if (product.status === 'venduto') {
        product.status = 'pubblicato';
        warnings.push(`${product.name}: segnato «Venduto» ma senza vendita, torna «Pubblicato».`);
      }
    }

    // Vendite di un backup della 1.0.0: i costi non erano salvati, si ricostruiscono come in migrations.js.
    const exportedAt = typeof header.exportedAt === 'string' && !Number.isNaN(Date.parse(header.exportedAt)) ? header.exportedAt : null;
    const byId = new Map(products.map((p) => [p.id, p]));
    for (const sale of this.legacySales) {
      Object.assign(sale, migrateSaleToV2(sale, byId.get(sale.productId), exportedAt ?? nowISO()));
    }

    const source = isObject(header.preferences) ? header.preferences : {};
    const preferences = { ...DEFAULT_PREFS };
    if (CURRENCIES.some((c) => c.id === source.currency)) preferences.currency = source.currency;
    if (typeof source.feePercent === 'number' && source.feePercent >= 0 && source.feePercent <= 100) preferences.feePercent = source.feePercent;
    for (const key of ['feeFixedCents', 'shippingCents', 'targetProfitCents']) {
      if (isAmount(source[key])) preferences[key] = source[key];
    }
    preferences.marketplace = text(source.marketplace, 60);
    if ([0, 3, 7, 14, 30].includes(source.backupReminderDays)) preferences.backupReminderDays = source.backupReminderDays;
    if ([0, 10, 20, 50].includes(source.backupReminderChanges)) preferences.backupReminderChanges = source.backupReminderChanges;
    preferences.lastBackupAt = exportedAt;
    preferences.lastChangeAt = exportedAt;
    preferences.changesSinceBackup = 0;

    const expenses = this.expenses.filter(Boolean);
    if (errors.length) return { ok: false, errors, warnings, data: null };
    return {
      ok: true,
      errors,
      warnings,
      data: {
        products, sales, expenses, photos: this.keptPhotos ?? [], preferences,
        exportedAt: exportedAt ?? `${todayISO()}T00:00:00.000Z`,
        demo: header.demo === true,
      },
      info: {
        formatVersion: header.formatVersion,
        appVersion: typeof header.appVersion === 'string' ? header.appVersion.slice(0, 20) : '',
        exportedAt,
        counts: { products: products.length, sales: sales.length, expenses: expenses.length, photos: this.photoCounts.size },
        photoCount: [...this.photoCounts.values()].reduce((a, b) => a + b, 0),
        droppedPhotos: this.droppedPhotos,
        migratedSales: this.legacySales.length,
        photoCounts: this.photoCounts,
      },
    };
  }
}

/** Controllo di un backup già letto per intero in memoria (file piccoli, demo e test). */
export function validateBackup(raw) {
  if (!isObject(raw) || raw.app !== 'STOKLY') return { ok: false, errors: ['Questo file non è un backup di STOKLY.'], warnings: [], data: null };
  const validator = new BackupValidator();
  validator.keptPhotos = [];
  for (const key of ['app', 'formatVersion', 'appVersion', 'exportedAt', 'preferences', 'demo']) {
    if (key in raw) {
      const problem = validator.setHeader(key, raw[key]);
      if (problem) return { ok: false, errors: [problem], warnings: [], data: null };
    }
  }
  for (const [key, label, add] of [
    ['products', 'articoli', (v) => validator.addProduct(v)],
    ['sales', 'vendite', (v) => validator.addSale(v)],
    ['expenses', 'spese', (v) => validator.addExpense(v)],
  ]) {
    if (!Array.isArray(raw[key])) return { ok: false, errors: [`Il backup è incompleto: manca l’elenco ${label}.`], warnings: [], data: null };
    validator.seen.add(key);
    raw[key].forEach(add);
  }
  if (Array.isArray(raw.photos)) raw.photos.forEach((record) => validator.addPhoto(record));
  return validator.finish();
}
