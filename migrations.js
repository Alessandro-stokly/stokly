// STOKLY — migrazioni dei dati salvati.
// Funzioni pure: ricevono i record, restituiscono i record nuovi e un rapporto.
// Non toccano il database: ci pensa database.js, dentro un'unica transazione.
//
// Schema 1 (STOKLY 1.0.0): le vendite non conservano i costi di acquisto.
// Schema 2 (STOKLY 2.0.0): ogni vendita conserva i costi del momento (+ da dove arrivano),
//                          ogni articolo ha uno storico dei prezzi (vuoto per i dati vecchi).

import { COST_SOURCES } from './core.js';

// Margine entro cui articolo e vendita risultano salvati «insieme» (la 1.0.0 li scrive nella stessa transazione).
export const SAME_SAVE_WINDOW_MS = 5000;

const time = (iso) => {
  const value = Date.parse(iso);
  return Number.isNaN(value) ? null : value;
};

/**
 * Decide da dove arrivano i costi di una vendita vecchia. Non inventa nulla:
 *  - ricostruito: l'articolo non risulta modificato dopo la vendita, quindi i costi attuali sono quelli di allora;
 *  - stimato: l'articolo è stato modificato dopo la vendita, i costi potrebbero essere cambiati;
 *  - non-disponibile: l'articolo non esiste più, i costi non si possono ricostruire.
 */
export function legacyCostSource(sale, product) {
  if (!product) return 'non-disponibile';
  const saleTime = time(sale.updatedAt);
  const productTime = time(product.updatedAt);
  if (saleTime === null || productTime === null) return 'stimato';
  return productTime <= saleTime + SAME_SAVE_WINDOW_MS ? 'ricostruito' : 'stimato';
}

export function migrateSaleToV2(sale, product, capturedAt) {
  if (COST_SOURCES.some((s) => s.id === sale.costSource)) return sale; // già nel formato nuovo
  const source = legacyCostSource(sale, product);
  const known = source !== 'non-disponibile';
  return {
    ...sale,
    purchasePriceCents: known ? product.purchasePriceCents ?? 0 : null,
    purchaseFeesCents: known ? product.purchaseFeesCents ?? 0 : null,
    costSource: source,
    costCapturedAt: capturedAt,
  };
}

export function migrateProductToV2(product) {
  return Array.isArray(product.priceHistory) ? product : { ...product, priceHistory: [] };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Da schema 1 a schema 2. Restituisce { products, sales, report }.
 * Lancia un errore se il risultato non è identico all'originale nei campi già esistenti:
 * in quel caso la transazione di database viene annullata e i dati restano com'erano.
 */
export function migrateToV2({ products, sales }, capturedAt) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const newProducts = products.map(migrateProductToV2);
  const newSales = sales.map((sale) => migrateSaleToV2(sale, byId.get(sale.productId), capturedAt));

  const check = (before, after, label) => {
    if (before.length !== after.length) throw new Error(`Migrazione annullata: numero di ${label} diverso.`);
    before.forEach((record, index) => {
      for (const key of Object.keys(record)) {
        if (!same(record[key], after[index][key])) {
          throw new Error(`Migrazione annullata: il campo «${key}» di un record (${label}) risulterebbe cambiato.`);
        }
      }
    });
  };
  check(products, newProducts, 'articoli');
  check(sales, newSales, 'vendite');

  const count = (source) => newSales.filter((s) => s.costSource === source).length;
  return {
    products: newProducts,
    sales: newSales,
    report: {
      products: newProducts.length,
      sales: newSales.length,
      ricostruito: count('ricostruito'),
      stimato: count('stimato'),
      nonDisponibile: count('non-disponibile'),
    },
  };
}

/** Le migrazioni da eseguire, nell'ordine. Aggiungerne una nuova = aggiungere un elemento. */
export const MIGRATIONS = [
  { from: 1, to: 2, label: 'Costi delle vendite e storico prezzi', run: migrateToV2 },
];
