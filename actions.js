// STOKLY — azioni sui dati che passano da finestre di dialogo: backup, ripristino, copie di sicurezza,
// esportazioni CSV, modalità demo e cancellazione. Qui non si disegna nessuna pagina: le schermate
// (Impostazioni, Home, Report) chiamano queste funzioni, così ogni errore finisce in un messaggio chiaro.

import {
  UserError, countLabel, expensesCSV, formatDate, inventoryCSV, joinSales, salesCSV, todayISO, toISODate, userMessage,
} from './core.js';
import { DEMO_DB_NAME, deleteDatabase } from './database.js';
import { applyBackup, createBackup, inspectBackup, markBackupDone } from './backup.js';
import { createSafetyCopy, deleteAllSafetyCopies, deleteSafetyCopy, reasonLabel, restoreSafetyCopy } from './safety.js';
import { buildDemoData } from './demo.js';
import { confirmDialog, formatSize, h, local, offerFile, openDialog, pickFile, progressDialog, showError, toast } from './ui.js';

const NAMES = { products: 'articoli', sales: 'vendite', expenses: 'spese', photos: 'foto' };
const dayOf = (iso) => formatDate(toISODate(new Date(iso)));
const hourOf = (iso) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

/** Trasforma i messaggi di avanzamento di backup.js e safety.js in testo e frazione (0–1, null = non misurabile). */
export function describeProgress(p) {
  switch (p.phase) {
    case 'verifica': return ['Controllo che il file creato sia completo…', null];
    case 'lettura': return [`Controllo il file… ${p.done} elementi letti`, null];
    case 'copia': return [`Salvo la copia di sicurezza (${NAMES[p.store] ?? 'dati'})…`, null];
    case 'foto': return [`Ripristino le foto: ${p.done} di ${p.total}`, p.total ? p.done / p.total : null];
    default:
      return NAMES[p.phase]
        ? [`Leggo ${NAMES[p.phase]}: ${p.done} di ${p.total}`, p.total ? p.done / p.total : null]
        : ['Un momento…', null];
  }
}

const closeButton = [{ label: 'Chiudi', value: true, variant: 'primary' }];
const bullets = (items, max = 5) => [
  h('ul', { class: 'tips' }, items.slice(0, max).map((text) => h('li', {}, text))),
  items.length > max ? h('p', { class: 'muted' }, `Altri problemi: ${items.length - max}.`) : null,
];

/* ------------------------------------------------------------------ */
/* Promemoria del backup                                               */
/* ------------------------------------------------------------------ */

