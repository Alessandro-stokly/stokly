// STOKLY — Dashboard: numeri economici del periodo, confronto con il periodo precedente e andamento mese per mese.
// Tutte le cifre vengono da economics.js (le stesse di Home e Report) e usano i costi salvati al momento di ogni vendita.

import {
  PERIODS, capitalize, chartMonthKeys, countLabel, formatMoney, formatNumber, formatPercent, joinSales, monthLabel, periodRange,
  rangeLabel,
} from './core.js';
import {
  aggregate, expensesInRange, inventoryFigures, monthlyAggregates, previousRange, rowsInRange,
} from './economics.js';
import { comparisonText, formulasSection, unverifiedNote } from './economics-ui.js';
import { FORECAST_MIN_MONTHS, FORECAST_MIN_SALES, buildForecast } from './forecast.js';
import {
  barChart, chips, emptyState, h, linkButton, local, pageHeader, receipt, section, statGrid, tone,
} from './ui.js';

const monthInRange = (key, range) => !range.from || (key >= range.from.slice(0, 7) && key <= range.to.slice(0, 7));

function forecastTeaser(rows, expenses) {
  const forecast = buildForecast(rows, expenses);
  const text = forecast.status === 'ok'
    ? `Disponibili: basate su ${forecast.progress.months} mesi completi e ${forecast.progress.sales} vendite. Sono stime, non promesse.`
    : `Servono almeno ${FORECAST_MIN_MONTHS} mesi completi e ${FORECAST_MIN_SALES} vendite. Finora: ${countLabel(forecast.progress.months, 'mese', 'mesi')} e ${countLabel(forecast.progress.sales, 'vendita', 'vendite')}.`;
  return section('Previsioni', [
    h('p', { class: 'muted' }, 'Stime semplici basate solo sui tuoi mesi passati. I numeri veri e quelli previsti restano sempre separati.'),
    h('p', {}, text),
    linkButton('Apri le previsioni', '#/previsioni', { iconName: 'trend', full: true }),
  ], { className: 'card' });
}

