// STOKLY — Altro, Spese e Report.

import {
  CATEGORIES, EXPENSE_CATEGORIES, PERIODS, capitalize, categoryRanking, countLabel, formatDate, formatMoney, formatNumber,
  formatPercent, inRange, isValidISODate, joinSales, labelOf, lastMonthKeys, monthLabel, periodRange, todayISO,
  unsoldProducts,
} from './core.js';
import { newId } from './database.js';
import { exportCSV } from './actions.js';
import {
  aggregate, expensesInRange, monthlyAggregates, rowsInRange,
} from './economics.js';
import { formulasSection, unverifiedNote } from './economics-ui.js';
import {
  barChart, button, chips, confirmDialog, emptyState, formRow, h, icon, linkButton, listRow, local, moneyField, pageHeader,
  rankingList, section, selectField, showError, singleFlight, statGrid, textField, thumb, toast, tone,
} from './ui.js';

/* ------------------------------------------------------------------ */
/* Altro                                                               */
/* ------------------------------------------------------------------ */

const MENU = [
  ['/calcolatore', 'calculator', 'Calcolatore', 'Profitto, margine e ROI'],
  ['/prezzi', 'tag', 'Assistente prezzi', 'Pareggio, obiettivi e sconti'],
  ['/foto', 'camera', 'Assistente foto', 'Checklist e consigli di scatto'],
  ['/dashboard', 'dashboard', 'Dashboard', 'Ricavi, profitto, confronto e grafici'],
  ['/previsioni', 'trend', 'Previsioni', 'Stime semplici dai tuoi dati reali'],
  ['/report', 'chart', 'Report', 'Classifiche e file CSV'],
  ['/spese', 'wallet', 'Spese', 'Imballaggi, promozioni e altri costi'],
  ['/impostazioni', 'sliders', 'Impostazioni', 'Valuta, tema, dati e installazione'],
];

export function moreView() {
  return h('div', { class: 'view' },
    pageHeader({ title: 'Altro' }),
    h('ul', { class: 'list menu' }, MENU.map(([path, iconName, title, subtitle]) => listRow({
      href: `#${path}`,
      leading: h('span', { class: 'menu-icon' }, icon(iconName, 22)),
      title,
      subtitle,
      value: icon('chevron', 18),
      valueClass: 'muted',
    }))));
}

/* ------------------------------------------------------------------ */
/* Spese generali                                                      */
/* ------------------------------------------------------------------ */

export function expensesView({ app }) {
  const { expenses, prefs } = app.data;
  const header = pageHeader({
    title: 'Spese',
    onBack: () => app.back('/altro'),
    actions: [linkButton('Aggiungi', '#/spese/nuova', { variant: 'primary', iconName: 'plus', small: true })],
  });
  const note = h('p', { class: 'muted intro' },
    'Costi che non riguardano un singolo articolo: imballaggi, promozioni, trasporto. Commissioni e spedizioni di una vendita vanno nella vendita, per non contarle due volte.');
  if (!expenses.length) {
    return h('div', { class: 'view' }, header, note, emptyState({
      iconName: 'wallet',
      title: 'Nessuna spesa',
      text: 'Registra le spese generali per sapere quanto ti resta davvero.',
      actions: [linkButton('Aggiungi spesa', '#/spese/nuova', { variant: 'primary', iconName: 'plus' })],
    }));
  }
  const period = local.get('expensesPeriod', 'all');
  const range = periodRange(period);
  const shown = expenses.filter((e) => inRange(e.date, range))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return h('div', { class: 'view' },
    header,
    note,
    chips({ label: 'Periodo', options: PERIODS, value: period, onChange: (id) => { local.set('expensesPeriod', id); app.refresh(); } }),
    statGrid([{ label: 'Totale nel periodo', value: formatMoney(shown.reduce((t, e) => t + e.amountCents, 0), prefs.currency) }]),
    shown.length
      ? h('ul', { class: 'list' }, shown.map((e) => listRow({
        href: `#/spese/${e.id}`,
        leading: h('span', { class: 'menu-icon' }, icon('wallet', 20)),
        title: e.description || labelOf(EXPENSE_CATEGORIES, e.category),
        subtitle: `${formatDate(e.date)}, ${labelOf(EXPENSE_CATEGORIES, e.category).toLowerCase()}`,
        value: formatMoney(e.amountCents, prefs.currency),
        valueClass: 'value-real',
      })))
      : h('p', { class: 'placeholder' }, 'Nessuna spesa in questo periodo.'));
}

