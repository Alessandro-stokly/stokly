// STOKLY — Altro, Spese, Report, Impostazioni, backup e modalità demo.

import {
  APP_VERSION, CURRENCIES, EXPENSE_CATEGORIES, MARKETPLACES, PERIODS, categoryRanking, countLabel, expensesCSV, formatDate,
  formatMoney, formatNumber, formatPercent, inRange, inventoryCSV, isValidISODate, joinSales, labelOf, CATEGORIES,
  lastMonthKeys, monthLabel, monthlySeries, periodRange, salesCSV, summarize, toISODate, todayISO, unsoldProducts,
} from './core.js';
import { DEMO_DB_NAME, deleteDatabase, newId, validateBackup } from './database.js';
import { buildDemoData } from './demo.js';
import {
  barChart, button, chips, confirmDialog, emptyState, formRow, formatSize, h, icon, isIOS, isStandalone,
  linkButton, listRow, local, moneyField, offerFile, openDialog, pageHeader, percentField, pickFile, rankingList,
  section, segmented, selectField, showError, statGrid, textField, thumb, toast, tone,
} from './ui.js';

const capitalize = (value) => value.charAt(0).toUpperCase() + value.slice(1);

/* ------------------------------------------------------------------ */
/* Backup, ripristino, CSV e demo                                      */
/* ------------------------------------------------------------------ */

export function backupReminderText(app) {
  const { prefs, products, expenses } = app.data;
  if (app.mode !== 'real' || !prefs.backupReminderDays) return null;
  if (!products.length && !expenses.length) return null;
  if (Date.now() < local.get('backupSnooze', 0)) return null;
  if (!prefs.lastBackupAt) return 'Non hai ancora fatto un backup.';
  const days = Math.floor((Date.now() - Date.parse(prefs.lastBackupAt)) / 86_400_000);
  if (days >= prefs.backupReminderDays && (prefs.lastChangeAt ?? '') > prefs.lastBackupAt) {
    return `L’ultimo backup è di ${days} giorni fa e da allora hai fatto modifiche.`;
  }
  return null;
}

export async function exportBackup(app) {
  try {
    const data = await app.db.exportData();
    if (app.mode === 'demo') data.demo = true;
    const delivered = await offerFile({
      name: `STOKLY-backup-${app.mode === 'demo' ? 'DEMO-' : ''}${todayISO()}.json`,
      type: 'application/json',
      content: JSON.stringify(data),
    });
    if (delivered && app.mode === 'real') {
      await app.db.savePrefs({ lastBackupAt: new Date().toISOString() });
      await app.reload();
      app.refresh();
    }
  } catch (error) { showError(error); }
}

function backupSummary(current, incoming) {
  const rows = [
    ['Articoli', current.products.length, incoming.products.length],
    ['Vendite', current.sales.length, incoming.sales.length],
    ['Spese', current.expenses.length, incoming.expenses.length],
  ];
  return h('div', { class: 'table-wrap' }, h('table', {},
    h('thead', {}, h('tr', {}, ['', 'Adesso', 'Nel backup'].map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, rows.map(([label, a, b]) => h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, a), h('td', {}, b))))));
}

export async function importBackup(app) {
  if (app.mode === 'demo') {
    toast('Esci dalla modalità demo per ripristinare un backup.');
    return;
  }
  const file = await pickFile('application/json,.json');
  if (!file) return;
  try {
    if (file.size > 200 * 1024 * 1024) throw new Error('Il file è troppo grande per essere un backup di STOKLY.');
    let raw;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      throw new Error('File non leggibile: scegli un backup .json creato da STOKLY. Nessun dato è stato modificato.');
    }
    const check = validateBackup(raw);
    if (!check.ok) {
      await openDialog({
        title: 'Backup non importato',
        body: [
          h('p', {}, 'Nessun dato è stato modificato.'),
          h('ul', { class: 'tips' }, check.errors.slice(0, 5).map((e) => h('li', {}, e))),
          check.errors.length > 5 ? h('p', { class: 'muted' }, `Altri problemi: ${check.errors.length - 5}.`) : null,
        ],
        actions: [{ label: 'Chiudi', value: true, variant: 'primary' }],
      });
      return;
    }
    const confirmed = await openDialog({
      title: 'Sostituire i dati?',
      body: [
        check.data.demo ? h('p', { class: 'neg' }, 'Attenzione: questo backup contiene dati DEMO.') : null,
        h('p', {}, `Backup del ${formatDate(toISODate(new Date(check.data.exportedAt)))}.`),
        backupSummary(app.data, check.data),
        check.warnings.length ? h('ul', { class: 'tips' }, check.warnings.slice(0, 4).map((w) => h('li', {}, w))) : null,
        h('p', {}, 'I dati di adesso vengono cancellati e sostituiti. Se ti servono, esportali prima.'),
      ],
      actions: [
        { label: 'Annulla', value: false },
        { label: 'Sostituisci i dati', value: true, variant: 'danger' },
      ],
    });
    if (confirmed !== true) return;
    await app.db.replaceAll(check.data);
    await app.reload();
    app.refresh();
    toast('Backup ripristinato.', { type: 'success' });
  } catch (error) { showError(error); }
}