export function dashboardView({ app }) {
  const { products, sales, expenses, prefs } = app.data;
  const currency = prefs.currency;
  const header = pageHeader({
    title: 'Dashboard',
    onBack: () => app.back('/home'),
    actions: [linkButton('Previsioni', '#/previsioni', { iconName: 'trend', small: true })],
  });
  if (!products.length && !sales.length && !expenses.length) {
    return h('div', { class: 'view' }, header, emptyState({
      iconName: 'chart',
      title: 'Ancora nessun dato',
      text: 'Aggiungi i tuoi articoli e registra le vendite: qui vedrai ricavi, profitto e andamento.',
      actions: [linkButton('Aggiungi articolo', '#/inventario/nuovo', { variant: 'primary', iconName: 'plus' })],
    }));
  }

  const rows = joinSales(sales, products);
  const period = local.get('dashboardPeriod', 'month');
  const range = periodRange(period);
  const before = previousRange(period, range);
  const now = aggregate(rowsInRange(rows, range), expensesInRange(expenses, range));
  const prev = before ? aggregate(rowsInRange(rows, before), expensesInRange(expenses, before)) : null;
  const stock = inventoryFigures(products);
  const compare = (pick, kind = 'money') => comparisonText({
    period, current: pick(now), previous: prev ? pick(prev) : null, previousRange: before, currency, kind,
  });

  const hero = h('section', { class: 'hero', 'aria-label': 'Profitto netto del periodo' },
    h('p', { class: 'hero-label' }, 'Profitto netto'),
    h('p', { class: `hero-value ${tone(now.netProfitCents)}` }, formatMoney(now.netProfitCents, currency)),
    h('p', { class: 'hero-range' }, rangeLabel(range)),
    compare((a) => a.netProfitCents) ? h('p', { class: 'hero-range' }, compare((a) => a.netProfitCents)) : null,
    h('p', { class: 'hero-range' }, 'Dopo costo degli articoli, costi di vendita e spese generali.'));

  const kpis = statGrid([
    { label: 'Ricavi', value: formatMoney(now.revenueCents, currency), note: compare((a) => a.revenueCents) },
    { label: 'Profitto lordo', value: formatMoney(now.grossProfitCents, currency), className: tone(now.grossProfitCents), note: compare((a) => a.grossProfitCents) },
    { label: 'Margine netto', value: formatPercent(now.netMargin), note: prev ? `Prima: ${formatPercent(prev.netMargin)}` : 'Profitto netto ÷ ricavi' },
    { label: 'Venduti', value: formatNumber(now.count), note: compare((a) => a.count, 'count') },
    { label: 'Vendita media', value: now.averageSaleCents === null ? '—' : formatMoney(now.averageSaleCents, currency), note: 'ricavi ÷ venduti' },
    { label: 'ROI', value: formatPercent(now.roi), className: tone(now.netProfitCents), note: 'profitto netto ÷ costi' },
  ]);

  const breakdown = section('Dal ricavo al profitto netto', [
    receipt({
      currency,
      rows: [
        { label: 'Ricavi', cents: now.revenueCents },
        { label: 'Costo degli articoli venduti', cents: now.costOfGoodsCents, subtract: true },
        { label: 'Costi di vendita', cents: now.sellingCostsCents, subtract: true },
        { label: 'Spese generali', cents: now.generalExpensesCents, subtract: true },
      ],
      total: { label: 'Profitto netto', cents: now.netProfitCents },
    }),
    h('p', { class: 'muted' }, `Profitto lordo (ricavi meno costo degli articoli): ${formatMoney(now.grossProfitCents, currency, { sign: true })}.`),
    unverifiedNote(now.unverifiedCount),
    formulasSection(),
  ], { className: 'card' });

  const stockStats = statGrid([
    { label: 'Capitale investito', value: formatMoney(stock.capitalCents, currency), note: `${countLabel(stock.count, 'articolo disponibile', 'articoli disponibili')}`, href: '#/inventario?stato=disponibili' },
    {
      label: 'Valore previsto del magazzino',
      value: formatMoney(stock.expectedValueCents, currency),
      note: stock.pricedCount ? `Stima su ${stock.pricedCount} con prezzo previsto${stock.unpricedCount ? `, ${stock.unpricedCount} senza` : ''}` : 'Imposta i prezzi previsti',
    },
    { label: 'Profitto potenziale', value: stock.pricedCount ? formatMoney(stock.potentialProfitCents, currency, { sign: true }) : '—', className: tone(stock.potentialProfitCents), note: 'stima, prima di commissioni e spedizione' },
  ]);

  const keys = chartMonthKeys(period, rows.map((r) => r.sale.date));
  const series = monthlyAggregates(rows, expenses, keys);
  const bars = (pick) => series.map((m) => ({
    label: monthLabel(m.key),
    longLabel: capitalize(monthLabel(m.key, { long: true })),
    cents: pick(m),
    muted: !monthInRange(m.key, range),
  }));
  const charts = rows.length
    ? h('div', { class: 'columns' },
      h('div', { class: 'column' },
        section('Ricavi per mese', barChart({ currency, title: 'Ricavi per mese', column: 'Ricavi', neutral: true, data: bars((m) => m.revenueCents) }), { className: 'card' }),
        section('Vendite per mese', barChart({ currency, title: 'Vendite per mese', column: 'Vendite', neutral: true, unit: 'count', data: bars((m) => m.count) }), { className: 'card' })),
      h('div', { class: 'column' },
        section('Profitto netto per mese', [
          barChart({ currency, title: 'Profitto netto per mese', column: 'Profitto netto', data: bars((m) => m.netProfitCents) }),
          h('p', { class: 'muted' }, 'Ogni mese conta le spese generali con la loro data. I mesi fuori dal periodo scelto sono più chiari.'),
        ], { className: 'card' }),
        forecastTeaser(rows, expenses)))
    : h('div', { class: 'columns' }, h('div', { class: 'column' }, h('p', { class: 'card placeholder' }, 'I grafici compaiono con la prima vendita.')), h('div', { class: 'column' }, forecastTeaser(rows, expenses)));

  return h('div', { class: 'view view-dashboard' },
    header,
    chips({ label: 'Periodo', options: PERIODS, value: period, onChange: (id) => { local.set('dashboardPeriod', id); app.refresh(); } }),
    h('div', { class: 'columns' },
      h('div', { class: 'column' }, hero, kpis),
      h('div', { class: 'column' }, breakdown)),
    h('h2', { class: 'divider-title' }, 'Magazzino adesso'),
    stockStats,
    h('h2', { class: 'divider-title' }, 'Andamento'),
    charts);
}
