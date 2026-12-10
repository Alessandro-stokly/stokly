// STOKLY — Home, Inventario e Vendite.

import {
  CATEGORIES, CONDITIONS, MARKETPLACES, PERIODS, STATUSES,
  chartMonthKeys, commissionFor, costOf, findDuplicate, formatDate, formatMoney, formatNumber, formatPercent,
  inRange, inventorySnapshot, isAvailable, isValidISODate, joinSales, labelOf, matchesSearch, monthLabel,
  monthlySeries, parseMoney, percentToInput, periodRange, profitBreakdown, rangeLabel, saleResult, summarize,
  todayISO,
} from './core.js';
import { MAX_PHOTOS, newId } from './database.js';
import {
  banner, barChart, breakdownRows, button, chips, confirmDialog, emptyState, formRow, h, icon, isIOS,
  isStandalone, linkButton, listRow, local, logoMark, moneyField, pageHeader, percentField, receipt, section,
  selectField, showError, statGrid, statusBadge, textField, textareaField, thumb, toast, tone,
} from './ui.js';
import { backupReminderText, enterDemo, exportBackup } from './views-data.js';

const MARKET_OPTIONS = [{ id: '', label: 'Non specificato' }, ...MARKETPLACES.map((m) => ({ id: m, label: m }))];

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
    valueNote: `venduto a ${formatMoney(sale.salePriceCents, currency)}`,
  });
}

/* ------------------------------------------------------------------ */
/* Home                                                                */
/* ------------------------------------------------------------------ */

function homeBanners(app) {
  const list = [];
  const reminder = backupReminderText(app);
  if (reminder) {
    list.push(banner({
      iconName: 'download',
      tone: 'warn',
      title: 'Metti al sicuro i tuoi dati',
      text: `${reminder} I dati sono solo su questo dispositivo.`,
      actions: [
        button('Esporta backup', { variant: 'primary', small: true, onClick: () => exportBackup(app) }),
        button('Più tardi', {
          small: true,
          onClick: () => { local.set('backupSnooze', Date.now() + 86_400_000); app.refresh(); },
        }),
      ],
    }));
  }
  if (!isStandalone() && !local.get('installHintDismissed') && (isIOS() || app.installPrompt)) {
    const dismiss = button('Non ora', { small: true, onClick: () => { local.set('installHintDismissed', true); app.refresh(); } });
    list.push(banner({
      iconName: 'share',
      title: 'Installa STOKLY sul telefono',
      text: isIOS()
        ? 'In Safari tocca Condividi e poi «Aggiungi alla schermata Home». Fallo prima di inserire i dati: l’app installata ha una memoria separata.'
        : 'Si apre a tutto schermo, come un’app, e funziona anche senza rete.',
      actions: [
        app.installPrompt
          ? button('Installa', { variant: 'primary', small: true, onClick: () => app.promptInstall() })
          : linkButton('Come si fa', '#/impostazioni?sezione=installa', { variant: 'primary', small: true }),
        dismiss,
      ],
    }));
  }
  return list;
}

const monthInRange = (key, range) => !range.from || (key >= range.from.slice(0, 7) && key <= range.to.slice(0, 7));
const capitalize = (value) => value.charAt(0).toUpperCase() + value.slice(1);

