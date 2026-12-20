// STOKLY — costanti, formati italiani e calcoli.
// Le funzioni di questo file non toccano né la pagina né il database:
// ricevono dei valori e restituiscono un risultato.

// La versione ha un'unica fonte: release.js (generato da tools/build-release.mjs).
// Il valore dopo «??» serve solo ai test fuori dal browser ed è controllato da tools/check-release.mjs.
export const APP_VERSION = globalThis.STOKLY_RELEASE?.version ?? '2.0.0';
export const APP_BUILD = globalThis.STOKLY_RELEASE?.build ?? 'sviluppo';

// Versione dello schema dei dati salvati (non coincide con la versione dell'app).
export const DATA_SCHEMA_VERSION = 2;

/* ------------------------------------------------------------------ */
/* Elenchi                                                             */
/* ------------------------------------------------------------------ */

export const CATEGORIES = [
  { id: 'abbigliamento', label: 'Abbigliamento' },
  { id: 'sneakers', label: 'Sneakers' },
  { id: 'accessori', label: 'Accessori' },
  { id: 'elettronica', label: 'Elettronica' },
  { id: 'videogiochi', label: 'Videogiochi' },
  { id: 'libri', label: 'Libri' },
  { id: 'casa', label: 'Casa' },
  { id: 'sport', label: 'Sport' },
  { id: 'altro', label: 'Altro' },
];

export const STATUSES = [
  { id: 'da-pubblicare', label: 'Da pubblicare' },
  { id: 'pubblicato', label: 'Pubblicato' },
  { id: 'venduto', label: 'Venduto' },
  { id: 'archiviato', label: 'Archiviato' },
];

export const CONDITIONS = [
  { id: 'nuovo-etichetta', label: 'Nuovo con etichetta' },
  { id: 'nuovo', label: 'Nuovo senza etichetta' },
  { id: 'ottimo', label: 'Ottime condizioni' },
  { id: 'buono', label: 'Buone condizioni' },
  { id: 'discreto', label: 'Condizioni discrete' },
  { id: 'ricambi', label: 'Da riparare o per ricambi' },
];

export const MARKETPLACES = [
  'Vinted', 'eBay', 'Subito', 'Wallapop', 'Depop', 'Facebook Marketplace', 'Di persona', 'Altro',
];

export const EXPENSE_CATEGORIES = [
  { id: 'imballaggio', label: 'Imballaggio' },
  { id: 'promozione', label: 'Promozione annunci' },
  { id: 'trasporto', label: 'Trasporto' },
  { id: 'attrezzatura', label: 'Attrezzatura' },
  { id: 'altro', label: 'Altro' },
];

export const CURRENCIES = [
  { id: 'EUR', label: 'Euro (€)', symbol: '€' },
  { id: 'USD', label: 'Dollaro statunitense ($)', symbol: '$' },
  { id: 'GBP', label: 'Sterlina britannica (£)', symbol: '£' },
  { id: 'CHF', label: 'Franco svizzero (CHF)', symbol: 'CHF' },
];

export const PERIODS = [
  { id: 'week', label: 'Questa settimana' },
  { id: 'month', label: 'Questo mese' },
  { id: 'quarter', label: 'Ultimi 3 mesi' },
  { id: 'year', label: 'Quest’anno' },
  { id: 'all', label: 'Tutto il periodo' },
];

export const DEFAULT_PREFS = Object.freeze({
  currency: 'EUR',
  feePercent: 0,
  feeFixedCents: 0,
  shippingCents: 0,
  marketplace: '',
  targetProfitCents: 1000,
  backupReminderDays: 7,
  backupReminderChanges: 20, // promemoria anche dopo tanti salvataggi senza backup (0 = spento)
  changesSinceBackup: 0,
  lastBackupAt: null,
  lastBackupIncludedPhotos: null, // l'ultimo backup conteneva le foto? (null = mai fatto)
  lastChangeAt: null,
});

// Da dove arrivano i costi di acquisto di una vendita (vedi saleCostBasis).
export const COST_SOURCES = [
  { id: 'registrato', label: 'Costi registrati', short: 'Verificato' },
  { id: 'ricostruito', label: 'Costi ricostruiti', short: 'Ricostruito' },
  { id: 'stimato', label: 'Costi stimati', short: 'Stimato' },
  { id: 'non-disponibile', label: 'Costi non disponibili', short: 'Non disponibile' },
];
export const isVerifiedCost = (source) => source === 'registrato';

