// STOKLY — pezzi di schermata usati da più pagine (righe di articoli e vendite, pagina «non trovato»).

import {
  CATEGORIES, COST_SOURCES, MARKETPLACES, costOf, formatDate, formatMoney, labelOf,
} from './core.js';
import {
  emptyState, h, linkButton, listRow, pageHeader, statusBadge, thumb, tone,
} from './ui.js';

export const MARKET_OPTIONS = [{ id: '', label: 'Non specificato' }, ...MARKETPLACES.map((m) => ({ id: m, label: m }))];

export function notFound(app, title, fallback) {
  return h('div', { class: 'view' },
    pageHeader({ title, onBack: () => app.back(fallback) }),
    emptyState({
      title: 'Non c’è più',
      text: 'Forse è stato eliminato.',
      actions: [linkButton('Torna all’elenco', `#${fallback}`, { variant: 'primary' })],
    }));
}

const productSubtitle = (product) => [product.brand, product.size].filter(Boolean).join(', ')
  || labelOf(CATEGORIES, product.category);

export function productRow(product, sale, currency) {
  const priced = product.expectedPriceCents !== null && product.expectedPriceCents !== undefined;
  return listRow({
    href: `#/inventario/${product.id}`,
    leading: thumb(product),
    title: product.name,
    subtitle: productSubtitle(product),
    badge: statusBadge(product.status),
    value: sale ? formatMoney(sale.salePriceCents, currency) : priced ? formatMoney(product.expectedPriceCents, currency) : 'Senza prezzo',
    valueClass: sale ? 'value-real' : priced ? 'value-expected' : 'muted',
    valueNote: `pagato ${formatMoney(costOf(product), currency)}`,
  });
}

export function saleRow({ sale, product, result }, currency) {
  return listRow({
    href: `#/vendite/${sale.id}`,
    leading: thumb(product),
    title: product.name,
    subtitle: [formatDate(sale.date), sale.marketplace].filter(Boolean).join(', '),
    value: formatMoney(result.netCents, currency, { sign: true }),
    valueClass: `value-real ${tone(result.netCents)}`,
    valueNote: `venduto a ${formatMoney(sale.salePriceCents, currency)}${result.costSource && result.costSource !== 'registrato' ? ` · ${labelOf(COST_SOURCES, result.costSource).toLowerCase()}` : ''}`,
  });
}