export function homeView({ app }) {
  const { products, sales, expenses, prefs } = app.data;
  const currency = prefs.currency;
  const header = h('header', { class: 'home-header' },
    h('div', { class: 'brand' }, logoMark(34), h('span', {}, 'STOKLY')),
    h('h1', { class: 'home-title' }, 'Home'));

  if (!products.length && !expenses.length) {
    return h('div', { class: 'view view-home' },
      header,
      homeBanners(app),
      emptyState({
        iconName: 'box',
        title: 'Inizia dal primo articolo',
        text: 'Aggiungi quello che hai comprato: qui vedrai ricavi, profitto e valore del magazzino calcolati sui tuoi dati.',
        actions: [
          linkButton('Aggiungi articolo', '#/inventario/nuovo', { variant: 'primary', iconName: 'plus' }),
          app.mode === 'real' ? button('Prova con dati demo', { onClick: () => enterDemo(app) }) : null,
        ],
      }),
      h('p', { class: 'privacy-note' }, 'Nessun account e nessun server: i dati restano su questo dispositivo.'));
  }

  const period = local.get('homePeriod', 'month');
  const range = periodRange(period);
  const rows = joinSales(sales, products);
  const stats = summarize(rows.filter((r) => inRange(r.sale.date, range)));
  const inventory = inventorySnapshot(products);
  const generalExpenses = expenses.filter((e) => inRange(e.date, range)).reduce((total, e) => total + e.amountCents, 0);

  const heroStat = (label, value) => h('div', {}, h('span', {}, label), h('strong', {}, value));
  const hero = h('section', { class: 'hero', 'aria-label': 'Risultati realizzati' },
    h('p', { class: 'hero-label' }, 'Profitto netto realizzato'),
    h('p', { class: `hero-value ${tone(stats.profitCents)}` }, formatMoney(stats.profitCents, currency)),
    h('p', { class: 'hero-range' }, rangeLabel(range)),
    h('div', { class: 'hero-stats' },
      heroStat('Ricavi', formatMoney(stats.revenueCents, currency)),
      heroStat('Margine medio', formatPercent(stats.margin)),
      heroStat('Venduti', formatNumber(stats.count))),
    generalExpenses ? h('a', { class: 'hero-expenses', href: '#/spese' },
      `Spese generali ${formatMoney(generalExpenses, currency)}. Dopo le spese: ${formatMoney(stats.profitCents - generalExpenses, currency)}`) : null);

  const inventoryStats = statGrid([
    {
      label: 'Articoli disponibili',
      value: formatNumber(inventory.count),
      note: `${inventory.listed} pubblicati, ${inventory.toList} da pubblicare`,
      href: '#/inventario?stato=disponibili',
    },
    {
      label: 'Valore dell’inventario',
      value: formatMoney(inventory.valueCents, currency),
      note: 'quanto hai speso per l’invenduto',
      href: '#/inventario?stato=disponibili',
    },
  ]);

  const expected = inventory.count ? h('section', { class: 'expected' },
    h('h2', {}, 'Previsto, non ancora incassato'),
    inventory.pricedCount
      ? h('div', { class: 'expected-values' },
        h('div', {}, h('span', {}, 'Vendite previste'), h('strong', {}, formatMoney(inventory.expectedRevenueCents, currency))),
        h('div', {}, h('span', {}, 'Profitto potenziale'), h('strong', {}, formatMoney(inventory.expectedProfitCents, currency, { sign: true }))))
      : null,
    h('p', {}, inventory.pricedCount
      ? `Prima di commissioni e spedizione.${inventory.unpricedCount ? ` Articoli senza prezzo previsto, non contati: ${inventory.unpricedCount}.` : ''}`
      : 'Aggiungi un prezzo previsto agli articoli per vedere la stima.')) : null;

  const series = monthlySeries(rows, chartMonthKeys(period, rows.map((r) => r.sale.date)));
  const chart = section('Profitto realizzato per mese', rows.length
    ? barChart({
      currency,
      title: 'Profitto netto realizzato per mese',
      column: 'Profitto netto',
      data: series.map((m) => ({
        label: monthLabel(m.key),
        longLabel: capitalize(monthLabel(m.key, { long: true })),
        cents: m.profitCents,
        muted: !monthInRange(m.key, range),
      })),
    })
    : h('p', { class: 'placeholder' }, 'Il grafico compare con la prima vendita.'), { className: 'card' });

  const latestSales = section('Ultime vendite', rows.length
    ? h('ul', { class: 'list' }, rows.slice(0, 5).map((row) => saleRow(row, currency)))
    : h('p', { class: 'placeholder' }, 'Ancora nessuna vendita.'),
  { action: rows.length ? h('a', { href: '#/vendite' }, 'Vedi tutte') : null });

  const soldBy = new Map(sales.map((sale) => [sale.productId, sale]));
  const latestItems = section('Ultimi articoli aggiunti',
    h('ul', { class: 'list' }, [...products]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5)
      .map((p) => productRow(p, soldBy.get(p.id), currency))),
    { action: h('a', { href: '#/inventario' }, 'Vedi inventario') });

  return h('div', { class: 'view view-home' },
    header,
    homeBanners(app),
    h('div', { class: 'quick-actions' },
      linkButton('Nuovo articolo', '#/inventario/nuovo', { variant: 'primary', iconName: 'plus' }),
      linkButton('Nuova vendita', '#/vendite/nuova', { iconName: 'receipt' })),
    chips({
      label: 'Periodo',
      options: PERIODS,
      value: period,
      onChange: (id) => { local.set('homePeriod', id); app.refresh(); },
    }),
    h('div', { class: 'columns' },
      h('div', { class: 'column' }, hero, inventoryStats, expected),
      h('div', { class: 'column' }, chart)),
    h('div', { class: 'columns' },
      h('div', { class: 'column' }, latestSales),
      h('div', { class: 'column' }, products.length ? latestItems : null)));
}

