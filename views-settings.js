// STOKLY — Impostazioni: aspetto, preferenze, backup e copie di sicurezza, installazione, gestione dati.

import {
  APP_BUILD, APP_VERSION, CURRENCIES, MARKETPLACES, countLabel, currencySymbol, formatDate, toISODate,
} from './core.js';
import { estimateBackupSize } from './backup.js';
import { listSafetyCopies } from './safety.js';
import {
  deleteAllData, describeSafetyCopy, enterDemo, exitDemo, exportBackup, importBackup, reasonLabel, removeSafetyCopy,
  restoreFromSafetyCopy,
} from './actions.js';
import { installCard } from './install-ui.js';
import {
  banner, button, confirmDialog, formRow, formatSize, h, local, moneyField, pageHeader, percentField, section, segmented,
  selectField, showError, toast,
} from './ui.js';

const REMINDER_DAYS = [
  { id: '3', label: 'Ogni 3 giorni' },
  { id: '7', label: 'Ogni settimana' },
  { id: '14', label: 'Ogni 2 settimane' },
  { id: '30', label: 'Ogni mese' },
  { id: '0', label: 'Mai' },
];
const REMINDER_CHANGES = [
  { id: '10', label: 'Ogni 10 modifiche' },
  { id: '20', label: 'Ogni 20 modifiche' },
  { id: '50', label: 'Ogni 50 modifiche' },
  { id: '0', label: 'Mai' },
];

const lastBackupText = (prefs) => {
  if (!prefs.lastBackupAt) return 'Non hai ancora fatto un backup.';
  const kind = prefs.lastBackupIncludedPhotos === true ? 'con foto' : prefs.lastBackupIncludedPhotos === false ? 'senza foto' : null;
  const changes = prefs.changesSinceBackup ?? 0;
  return `Ultimo backup: ${formatDate(toISODate(new Date(prefs.lastBackupAt)))}${kind ? ` (${kind})` : ''}. ${changes ? `Da allora: ${countLabel(changes, 'modifica', 'modifiche')}.` : 'Nessuna modifica da allora.'}`;
};

/** Dove stanno i dati: è la cosa più importante da sapere per chi usa STOKLY. */
function whereIsMyData() {
  return banner({
    iconName: 'info',
    title: 'Dove sono i tuoi dati',
    text: [
      'Sono salvati solo in questo browser, su questo dispositivo: non c’è nessun cloud e nessuna sincronizzazione. Non ti seguono se cambi telefono o browser, se cancelli i dati del sito o se l’indirizzo dell’app cambia (anche solo il nome del sito o dell’account che la pubblica).',
      ' Su iPhone l’app aggiunta alla schermata Home ha una memoria separata da Safari.',
      ` Indirizzo di questi dati: ${location.origin}.`,
      ' Il backup su file (da tenere in File, iCloud Drive o Google Drive) è l’unico modo per portarli altrove o recuperarli.',
    ].join(''),
  });
}

function safetyCopiesSection(app) {
  const list = h('div', { class: 'safety-list' }, h('p', { class: 'muted' }, 'Controllo…'));
  const fill = async () => {
    let copies = [];
    try { copies = await listSafetyCopies(); } catch { /* nessuna copia leggibile */ }
    if (!copies.length) {
      list.replaceChildren(h('p', { class: 'muted' }, 'Per ora non ce ne sono: ne viene salvata una prima di ogni ripristino e prima di ogni aggiornamento dei dati.'));
      return;
    }
    list.replaceChildren(h('ul', { class: 'list-plain' }, copies.map((meta) => h('li', { class: 'safety-row' },
      h('div', {},
        h('strong', {}, reasonLabel(meta.reason)),
        h('p', { class: 'muted' }, describeSafetyCopy(meta))),
      h('div', { class: 'safety-actions' },
        button('Ripristina', { small: true, disabled: app.mode !== 'real', onClick: () => restoreFromSafetyCopy(app, meta) }),
        button('Elimina', { small: true, variant: 'danger-quiet', onClick: async () => { if (await removeSafetyCopy(meta)) fill(); } }))))));
  };
  fill();
  return section('Copie di sicurezza automatiche', [
    h('p', { class: 'muted' }, 'STOKLY le crea da sola e le tiene in questo browser: ti salvano da un ripristino sbagliato o da un aggiornamento dei dati andato male. Non sostituiscono il backup su file: se cancelli i dati del sito spariscono anche loro.'),
    list,
  ], { className: 'card' });
}