export function expenseFormView({ app, params }) {
  const editing = params[0] ? app.data.expenses.find((e) => e.id === params[0]) : null;
  const currency = app.data.prefs.currency;
  const header = pageHeader({ title: editing ? 'Modifica spesa' : 'Nuova spesa', onBack: () => app.back('/spese') });
  if (params[0] && !editing) {
    return h('div', { class: 'view view-form' }, header, emptyState({
      title: 'Spesa non trovata',
      actions: [linkButton('Torna alle spese', '#/spese', { variant: 'primary' })],
    }));
  }
  const fields = {
    amount: moneyField({ label: 'Importo', name: 'amount', currency, cents: editing?.amountCents ?? null, required: true }),
    date: textField({ label: 'Data', name: 'date', type: 'date', value: editing?.date ?? todayISO(), max: todayISO(), required: true }),
    category: selectField({ label: 'Categoria', name: 'category', options: EXPENSE_CATEGORIES, value: editing?.category ?? 'imballaggio' }),
    description: textField({ label: 'Descrizione', name: 'description', value: editing?.description ?? '', maxlength: 200, placeholder: 'Es. Scatole per spedizioni' }),
  };
  const submit = button(editing ? 'Salva modifiche' : 'Salva spesa', { type: 'submit', variant: 'primary', full: true });
  const saver = singleFlight(submit);
  const onSubmit = async (event) => {
    event.preventDefault();
    if (saver.busy) return;
    const amount = fields.amount.read();
    if (amount.ok && amount.cents === 0) fields.amount.setError('L’importo deve essere maggiore di zero.');
    const date = fields.date.value;
    const dateError = !isValidISODate(date) ? 'Scegli una data.' : date > todayISO() ? 'La data non può essere nel futuro.' : '';
    fields.date.setError(dateError);
    if (!amount.ok || !amount.cents || dateError) return;
    await saver.run(async () => {
      await app.db.saveExpense({
        id: editing?.id ?? newId('e'),
        createdAt: editing?.createdAt ?? new Date().toISOString(),
        date,
        category: fields.category.value,
        description: fields.description.value.trim(),
        amountCents: amount.cents,
      });
      await app.reload();
      app.protectStorage();
      app.back('/spese');
      toast('Spesa salvata.', { type: 'success' });
    });
  };
  const remove = async () => {
    if (!(await confirmDialog({ title: 'Eliminare la spesa?', message: 'Non si può annullare.', confirmLabel: 'Elimina spesa', danger: true }))) return;
    try {
      await app.db.deleteExpense(editing.id);
      await app.reload();
      app.back('/spese');
      toast('Spesa eliminata.', { type: 'success' });
    } catch (error) { showError(error); }
  };
  return h('div', { class: 'view view-form' },
    header,
    h('form', { class: 'form', novalidate: true, onSubmit },
      h('div', { class: 'card' }, formRow(fields.amount, fields.date), fields.category.el, fields.description.el),
      h('div', { class: 'form-actions' }, submit,
        editing ? button('Elimina spesa', { variant: 'danger-quiet', iconName: 'trash', full: true, onClick: remove }) : null)));
}

/* ------------------------------------------------------------------ */
/* Report                                                              */
/* ------------------------------------------------------------------ */