/* ------------------------------------------------------------------ */
/* Inventario: elenco                                                  */
/* ------------------------------------------------------------------ */

const filters = { q: '', category: '', status: '', sort: 'recent' };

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
    results.replaceChildren(
      h('p', { class: 'result-count', role: 'status' },
        `${found.length} ${found.length === 1 ? 'articolo' : 'articoli'}, spesa ${formatMoney(spent, currency)}`),
      h('ul', { class: 'list list-grid' }, found.map((p) => productRow(p, soldBy.get(p.id), currency))));
  };

  const select = (label, value, options, onChange) => h('select', {
    'aria-label': label, value, onChange: (event) => { onChange(event.target.value); renderList(); },
  }, options.map((o) => h('option', { value: o.id }, o.label)));

  const controls = h('div', { class: 'filters' },
    h('label', { class: 'search' }, icon('search', 18),
      h('input', {
        type: 'search', placeholder: 'Cerca nome, marca, taglia…', 'aria-label': 'Cerca nell’inventario',
        value: filters.q, autocomplete: 'off', enterkeyhint: 'search',
        onInput: (event) => { filters.q = event.target.value; renderList(); },
        onKeydown: (event) => { if (event.key === 'Enter') event.target.blur(); },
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
        section('Dettagli', h('dl', { class: 'info' }, info.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value)))), { className: 'card' }),
        button('Elimina articolo', { variant: 'danger-quiet', iconName: 'trash', full: true, onClick: remove }))));
}

/* ------------------------------------------------------------------ */
/* Inventario: modulo articolo                                         */
/* ------------------------------------------------------------------ */

// Ridimensiona e comprime una foto prima di salvarla.
async function processImage(source, maxSide, quality) {
  const url = typeof source === 'string' ? source : URL.createObjectURL(source);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL('image/jpeg', quality);
    canvas.width = 0; // libera subito la memoria (importante su iPhone)
    return result;
  } catch {
    throw new Error('Non riesco a leggere questa immagine. Prova con una foto JPEG o PNG.');
  } finally {
    if (typeof source !== 'string') URL.revokeObjectURL(url);
  }
}

