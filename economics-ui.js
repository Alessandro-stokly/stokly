// STOKLY — testi e piccoli pezzi di interfaccia condivisi da Dashboard, Report e Previsioni.

import { formatMoney, formatPercent, rangeLabel } from './core.js';
import { change } from './economics.js';
import { h } from './ui.js';

/** Come si chiama il confronto, per periodo scelto. */
const COMPARE_WITH = {
  week: 'alla settimana scorsa',
  month: 'al mese scorso',
  quarter: 'ai 3 mesi precedenti',
  year: 'all’anno scorso',
};

/** «+120,00 € (+12%) rispetto al mese scorso». null se non c'è un periodo da confrontare. */
export function comparisonText({ period, current, previous, previousRange, currency, kind = 'money' }) {
  if (!previousRange || previous === null || previous === undefined) return null;
  const { deltaCents, ratio } = change(current, previous);
  const where = `rispetto ${COMPARE_WITH[period] ?? 'a prima'} (${rangeLabel(previousRange).toLowerCase()})`;
  if (deltaCents === 0) return `Invariato ${where}`;
  const amount = kind === 'count' ? `${deltaCents > 0 ? '+' : '−'}${Math.abs(deltaCents)}` : formatMoney(deltaCents, currency, { sign: true });
  return `${amount}${ratio === null ? '' : ` (${ratio > 0 ? '+' : ''}${formatPercent(ratio)})`} ${where}`;
}

/** «1 vendita ha» / «3 vendite hanno»: l'inizio delle frasi sui costi ricostruiti o stimati. */
export const salesHave = (count) => (count === 1 ? '1 vendita ha' : `${count} vendite hanno`);

/** Avviso sulle vendite con costi non registrati al momento (quelle fatte con STOKLY 1.0.0). */
export function unverifiedNote(count) {
  if (!count) return null;
  return h('p', { class: 'note-warn' },
    `${salesHave(count)} costi ricostruiti o stimati: STOKLY 1.0.0 non salvava i costi al momento della vendita. `
    + 'I totali che le comprendono sono indicativi; le vendite nuove usano costi registrati.');
}

const FORMULAS = [
  ['Ricavi', 'somma dei prezzi a cui hai venduto.'],
  ['Costo degli articoli venduti', 'prezzo di acquisto più spese di acquisto, come erano quando hai venduto: se modifichi l’articolo dopo, la vendita non cambia.'],
  ['Profitto lordo', 'ricavi meno costo degli articoli venduti.'],
  ['Costi di vendita', 'commissioni, spedizione a tuo carico e altre spese scritte nella vendita.'],
  ['Spese generali', 'le voci della sezione Spese (imballaggi, promozioni…), ognuna nel periodo della sua data e contata una volta sola.'],
  ['Profitto netto', 'profitto lordo meno costi di vendita meno spese generali.'],
  ['Margine netto', 'profitto netto diviso ricavi.'],
  ['ROI', 'profitto netto diviso tutti i costi (articoli venduti, costi di vendita, spese generali).'],
  ['Capitale investito', 'quanto hai speso per gli articoli ancora disponibili (non venduti e non archiviati).'],
  ['Valore previsto del magazzino', 'somma dei prezzi previsti degli articoli disponibili che ne hanno uno. È una stima, non un incasso.'],
];

export function formulasSection() {
  return h('details', { class: 'formulas' },
    h('summary', {}, 'Come si calcolano i numeri'),
    h('dl', { class: 'formula-list' }, FORMULAS.map(([term, text]) => h('div', {}, h('dt', {}, term), h('dd', {}, text)))));
}
