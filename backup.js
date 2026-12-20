// STOKLY — creare, controllare e ripristinare i backup.
// Tutto avviene a blocchi: né l'esportazione né l'importazione caricano mai l'intero file in memoria.
//
// Esportare:    createBackup() → controlla il file appena creato rileggendolo (stesso controllo dell'importazione).
// Importare:    inspectBackup() legge e controlla il file senza toccare i dati;
//               applyBackup() salva una copia di sicurezza, sostituisce i dati e, se qualcosa va storto,
//               rimette quelli di prima.

import { APP_VERSION, DATA_SCHEMA_VERSION, todayISO } from './core.js';
import { StorageError, now } from './database.js';
import { BACKUP_FORMAT, BackupValidator, validPhotoItems } from './backup-validate.js';
import { blobChunks, scanJson } from './jsonstream.js';
import { createSafetyCopy, restoreSafetyCopy } from './safety.js';

export { BACKUP_FORMAT };

const ARRAYS = ['products', 'sales', 'expenses', 'photos'];

/* ------------------------------------------------------------------ */
/* Lettura e controllo (nessuna modifica ai dati)                      */
/* ------------------------------------------------------------------ */

export async function inspectBackup(blob, { onProgress } = {}) {
  const validator = new BackupValidator();
  const reject = (message) => ({ ok: false, errors: [message], warnings: validator.warnings, data: null });
  let items = 0;
  try {
    for await (const event of scanJson(blobChunks(blob))) {
      if (event.type === 'array-start') validator.seen.add(event.key);
      else if (event.type === 'value') {
        const problem = validator.setHeader(event.key, JSON.parse(event.text));
        if (problem) return reject(problem);
      } else if (event.type === 'item' && ARRAYS.includes(event.key)) {
        const value = JSON.parse(event.text);
        if (event.key === 'products') validator.addProduct(value);
        else if (event.key === 'sales') validator.addSale(value);
        else if (event.key === 'expenses') validator.addExpense(value);
        else validator.addPhoto(value);
        items += 1;
        if (items % 25 === 0) onProgress?.({ phase: 'lettura', done: items });
      }
    }
  } catch (error) {
    if (error instanceof RangeError || /memory/i.test(error?.message ?? '')) {
      return reject('Il file è troppo grande per essere letto da questo dispositivo. Prova con un backup senza foto.');
    }
    return reject(error?.message?.includes('JSON') ? 'Il file non è un backup di STOKLY valido (è incompleto o danneggiato).' : 'Non riesco a leggere questo file.');
  }
  const result = validator.finish();
  if (result.ok) {
    result.info.includesPhotos = typeof validator.header.includesPhotos === 'boolean' ? validator.header.includesPhotos : result.info.photoCount > 0;
    result.info.bytes = blob.size;
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Creazione                                                           */
/* ------------------------------------------------------------------ */

// Mette insieme il file a pezzi: ogni ~4 MB di testo diventa un Blob (il browser può tenerlo fuori dalla memoria della pagina).
class FileBuilder {
  constructor() { this.blobs = []; this.pending = []; this.size = 0; }

  add(text) {
    this.pending.push(text);
    this.size += text.length;
    if (this.size > 4_000_000) this.flush();
  }

  flush() {
    if (!this.pending.length) return;
    this.blobs.push(new Blob(this.pending));
    this.pending = [];
    this.size = 0;
  }

  build() {
    this.flush();
    return new Blob(this.blobs, { type: 'application/json' });
  }
}

async function writeArray(db, builder, key, { map, batch, onProgress, total }) {
  builder.add(`,\n"${key}": [`);
  let after = null;
  let count = 0;
  for (;;) {
    const result = await db.readBatch(key, after, batch);
    if (result.items.length) {
      builder.add(`${count ? ',' : ''}\n${result.items.map((item) => JSON.stringify(map ? map(item) : item)).join(',\n')}`);
      count += result.items.length;
      onProgress?.({ phase: key, done: count, total });
    }
    if (result.done) break;
    after = result.lastKey;
  }
  builder.add('\n]');
  return count;
}

export const backupFileName = (includePhotos, today = todayISO()) => `stokly-backup-${today}${includePhotos ? '' : '-senza-foto'}.json`;

/**
 * Crea il backup. includePhotos = false produce un file «leggero» (articoli, vendite, spese e prezzi, senza immagini).
 * Prima di consegnarlo lo rilegge e controlla che contenga tutto: un backup che non si può ripristinare non viene dato.
 */
export async function createBackup(db, { includePhotos = true, onProgress } = {}) {
  const totals = await db.countAll();
  const prefs = (await db.getSetting('preferences'))?.value ?? {};
  const head = {
    app: 'STOKLY', formatVersion: BACKUP_FORMAT, appVersion: APP_VERSION, schemaVersion: DATA_SCHEMA_VERSION,
    exportedAt: now(), includesPhotos: includePhotos, preferences: prefs,
  };
  const builder = new FileBuilder();
  builder.add(JSON.stringify(head).slice(0, -1));
  const stripPhotos = (product) => ({ ...product, thumb: '', photoCount: 0 });
  const written = {
    products: await writeArray(db, builder, 'products', { map: includePhotos ? null : stripPhotos, batch: 100, onProgress, total: totals.products }),
    sales: await writeArray(db, builder, 'sales', { batch: 200, onProgress, total: totals.sales }),
    expenses: await writeArray(db, builder, 'expenses', { batch: 200, onProgress, total: totals.expenses }),
    photos: 0,
  };
  if (includePhotos) written.photos = await writeArray(db, builder, 'photos', { batch: 4, onProgress, total: totals.photos });
  builder.add('\n}\n');
  const blob = builder.build();

  onProgress?.({ phase: 'verifica' });
  const check = await inspectBackup(blob);
  const same = check.ok
    && check.info.counts.products === written.products && check.info.counts.sales === written.sales
    && check.info.counts.expenses === written.expenses && check.info.counts.photos === written.photos;
  if (!same) {
    throw new StorageError('Il backup creato non supera il controllo e non è stato salvato. Riprova, oppure usa il backup senza foto.');
  }
  return { blob, filename: backupFileName(includePhotos), counts: written, bytes: blob.size, includesPhotos: includePhotos };
}

/** Registra che il backup è stato consegnato (azzera il promemoria). */
export const markBackupDone = (db, includesPhotos) => db.savePrefs({
  lastBackupAt: now(), changesSinceBackup: 0, lastBackupIncludedPhotos: includesPhotos,
});

/** Dimensione approssimativa dei due tipi di backup, da mostrare prima di scegliere. */
export async function estimateBackupSize(db) {
  let light = 600;
  let thumbs = 0;
  let photoBytes = 0;
  let photoCount = 0;
  const walk = async (store, each) => {
    let after = null;
    for (;;) {
      const batch = await db.readBatch(store, after, store === 'photos' ? 4 : 200);
      batch.items.forEach(each);
      if (batch.done) break;
      after = batch.lastKey;
    }
  };
  await walk('products', (p) => { light += JSON.stringify({ ...p, thumb: '' }).length + 2; thumbs += (p.thumb?.length ?? 0); });
  await walk('sales', (s) => { light += JSON.stringify(s).length + 2; });
  await walk('expenses', (e) => { light += JSON.stringify(e).length + 2; });
  await walk('photos', (record) => {
    for (const item of record.items ?? []) { photoBytes += item.length + 4; photoCount += 1; }
    photoBytes += 60;
  });
  return { lightBytes: light, fullBytes: light + thumbs + photoBytes, photoCount };
}

/* ------------------------------------------------------------------ */
/* Ripristino                                                          */
/* ------------------------------------------------------------------ */

async function writePhotos(db, blob, photoCounts, onProgress) {
  const written = new Set();
  let batch = [];
  let weight = 0;
  let done = 0;
  const flush = async () => {
    if (!batch.length) return;
    await db.writeBatch('photos', batch);
    done += batch.length;
    batch = [];
    weight = 0;
    onProgress?.({ phase: 'foto', done, total: photoCounts.size });
  };
  for await (const event of scanJson(blobChunks(blob))) {
    if (event.type !== 'item' || event.key !== 'photos') continue;
    const record = JSON.parse(event.text);
    if (!record || !photoCounts.has(record.productId) || written.has(record.productId)) continue;
    const items = validPhotoItems(record);
    if (!items.length) continue;
    written.add(record.productId);
    batch.push({ productId: record.productId, items });
    weight += event.text.length;
    if (batch.length >= 8 || weight > 6_000_000) await flush();
  }
  await flush();
  return written.size;
}

/**
 * Sostituisce i dati con quelli del backup già controllato da inspectBackup().
 * 1. copia di sicurezza dei dati attuali (salvo safetyCopy = false, scelta esplicita dell'utente);
 * 2. sostituzione: prima i dati senza foto (in un'unica transazione), poi le foto a blocchi;
 * 3. controllo dei conteggi; se qualcosa non torna o si interrompe, si rimettono i dati di prima.
 */
export async function applyBackup(db, blob, inspected, { safetyCopy = true, onProgress } = {}) {
  const { data, info } = inspected;
  let copy = null;
  if (safetyCopy) {
    try {
      copy = await createSafetyCopy(db, 'ripristino', { onProgress: (p) => onProgress?.({ phase: 'copia', ...p }) });
    } catch (error) {
      // I dati non sono stati toccati: chi chiama può chiedere all'utente se continuare senza copia.
      const failure = new StorageError(error?.userFacing === true ? error.message : 'Non sono riuscito a salvare la copia di sicurezza dei dati attuali.', error);
      failure.code = 'no-safety-copy';
      throw failure;
    }
  }
  try {
    await db.replaceSmall(data, { marker: { status: 'in-corso', snapshotId: copy?.id ?? null, startedAt: now() } });
    const photos = await writePhotos(db, blob, info.photoCounts, onProgress);
    const counts = await db.countAll();
    const expected = info.counts;
    if (counts.products !== expected.products || counts.sales !== expected.sales
      || counts.expenses !== expected.expenses || counts.photos !== photos || photos !== expected.photos) {
      throw new StorageError('Dopo il ripristino i conteggi non coincidono con il backup.');
    }
    await db.removeSetting('restore');
    return { copy, counts };
  } catch (error) {
    if (!copy) throw error;
    try {
      await restoreSafetyCopy(db, copy.id);
    } catch {
      throw new StorageError('Il ripristino non è riuscito e non sono riuscito a rimettere subito i dati di prima. La copia di sicurezza è ancora salvata: aprila da Impostazioni → Copie di sicurezza.', error);
    }
    const reason = error?.userFacing === true && error.code !== 'generico' ? ` Motivo: ${error.message}` : '';
    throw new StorageError(`Il ripristino non è riuscito. Ho rimesso i tuoi dati com'erano prima.${reason}`, error);
  }
}

/** All'avvio: se un ripristino si era interrotto a metà, rimette i dati di prima. */
export async function recoverInterruptedRestore(db) {
  const marker = await db.getSetting('restore');
  if (!marker) return null;
  if (!marker.snapshotId) {
    await db.removeSetting('restore');
    return { recovered: false, reason: 'senza-copia' };
  }
  try {
    await restoreSafetyCopy(db, marker.snapshotId);
    return { recovered: true };
  } catch (error) {
    return { recovered: false, reason: 'copia-non-disponibile', error };
  }
}
