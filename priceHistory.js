// STOKLY — storico dei prezzi di un articolo.
// Si registra solo ciò che è davvero successo, dalla 2.0 in poi: nessun prezzo passato viene inventato.
// Ogni voce: { at: data e ora ISO, type, from: prezzo prima (null = primo prezzo), to: prezzo dopo, origin }.

import { MAX_CENTS } from './core.js';

export const MAX_PRICE_HISTORY = 200;

export const PRICE_TYPES = [
  { id: 'previsto', label: 'Prezzo di vendita previsto', short: 'Prezzo previsto', field: 'expectedPriceCents' },
  { id: 'acquisto', label: 'Prezzo di acquisto', short: 'Acquisto', field: 'purchasePriceCents' },
  { id: 'spese', label: 'Spese di acquisto', short: 'Spese', field: 'purchaseFeesCents' },
];

export const PRICE_ORIGINS = [
  { id: 'creazione', label: 'Creazione dell’articolo' },
  { id: 'modifica', label: 'Modifica dell’articolo' },
];

const valueOf = (product, field) => {
  const value = product?.[field];
  return Number.isSafeInteger(value) ? value : null;
};

/**
 * Voci da aggiungere salvando `after` al posto di `before`.
 * before = null: articolo nuovo (voci di creazione, solo per i prezzi che hanno un valore).
 */
export function diffPrices(before, after, { at, origin = 'modifica' }) {
  const entries = [];
  for (const type of PRICE_TYPES) {
    const to = valueOf(after, type.field);
    if (!before) {
      const isInitial = type.id === 'acquisto' ? to !== null : to !== null && (type.id !== 'spese' || to > 0);
      if (isInitial) entries.push({ at, type: type.id, from: null, to, origin: 'creazione' });
    } else {
      const from = valueOf(before, type.field);
      if (from !== to) entries.push({ at, type: type.id, from, to, origin });
    }
  }
  return entries;
}

/** Aggiunge le voci nuove. Oltre il limite si scartano le modifiche più vecchie (non i prezzi iniziali). */
export function appendHistory(history, entries) {
  const all = [...(Array.isArray(history) ? history : []), ...entries];
  let extra = all.length - MAX_PRICE_HISTORY;
  if (extra <= 0) return all;
  return all.filter((entry) => {
    if (extra > 0 && entry.origin !== 'creazione') { extra -= 1; return false; }
    return true;
  });
}

/** Rilegge uno storico arrivato da un file: tiene solo voci valide. */
export function sanitizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const amount = (v) => (v === null || (Number.isSafeInteger(v) && v >= 0 && v <= MAX_CENTS) ? v : undefined);
  const clean = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const type = PRICE_TYPES.find((t) => t.id === entry.type);
    const from = amount(entry.from === undefined ? null : entry.from);
    const to = amount(entry.to);
    const at = typeof entry.at === 'string' && !Number.isNaN(Date.parse(entry.at)) ? entry.at : null;
    if (!type || from === undefined || to === undefined || to === null || !at) continue;
    const origin = PRICE_ORIGINS.some((o) => o.id === entry.origin) ? entry.origin : 'modifica';
    clean.push({ at, type: type.id, from, to, origin });
  }
  return clean.slice(-MAX_PRICE_HISTORY);
}

/**
 * Riepilogo per la schermata: per ogni tipo di prezzo, primo prezzo noto, ultimo prezzo,
 * numero di modifiche (le voci di creazione non sono modifiche) e variazione totale.
 */
export function summarizeHistory(product) {
  const entries = [...(product?.priceHistory ?? [])].sort((a, b) => a.at.localeCompare(b.at));
  const types = PRICE_TYPES.map((type) => {
    const list = entries.filter((e) => e.type === type.id);
    const changes = list.filter((e) => e.origin !== 'creazione' && e.from !== null);
    const current = valueOf(product, type.field);
    // Primo prezzo noto: il prezzo di creazione, oppure quello che c'era prima della prima modifica registrata.
    const first = list.length ? (list[0].from ?? list[0].to) : current;
    return {
      ...type,
      entries: list,
      changeCount: changes.length,
      firstCents: first,
      currentCents: current,
      deltaCents: first !== null && current !== null ? current - first : null,
      fromCreation: list.length > 0 && list[0].origin === 'creazione',
    };
  });
  return { entries, types, changeCount: types.reduce((n, t) => n + t.changeCount, 0) };
}