export const labelOf = (list, id) => list.find((item) => item.id === id)?.label ?? '';
export const currencySymbol = (id) => CURRENCIES.find((c) => c.id === id)?.symbol ?? id;
export const isAvailable = (product) => product.status === 'da-pubblicare' || product.status === 'pubblicato';
export const costOf = (product) => (product.purchasePriceCents || 0) + (product.purchaseFeesCents || 0);

/* ------------------------------------------------------------------ */
/* Numeri e importi (tutti gli importi sono salvati in centesimi)      */
/* ------------------------------------------------------------------ */

export const MAX_CENTS = 10_000_000_000; // 100 milioni

// Accetta "12", "12,5", "12.50", "1.234,56" e "1.234".
function normalizeDecimal(text) {
  let s = text;
  const hasComma = s.includes(',');
  const hasDot = s.includes('.');
  if (hasComma && hasDot) {
    const commaIsDecimal = s.lastIndexOf(',') > s.lastIndexOf('.');
    const grouped = commaIsDecimal ? /^\d{1,3}(\.\d{3})+,\d*$/ : /^\d{1,3}(,\d{3})+\.\d*$/;
    if (!grouped.test(s)) return null;
    s = commaIsDecimal ? s.split('.').join('').replace(',', '.') : s.split(',').join('');
  } else if (hasComma) {
    if (s.indexOf(',') !== s.lastIndexOf(',')) return null;
    s = s.replace(',', '.');
  } else if (hasDot) {
    if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.split('.').join('');
    else if (s.indexOf('.') !== s.lastIndexOf('.')) return null;
  }
  return /^(\d+(\.\d*)?|\.\d+)$/.test(s) ? s : null;
}

export function parseMoney(raw) {
  const text = String(raw ?? '').replace(/CHF|[€$£\s  ]/gi, '');
  if (text === '') return { ok: true, cents: null };
  if (/^[-−]/.test(text)) return { ok: false, error: 'Il valore non può essere negativo.' };
  const normalized = normalizeDecimal(text);
  if (normalized === null) return { ok: false, error: 'Inserisci un numero, per esempio 12,50.' };
  const [whole, decimals = ''] = normalized.split('.');
  if (decimals.length > 2) return { ok: false, error: 'Usa al massimo due decimali.' };
  const cents = Number(whole || '0') * 100 + Number(decimals.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents > MAX_CENTS) return { ok: false, error: 'Il valore è troppo grande.' };
  return { ok: true, cents };
}

export function parsePercent(raw) {
  const text = String(raw ?? '').replace(/[%\s ]/g, '').replace(',', '.');
  if (text === '') return { ok: true, value: null };
  if (/^[-−]/.test(text)) return { ok: false, error: 'La percentuale non può essere negativa.' };
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(text)) return { ok: false, error: 'Inserisci una percentuale, per esempio 10.' };
  const value = Number(text);
  if (value > 100) return { ok: false, error: 'La percentuale massima è 100.' };
  return { ok: true, value };
}

// Numero all'italiana (1.234,50) seguito dal simbolo scelto nelle impostazioni.
// Si scrive il simbolo a mano: con il formato "currency" l'italiano mostrerebbe "USD" invece di "$".
const moneyNumber = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always',
});

export function formatMoney(cents, currency = 'EUR', { sign = false } = {}) {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return '—';
  const text = `${moneyNumber.format(Math.abs(cents) / 100)} ${currencySymbol(currency)}`;
  if (cents < 0) return `−${text}`;
  return sign && cents > 0 ? `+${text}` : text;
}

export function formatPercent(ratio, digits = 1) {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return '—';
  const text = new Intl.NumberFormat('it-IT', { maximumFractionDigits: digits }).format(Math.abs(ratio * 100));
  return `${ratio < 0 && text !== '0' ? '−' : ''}${text}%`;
}

export const formatNumber = (value) => new Intl.NumberFormat('it-IT', { useGrouping: 'always' }).format(value);

// Valore da scrivere dentro un campo modificabile.
export const centsToInput = (cents) => (cents === null || cents === undefined ? '' : (cents / 100).toFixed(2).replace('.', ','));
export const percentToInput = (value) => (value === null || value === undefined ? '' : String(value).replace('.', ','));

/* ------------------------------------------------------------------ */
/* Date (formato interno AAAA-MM-GG, ora locale)                       */
/* ------------------------------------------------------------------ */

const pad = (n) => String(n).padStart(2, '0');

export const toISODate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const todayISO = () => toISODate(new Date());

