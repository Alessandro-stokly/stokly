// STOKLY — Inventario: elenco e scheda articolo.

import {
  CATEGORIES, CONDITIONS, STATUSES, costOf, countLabel, debounce, formatDate, formatMoney, formatPercent, isAvailable, labelOf,
  matchesSearch, saleResult,
} from './core.js';
import {
  breakdownRows, button, confirmDialog, emptyState, h, icon, linkButton, pageHeader, receipt, section, showError,
  statusBadge, toast,
} from './ui.js';
import { priceHistorySection } from './price-history-ui.js';
import { notFound, productRow } from './views-shared.js';

/* ------------------------------------------------------------------ */
/* Inventario: elenco                                                  */
/* ------------------------------------------------------------------ */

const filters = { q: '', category: '', status: '', sort: 'recent' };
const PAGE_SIZE = 100; // righe disegnate per volta: con migliaia di articoli la lista resta fluida
const SEARCH_DELAY_MS = 150;

const price = (p, fallback) => (p.expectedPriceCents ?? fallback);
const SORTS = {
  recent: { label: 'Aggiunti di recente', compare: (a, b) => b.createdAt.localeCompare(a.createdAt) },
  'date-desc': { label: 'Acquisto: più recente', compare: (a, b) => (b.purchaseDate || '').localeCompare(a.purchaseDate || '') },
  'date-asc': { label: 'Acquisto: più vecchio', compare: (a, b) => (a.purchaseDate || '9999').localeCompare(b.purchaseDate || '9999') },
  'price-desc': { label: 'Prezzo previsto: alto', compare: (a, b) => price(b, -1) - price(a, -1) },
  'price-asc': { label: 'Prezzo previsto: basso', compare: (a, b) => price(a, Infinity) - price(b, Infinity) || 0 },
  'cost-desc': { label: 'Costo: alto', compare: (a, b) => costOf(b) - costOf(a) },
  'cost-asc': { label: 'Costo: basso', compare: (a, b) => costOf(a) - costOf(b) },
};