export function reportsView({ app }) {
  const { products, sales, expenses, prefs } = app.data;
  const currency = prefs.currency;
  const rows = joinSales(sales, products);
  const header = pageHeader({
    title: 'Report',
    onBack: () => app.back('/altro'),
    actions: [linkButton('Dashboard', '#/dashboard', { iconName: 'dashboard', small: true })],
  });

  const series = monthlyAggregates(rows, expenses, lastMonthKeys(12));
  const chartData = (pick) => series.map((m) => ({
    label: monthLabel(m.key),
    longLabel: capitalize(monthLabel(m.key, { long: true })),
    cents: pick(m),
  }));
  const charts = rows.length
    ? h('div', { class: 'columns' },
      h('div', { class: 'column' }, section('Ricavi mensili, ultimi 12 mesi',
        barChart({ currency, title: 'Ricavi per mese', column: 'Ricavi', neutral: true, data: chartData((m) => m.revenueCents) }), { className: 'card' })),
      h('div', { class: 'column' }, section('Profitto netto mensile, ultimi 12 mesi',
        barChart({ currency, title: 'Profitto netto per mese', column: 'Profitto netto', data: chartData((m) => m.netProfitCents) }), { className: 'card' })))
    : h('p', { class: 'card placeholder' }, 'I grafici compaiono con la prima vendita.');

  const period = local.get('reportPeriod', 'year');
  const range = periodRange(period);
  const shown = rowsInRange(rows, range);
  const stats = aggregate(shown, expensesInRange(expenses, range));

  const kpis = statGrid([
    { label: 'Numero di vendite', value: formatNumber(stats.count) },
    { label: 'Ricavi', value: formatMoney(stats.revenueCents, currency) },
    { label: 'Profitto lordo', value: formatMoney(stats.grossProfitCents, currency), className: tone(stats.grossProfitCents), note: 'ricavi meno costo degli articoli' },
    { label: 'Profitto netto', value: formatMoney(stats.netProfitCents, currency), className: tone(stats.netProfitCents), note: 'dopo costi di vendita e spese generali' },
    { label: 'Margine netto', value: formatPercent(stats.netMargin), note: 'profitto netto ÷ ricavi' },
    { label: 'ROI', value: formatPercent(stats.roi), note: 'profitto netto ÷ tutti i costi' },
    {
      label: 'Profitto medio per vendita',
      value: stats.count ? formatMoney(Math.round(stats.saleProfitCents / stats.count), currency) : '—',
      className: tone(stats.saleProfitCents),
      note: 'prima delle spese generali',
    },
    { label: 'Spese generali', value: formatMoney(stats.generalExpensesCents, currency), href: '#/spese' },
  ]);

  const categories = categoryRanking(shown);
  const best = [...shown].sort((a, b) => b.result.netCents - a.result.netCents).slice(0, 5);
  const unsold = unsoldProducts(products);

  const exportButtons = h('div', { class: 'action-grid' },
    button('Vendite (CSV)', { iconName: 'download', onClick: () => exportCSV(app, 'vendite'), disabled: !rows.length }),
    button('Inventario (CSV)', { iconName: 'download', onClick: () => exportCSV(app, 'inventario'), disabled: !products.length }),
    button('Spese (CSV)', { iconName: 'download', onClick: () => exportCSV(app, 'spese'), disabled: !expenses.length }),
    linkButton('Backup e ripristino', '#/impostazioni', { iconName: 'upload' }));

  return h('div', { class: 'view' },
    header,
    charts,
    h('h2', { class: 'divider-title' }, 'Analisi del periodo'),
    chips({ label: 'Periodo', options: PERIODS, value: period, onChange: (id) => { local.set('reportPeriod', id); app.refresh(); } }),
    kpis,
    unverifiedNote(stats.unverifiedCount),
    formulasSection(),
    h('div', { class: 'columns' },
      h('div', { class: 'column' }, section('Categorie più redditizie', categories.length
        ? rankingList(categories.map((c) => ({
          label: labelOf(CATEGORIES, c.category),
          cents: c.profitCents,
          note: `${countLabel(c.count, 'vendita', 'vendite')}, ricavi ${formatMoney(c.revenueCents, currency)}`,
        })), currency)
        : h('p', { class: 'placeholder' }, 'Nessuna vendita in questo periodo.'), { className: 'card' })),
      h('div', { class: 'column' }, section('Articoli più redditizi', best.length
        ? h('ul', { class: 'list list-plain' }, best.map(({ sale, product, result }) => listRow({
          href: `#/inventario/${product.id}`,
          leading: thumb(product),
          title: product.name,
          subtitle: `ROI ${formatPercent(result.roi)}, venduto il ${formatDate(sale.date)}`,
          value: formatMoney(result.netCents, currency, { sign: true }),
          valueClass: `value-real ${tone(result.netCents)}`,
        })))
        : h('p', { class: 'placeholder' }, 'Nessuna vendita in questo periodo.'), { className: 'card' }))),
    h('p', { class: 'muted' }, 'Nelle classifiche il profitto è quello delle singole vendite, prima delle spese generali (non si possono attribuire a un articolo).'),
    section(`Articoli ancora invenduti (${unsold.length})`, unsold.length
      ? [
        h('p', { class: 'muted' }, 'Dal più vecchio: sono quelli da ribassare o rifotografare.'),
        h('ul', { class: 'list list-plain list-grid' }, unsold.slice(0, 20).map(({ product, days }) => listRow({
          href: `#/inventario/${product.id}`,
          leading: thumb(product),
          title: product.name,
          subtitle: days === 0 ? 'comprato oggi' : `in magazzino da ${countLabel(days, 'giorno', 'giorni')}`,
          value: formatMoney(product.expectedPriceCents, currency),
          valueClass: 'value-expected',
        }))),
        unsold.length > 20 ? linkButton('Vedi tutti nell’inventario', '#/inventario?stato=disponibili', { full: true }) : null,
      ]
      : h('p', { class: 'placeholder' }, 'Non hai articoli fermi in magazzino.'), { className: 'card' }),
    section('Esporta e importa', [
      h('p', { class: 'muted' }, 'I CSV si aprono con Excel, Numbers o Fogli Google. Per salvare e ripristinare tutti i dati usa «Backup e ripristino» nelle Impostazioni.'),
      exportButtons,
    ], { className: 'card' }));
}