export function productFormView({ app, params }) {
  const editing = params[0] ? app.data.products.find((p) => p.id === params[0]) : null;
  if (params[0] && !editing) return notFound(app, 'Articolo non trovato', '/inventario');
  const sale = editing ? app.data.sales.find((s) => s.productId === editing.id) : null;
  const { prefs } = app.data;
  const currency = prefs.currency;
  const draftKey = `draft:product:${app.mode}`;
  const draft = editing ? null : local.get(draftKey);

  const initial = editing ?? {
    name: '', brand: '', category: local.get('lastCategory', 'abbigliamento'), description: '',
    purchasePriceCents: null, purchaseFeesCents: null, expectedPriceCents: null, purchaseDate: todayISO(),
    marketplace: prefs.marketplace, size: '', color: '', condition: '', defects: '', status: 'da-pubblicare',
  };

  const fields = {
    name: textField({ label: 'Nome', name: 'name', value: initial.name, required: true, placeholder: 'Es. Giacca di jeans', autocapitalize: 'sentences' }),
    brand: textField({ label: 'Marca', name: 'brand', value: initial.brand, maxlength: 80 }),
    category: selectField({ label: 'Categoria', name: 'category', options: CATEGORIES, value: initial.category }),
    purchase: moneyField({ label: 'Prezzo di acquisto', name: 'purchase', cents: initial.purchasePriceCents, currency, required: true }),
    fees: moneyField({ label: 'Spese di acquisto', name: 'fees', cents: initial.purchaseFeesCents || null, currency }),
    expected: moneyField({ label: 'Prezzo di vendita previsto', name: 'expected', cents: initial.expectedPriceCents, currency }),
    date: textField({ label: 'Data di acquisto', name: 'date', type: 'date', value: initial.purchaseDate, max: todayISO() }),
    status: selectField({
      label: 'Stato', name: 'status', options: STATUSES, value: initial.status,
      hint: sale ? 'Segue la vendita registrata.' : undefined,
    }),
    marketplace: selectField({ label: 'Marketplace', name: 'marketplace', options: MARKET_OPTIONS, value: initial.marketplace }),
    size: textField({ label: 'Taglia o dimensioni', name: 'size', value: initial.size, maxlength: 60, placeholder: 'M, 42, 30×20 cm' }),
    color: textField({ label: 'Colore', name: 'color', value: initial.color, maxlength: 60 }),
    condition: selectField({ label: 'Condizioni', name: 'condition', options: [{ id: '', label: 'Non specificate' }, ...CONDITIONS], value: initial.condition }),
    defects: textareaField({ label: 'Difetti', name: 'defects', value: initial.defects, rows: 2, maxlength: 1000, hint: 'Lascia vuoto se non ce ne sono da segnalare.' }),
    description: textareaField({ label: 'Descrizione', name: 'description', value: initial.description, rows: 4, maxlength: 5000 }),
  };
  if (sale) fields.status.input.disabled = true;

  const soldHint = h('p', { class: 'live-note', hidden: true }, 'Dopo il salvataggio inserisci prezzo e data della vendita.');
  const potential = h('p', { class: 'live-note', 'aria-live': 'polite' });
  const updateNotes = () => {
    const cost = parseMoney(fields.purchase.value);
    const fees = parseMoney(fields.fees.value);
    const expected = parseMoney(fields.expected.value);
    potential.textContent = cost.ok && fees.ok && expected.ok && cost.cents !== null && expected.cents !== null
      ? `Profitto potenziale ${formatMoney(expected.cents - cost.cents - (fees.cents ?? 0), currency, { sign: true })}, prima di commissioni e spedizione.`
      : '';
    soldHint.hidden = !(fields.status.value === 'venduto' && !sale);
  };

  // Foto: la prima è la copertina.
  let photos = [];
  let photosDirty = false;
  let photosReady = !editing?.photoCount;
  let processing = 0;
  const photoGrid = h('div', { class: 'photo-grid' });
  const fileInput = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'sr-only', id: 'photo-input', tabindex: '-1' });

  const renderPhotos = () => {
    photoGrid.replaceChildren(
      ...photos.map((src, i) => h('div', { class: 'photo-tile' },
        h('img', { src, alt: `Foto ${i + 1}` }),
        h('button', {
          type: 'button', class: 'photo-remove', 'aria-label': `Rimuovi foto ${i + 1}`,
          onClick: () => { photos.splice(i, 1); photosDirty = true; renderPhotos(); },
        }, icon('x', 16)),
        i === 0 ? h('span', { class: 'photo-cover' }, 'Copertina') : h('button', {
          type: 'button', class: 'photo-cover photo-make-cover',
          onClick: () => { photos.unshift(...photos.splice(i, 1)); photosDirty = true; renderPhotos(); },
        }, 'Usa come copertina'))),
      ...(photos.length < MAX_PHOTOS ? [h('button', {
        type: 'button', class: 'photo-add', disabled: !photosReady || processing > 0, onClick: () => fileInput.click(),
      }, icon('camera', 24), h('span', {}, processing ? 'Elaboro…' : photosReady ? 'Aggiungi foto' : 'Carico…'))] : []));
  };

  fileInput.addEventListener('change', async () => {
    const files = [...fileInput.files];
    fileInput.value = '';
    const free = MAX_PHOTOS - photos.length;
    if (files.length > free) toast(`Puoi tenere al massimo ${MAX_PHOTOS} foto per articolo.`);
    processing += 1;
    renderPhotos();
    for (const file of files.slice(0, free)) {
      try {
        photos.push(await processImage(file, 1280, 0.78));
        photosDirty = true;
      } catch (error) { showError(error); }
    }
    processing -= 1;
    renderPhotos();
  });

  if (editing?.photoCount) {
    app.db.getPhotos(editing.id).then((list) => { photos = list; photosReady = true; renderPhotos(); }).catch(showError);
  }
  renderPhotos();

  // Bozza automatica per i nuovi articoli (utile se il telefono chiude l'app).
  const textFields = Object.keys(fields);
  const saveDraft = () => {
    if (editing) return;
    const values = Object.fromEntries(textFields.map((key) => [key, fields[key].value]));
    if (values.name || values.purchase || values.expected || values.brand || values.description) local.set(draftKey, values);
    else local.remove(draftKey);
  };
  let restored = null;
  if (draft) {
    textFields.forEach((key) => { if (typeof draft[key] === 'string') fields[key].value = draft[key]; });
    restored = banner({
      title: 'Ho ripristinato la bozza',
      text: 'Le foto vanno aggiunte di nuovo.',
      actions: [button('Svuota il modulo', { small: true, onClick: () => { local.remove(draftKey); app.refresh(); } })],
    });
  }

  const submit = button(editing ? 'Salva modifiche' : 'Salva articolo', { type: 'submit', variant: 'primary', full: true });
  let saving = false;

  const onSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const name = fields.name.value.trim();
    if (!name) fields.name.setError('Scrivi il nome dell’articolo.');
    const purchase = fields.purchase.read();
    const fees = fields.fees.read();
    const expected = fields.expected.read();
    const date = fields.date.value;
    const dateError = date && (!isValidISODate(date) || date > todayISO()) ? 'Controlla la data: non può essere nel futuro.' : '';
    fields.date.setError(dateError);
    if (!name || !purchase.ok || !fees.ok || !expected.ok || dateError) {
      form.querySelector('.field.invalid input, .field.invalid select')?.focus();
      toast('Controlla i campi segnati in rosso.', { type: 'error' });
      return;
    }
    if (!photosReady || processing) {
      toast('Sto ancora preparando le foto: riprova tra un istante.');
      return;
    }
    saving = true;
    submit.disabled = true;
    try {
      const product = {
        ...(editing ?? { id: newId('p'), createdAt: new Date().toISOString(), thumb: '', photoCount: 0 }),
        name,
        brand: fields.brand.value.trim(),
        category: fields.category.value,
        description: fields.description.value.trim(),
        purchasePriceCents: purchase.cents,
        purchaseFeesCents: fees.cents ?? 0,
        expectedPriceCents: expected.cents,
        purchaseDate: date,
        marketplace: fields.marketplace.value,
        size: fields.size.value.trim(),
        color: fields.color.value.trim(),
        condition: fields.condition.value,
        defects: fields.defects.value.trim(),
        status: fields.status.value,
      };
      if (!editing) {
        const duplicate = findDuplicate(app.data.products, product);
        if (duplicate && !(await confirmDialog({
          title: 'Sembra un doppione',
          message: `Hai già «${duplicate.name}» con gli stessi dati, data e prezzo. Vuoi salvarlo comunque?`,
          confirmLabel: 'Salva comunque',
        }))) return;
      }
      if (photosDirty) {
        product.thumb = photos.length ? await processImage(photos[0], 240, 0.72) : '';
        product.photoCount = photos.length;
      }
      // "Venduto" senza vendita: salvo lo stato precedente e apro la registrazione.
      const openSale = product.status === 'venduto' && !sale;
      if (openSale) product.status = editing?.status ?? 'pubblicato';

      await app.db.saveProduct(product, photosDirty ? photos : undefined);
      local.set('lastCategory', product.category);
      if (!editing) local.remove(draftKey);
      await app.reload();
      app.protectStorage();
      if (openSale) app.go(`/vendite/nuova?articolo=${product.id}`, { replace: true });
      else if (editing) app.back(`/inventario/${product.id}`);
      else app.go(`/inventario/${product.id}`, { replace: true });
      toast('Articolo salvato.', { type: 'success' });
    } catch (error) {
      showError(error);
    } finally {
      saving = false;
      submit.disabled = false;
    }
  };

  const form = h('form', {
    class: 'form', novalidate: true, onSubmit,
    onInput: () => { updateNotes(); saveDraft(); },
    onChange: () => { updateNotes(); saveDraft(); },
  },
  h('fieldset', { class: 'card' }, h('legend', {}, `Foto (fino a ${MAX_PHOTOS})`), photoGrid, fileInput),
  h('fieldset', { class: 'card' }, h('legend', {}, 'Articolo'),
    fields.name.el, formRow(fields.brand, fields.category)),
  h('fieldset', { class: 'card' }, h('legend', {}, 'Costi e prezzo'),
    formRow(fields.purchase, fields.fees), formRow(fields.expected, fields.date), potential),
  h('fieldset', { class: 'card' }, h('legend', {}, 'Vendita e dettagli'),
    formRow(fields.status, fields.marketplace), soldHint,
    formRow(fields.size, fields.color), fields.condition.el, fields.defects.el, fields.description.el),
  h('div', { class: 'form-actions' }, submit));

  updateNotes();
  return h('div', { class: 'view view-form' },
    pageHeader({ title: editing ? 'Modifica articolo' : 'Nuovo articolo', onBack: () => app.back('/inventario') }),
    restored,
    form);
}