export function inventoryView({ app, query }) {
  const { products, sales, prefs } = app.data;
  const currency = prefs.currency;
  if (query.has('stato')) {
    Object.assign(filters, { q: '', category: '', status: query.get('stato') });
    // Il filtro richiesto dal link vale una volta sola: poi comandano i menu.
    history.replaceState(history.state, '', '#/inventario');
  }

  const header = pageHeader({
    title: 'Inventario',
    actions: [linkButton('Aggiungi', '#/inventario/nuovo', { variant: 'primary', iconName: 'plus', small: true })],
  });
  if (!products.length) {
    return h('div', { class: 'view' }, header, emptyState({
      title: 'Il magazzino è vuoto',
      text: 'Ogni articolo che aggiungi compare qui, con foto, costo e prezzo previsto.',
      actions: [linkButton('Aggiungi articolo', '#/inventario/nuovo', { variant: 'primary', iconName: 'plus' })],
    }));
  }

  const soldBy = new Map(sales.map((sale) => [sale.productId, sale]));
  const results = h('div', { class: 'results' });
  // Le righe si costruiscono una volta sola e si riusano a ogni filtro o ricerca.
  const rows = new Map();
  const rowFor = (p) => {
    if (!rows.has(p.id)) rows.set(p.id, productRow(p, soldBy.get(p.id), currency));
    return rows.get(p.id);
  };

  const renderList = () => {
    const found = products
      .filter((p) => matchesSearch(p, filters.q))
      .filter((p) => !filters.category || p.category === filters.category)
      .filter((p) => !filters.status || (filters.status === 'disponibili' ? isAvailable(p) : p.status === filters.status))
      .sort(SORTS[filters.sort].compare);
    if (!found.length) {
      results.replaceChildren(emptyState({
        iconName: 'search',
        title: 'Nessun articolo trovato',
        text: 'Cambia la ricerca o i filtri.',
        actions: [button('Azzera filtri', { onClick: () => { Object.assign(filters, { q: '', category: '', status: '' }); app.refresh(); } })],
      }));
      return;
    }
    const spent = found.reduce((total, p) => total + costOf(p), 0);
    const status = h('p', { class: 'result-count', role: 'status' });
    const list = h('ul', { class: 'list list-grid' });
    const more = button('', { onClick: () => showNext(true) });
    let shown = 0;
    const showNext = (moveFocus = false) => {
      const batch = found.slice(shown, shown + PAGE_SIZE);
      list.append(...batch.map(rowFor));
      shown += batch.length;
      const total = `${countLabel(found.length, 'articolo', 'articoli')}, spesa ${formatMoney(spent, currency)}`;
      status.textContent = shown < found.length ? `${total}. In elenco i primi ${shown}.` : total;
      more.hidden = shown >= found.length;
      more.textContent = `Mostra altri ${Math.min(PAGE_SIZE, found.length - shown)}`;
      // il pulsante sparisce quando l'elenco è completo: il focus passa alla prima riga nuova, non si perde
      if (moveFocus && batch.length) list.children[shown - batch.length]?.querySelector('a')?.focus();
    };
    showNext();
    results.replaceChildren(status, list, more);
  };
  const searchLater = debounce(renderList, SEARCH_DELAY_MS);

  const select = (label, value, options, onChange) => h('select', {
    'aria-label': label, value, onChange: (event) => { onChange(event.target.value); renderList(); },
  }, options.map((o) => h('option', { value: o.id }, o.label)));

  const controls = h('div', { class: 'filters' },
    h('label', { class: 'search' }, icon('search', 18),
      h('input', {
        type: 'search', placeholder: 'Cerca nome, marca, taglia…', 'aria-label': 'Cerca nell’inventario',
        value: filters.q, autocomplete: 'off', enterkeyhint: 'search',
        onInput: (event) => { filters.q = event.target.value; searchLater(); },
        onKeydown: (event) => { if (event.key === 'Enter') { searchLater.flush(); event.target.blur(); } },
      })),
    h('div', { class: 'filter-row' },
      select('Filtra per categoria', filters.category, [{ id: '', label: 'Tutte le categorie' }, ...CATEGORIES], (v) => { filters.category = v; }),
      select('Filtra per stato', filters.status,
        [{ id: '', label: 'Tutti gli stati' }, { id: 'disponibili', label: 'Non venduti' }, ...STATUSES], (v) => { filters.status = v; }),
      select('Ordina', filters.sort, Object.entries(SORTS).map(([id, s]) => ({ id, label: s.label })), (v) => { filters.sort = v; })));

  renderList();
  return h('div', { class: 'view' }, header, controls, results);
}

/* ------------------------------------------------------------------ */
/* Inventario: scheda articolo                                         */
/* ------------------------------------------------------------------ */

