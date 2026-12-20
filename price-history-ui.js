// STOKLY — scheda «Storico prezzi» di un articolo.
// Mostra solo ciò che è stato davvero registrato (dalla 2.0 in poi): prezzo iniziale, numero di modifiche,
// ultimo prezzo ed evoluzione. Per gli articoli creati con la 1.0.0 lo storico parte dal primo salvataggio con la 2.0.

import { countLabel, formatDate, formatMoney, formatPercent, toISODate } from './core.js';
import { PRICE_ORIGINS, summarizeHistory } from './priceHistory.js';
import { button, h, section } from './ui.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...children) => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  el.append(...children);
  return el;
};

const ORIGIN = Object.fromEntries(PRICE_ORIGINS.map((o) => [o.id, o.label]));
const dayOf = (iso) => formatDate(toISODate(new Date(iso)));
const timeOf = (iso) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const VISIBLE_ENTRIES = 8;

/** Piccolo grafico a gradini: il prezzo resta quello fino alla modifica successiva (e fino a oggi). */
function stepChart(type, currency) {
  const points = type.entries.map((e) => ({ t: Date.parse(e.at), value: e.to }));
  if (type.currentCents !== null) points.push({ t: Date.now(), value: type.currentCents });
  if (points.length < 2) return null;
  const width = 300;
  const height = 96;
  const pad = { left: 8, right: 8, top: 10, bottom: 10 };
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const t0 = points[0].t;
  const last = points[points.length - 1];
  const span = Math.max(1, last.t - t0);
  const x = (t) => pad.left + ((t - t0) / span) * (width - pad.left - pad.right);
  const y = (v) => (max === min ? height / 2 : pad.top + (1 - (v - min) / (max - min)) * (height - pad.top - pad.bottom));

  let path = `M ${x(points[0].t).toFixed(1)} ${y(points[0].value).toFixed(1)}`;
  for (let i = 1; i < points.length; i += 1) {
    path += ` H ${x(points[i].t).toFixed(1)} V ${y(points[i].value).toFixed(1)}`;
  }
  const dots = type.entries.map((e) => svg('circle', { cx: x(Date.parse(e.at)).toFixed(1), cy: y(e.to).toFixed(1), r: 3.5, class: 'price-dot' }));
  const label = `Andamento di «${type.short.toLowerCase()}»: da ${formatMoney(points[0].value, currency)} a ${formatMoney(last.value, currency)} in ${countLabel(type.changeCount, 'modifica', 'modifiche')}.`;
  return svg('svg', { class: 'price-chart', viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': label, preserveAspectRatio: 'none' },
    svg('path', { d: path, class: 'price-line' }), ...dots);
}

function entryRow(entry, currency) {
  const delta = entry.from === null ? null : entry.to - entry.from;
  const what = entry.origin === 'creazione'
    ? `Prezzo iniziale: ${formatMoney(entry.to, currency)}`
    : entry.from === null
      ? `Impostato: ${formatMoney(entry.to, currency)}`
      : `Da ${formatMoney(entry.from, currency)} a ${formatMoney(entry.to, currency)}`;
  return h('li', { class: 'price-entry' },
    h('span', { class: 'price-when' }, `${dayOf(entry.at)}, ${timeOf(entry.at)}`),
    h('span', { class: 'price-what' }, what),
    delta !== null ? h('span', { class: 'price-delta' }, formatMoney(delta, currency, { sign: true })) : null,
    h('span', { class: 'muted price-origin' }, ORIGIN[entry.origin] ?? ORIGIN.modifica));
}

function typeBlock(type, currency) {
  const { entries } = type;
  const shown = h('ul', { class: 'price-list' });
  let expanded = false;
  const fill = () => {
    const list = expanded ? entries : entries.slice(-VISIBLE_ENTRIES);
    shown.replaceChildren(...list.map((entry) => entryRow(entry, currency)));
  };
  fill();
  const more = entries.length > VISIBLE_ENTRIES
    ? button(`Mostra tutte le ${entries.length} voci`, {
      small: true,
      onClick: (event) => { expanded = true; fill(); event.currentTarget.remove(); },
    })
    : null;

  const percent = type.firstCents ? type.deltaCents / type.firstCents : null;
  const rows = [
    ['Prezzo iniziale', type.firstCents === null ? 'non registrato' : `${formatMoney(type.firstCents, currency)}${type.fromCreation ? '' : ' (primo prezzo registrato)'}`],
    ['Modifiche', String(type.changeCount)],
    ['Ultimo prezzo', type.currentCents === null ? 'nessuno' : formatMoney(type.currentCents, currency)],
    ['Variazione', type.deltaCents === null ? '—' : `${formatMoney(type.deltaCents, currency, { sign: true })}${percent === null ? '' : ` (${formatPercent(percent)})`}`],
  ];
  return h('div', { class: 'price-type' },
    h('h3', {}, type.label),
    h('dl', { class: 'info' }, rows.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value)))),
    stepChart(type, currency),
    entries.length
      ? h('details', { open: type.id === 'previsto' && entries.length <= 12 },
        h('summary', {}, `Evoluzione (${countLabel(entries.length, 'voce', 'voci')})`), shown, more)
      : null);
}

export function priceHistorySection({ app, product, currency }) {
  const summary = summarizeHistory(product);
  const { schema } = app.data;
  const known = summary.types.filter((type) => type.entries.length || type.currentCents !== null);
  const hasCreation = summary.entries.some((e) => e.origin === 'creazione');

  const body = [];
  if (!summary.entries.length) {
    body.push(h('p', { class: 'muted' }, product.expectedPriceCents === null || product.expectedPriceCents === undefined
      ? 'Nessun prezzo previsto: lo storico comincia quando ne imposti uno o modifichi i prezzi dell’articolo.'
      : 'Nessuna modifica registrata finora: lo storico si riempie quando cambi un prezzo di questo articolo.'));
  }
  for (const type of known) {
    if (type.id === 'spese' && !type.entries.length) continue; // niente spese, niente storico da mostrare
    body.push(typeBlock(type, currency));
  }
  if (!hasCreation && schema?.migratedAt) {
    body.push(h('p', { class: 'muted' },
      `Storico attivo dal ${dayOf(schema.migratedAt)}: i prezzi di prima non erano registrati da STOKLY 1.0.0 e non vengono inventati.`));
  }
  return section('Storico prezzi', body, { className: 'card price-history' });
}