/* ------------------------------------------------------------------ */
/* Vendite                                                             */
/* ------------------------------------------------------------------ */

export function salesView({ app }) {
  const { products, sales, prefs } = app.data;
  const currency = prefs.currency;
  const header = pageHeader({
    title: 'Vendite',
    actions: [linkButton('Registra', '#/vendite/nuova', { variant: 'primary', iconName: 'plus', small: true })],
  });
  const rows = joinSales(sales, products);
  if (!rows.length) {
    return h('div', { class: 'view' }, header, emptyState({
      iconName: 'receipt',
      title: 'Nessuna vendita registrata',
      text: 'Quando vendi un articolo, registrala qui: profitto e statistiche si aggiornano da soli.',
      actions: [products.length
        ? linkButton('Registra vendita', '#/vendite/nuova', { variant: 'primary', iconName: 'plus' })
        : linkButton('Aggiungi prima un articolo', '#/inventario/nuovo', { variant: 'primary', iconName: 'plus' })],
    }));
  }
  const period = local.get('salesPeriod', 'all');
  const range = periodRange(period);
  const shown = rows.filter((r) => inRange(r.sale.date, range));
  const stats = summarize(shown);
  return h('div', { class: 'view' },
    header,
    chips({ label: 'Periodo', options: PERIODS, value: period, onChange: (id) => { local.set('salesPeriod', id); app.refresh(); } }),
    statGrid([
      { label: 'Vendite', value: formatNumber(stats.count) },
      { label: 'Ricavi', value: formatMoney(stats.revenueCents, currency) },
      { label: 'Profitto netto', value: formatMoney(stats.profitCents, currency), className: tone(stats.profitCents) },
    ]),
    shown.length
      ? h('ul', { class: 'list list-grid' }, shown.map((row) => saleRow(row, currency)))
      : h('p', { class: 'placeholder' }, 'Nessuna vendita in questo periodo.'));
}