export function productDetailView({ app, params }) {
  const product = app.data.products.find((p) => p.id === params[0]);
  if (!product) return notFound(app, 'Articolo non trovato', '/inventario');
  const sale = app.data.sales.find((s) => s.productId === product.id);
  const currency = app.data.prefs.currency;

  const gallery = h('div', { class: 'gallery', hidden: !product.photoCount });
  if (product.photoCount) {
    app.db.getPhotos(product.id).then((photos) => {
      gallery.classList.toggle('gallery-single', photos.length === 1);
      gallery.replaceChildren(...photos.map((src, i) => h('img', { src, alt: `Foto ${i + 1} di ${product.name}` })));
    }).catch(showError);
  }

  const setStatus = async (status, message) => {
    try {
      await app.db.saveProduct({ ...product, status });
      await app.reload();
      app.refresh();
      toast(message, { type: 'success' });
    } catch (error) { showError(error); }
  };

  const remove = async () => {
    const confirmed = await confirmDialog({
      title: 'Eliminare l’articolo?',
      message: sale
        ? `«${product.name}» ha una vendita registrata: eliminandolo cancelli anche la vendita e le statistiche cambiano. Non si può annullare.`
        : `«${product.name}» e le sue foto saranno eliminati. Non si può annullare.`,
      confirmLabel: sale ? 'Elimina articolo e vendita' : 'Elimina articolo',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await app.db.deleteProduct(product.id);
      await app.reload();
      app.go('/inventario', { replace: true });
      toast('Articolo eliminato.', { type: 'success' });
    } catch (error) { showError(error); }
  };

  let money;
  if (sale) {
    const result = saleResult(sale, product);
    money = section('Risultato della vendita', [
      h('p', { class: 'muted' }, `Venduto il ${formatDate(sale.date)}${sale.marketplace ? ` su ${sale.marketplace}` : ''}.`),
      receipt({ currency, rows: breakdownRows(result), total: { label: 'Profitto netto', cents: result.netCents } }),
      h('p', { class: 'ratios' }, `Margine ${formatPercent(result.margin)}, ROI ${formatPercent(result.roi)}`),
      linkButton('Modifica vendita', `#/vendite/${sale.id}`, { iconName: 'edit', full: true }),
    ], { className: 'card' });
  } else {
    const priced = product.expectedPriceCents !== null && product.expectedPriceCents !== undefined;
    const potential = priced ? product.expectedPriceCents - costOf(product) : null;
    money = section('Stima, non ancora venduto', [
      receipt({
        currency,
        expected: true,
        rows: [
          { label: 'Prezzo previsto', cents: product.expectedPriceCents },
          { label: 'Prezzo di acquisto', cents: product.purchasePriceCents, subtract: true },
          { label: 'Spese di acquisto', cents: product.purchaseFeesCents, subtract: true },
        ],
        total: priced ? { label: 'Profitto potenziale', cents: potential } : null,
      }),
      h('p', { class: 'muted' }, priced ? 'Prima di commissioni e spedizione.' : 'Aggiungi un prezzo previsto per vedere la stima.'),
    ], { className: 'card' });
  }

  const actions = h('div', { class: 'action-stack' },
    sale ? null : linkButton('Segna come venduto', `#/vendite/nuova?articolo=${product.id}`, { variant: 'primary', iconName: 'receipt', full: true }),
    h('div', { class: 'action-grid' },
      linkButton('Crea annuncio', `#/annuncio?articolo=${product.id}`, { iconName: 'edit' }),
      linkButton('Calcola profitto', `#/calcolatore?articolo=${product.id}`, { iconName: 'calculator' }),
      product.status === 'da-pubblicare'
        ? button('Segna pubblicato', { iconName: 'check', onClick: () => setStatus('pubblicato', 'Segnato come pubblicato.') }) : null,
      product.status === 'pubblicato'
        ? button('Da pubblicare', { iconName: 'refresh', onClick: () => setStatus('da-pubblicare', 'Segnato da pubblicare.') }) : null,
      !sale && product.status !== 'archiviato'
        ? button('Archivia', { iconName: 'box', onClick: () => setStatus('archiviato', 'Articolo archiviato.') }) : null,
      product.status === 'archiviato'
        ? button('Ripristina', { iconName: 'refresh', onClick: () => setStatus('da-pubblicare', 'Di nuovo in inventario.') }) : null));

  const info = [
    ['Categoria', labelOf(CATEGORIES, product.category)],
    ['Marca', product.brand],
    ['Condizioni', labelOf(CONDITIONS, product.condition)],
    ['Taglia o dimensioni', product.size],
    ['Colore', product.color],
    ['Marketplace', product.marketplace],
    ['Data di acquisto', product.purchaseDate ? formatDate(product.purchaseDate) : ''],
    ['Difetti', product.defects],
    ['Descrizione', product.description],
  ].filter(([, value]) => value);

  return h('div', { class: 'view view-detail' },
    pageHeader({
      title: 'Articolo',
      onBack: () => app.back('/inventario'),
      actions: [linkButton('Modifica', `#/inventario/${product.id}/modifica`, { iconName: 'edit', small: true })],
    }),
    h('div', { class: 'columns' },
      h('div', { class: 'column' },
        gallery,
        h('div', { class: 'detail-title' }, h('h2', {}, product.name), statusBadge(product.status)),
        actions),
      h('div', { class: 'column' },
        money,
        priceHistorySection({ app, product, currency }),
        section('Dettagli', h('dl', { class: 'info' }, info.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value)))), { className: 'card' }),
        button('Elimina articolo', { variant: 'danger-quiet', iconName: 'trash', full: true, onClick: remove }))));
}
