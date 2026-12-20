// STOKLY — Home.

import {
  PERIODS, capitalize, chartMonthKeys, formatMoney, formatNumber, formatPercent, inventorySnapshot, joinSales, monthLabel,
  periodRange, rangeLabel,
} from './core.js';
import { aggregate, expensesInRange, monthlyAggregates, rowsInRange } from './economics.js';
import { salesHave } from './economics-ui.js';
import { backupReminderText, enterDemo, exportBackup } from './actions.js';
import { installBanner } from './install-ui.js';
import { productRow, saleRow } from './views-shared.js';
import {
  banner, barChart, button, chips, emptyState, h, linkButton, local, logoMark, section, statGrid, tone,
} from './ui.js';

// Dopo l'aggiornamento dei dati della 1.0.0 dice cosa è cambiato, finché non lo si chiude.
function migrationBanner(app) {
  const { schema } = app.data;
  if (app.mode !== 'real' || !schema?.migratedAt || local.get('migrationNoticeSeen') === schema.migratedAt) return null;
  const { report = {} } = schema;
  const total = report.sales ?? 0;
  const detail = [
    report.ricostruito ? `${report.ricostruito} ricostruite dall’articolo` : null,
    report.stimato ? `${report.stimato} stimate (articolo modificato dopo la vendita)` : null,
    report.nonDisponibile ? `${report.nonDisponibile} senza costi (articolo non più presente)` : null,
  ].filter(Boolean).join(', ');
  return banner({
    iconName: 'check',
    title: 'I tuoi dati sono stati aggiornati alla versione 2.0',
    text: `Non è stato perso nulla: la copia dei dati di prima è nelle Impostazioni, tra le copie di sicurezza.${total
      ? ` Le vendite fatte con la 1.0.0 non avevano i costi salvati: ${detail}. Le segno così e non le considero mai certe.`
      : ''}`,
    actions: [
      linkButton('Impostazioni', '#/impostazioni', { small: true }),
      button('Ho capito', { small: true, variant: 'primary', onClick: () => { local.set('migrationNoticeSeen', schema.migratedAt); app.refresh(); } }),
    ],
  });
}

function homeBanners(app) {
  const list = [migrationBanner(app)];
  const reminder = backupReminderText(app);
  if (reminder) {
    list.push(banner({
      iconName: 'download',
      tone: 'warn',
      title: 'Metti al sicuro i tuoi dati',
      text: `${reminder} I dati sono solo su questo dispositivo.`,
      actions: [
        button('Esporta backup', { variant: 'primary', small: true, onClick: () => exportBackup(app) }),
        linkButton('Opzioni', '#/impostazioni', { small: true }),
        button('Più tardi', {
          small: true,
          onClick: () => { local.set('backupSnooze', Date.now() + 86_400_000); app.refresh(); },
        }),
      ],
    }));
  }
  list.push(installBanner(app));
  return list;
}

const monthInRange = (key, range) => !range.from || (key >= range.from.slice(0, 7) && key <= range.to.slice(0, 7));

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
  // Stesse formule di Dashboard e Report (economics.js): le spese generali contano una volta sola.
  const figures = aggregate(rowsInRange(rows, range), expensesInRange(expenses, range));
  const inventory = inventorySnapshot(products);

  const heroStat = (label, value) => h('div', {}, h('span', {}, label), h('strong', {}, value));
  const hero = h('section', { class: 'hero', 'aria-label': 'Risultati realizzati' },
    h('p', { class: 'hero-label' }, 'Profitto netto'),
    h('p', { class: `hero-value ${tone(figures.netProfitCents)}` }, formatMoney(figures.netProfitCents, currency)),
    h('p', { class: 'hero-range' }, rangeLabel(range)),
    h('div', { class: 'hero-stats' },
      heroStat('Ricavi', formatMoney(figures.revenueCents, currency)),
      heroStat('Margine netto', formatPercent(figures.netMargin)),
      heroStat('Venduti', formatNumber(figures.count))),
    h('a', { class: 'hero-expenses', href: '#/dashboard' },
      figures.generalExpensesCents
        ? `Dopo le spese generali (${formatMoney(figures.generalExpensesCents, currency)}). Vedi come si calcola`
        : 'Ricavi meno costi degli articoli, delle vendite e spese generali. Vedi i dettagli'),
    figures.unverifiedCount
      ? h('p', { class: 'hero-range' }, `${salesHave(figures.unverifiedCount)} costi ricostruiti o stimati: il totale è indicativo.`)
      : null);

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

  const series = monthlyAggregates(rows, expenses, chartMonthKeys(period, rows.map((r) => r.sale.date)));
  const chart = section('Profitto netto per mese', rows.length
    ? barChart({
      currency,
      title: 'Profitto netto per mese',
      column: 'Profitto netto',
      data: series.map((m) => ({
        label: monthLabel(m.key),
        longLabel: capitalize(monthLabel(m.key, { long: true })),
        cents: m.netProfitCents,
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
