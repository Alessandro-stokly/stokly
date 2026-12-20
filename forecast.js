// STOKLY — previsioni economiche semplici, solo sui dati reali dell'utente.
//
// Metodo (volutamente elementare, spiegato anche nella schermata):
//  - si guardano gli ultimi mesi COMPLETI (al massimo 6; il mese in corso è escluso perché non è finito);
//  - la stima per il mese prossimo è la MEDIA di quei mesi (nessuna crescita inventata);
//  - l'intervallo mostrato è quello realmente osservato: dal mese peggiore al mese migliore;
//  - la tendenza (crescita o calo) è solo un'informazione, non viene proiettata nel futuro;
//  - sotto la soglia minima di dati non si mostra nessun numero.
// Nessuna previsione è una certezza né una promessa di guadagno.

import { addMonths, todayISO } from './core.js';
import { aggregate, monthKeysBetween, monthlyAggregates } from './economics.js';

export const FORECAST_MAX_MONTHS = 6;
export const FORECAST_MIN_MONTHS = 3;
export const FORECAST_MIN_SALES = 10;

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;

// Pendenza della retta che meglio segue i valori (minimi quadrati), in unità al mese.
export function slope(values) {
  const n = values.length;
  if (n < 2) return 0;
  const xMean = (n - 1) / 2;
  const yMean = mean(values);
  let num = 0;
  let den = 0;
  values.forEach((y, x) => { num += (x - xMean) * (y - yMean); den += (x - xMean) ** 2; });
  return den === 0 ? 0 : num / den;
}

function describe(values) {
  const expected = Math.round(mean(values));
  return { expectedCents: expected, lowCents: Math.min(...values), highCents: Math.max(...values) };
}

function trendOf(values) {
  if (values.length < 4) return { direction: 'incerta', note: 'Con meno di 4 mesi non si può dire se stai crescendo o calando.' };
  const average = Math.abs(mean(values));
  const perMonth = slope(values);
  if (average === 0 || Math.abs(perMonth) < average * 0.05) return { direction: 'stabile', note: 'I mesi sono stati abbastanza simili tra loro.' };
  return perMonth > 0
    ? { direction: 'crescita', note: 'Negli ultimi mesi i risultati sono mediamente saliti, ma la stima qui sotto non conta su questa crescita.' }
    : { direction: 'calo', note: 'Negli ultimi mesi i risultati sono mediamente scesi, ma la stima qui sotto non conta su questo calo.' };
}

/**
 * rows = vendite unite agli articoli (joinSales), expenses = spese generali.
 * Restituisce sempre un oggetto con `status`: 'insufficiente' oppure 'ok'.
 */
export function buildForecast(rows, expenses, today = todayISO()) {
  const currentKey = today.slice(0, 7);
  const lastComplete = addMonths(`${currentKey}-01`, -1).slice(0, 7);
  const firstSaleKey = rows.length ? rows.reduce((min, r) => (r.sale.date < min ? r.sale.date : min), rows[0].sale.date).slice(0, 7) : null;
  const windowStart = addMonths(`${lastComplete}-01`, -(FORECAST_MAX_MONTHS - 1)).slice(0, 7);
  const startKey = firstSaleKey && firstSaleKey > windowStart ? firstSaleKey : windowStart;
  const keys = firstSaleKey && startKey <= lastComplete ? monthKeysBetween(startKey, lastComplete) : [];
  const months = monthlyAggregates(rows, expenses, keys);
  const salesInWindow = months.reduce((n, m) => n + m.count, 0);

  const base = {
    reference: keys.length ? { fromKey: keys[0], toKey: keys[keys.length - 1], months: keys.length } : null,
    progress: {
      months: keys.length, neededMonths: FORECAST_MIN_MONTHS,
      sales: salesInWindow, neededSales: FORECAST_MIN_SALES,
    },
    months,
    currentMonth: aggregate(rows.filter((r) => r.sale.date.startsWith(currentKey)), expenses.filter((e) => e.date.startsWith(currentKey))),
    currentKey,
  };

  if (keys.length < FORECAST_MIN_MONTHS || salesInWindow < FORECAST_MIN_SALES) {
    return { ...base, status: 'insufficiente' };
  }

  const revenue = describe(months.map((m) => m.revenueCents));
  const netProfit = describe(months.map((m) => m.netProfitCents));
  const counts = months.map((m) => m.count);
  const countStats = { expected: Math.round(mean(counts)), low: Math.min(...counts), high: Math.max(...counts) };
  const spread = revenue.expectedCents > 0 ? (revenue.highCents - revenue.lowCents) / revenue.expectedCents : null;

  const nextKeys = [1, 2, 3].map((i) => addMonths(`${currentKey}-01`, i).slice(0, 7));
  return {
    ...base,
    status: 'ok',
    revenue,
    netProfit,
    salesCount: countStats,
    nextMonthKey: nextKeys[0],
    nextKeys,
    // prossimi 3 mesi = tre volte la stima mensile; l'intervallo è volutamente largo (tre mesi tutti al meglio o al peggio)
    threeMonths: {
      revenue: { expectedCents: revenue.expectedCents * 3, lowCents: revenue.lowCents * 3, highCents: revenue.highCents * 3 },
      netProfit: { expectedCents: netProfit.expectedCents * 3, lowCents: netProfit.lowCents * 3, highCents: netProfit.highCents * 3 },
    },
    variability: spread === null ? 'alta' : spread > 1 ? 'alta' : spread > 0.4 ? 'media' : 'bassa',
    trend: trendOf(months.map((m) => m.netProfitCents)),
  };
}