export function fromISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function isValidISODate(iso) {
  return typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso) && toISODate(fromISODate(iso)) === iso;
}

export function addDays(iso, days) {
  const date = fromISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function addMonths(iso, months) {
  const date = fromISODate(iso);
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1, 12);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return toISODate(target);
}

export const daysBetween = (fromISO, toISO) => Math.round((fromISODate(toISO) - fromISODate(fromISO)) / 86_400_000);

export function formatDate(iso) {
  if (!isValidISODate(iso)) return '—';
  return new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }).format(fromISODate(iso));
}

export function formatDateNumeric(iso) {
  if (!isValidISODate(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function monthLabel(key, { long = false } = {}) {
  const date = fromISODate(`${key}-01`);
  return new Intl.DateTimeFormat('it-IT', long ? { month: 'long', year: 'numeric' } : { month: 'short' })
    .format(date)
    .replace('.', '');
}

export function periodRange(period, today = todayISO()) {
  const date = fromISODate(today);
  const year = date.getFullYear();
  if (period === 'week') {
    const from = addDays(today, -((date.getDay() + 6) % 7)); // la settimana inizia di lunedì
    return { from, to: addDays(from, 6) };
  }
  if (period === 'month') {
    return { from: `${today.slice(0, 7)}-01`, to: toISODate(new Date(year, date.getMonth() + 1, 0, 12)) };
  }
  if (period === 'quarter') return { from: addDays(addMonths(today, -3), 1), to: today };
  if (period === 'year') return { from: `${year}-01-01`, to: `${year}-12-31` };
  return { from: null, to: null };
}

export const inRange = (iso, range) => (!range.from || iso >= range.from) && (!range.to || iso <= range.to);

export function rangeLabel(range) {
  if (!range.from) return 'Da quando usi STOKLY';
  const from = fromISODate(range.from);
  const to = fromISODate(range.to);
  const short = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' });
  const fromYear = from.getFullYear() === to.getFullYear() ? '' : ` ${from.getFullYear()}`;
  return `Dal ${short.format(from)}${fromYear} al ${short.format(to)} ${to.getFullYear()}`;
}

export function lastMonthKeys(count, today = todayISO()) {
  const keys = [];
  for (let i = count - 1; i >= 0; i -= 1) keys.push(addMonths(`${today.slice(0, 7)}-01`, -i).slice(0, 7));
  return keys;
}

// Mesi da mostrare nel grafico della Home in base al filtro scelto.
export function chartMonthKeys(period, saleDates, today = todayISO()) {
  if (period === 'year') {
    return Array.from({ length: 12 }, (_, i) => `${today.slice(0, 4)}-${pad(i + 1)}`);
  }
  if (period === 'all' && saleDates.length) {
    const first = saleDates.reduce((a, b) => (a < b ? a : b)).slice(0, 7);
    const all = lastMonthKeys(24, today);
    const span = all.filter((key) => key >= first).length;
    return lastMonthKeys(Math.min(24, Math.max(6, span)), today);
  }
  return lastMonthKeys(6, today);
}

/* ------------------------------------------------------------------ */
/* Profitto, margine, ROI e prezzi                                     */
/* ------------------------------------------------------------------ */

export const commissionFor = (priceCents, percent = 0, fixedCents = 0) =>
  Math.round((priceCents * percent) / 100) + fixedCents;

// Per ogni vendita:
//   profitto lordo     = prezzo di vendita − (acquisto + spese di acquisto)
//   costi di vendita   = commissioni + spedizione + altre spese
//   profitto vendita   = profitto lordo − costi di vendita   (campo netCents)
// Le spese generali (sezione «Spese») non appartengono a una vendita: si sottraggono solo nei totali.
export function profitBreakdown({
  salePriceCents = 0, purchasePriceCents = 0, purchaseFeesCents = 0,
  feesCents = 0, shippingCents = 0, otherCents = 0,
}) {
  const costOfGoodsCents = purchasePriceCents + purchaseFeesCents;
  const sellingCostsCents = feesCents + shippingCents + otherCents;
  const totalCostCents = costOfGoodsCents + sellingCostsCents;
  const grossCents = salePriceCents - costOfGoodsCents;
  const netCents = salePriceCents - totalCostCents;
  return {
    salePriceCents, purchasePriceCents, purchaseFeesCents, feesCents, shippingCents, otherCents,
    costOfGoodsCents, sellingCostsCents, totalCostCents,
    grossCents,
    netCents,
    margin: salePriceCents > 0 ? netCents / salePriceCents : null, // sul ricavo
    roi: totalCostCents > 0 ? netCents / totalCostCents : null, // sul costo totale sostenuto
  };
}

// Prezzo di vendita più basso (al centesimo) che garantisce almeno il profitto richiesto.
// costCents = tutti i costi che non dipendono dal prezzo. Restituisce null se è impossibile.
export function priceForProfit({ costCents = 0, feePercent = 0, feeFixedCents = 0, targetCents = 0 }) {
  if (!(feePercent >= 0) || feePercent >= 100) return null;
  const profitAt = (price) => price - costCents - commissionFor(price, feePercent, feeFixedCents);
  let low = 0;
  let high = Math.ceil((costCents + feeFixedCents + targetCents + 1) / (1 - feePercent / 100)) + 2;
  if (!Number.isSafeInteger(high)) return null;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (profitAt(middle) >= targetCents) high = middle;
    else low = middle + 1;
  }
  return low;
}

export const discountedPrice = (priceCents, percent) => Math.round((priceCents * (100 - percent)) / 100);

// Prezzo di listino che mantiene il profitto desiderato anche dopo lo sconto previsto,
// arrotondato all'unità superiore.
export function recommendedPrice({ costCents, feePercent, feeFixedCents, targetCents, negotiationPercent = 0 }) {
  const minimum = priceForProfit({ costCents, feePercent, feeFixedCents, targetCents });
  if (minimum === null || negotiationPercent >= 100) return null;
  const list = Math.ceil((minimum * 100) / (100 - negotiationPercent) - 1e-7);
  return Math.ceil(list / 100) * 100;
}

// Costi di acquisto da usare per una vendita.
// Dalla 2.0 ogni vendita porta con sé i costi del momento in cui è stata registrata:
// modificare l'articolo dopo non cambia il profitto del passato.
// Una vendita senza questi campi (scritta da una versione vecchia) usa i costi attuali dell'articolo
// e viene segnata come «stimato».
export function saleCostBasis(sale, product) {
  const source = sale.costSource;
  if (COST_SOURCES.some((s) => s.id === source)) {
    const known = source !== 'non-disponibile';
    return {
      purchasePriceCents: known ? sale.purchasePriceCents ?? 0 : 0,
      purchaseFeesCents: known ? sale.purchaseFeesCents ?? 0 : 0,
      source,
      known,
    };
  }
  return {
    purchasePriceCents: product?.purchasePriceCents ?? 0,
    purchaseFeesCents: product?.purchaseFeesCents ?? 0,
    source: product ? 'stimato' : 'non-disponibile',
    known: Boolean(product),
  };
}

export function saleResult(sale, product) {
  const basis = saleCostBasis(sale, product);
  return {
    ...profitBreakdown({
      salePriceCents: sale.salePriceCents,
      purchasePriceCents: basis.purchasePriceCents,
      purchaseFeesCents: basis.purchaseFeesCents,
      feesCents: sale.feesCents,
      shippingCents: sale.shippingCents,
      otherCents: sale.otherCents,
    }),
    costSource: basis.source,
    costKnown: basis.known,
  };
}

/* ------------------------------------------------------------------ */
/* Statistiche (solo sui dati reali dell'utente)                       */
/* ------------------------------------------------------------------ */

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);

// Unisce ogni vendita al suo articolo. Le più recenti per prime.
export function joinSales(sales, products) {
  const byId = new Map(products.map((p) => [p.id, p]));
  return sales
    .filter((sale) => byId.has(sale.productId))
    .map((sale) => ({ sale, product: byId.get(sale.productId), result: saleResult(sale, byId.get(sale.productId)) }))
    .sort((a, b) => b.sale.date.localeCompare(a.sale.date) || (b.sale.createdAt || '').localeCompare(a.sale.createdAt || ''));
}

// Totali delle vendite. profitCents = profitto delle vendite (dopo i costi di vendita,
// prima delle spese generali: quelle si sottraggono in economics.js → aggregate).
export function summarize(rows) {
  const revenueCents = sum(rows, (r) => r.result.salePriceCents);
  const costOfGoodsCents = sum(rows, (r) => r.result.costOfGoodsCents);
  const sellingCostsCents = sum(rows, (r) => r.result.sellingCostsCents);
  const grossCents = revenueCents - costOfGoodsCents;
  const profitCents = grossCents - sellingCostsCents;
  const costCents = costOfGoodsCents + sellingCostsCents;
  return {
    count: rows.length,
    revenueCents,
    costOfGoodsCents,
    sellingCostsCents,
    grossCents,
    profitCents,
    costCents,
    margin: revenueCents > 0 ? profitCents / revenueCents : null,
    roi: costCents > 0 ? profitCents / costCents : null,
    averageProfitCents: rows.length ? Math.round(profitCents / rows.length) : null,
    unverifiedCount: rows.filter((r) => !isVerifiedCost(r.result.costSource)).length,
  };
}

export function inventorySnapshot(products) {
  const available = products.filter(isAvailable);
  const priced = available.filter((p) => p.expectedPriceCents !== null && p.expectedPriceCents !== undefined);
  return {
    count: available.length,
    listed: available.filter((p) => p.status === 'pubblicato').length,
    toList: available.filter((p) => p.status === 'da-pubblicare').length,
    valueCents: sum(available, costOf), // = capitale investito (costo degli articoli ancora disponibili)
    capitalCents: sum(available, costOf),
    pricedCostCents: sum(priced, costOf),
    expectedRevenueCents: sum(priced, (p) => p.expectedPriceCents),
    expectedProfitCents: sum(priced, (p) => p.expectedPriceCents - costOf(p)),
    pricedCount: priced.length,
    unpricedCount: available.length - priced.length,
  };
}

export function monthlySeries(rows, keys) {
  return keys.map((key) => {
    const inMonth = rows.filter((r) => r.sale.date.startsWith(key));
    return {
      key,
      count: inMonth.length,
      revenueCents: sum(inMonth, (r) => r.result.salePriceCents),
      grossCents: sum(inMonth, (r) => r.result.grossCents),
      profitCents: sum(inMonth, (r) => r.result.netCents),
    };
  });
}

export function categoryRanking(rows) {
  const groups = new Map();
  for (const row of rows) {
    const id = row.product.category;
    const group = groups.get(id) ?? { category: id, count: 0, revenueCents: 0, profitCents: 0 };
    group.count += 1;
    group.revenueCents += row.result.salePriceCents;
    group.profitCents += row.result.netCents;
    groups.set(id, group);
  }
  return [...groups.values()].sort((a, b) => b.profitCents - a.profitCents);
}

export function unsoldProducts(products, today = todayISO()) {
  return products
    .filter(isAvailable)
    .map((product) => {
      const since = product.purchaseDate || toISODate(new Date(product.createdAt));
      return { product, days: Math.max(0, daysBetween(since, today)) };
    })
    .sort((a, b) => b.days - a.days);
}

/* ------------------------------------------------------------------ */
/* Ricerca e duplicati                                                 */
/* ------------------------------------------------------------------ */

export const normalizeText = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/['’`´]/g, '') // Levi's = levis, l'orologio = lorologio
  .replace(/\s+/g, ' ')
  .trim();

/** «1 articolo», «2 articoli»: conteggio con il plurale italiano corretto. */
export function countLabel(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** Esegue `fn` solo dopo `wait` ms senza nuove chiamate (ricerca mentre si scrive). `.flush()` la esegue subito, `.cancel()` la annulla. */
export function debounce(fn, wait = 150) {
  let timer = null;
  let pending = null;
  const run = () => {
    timer = null;
    const args = pending;
    pending = null;
    if (args) fn(...args);
  };
  const debounced = (...args) => {
    pending = args;
    clearTimeout(timer);
    timer = setTimeout(run, wait);
  };
  debounced.flush = () => { clearTimeout(timer); run(); };
  debounced.cancel = () => { clearTimeout(timer); timer = null; pending = null; };
  return debounced;
}

export const capitalize = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : '');

/* ------------------------------------------------------------------ */
/* Errori: all'utente arrivano solo frasi scritte per lui               */
/* ------------------------------------------------------------------ */

/**
 * Errore con un messaggio pensato per chi usa l'app: l'interfaccia lo mostra così com'è.
 * Qualunque altro errore (del browser, di un bug) è «tecnico»: all'utente si mostra un testo generico
 * e il dettaglio resta nel registro del browser (console), per chi aiuta a risolvere.
 */
export class UserError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'UserError';
    this.userFacing = true;
    if (cause !== undefined) this.cause = cause;
  }
}

