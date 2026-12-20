// STOKLY — formule economiche in un solo posto.
// Home, Dashboard, Report e Previsioni usano queste funzioni: così i numeri non si contraddicono.
//
//   Ricavi             = somma dei prezzi di vendita
//   Costo del venduto  = acquisto + spese di acquisto degli articoli venduti (costi fissati alla vendita)
//   Profitto lordo     = Ricavi − Costo del venduto
//   Costi di vendita   = commissioni + spedizione + altre spese delle vendite
//   Spese generali     = voci della sezione «Spese» (ognuna conta nel mese della sua data, una sola volta)
//   Profitto netto     = Profitto lordo − Costi di vendita − Spese generali
//   Margine netto      = Profitto netto ÷ Ricavi

import {
  addDays, addMonths, fromISODate, inRange, isAvailable, summarize, toISODate, todayISO,
} from './core.js';

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);

export const rowsInRange = (rows, range) => rows.filter((r) => inRange(r.sale.date, range));
export const expensesInRange = (expenses, range) => expenses.filter((e) => inRange(e.date, range));

/** Totali di un periodo: vendite (rows di joinSales) e spese generali. */
export function aggregate(rows, expenses = []) {
  const sales = summarize(rows);
  const generalExpensesCents = sum(expenses, (e) => e.amountCents);
  const netProfitCents = sales.profitCents - generalExpensesCents;
  const totalCostCents = sales.costCents + generalExpensesCents;
  return {
    count: sales.count,
    revenueCents: sales.revenueCents,
    costOfGoodsCents: sales.costOfGoodsCents,
    grossProfitCents: sales.grossCents,
    sellingCostsCents: sales.sellingCostsCents,
    saleProfitCents: sales.profitCents, // dopo i costi di vendita, prima delle spese generali
    generalExpensesCents,
    netProfitCents,
    grossMargin: sales.revenueCents > 0 ? sales.grossCents / sales.revenueCents : null,
    netMargin: sales.revenueCents > 0 ? netProfitCents / sales.revenueCents : null,
    roi: totalCostCents > 0 ? netProfitCents / totalCostCents : null,
    averageSaleCents: sales.count ? Math.round(sales.revenueCents / sales.count) : null,
    unverifiedCount: sales.unverifiedCount,
  };
}

/** Un mese per volta: le spese generali contano nel mese della loro data. */
export function monthlyAggregates(rows, expenses, keys) {
  return keys.map((key) => {
    const inMonth = rows.filter((r) => r.sale.date.startsWith(key));
    const monthExpenses = expenses.filter((e) => e.date.startsWith(key));
    return { key, ...aggregate(inMonth, monthExpenses) };
  });
}

const daysBetween = (fromIso, toIso) => Math.round((fromISODate(toIso) - fromISODate(fromIso)) / 86_400_000);

/**
 * Periodo da confrontare con quello scelto. Se il periodo non è ancora finito si confronta lo stesso tratto
 * (dall'1 al 13 di questo mese contro dall'1 al 13 del mese scorso), non mezzo mese contro un mese intero.
 * null se non ha senso (tutto il periodo).
 */
export function previousRange(period, range, today = todayISO()) {
  if (!range?.from) return null;
  const elapsedTo = range.to > today ? today : range.to;
  const days = Math.max(0, daysBetween(range.from, elapsedTo)); // giorni passati dall'inizio del periodo
  const cut = (from, end) => {
    const to = addDays(from, days);
    return { from, to: to > end ? end : to };
  };
  if (period === 'week') return cut(addDays(range.from, -7), addDays(range.from, -1));
  if (period === 'month') return cut(addMonths(range.from, -1), addDays(range.from, -1));
  if (period === 'year') {
    const year = Number(range.from.slice(0, 4)) - 1;
    return cut(`${year}-01-01`, `${year}-12-31`);
  }
  // ultimi 3 mesi (finestra mobile che finisce oggi): i 3 mesi precedenti
  return { from: addMonths(range.from, -3), to: addDays(range.from, -1) };
}

/** Variazione tra due periodi: assoluta e in percentuale (null se il periodo di partenza vale zero). */
export function change(currentCents, previousCents) {
  if (previousCents === null || previousCents === undefined) return { deltaCents: null, ratio: null };
  const deltaCents = currentCents - previousCents;
  return { deltaCents, ratio: previousCents !== 0 ? deltaCents / Math.abs(previousCents) : null };
}

/** Magazzino: capitale investito (costo) e valore di vendita previsto degli articoli ancora disponibili. */
export function inventoryFigures(products) {
  const available = products.filter(isAvailable);
  const priced = available.filter((p) => Number.isSafeInteger(p.expectedPriceCents));
  const cost = (p) => (p.purchasePriceCents || 0) + (p.purchaseFeesCents || 0);
  return {
    count: available.length,
    capitalCents: sum(available, cost),
    expectedValueCents: sum(priced, (p) => p.expectedPriceCents),
    pricedCostCents: sum(priced, cost),
    pricedCount: priced.length,
    unpricedCount: available.length - priced.length,
    potentialProfitCents: sum(priced, (p) => p.expectedPriceCents) - sum(priced, cost),
  };
}

/** Mesi (AAAA-MM) da `fromKey` a `toKey` inclusi. */
export function monthKeysBetween(fromKey, toKey) {
  const keys = [];
  let cursor = `${fromKey}-01`;
  while (cursor.slice(0, 7) <= toKey && keys.length < 600) {
    keys.push(cursor.slice(0, 7));
    cursor = addMonths(cursor, 1);
  }
  return keys;
}

export const monthKeyOf = (iso) => iso.slice(0, 7);
export const currentMonthKey = (today = todayISO()) => today.slice(0, 7);
export function lastDayOfMonth(key) {
  const first = fromISODate(`${key}-01`);
  return toISODate(new Date(first.getFullYear(), first.getMonth() + 1, 0, 12));
}