/** Testo del promemoria (o null): scatta dopo un certo numero di giorni o di modifiche dall'ultimo backup. */
export function backupReminderText(app) {
  const { prefs, products, sales, expenses } = app.data;
  if (app.mode !== 'real') return null;
  if (!prefs.backupReminderDays && !prefs.backupReminderChanges) return null;
  if (!products.length && !sales.length && !expenses.length) return null;
  if (Date.now() < local.get('backupSnooze', 0)) return null;
  if (!prefs.lastBackupAt) return 'Non hai ancora fatto un backup: i dati sono solo su questo dispositivo.';
  const changes = prefs.changesSinceBackup ?? 0;
  const changed = changes > 0 || (prefs.lastChangeAt ?? '') > prefs.lastBackupAt;
  if (prefs.backupReminderChanges && changes >= prefs.backupReminderChanges) {
    return `Dall’ultimo backup hai fatto ${countLabel(changes, 'modifica', 'modifiche')}.`;
  }
  const days = Math.floor((Date.now() - Date.parse(prefs.lastBackupAt)) / 86_400_000);
  if (prefs.backupReminderDays && days >= prefs.backupReminderDays && changed) {
    return `L’ultimo backup è di ${days} giorni fa e da allora hai fatto modifiche.`;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Esportare                                                           */
/* ------------------------------------------------------------------ */

/** Crea il backup, lo ricontrolla e lo consegna. includePhotos = false: file leggero, senza immagini. */
export async function exportBackup(app, { includePhotos = true } = {}) {
  if (app.mode === 'demo') {
    toast('In modalità demo il backup non è disponibile: i dati sono di esempio.');
    return;
  }
  const progress = progressDialog({ title: 'Preparo il backup', text: 'Leggo i dati…' });
  let backup;
  try {
    backup = await createBackup(app.db, { includePhotos, onProgress: (p) => progress.update(...describeProgress(p)) });
  } catch (error) {
    progress.close();
    showError(error);
    return;
  }
  progress.close();
  try {
    const delivered = await offerFile({ name: backup.filename, type: 'application/json', content: backup.blob });
    if (!delivered) {
      toast('Backup non salvato.');
      return;
    }
    await markBackupDone(app.db, backup.includesPhotos);
    await app.reload();
    app.refresh();
    toast(`Backup salvato (${formatSize(backup.bytes)}) e controllato: contiene tutto quello che hai in STOKLY.`, { type: 'success', duration: 5000 });
  } catch (error) { showError(error); }
}

export async function exportCSV(app, kind) {
  try {
    const { products, sales, expenses, prefs } = app.data;
    const content = {
      vendite: () => salesCSV(joinSales(sales, products), prefs.currency),
      inventario: () => inventoryCSV(products, prefs.currency),
      spese: () => expensesCSV([...expenses].sort((a, b) => b.date.localeCompare(a.date)), prefs.currency),
    }[kind]?.();
    if (content === undefined) throw new Error('Tipo di esportazione sconosciuto.');
    await offerFile({
      name: `STOKLY-${kind}-${app.mode === 'demo' ? 'DEMO-' : ''}${todayISO()}.csv`,
      type: 'text/csv',
      content,
    });
  } catch (error) {
    showError(new UserError('Non sono riuscito a creare il file CSV. Riprova.', error));
  }
}

/* ------------------------------------------------------------------ */
/* Importare e ripristinare                                            */
/* ------------------------------------------------------------------ */

function comparison(current, info) {
  const photosNow = current.photos;
  const rows = [
    ['Articoli', current.products, info.counts.products],
    ['Vendite', current.sales, info.counts.sales],
    ['Spese', current.expenses, info.counts.expenses],
    ['Articoli con foto', photosNow, info.counts.photos],
  ];
  return h('div', { class: 'table-wrap' }, h('table', {},
    h('thead', {}, h('tr', {}, ['', 'Adesso', 'Nel backup'].map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, rows.map(([label, a, b]) => h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, a), h('td', {}, b))))));
}

async function confirmRestore(current, inspected) {
  const { info, data, warnings } = inspected;
  const notes = [];
  if (data.demo) notes.push(h('p', { class: 'neg' }, 'Attenzione: questo backup contiene dati DEMO.'));
  if (!info.includesPhotos && current.photos > 0) {
    notes.push(h('p', { class: 'neg' }, 'Questo backup non contiene foto: dopo il ripristino gli articoli non avranno foto. Quelle attuali restano nella copia di sicurezza.'));
  }
  if (info.migratedSales > 0) {
    notes.push(h('p', {}, `Backup di STOKLY 1.0.0: i costi di ${countLabel(info.migratedSales, 'vendita', 'vendite')} non erano salvati, quindi vengono ricostruiti e segnati come «ricostruiti» o «stimati». Non vengono inventati.`));
  }
  const result = await openDialog({
    title: 'Sostituire i dati?',
    body: [
      h('p', {}, `Backup del ${info.exportedAt ? `${dayOf(info.exportedAt)} alle ${hourOf(info.exportedAt)}` : 'giorno non indicato'}${info.appVersion ? `, creato con STOKLY ${info.appVersion}` : ''}, ${formatSize(info.bytes)}.`),
      comparison(current, info),
      ...notes,
      warnings.length ? h('ul', { class: 'tips' }, warnings.slice(0, 4).map((w) => h('li', {}, w))) : null,
      h('p', {}, 'I dati di adesso vengono sostituiti. Prima STOKLY ne salva una copia di sicurezza: se qualcosa va storto li rimette a posto da sola.'),
    ],
    actions: [
      { label: 'Annulla', value: false },
      { label: 'Sostituisci i dati', value: true, variant: 'danger' },
    ],
  });
  return result === true;
}

async function runRestore(app, file, inspected, { safetyCopy }) {
  const progress = progressDialog({ title: 'Ripristino in corso', text: safetyCopy ? 'Salvo prima una copia di sicurezza dei dati attuali…' : 'Ripristino i dati…' });
  try {
    const result = await applyBackup(app.db, file, inspected, { safetyCopy, onProgress: (p) => progress.update(...describeProgress(p)) });
    progress.close();
    await app.reload();
    app.refresh();
    toast(result.copy
      ? 'Backup ripristinato. I dati di prima sono nella copia di sicurezza (Impostazioni).'
      : 'Backup ripristinato.', { type: 'success', duration: 5000 });
  } catch (error) {
    progress.close();
    try { await app.reload(); } catch { /* i dati si rileggono al prossimo avvio */ }
    app.refresh();
    if (error?.code === 'no-safety-copy') {
      const go = await confirmDialog({
        title: 'Non riesco a salvare la copia di sicurezza',
        message: `${error.message} I tuoi dati non sono stati toccati. Se sostituisci i dati senza copia di sicurezza e qualcosa va storto, non si potranno recuperare.`,
        confirmLabel: 'Sostituisci lo stesso',
        danger: true,
        requireText: 'SOSTITUISCI',
      });
      if (go) await runRestore(app, file, inspected, { safetyCopy: false });
      return;
    }
    if (error?.userFacing !== true) console.error(error);
    await openDialog({ title: 'Ripristino non riuscito', body: [h('p', {}, userMessage(error))], actions: closeButton });
  }
}

export async function importBackup(app) {
  if (app.mode === 'demo') {
    toast('Esci dalla modalità demo per ripristinare un backup.');
    return;
  }
  const file = await pickFile('application/json,.json');
  if (!file) return;
  const progress = progressDialog({ title: 'Controllo il backup', text: 'Leggo il file senza toccare i tuoi dati…' });
  let inspected;
  let current;
  try {
    inspected = await inspectBackup(file, { onProgress: (p) => progress.update(...describeProgress(p)) });
    current = await app.db.countAll();
  } catch (error) {
    progress.close();
    showError(error);
    return;
  }
  progress.close();
  if (!inspected.ok) {
    await openDialog({
      title: 'Backup non importato',
      body: [h('p', {}, 'Nessun dato è stato modificato.'), ...bullets(inspected.errors)],
      actions: closeButton,
    });
    return;
  }
  if (!(await confirmRestore(current, inspected))) return;
  await runRestore(app, file, inspected, { safetyCopy: true });
}

/* ------------------------------------------------------------------ */
/* Copie di sicurezza interne                                          */
/* ------------------------------------------------------------------ */

export const describeSafetyCopy = (meta) => {
  const c = meta.counts;
  return `${dayOf(meta.createdAt)} alle ${hourOf(meta.createdAt)}: ${countLabel(c.products, 'articolo', 'articoli')}, ${countLabel(c.sales, 'vendita', 'vendite')}, ${countLabel(c.expenses, 'spesa', 'spese')}${meta.includesPhotos ? '' : ', senza foto'}`;
};

/** Rimette i dati com'erano in una copia di sicurezza (salvando prima i dati attuali in un'altra copia). */
export async function restoreFromSafetyCopy(app, meta) {
  const go = await confirmDialog({
    title: 'Ripristinare questa copia?',
    message: `I dati attuali vengono sostituiti con quelli di questa copia (${describeSafetyCopy(meta)}). Prima STOKLY salva una copia dei dati attuali, così puoi tornare indietro.`,
    confirmLabel: 'Ripristina la copia',
    danger: true,
  });
  if (!go) return false;
  const progress = progressDialog({ title: 'Ripristino della copia', text: 'Salvo prima i dati attuali…' });
  try {
    await createSafetyCopy(app.db, 'ripristino', { onProgress: (p) => progress.update(...describeProgress({ phase: 'copia', ...p })) });
    progress.update('Rimetto i dati della copia…');
    await restoreSafetyCopy(app.db, meta.id, { onProgress: (p) => progress.update(`Foto: ${p.copied} di ${p.total}`, p.total ? p.copied / p.total : null) });
    progress.close();
    toast('Copia ripristinata. Riapro STOKLY…', { type: 'success' });
    setTimeout(() => location.reload(), 600); // l'app si riapre e, se serve, aggiorna i dati alla versione attuale
    return true;
  } catch (error) {
    progress.close();
    showError(error);
    return false;
  }
}

export async function removeSafetyCopy(meta) {
  const go = await confirmDialog({
    title: 'Eliminare la copia di sicurezza?',
    message: `${describeSafetyCopy(meta)}. Non si può annullare.`,
    confirmLabel: 'Elimina la copia',
    danger: true,
  });
  if (!go) return false;
  try {
    await deleteSafetyCopy(meta.id);
    toast('Copia di sicurezza eliminata.', { type: 'success' });
    return true;
  } catch (error) {
    showError(error);
    return false;
  }
}

export { reasonLabel };

/* ------------------------------------------------------------------ */
/* Demo e cancellazione                                                */
/* ------------------------------------------------------------------ */

export async function enterDemo(app) {
  try {
    await app.switchMode('demo');
    await app.db.replaceAll(buildDemoData());
    await app.reload();
    app.go('/home');
    toast('Modalità DEMO attiva: i tuoi dati non vengono toccati.');
  } catch (error) {
    // Se la demo non si carica si torna ai dati veri: non si resta in una demo vuota.
    try { await app.switchMode('real'); app.refresh(); } catch { /* resta il messaggio di errore */ }
    showError(error);
  }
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

/** Cancella tutto: dati, foto e anche le copie di sicurezza interne (che contengono gli stessi dati). */
export async function deleteAllData(app) {
  const go = await confirmDialog({
    title: 'Eliminare tutti i dati?',
    message: 'Articoli, foto, vendite, spese e preferenze saranno cancellati da questo dispositivo, comprese le copie di sicurezza interne di STOKLY. Senza un backup su file non si possono recuperare.',
    confirmLabel: 'Elimina tutto',
    danger: true,
    requireText: 'ELIMINA',
  });
  if (!go) return;
  try {
    await app.db.clearAll();
    await deleteAllSafetyCopies();
    const keepTheme = local.get('theme', 'light');
    local.clearAll();
    local.set('theme', keepTheme);
    await app.reload();
    app.go('/home');
    toast('Tutti i dati sono stati eliminati.', { type: 'success' });
  } catch (error) { showError(error); }
}