function backupSection(app, fields) {
  const { prefs } = app.data;
  const sizes = h('p', { class: 'muted' }, app.mode === 'real' ? 'Calcolo le dimensioni…' : '');
  if (app.mode === 'real') {
    estimateBackupSize(app.db).then(({ lightBytes, fullBytes, photoCount }) => {
      sizes.textContent = photoCount
        ? `Dimensioni: completo circa ${formatSize(fullBytes)} (${countLabel(photoCount, 'foto', 'foto')}), leggero circa ${formatSize(lightBytes)}.`
        : `Dimensione: circa ${formatSize(lightBytes)}.`;
    }).catch(() => { sizes.textContent = ''; });
  }
  const demo = app.mode === 'demo';
  return section('Backup e ripristino', [
    h('p', {}, lastBackupText(prefs)),
    whereIsMyData(),
    h('p', { class: 'muted' }, 'Il backup completo contiene anche le foto e può essere grande; quello leggero ha tutto il resto (articoli, vendite, spese, prezzi) in pochi KB. Prima di consegnarti il file, STOKLY lo rilegge e controlla che sia completo.'),
    sizes,
    h('div', { class: 'action-grid' },
      button('Backup completo', { variant: 'primary', iconName: 'download', disabled: demo, onClick: () => exportBackup(app, { includePhotos: true }) }),
      button('Backup leggero (senza foto)', { iconName: 'download', disabled: demo, onClick: () => exportBackup(app, { includePhotos: false }) }),
      button('Importa backup', { iconName: 'upload', disabled: demo, onClick: () => importBackup(app) })),
    demo ? h('p', { class: 'muted' }, 'Nella modalità demo il backup non è disponibile.') : null,
    h('h3', {}, 'Promemoria'),
    h('p', { class: 'muted' }, 'Compare nella Home quando passa il tempo scelto o quando hai fatto abbastanza modifiche dall’ultimo backup.'),
    formRow(fields.reminder, fields.reminderChanges),
  ], { className: 'card' });
}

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
    reminder: selectField({ label: 'Promemoria per tempo', name: 'reminder', options: REMINDER_DAYS, value: String(prefs.backupReminderDays) }),
    reminderChanges: selectField({ label: 'Promemoria per modifiche', name: 'reminderChanges', options: REMINDER_CHANGES, value: String(prefs.backupReminderChanges) }),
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
  fields.currency.input.addEventListener('change', async () => {
    const next = fields.currency.value;
    const hasData = products.length + sales.length + expenses.length > 0;
    // Con dati già inseriti il cambio non converte nulla: lo si dice e si chiede conferma.
    if (hasData && next !== currency && !(await confirmDialog({
      title: 'Cambiare la valuta?',
      message: `Cambia solo il simbolo: gli importi già inseriti restano gli stessi numeri e non vengono convertiti (10,00 ${currencySymbol(currency)} diventerebbe 10,00 ${currencySymbol(next)}).`,
      confirmLabel: 'Cambia valuta',
    }))) {
      fields.currency.value = currency;
      return;
    }
    save({ currency: next }, { refresh: true });
  });
  fields.feePercent.input.addEventListener('change', () => {
    const result = fields.feePercent.read();
    if (result.ok) save({ feePercent: result.value ?? 0 });
  });
  bindMoney(fields.feeFixed, 'feeFixedCents');
  bindMoney(fields.shipping, 'shippingCents');
  bindMoney(fields.target, 'targetProfitCents');
  fields.marketplace.input.addEventListener('change', () => save({ marketplace: fields.marketplace.value }));
  fields.reminder.input.addEventListener('change', () => save({ backupReminderDays: Number(fields.reminder.value) }));
  fields.reminderChanges.input.addEventListener('change', () => save({ backupReminderChanges: Number(fields.reminderChanges.value) }));

  // Spazio occupato e protezione dalla cancellazione automatica.
  const storageInfo = h('p', { class: 'muted' }, 'Controllo lo spazio…');
  const protect = h('div');
  const showStorage = async () => {
    const parts = [`${countLabel(products.length, 'articolo', 'articoli')}, ${countLabel(sales.length, 'vendita', 'vendite')}, ${countLabel(expenses.length, 'spesa', 'spese')}.`];
    try {
      const estimate = await navigator.storage?.estimate?.();
      if (estimate?.usage !== undefined) parts.push(`Spazio occupato: circa ${formatSize(estimate.usage)}.`);
      const persisted = await navigator.storage?.persisted?.();
      app.persisted = typeof persisted === 'boolean' ? persisted : null;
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

  const install = installCard(app);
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
        backupSection(app, { reminder: fields.reminder.el, reminderChanges: fields.reminderChanges.el }),
        safetyCopiesSection(app)),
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
              button('Elimina tutti i dati', { variant: 'danger-quiet', iconName: 'trash', full: true, onClick: () => deleteAllData(app) }),
            ],
        ], { className: 'card' }),
        section('Informazioni', [
          h('p', {}, `STOKLY ${APP_VERSION}`),
          h('p', { class: 'muted' }, `Versione dei file: ${APP_BUILD}. Gratuita, senza account, senza pubblicità e senza intelligenza artificiale. Nessun dato lascia il tuo dispositivo.`),
          h('p', { class: 'muted' }, 'Serve un browser recente con salvataggio locale (IndexedDB): Safari 15.4 o successivo su iPhone e iPad, Chrome, Edge o Firefox aggiornati altrove. I requisiti derivano dalle funzioni usate dall’app: non sono stati provati su ogni dispositivo.'),
          button('Controlla aggiornamenti', { iconName: 'refresh', onClick: () => app.checkForUpdate() }),
        ], { className: 'card' }))));
}
