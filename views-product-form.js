// STOKLY — modulo per aggiungere o modificare un articolo (foto, prezzi, bozza automatica).

import {
  CATEGORIES, CONDITIONS, STATUSES, UserError, findDuplicate, formatMoney, isValidISODate, parseMoney, todayISO,
} from './core.js';
import {
  MAX_PHOTOS, newId,
} from './database.js';
import {
  banner, button, confirmDialog, formRow, h, icon, local, moneyField, pageHeader, selectField, showError, singleFlight, textField,
  textareaField, toast,
} from './ui.js';
import {
  MARKET_OPTIONS, notFound,
} from './views-shared.js';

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
    throw new UserError('Non riesco a leggere questa immagine. Prova con una foto JPEG o PNG.');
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
  const fileInput = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'sr-only', id: 'photo-input', tabindex: '-1', 'aria-hidden': 'true' });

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
      actions: [button('Svuota il modulo', {
        small: true,
        onClick: async () => {
          if (!(await confirmDialog({
            title: 'Svuotare il modulo?',
            message: 'Quello che hai scritto viene cancellato.',
            confirmLabel: 'Svuota',
            danger: true,
          }))) return;
          local.remove(draftKey);
          app.refresh();
        },
      })],
    });
  }

  const submit = button(editing ? 'Salva modifiche' : 'Salva articolo', { type: 'submit', variant: 'primary', full: true });
  const saver = singleFlight(submit);

  const onSubmit = async (event) => {
    event.preventDefault();
    if (saver.busy) return;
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
    await saver.run(async () => {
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
    });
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