export function saleFormView({ app, params, query }) {
  const { products, sales, prefs } = app.data;
  const currency = prefs.currency;
  const editing = params[0] ? sales.find((s) => s.id === params[0]) : null;
  if (params[0] && !editing) return notFound(app, 'Vendita non trovata', '/vendite');

  const taken = new Set(sales.filter((s) => s.id !== editing?.id).map((s) => s.productId));
  const candidates = products.filter((p) => !taken.has(p.id)).sort((a, b) => a.name.localeCompare(b.name, 'it'));
  const header = pageHeader({ title: editing ? 'Modifica vendita' : 'Registra vendita', onBack: () => app.back('/vendite') });
  if (!candidates.length) {
    return h('div', { class: 'view view-form' }, header, emptyState({
      title: 'Nessun articolo da vendere',
      text: 'Tutti gli articoli risultano già venduti. Aggiungine uno nuovo.',
      actions: [linkButton('Aggiungi articolo', '#/inventario/nuovo', { variant: 'primary', iconName: 'plus' })],
    }));
  }

  const requested = candidates.find((p) => p.id === query.get('articolo'));
  const initialProduct = editing?.productId ?? requested?.id ?? '';
  const productById = (id) => candidates.find((p) => p.id === id);

  const hasDefaults = prefs.feePercent > 0 || prefs.feeFixedCents > 0;
  const fields = {
    product: selectField({
      label: 'Articolo', name: 'product', required: true, value: initialProduct,
      options: [{ id: '', label: 'Scegli un articolo…' }, ...candidates.map((p) => ({
        id: p.id, label: `${p.name}${p.brand ? `, ${p.brand}` : ''} (pagato ${formatMoney(costOf(p), currency)})`,
      }))],
    }),
    price: moneyField({ label: 'Prezzo di vendita effettivo', name: 'price', cents: editing?.salePriceCents ?? null, currency, required: true }),
    date: textField({ label: 'Data di vendita', name: 'date', type: 'date', value: editing?.date ?? todayISO(), max: todayISO(), required: true }),
    marketplace: selectField({
      label: 'Marketplace', name: 'marketplace', options: MARKET_OPTIONS,
      value: editing?.marketplace ?? productById(initialProduct)?.marketplace ?? prefs.marketplace,
    }),
    fees: moneyField({
      label: 'Commissioni effettive', name: 'fees', cents: editing?.feesCents || null, currency,
      hint: !editing && hasDefaults
        ? `Calcolate dalle impostazioni (${percentToInput(prefs.feePercent)}% + ${formatMoney(prefs.feeFixedCents, currency)}): correggile se diverse.`
        : undefined,
    }),
    shipping: moneyField({
      label: 'Spedizione a tuo carico', name: 'shipping', currency,
      cents: editing ? editing.shippingCents || null : prefs.shippingCents || null,
    }),
    other: moneyField({ label: 'Altre spese', name: 'other', cents: editing?.otherCents || null, currency }),
    notes: textareaField({ label: 'Note', name: 'notes', value: editing?.notes ?? '', rows: 2, maxlength: 1000 }),
  };

  let feesTouched = Boolean(editing);
  fields.fees.input.addEventListener('input', () => { feesTouched = true; });
  const autoFees = () => {
    if (feesTouched || !hasDefaults) return;
    const parsed = parseMoney(fields.price.value);
    fields.fees.value = parsed.ok && parsed.cents
      ? (commissionFor(parsed.cents, prefs.feePercent, prefs.feeFixedCents) / 100).toFixed(2).replace('.', ',')
      : '';
  };

  // Aiuto per chi conosce la percentuale ma non l'importo.
  const helperPercent = percentField({ label: 'Percentuale', name: 'helperPercent', value: prefs.feePercent || null });
  const helperFixed = moneyField({ label: 'Quota fissa', name: 'helperFixed', cents: prefs.feeFixedCents || null, currency });
  const helper = h('details', { class: 'helper' },
    h('summary', {}, 'Calcola le commissioni da una percentuale'),
    formRow(helperPercent, helperFixed),
    button('Usa questo importo', {
      small: true,
      onClick: () => {
        const salePrice = fields.price.read();
        const percent = helperPercent.read();
        const fixed = helperFixed.read();
        if (!salePrice.ok || !percent.ok || !fixed.ok) return;
        fields.fees.value = (commissionFor(salePrice.cents, percent.value ?? 0, fixed.cents ?? 0) / 100).toFixed(2).replace('.', ',');
        feesTouched = true;
        update();
      },
    }));

  const expectedHint = h('div', { class: 'live-note' });
  const preview = h('div', { 'aria-live': 'polite' });
  const cents = (field) => { const p = parseMoney(field.value); return p.ok ? p.cents ?? 0 : null; };
  function update() {
    const product = productById(fields.product.value);
    expectedHint.replaceChildren();
    if (product && product.expectedPriceCents !== null && product.expectedPriceCents !== undefined && !editing) {
      expectedHint.append(
        `Prezzo previsto: ${formatMoney(product.expectedPriceCents, currency)} `,
        h('button', {
          type: 'button', class: 'text-button',
          onClick: () => { fields.price.value = (product.expectedPriceCents / 100).toFixed(2).replace('.', ','); autoFees(); update(); },
        }, 'Usa'));
    }
    const values = [cents(fields.price), cents(fields.fees), cents(fields.shipping), cents(fields.other)];
    if (!product || parseMoney(fields.price.value).cents === null || values.includes(null)) {
      preview.replaceChildren(h('p', { class: 'placeholder' }, 'Scegli l’articolo e il prezzo per vedere il profitto.'));
      return;
    }
    const result = profitBreakdown({
      salePriceCents: values[0], feesCents: values[1], shippingCents: values[2], otherCents: values[3],
      purchasePriceCents: product.purchasePriceCents, purchaseFeesCents: product.purchaseFeesCents,
    });
    preview.replaceChildren(
      receipt({ currency, rows: breakdownRows(result), total: { label: 'Profitto netto', cents: result.netCents } }),
      h('p', { class: 'ratios' }, `Margine ${formatPercent(result.margin)}, ROI ${formatPercent(result.roi)}`));
  }

  const submit = button(editing ? 'Salva modifiche' : 'Registra vendita', { type: 'submit', variant: 'primary', full: true });
  let saving = false;

  const onSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const product = productById(fields.product.value);
    if (!product) fields.product.setError('Scegli l’articolo venduto.');
    const salePrice = fields.price.read();
    if (salePrice.ok && salePrice.cents === 0) fields.price.setError('Il prezzo deve essere maggiore di zero.');
    const fees = fields.fees.read();
    const shipping = fields.shipping.read();
    const other = fields.other.read();
    const date = fields.date.value;
    const dateError = !isValidISODate(date) ? 'Scegli la data della vendita.' : date > todayISO() ? 'La data non può essere nel futuro.' : '';
    fields.date.setError(dateError);
    if (!product || !salePrice.ok || !salePrice.cents || !fees.ok || !shipping.ok || !other.ok || dateError) {
      form.querySelector('.field.invalid input, .field.invalid select')?.focus();
      toast('Controlla i campi segnati in rosso.', { type: 'error' });
      return;
    }
    saving = true;
    submit.disabled = true;
    try {
      if (product.purchaseDate && date < product.purchaseDate && !(await confirmDialog({
        title: 'Controlla la data',
        message: `La vendita (${formatDate(date)}) risulta precedente all’acquisto (${formatDate(product.purchaseDate)}). Salvare comunque?`,
        confirmLabel: 'Salva comunque',
      }))) return;
      await app.db.saveSale({
        id: editing?.id ?? newId('s'),
        productId: product.id,
        date,
        salePriceCents: salePrice.cents,
        feesCents: fees.cents ?? 0,
        shippingCents: shipping.cents ?? 0,
        otherCents: other.cents ?? 0,
        marketplace: fields.marketplace.value,
        notes: fields.notes.value.trim(),
      });
      await app.reload();
      app.protectStorage();
      app.back('/vendite');
      toast(editing ? 'Vendita aggiornata.' : `Vendita registrata: «${product.name}» è ora Venduto.`, { type: 'success' });
    } catch (error) {
      showError(error);
    } finally {
      saving = false;
      submit.disabled = false;
    }
  };

  const remove = async () => {
    const product = products.find((p) => p.id === editing.productId);
    const back = labelOf(STATUSES, editing.previousStatus);
    if (!(await confirmDialog({
      title: 'Eliminare la vendita?',
      message: `«${product?.name ?? 'L’articolo'}» tornerà «${back}» e le statistiche si aggiorneranno.`,
      confirmLabel: 'Elimina vendita',
      danger: true,
    }))) return;
    try {
      await app.db.deleteSale(editing.id);
      await app.reload();
      app.back('/vendite');
      toast(`Vendita eliminata: articolo di nuovo «${back}».`, { type: 'success' });
    } catch (error) { showError(error); }
  };

  const form = h('form', {
    class: 'form', novalidate: true, onSubmit,
    onInput: (event) => { if (event.target === fields.price.input) autoFees(); update(); },
  },
  h('fieldset', { class: 'card' }, h('legend', {}, 'Vendita'),
    fields.product.el, fields.price.el, expectedHint, formRow(fields.date, fields.marketplace)),
  h('fieldset', { class: 'card' }, h('legend', {}, 'Costi della vendita'),
    formRow(fields.fees, fields.shipping), helper, fields.other.el, fields.notes.el),
  section('Quanto ti resta', preview, { className: 'card' }),
  h('div', { class: 'form-actions' }, submit,
    editing ? button('Elimina vendita', { variant: 'danger-quiet', iconName: 'trash', full: true, onClick: remove }) : null));

  fields.product.input.addEventListener('change', () => {
    const product = productById(fields.product.value);
    if (product?.marketplace) fields.marketplace.value = product.marketplace;
    update();
  });
  autoFees();
  update();
  return h('div', { class: 'view view-form' }, header, form);
}