export const GENERIC_PROBLEM = 'Qualcosa non ha funzionato. Riprova; se succede ancora, chiudi e riapri STOKLY.';

/** Il testo da mostrare per un errore: il suo messaggio se è scritto per l'utente, altrimenti quello generico. */
export const userMessage = (error) => (error?.userFacing === true && typeof error.message === 'string' && error.message.trim()
  ? error.message
  : GENERIC_PROBLEM);

// Il testo di ricerca di un articolo si normalizza una volta sola. I record non si modificano sul posto:
// dopo ogni salvataggio arrivano oggetti nuovi, quindi la copia in memoria non resta mai vecchia.
const searchTexts = new WeakMap();
const lastQuery = { raw: null, words: [] };

const searchTextOf = (product) => {
  let text = searchTexts.get(product);
  if (text === undefined) {
    text = normalizeText([
      product.name, product.brand, product.size, product.color, product.marketplace,
      product.description, product.defects, labelOf(CATEGORIES, product.category),
    ].join(' '));
    searchTexts.set(product, text);
  }
  return text;
};

export function matchesSearch(product, query) {
  if (query !== lastQuery.raw) { // la ricerca si divide in parole una volta per testo digitato, non una volta per articolo
    lastQuery.raw = query;
    lastQuery.words = normalizeText(query).split(' ').filter(Boolean);
  }
  if (!lastQuery.words.length) return true;
  const text = searchTextOf(product);
  return lastQuery.words.every((word) => text.includes(word));
}