export async function exportCSV(app, kind) {
  const { products, sales, expenses, prefs } = app.data;
  const content = {
    vendite: () => salesCSV(joinSales(sales, products), prefs.currency),
    inventario: () => inventoryCSV(products, prefs.currency),
    spese: () => expensesCSV([...expenses].sort((a, b) => b.date.localeCompare(a.date)), prefs.currency),
  }[kind]();
  await offerFile({
    name: `STOKLY-${kind}-${app.mode === 'demo' ? 'DEMO-' : ''}${todayISO()}.csv`,
    type: 'text/csv',
    content,
  });
}

export async function enterDemo(app) {
  try {
    await app.switchMode('demo');
    await app.db.replaceAll(buildDemoData());
    await app.reload();
    app.go('/home');
    toast('Modalità DEMO attiva: i tuoi dati non vengono toccati.');
  } catch (error) { showError(error); }
}

export async function exitDemo(app) {
  try {
    await app.switchMode('real');
    await deleteDatabase(DEMO_DB_NAME);
    local.remove('draft:product:demo');
    local.remove('draft:listing:demo');
    app.go('/home');
    toast('Dati demo cancellati.', { type: 'success' });
  } catch (error) { showError(error); }
}

/* ------------------------------------------------------------------ */
/* Altro                                                               */
/* ------------------------------------------------------------------ */