export function findDuplicate(products, candidate) {
  const keys = ['name', 'brand', 'size', 'color'];
  return products.find((p) => p.id !== candidate.id
    && keys.every((k) => normalizeText(p[k]) === normalizeText(candidate[k]))
    && p.purchasePriceCents === candidate.purchasePriceCents
    && p.purchaseDate === candidate.purchaseDate) ?? null;
}

/* ------------------------------------------------------------------ */
/* CSV (separatore ";" e virgola decimale, come Excel in italiano)     */
/* ------------------------------------------------------------------ */

export function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  // Impedisce che un testo venga eseguito come formula dal foglio di calcolo.
  if (/^[=+\-@\t\r]/.test(text) && !/^-\d+(,\d+)?$/.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const toCSV = (headers, rows) =>
  `﻿${[headers, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;

const csvMoney = centsToInput; // stesso formato dei campi: 12,50 (vuoto se manca)
const csvPercent = (ratio) => (ratio === null ? '' : (ratio * 100).toFixed(1).replace('.', ','));

export function salesCSV(rows, currency) {
  return toCSV(
    ['Data vendita', 'Articolo', 'Marca', 'Categoria', 'Marketplace', 'Prezzo di vendita', 'Prezzo di acquisto',
      'Spese di acquisto', 'Commissioni', 'Spedizione', 'Altre spese', 'Profitto netto', 'Margine %', 'ROI %', 'Valuta', 'Note'],
    rows.map(({ sale, product, result }) => [
      formatDateNumeric(sale.date), product.name, product.brand, labelOf(CATEGORIES, product.category), sale.marketplace,
      csvMoney(result.salePriceCents), csvMoney(result.purchasePriceCents), csvMoney(result.purchaseFeesCents),
      csvMoney(result.feesCents), csvMoney(result.shippingCents), csvMoney(result.otherCents), csvMoney(result.netCents),
      csvPercent(result.margin), csvPercent(result.roi), currency, sale.notes,
    ]),
  );
}

export function inventoryCSV(products, currency) {
  return toCSV(
    ['ID', 'Nome', 'Marca', 'Categoria', 'Stato', 'Condizioni', 'Taglia o dimensioni', 'Colore', 'Marketplace',
      'Data acquisto', 'Prezzo di acquisto', 'Spese di acquisto', 'Prezzo previsto', 'Valuta', 'Difetti', 'Descrizione'],
    products.map((p) => [
      p.id, p.name, p.brand, labelOf(CATEGORIES, p.category), labelOf(STATUSES, p.status),
      labelOf(CONDITIONS, p.condition), p.size, p.color, p.marketplace, formatDateNumeric(p.purchaseDate),
      csvMoney(p.purchasePriceCents), csvMoney(p.purchaseFeesCents), csvMoney(p.expectedPriceCents), currency,
      p.defects, p.description,
    ]),
  );
}

export function expensesCSV(expenses, currency) {
  return toCSV(
    ['Data', 'Categoria', 'Descrizione', 'Importo', 'Valuta'],
    expenses.map((e) => [
      formatDateNumeric(e.date), labelOf(EXPENSE_CATEGORIES, e.category), e.description, csvMoney(e.amountCents), currency,
    ]),
  );
}