const MENU = [
  ['/calcolatore', 'calculator', 'Calcolatore', 'Profitto, margine e ROI'],
  ['/prezzi', 'tag', 'Assistente prezzi', 'Pareggio, obiettivi e sconti'],
  ['/foto', 'camera', 'Assistente foto', 'Checklist e consigli di scatto'],
  ['/report', 'chart', 'Report', 'Statistiche, CSV e backup'],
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
  let saving = false;
  const onSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const amount = fields.amount.read();
    if (amount.ok && amount.cents === 0) fields.amount.setError('L’importo deve essere maggiore di zero.');
    const date = fields.date.value;
    const dateError = !isValidISODate(date) ? 'Scegli una data.' : date > todayISO() ? 'La data non può essere nel futuro.' : '';
    fields.date.setError(dateError);
    if (!amount.ok || !amount.cents || dateError) return;
    saving = true;
    submit.disabled = true;
    try {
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
    } catch (error) {
      showError(error);
    } finally {
      saving = false;
      submit.disabled = false;
    }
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
  const header = pageHeader({ title: 'Report', onBack: () => app.back('/altro') });

  const series = monthlySeries(rows, lastMonthKeys(12));
  const chartData = (pick) => series.map((m) => ({
    label: monthLabel(m.key),
    longLabel: capitalize(monthLabel(m.key, { long: true })),
    cents: pick(m),
  }));
  const charts = rows.length
    ? h('div', { class: 'columns' },
      h('div', { class: 'column' }, section('Ricavi mensili, ultimi 12 mesi',
        barChart({ currency, title: 'Ricavi per mese', column: 'Ricavi', neutral: true, data: chartData((m) => m.revenueCents) }), { className: 'card' })),
      h('div', { class: 'column' }, section('Profitto mensile, ultimi 12 mesi',
        barChart({ currency, title: 'Profitto netto per mese', column: 'Profitto netto', data: chartData((m) => m.profitCents) }), { className: 'card' })))
    : h('p', { class: 'card placeholder' }, 'I grafici compaiono con la prima vendita.');

  const period = local.get('reportPeriod', 'year');
  const range = periodRange(period);
  const shown = rows.filter((r) => inRange(r.sale.date, range));
  const stats = summarize(shown);
  const generalExpenses = expenses.filter((e) => inRange(e.date, range)).reduce((t, e) => t + e.amountCents, 0);

  const kpis = statGrid([
    { label: 'Numero di vendite', value: formatNumber(stats.count) },
    { label: 'Ricavi', value: formatMoney(stats.revenueCents, currency) },
    { label: 'Profitto netto', value: formatMoney(stats.profitCents, currency), className: tone(stats.profitCents) },
    { label: 'Profitto medio per vendita', value: formatMoney(stats.averageProfitCents, currency), className: tone(stats.averageProfitCents) },
    { label: 'ROI medio', value: formatPercent(stats.roi) },
    { label: 'Margine medio', value: formatPercent(stats.margin) },
    { label: 'Spese generali', value: formatMoney(generalExpenses, currency), href: '#/spese' },
    { label: 'Dopo le spese generali', value: formatMoney(stats.profitCents - generalExpenses, currency), className: tone(stats.profitCents - generalExpenses) },
  ]);

  const categories = categoryRanking(shown);
  const best = [...shown].sort((a, b) => b.result.netCents - a.result.netCents).slice(0, 5);
  const unsold = unsoldProducts(products);

  const exportButtons = h('div', { class: 'action-grid' },
    button('Vendite (CSV)', { iconName: 'download', onClick: () => exportCSV(app, 'vendite'), disabled: !rows.length }),
    button('Inventario (CSV)', { iconName: 'download', onClick: () => exportCSV(app, 'inventario'), disabled: !products.length }),
    button('Spese (CSV)', { iconName: 'download', onClick: () => exportCSV(app, 'spese'), disabled: !expenses.length }),
    button('Backup (JSON)', { iconName: 'download', onClick: () => exportBackup(app) }),
    button('Importa backup', { iconName: 'upload', onClick: () => importBackup(app) }));

  return h('div', { class: 'view' },
    header,
    charts,
    h('h2', { class: 'divider-title' }, 'Analisi del periodo'),
    chips({ label: 'Periodo', options: PERIODS, value: period, onChange: (id) => { local.set('reportPeriod', id); app.refresh(); } }),
    kpis,
    h('p', { class: 'muted' }, 'Margine e ROI medi sono calcolati sui totali del periodo: profitto ÷ ricavi e profitto ÷ costi sostenuti.'),
    h('div', { class: 'columns' },
      h('div', { class: 'column' }, section('Categorie più redditizie', categories.length
        ? rankingList(categories.map((c) => ({
          label: labelOf(CATEGORIES, c.category),
          cents: c.profitCents,
          note: `${c.count} ${c.count === 1 ? 'vendita' : 'vendite'}, ricavi ${formatMoney(c.revenueCents, currency)}`,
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
    section(`Articoli ancora invenduti (${unsold.length})`, unsold.length
      ? [
        h('p', { class: 'muted' }, 'Dal più vecchio: sono quelli da ribassare o rifotografare.'),
        h('ul', { class: 'list list-plain list-grid' }, unsold.slice(0, 20).map(({ product, days }) => listRow({
          href: `#/inventario/${product.id}`,
          leading: thumb(product),
          title: product.name,
          subtitle: days === 0 ? 'comprato oggi' : `in magazzino da ${days} ${days === 1 ? 'giorno' : 'giorni'}`,
          value: formatMoney(product.expectedPriceCents, currency),
          valueClass: 'value-expected',
        }))),
        unsold.length > 20 ? linkButton('Vedi tutti nell’inventario', '#/inventario?stato=disponibili', { full: true }) : null,
      ]
      : h('p', { class: 'placeholder' }, 'Non hai articoli fermi in magazzino.'), { className: 'card' }),
    section('Esporta e importa', [
      h('p', { class: 'muted' }, 'I CSV si aprono con Excel, Numbers o Fogli Google. Il backup JSON contiene tutto, foto comprese, e serve per ripristinare i dati.'),
      exportButtons,
    ], { className: 'card' }));
}

/* ------------------------------------------------------------------ */
/* Impostazioni                                                        */
/* ------------------------------------------------------------------ */

const REMINDERS = [
  { id: '3', label: 'Ogni 3 giorni' },
  { id: '7', label: 'Ogni settimana' },
  { id: '14', label: 'Ogni 2 settimane' },
  { id: '30', label: 'Ogni mese' },
  { id: '0', label: 'Mai' },
];

export function settingsView({ app, query }) {
  const { prefs, products, sales, expenses } = app.data;
  const currency = prefs.currency;

  const theme = segmented({
    label: 'Tema',
    name: 'theme',
    value: local.get('theme', 'light'),
    options: [{ id: 'light', label: 'Chiaro' }, { id: 'dark', label: 'Scuro' }, { id: 'auto', label: 'Automatico' }],
    onChange: (value) => app.setTheme(value),
  });

  const fields = {
    currency: selectField({
      label: 'Valuta', name: 'currency', options: CURRENCIES, value: currency,
      hint: 'Cambia solo il simbolo: gli importi già inseriti non vengono convertiti.',
    }),
    feePercent: percentField({ label: 'Commissioni in percentuale', name: 'feePercent', value: prefs.feePercent || null }),
    feeFixed: moneyField({ label: 'Commissioni fisse', name: 'feeFixed', currency, cents: prefs.feeFixedCents || null }),
    shipping: moneyField({ label: 'Spedizione a tuo carico', name: 'shipping', currency, cents: prefs.shippingCents || null }),
    target: moneyField({ label: 'Profitto desiderato', name: 'target', currency, cents: prefs.targetProfitCents }),
    marketplace: selectField({
      label: 'Marketplace preferito', name: 'marketplace', value: prefs.marketplace,
      options: [{ id: '', label: 'Nessuno' }, ...MARKETPLACES.map((m) => ({ id: m, label: m }))],
    }),
    reminder: selectField({ label: 'Promemoria backup', name: 'reminder', options: REMINDERS, value: String(prefs.backupReminderDays) }),
  };

  const save = async (changes, { refresh = false } = {}) => {
    try {
      await app.db.savePrefs(changes);
      await app.reload();
      if (refresh) app.refresh();
      toast('Preferenza salvata.', { type: 'success', duration: 1800 });
    } catch (error) { showError(error); }
  };
  const bindMoney = (field, key) => field.input.addEventListener('change', () => {
    const result = field.read();
    if (result.ok) save({ [key]: result.cents ?? 0 });
  });
  fields.currency.input.addEventListener('change', () => save({ currency: fields.currency.value }, { refresh: true }));
  fields.feePercent.input.addEventListener('change', () => {
    const result = fields.feePercent.read();
    if (result.ok) save({ feePercent: result.value ?? 0 });
  });
  bindMoney(fields.feeFixed, 'feeFixedCents');
  bindMoney(fields.shipping, 'shippingCents');
  bindMoney(fields.target, 'targetProfitCents');
  fields.marketplace.input.addEventListener('change', () => save({ marketplace: fields.marketplace.value }));
  fields.reminder.input.addEventListener('change', () => save({ backupReminderDays: Number(fields.reminder.value) }));

  // Spazio occupato e protezione dalla cancellazione automatica.
  const storageInfo = h('p', { class: 'muted' }, 'Controllo lo spazio…');
  const protect = h('div');
  const showStorage = async () => {
    const parts = [`${countLabel(products.length, 'articolo', 'articoli')}, ${countLabel(sales.length, 'vendita', 'vendite')}, ${countLabel(expenses.length, 'spesa', 'spese')}.`];
    try {
      const estimate = await navigator.storage?.estimate?.();
      if (estimate?.usage !== undefined) parts.push(`Spazio occupato: circa ${formatSize(estimate.usage)}.`);
      const persisted = await navigator.storage?.persisted?.();
      if (persisted === true) parts.push('Il browser ha accettato di non cancellare i dati in automatico.');
      else if (persisted === false) {
        parts.push('Il browser potrebbe cancellare i dati se manca spazio: tieni un backup.');
        protect.replaceChildren(button('Chiedi di proteggere i dati', {
          onClick: async () => {
            await app.protectStorage();
            const ok = await navigator.storage.persisted();
            toast(ok ? 'Richiesta accettata.' : 'Il browser non l’ha concessa: installa l’app e fai backup regolari.');
            if (ok) protect.replaceChildren();
          },
        }));
      }
    } catch { /* informazioni non disponibili su questo browser */ }
    storageInfo.textContent = parts.join(' ');
  };
  showStorage();

  const deleteAll = async () => {
    if (!(await confirmDialog({
      title: 'Eliminare tutti i dati?',
      message: 'Articoli, foto, vendite, spese e preferenze saranno cancellati da questo dispositivo. Senza un backup non si possono recuperare.',
      confirmLabel: 'Elimina tutto',
      danger: true,
      requireText: 'ELIMINA',
    }))) return;
    try {
      await app.db.clearAll();
      const keepTheme = local.get('theme', 'light');
      local.clearAll();
      local.set('theme', keepTheme);
      await app.reload();
      app.go('/home');
      toast('Tutti i dati sono stati eliminati.', { type: 'success' });
    } catch (error) { showError(error); }
  };

  const install = section('Installa sul telefono', [
    isStandalone()
      ? h('p', { class: 'pos' }, 'Stai usando STOKLY come app installata.')
      : null,
    app.installPrompt ? button('Installa STOKLY', { variant: 'primary', full: true, onClick: () => app.promptInstall() }) : null,
    h('details', { open: !isStandalone() && isIOS() },
      h('summary', {}, 'iPhone e iPad'),
      h('ol', { class: 'tips' },
        h('li', {}, 'Apri l’indirizzo di STOKLY in Safari.'),
        h('li', {}, 'Tocca Condividi (il quadrato con la freccia). Se non lo vedi, tocca prima il pulsante «•••».'),
        h('li', {}, 'Scorri e scegli «Aggiungi alla schermata Home».'),
        h('li', {}, 'Se compare «Apri come app web», lascialo attivo, poi tocca «Aggiungi».'),
        h('li', {}, 'Da quel momento apri STOKLY sempre dalla sua icona.')),
      h('p', { class: 'muted' }, 'Su iPhone l’app installata ha una memoria separata da Safari. Se hai già inserito dati in Safari, esporta il backup lì e importalo nell’app.')),
    h('details', { open: !isStandalone() && /Android/.test(navigator.userAgent) },
      h('summary', {}, 'Android'),
      h('ol', { class: 'tips' },
        h('li', {}, 'Apri l’indirizzo di STOKLY in Chrome.'),
        h('li', {}, 'Tocca il menu «⋮» in alto a destra.'),
        h('li', {}, 'Scegli «Installa app» oppure «Aggiungi a schermata Home» e conferma.'))),
  ], { className: 'card' });
  install.id = 'installa';

  if (query.get('sezione') === 'installa') requestAnimationFrame(() => install.scrollIntoView({ block: 'start' }));

  return h('div', { class: 'view' },
    pageHeader({ title: 'Impostazioni', onBack: () => app.back('/altro') }),
    h('div', { class: 'columns' },
      h('div', { class: 'column' },
        section('Aspetto', theme.el, { className: 'card' }),
        section('Preferenze', [
          fields.currency.el,
          h('h3', {}, 'Valori proposti in calcolatore e vendite'),
          formRow(fields.feePercent, fields.feeFixed),
          formRow(fields.shipping, fields.target),
          fields.marketplace.el,
          h('p', { class: 'muted' }, 'Le preferenze si salvano da sole.'),
        ], { className: 'card' }),
        section('Backup e ripristino', [
          h('p', {}, prefs.lastBackupAt
            ? `Ultimo backup: ${formatDate(toISODate(new Date(prefs.lastBackupAt)))}.`
            : 'Non hai ancora fatto un backup.'),
          h('p', { class: 'muted' }, 'I dati sono solo su questo dispositivo, senza sincronizzazione. Salva ogni tanto il file in File, iCloud Drive o Google Drive.'),
          fields.reminder.el,
          h('div', { class: 'action-grid' },
            button('Esporta backup', { variant: 'primary', iconName: 'download', onClick: () => exportBackup(app) }),
            button('Importa backup', { iconName: 'upload', onClick: () => importBackup(app) })),
        ], { className: 'card' })),
      h('div', { class: 'column' },
        install,
        section('Gestione dati', [
          storageInfo,
          protect,
          app.mode === 'demo'
            ? button('Esci dalla demo e cancella i dati demo', { full: true, onClick: () => exitDemo(app) })
            : [
              button('Prova con dati demo', { full: true, onClick: () => enterDemo(app) }),
              h('p', { class: 'muted' }, 'La demo usa un archivio separato: i tuoi dati non cambiano.'),
              button('Elimina tutti i dati', { variant: 'danger-quiet', iconName: 'trash', full: true, onClick: deleteAll }),
            ],
        ], { className: 'card' }),
        section('Informazioni', [
          h('p', {}, `STOKLY ${APP_VERSION}`),
          h('p', { class: 'muted' }, 'Gratuita, senza account, senza pubblicità e senza intelligenza artificiale. Nessun dato lascia il tuo dispositivo.'),
          button('Controlla aggiornamenti', { iconName: 'refresh', onClick: () => app.checkForUpdate() }),
        ], { className: 'card' }))));
}
