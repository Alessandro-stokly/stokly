// STOKLY — Crea annuncio, Calcolatore, Assistente prezzi e Assistente foto.

import {
  CATEGORIES, CONDITIONS, MARKETPLACES, centsToInput, discountedPrice, formatMoney, formatPercent, priceForProfit,
  profitBreakdown, commissionFor, recommendedPrice,
} from './core.js';
import { LISTING_STYLES, TITLE_LIMITS, generateListing } from './listing.js';
import {
  banner, breakdownRows, button, confirmDialog, copyWithFeedback, formRow, h, icon, linkButton, local, moneyField,
  pageHeader, percentField, receipt, section, segmented, selectField, showError, statGrid, switchField,
  textField, textareaField, toast, tone,
} from './ui.js';

const productOptions = (products, placeholder) => [
  { id: '', label: placeholder },
  ...[...products]
    .sort((a, b) => a.name.localeCompare(b.name, 'it'))
    .map((p) => ({ id: p.id, label: `${p.name}${p.brand ? `, ${p.brand}` : ''}` })),
];

/* ------------------------------------------------------------------ */
/* Crea annuncio                                                       */
/* ------------------------------------------------------------------ */

const LISTING_TEXT_KEYS = ['name', 'brand', 'category', 'condition', 'size', 'color', 'defects', 'features', 'keywords'];
/** Vero se nella bozza c'è qualcosa scritto a mano o già generato: solo allora serve una conferma prima di sostituirla. */
const hasListingContent = (state) => Boolean(state?.output)
  || LISTING_TEXT_KEYS.some((key) => String(state?.input?.[key] ?? '').trim() !== '');

export function listingView({ app, query }) {
  const { products, prefs } = app.data;
  const draftKey = `draft:listing:${app.mode}`;
  const previousKey = `${draftKey}:previous`; // bozza messa da parte quando si apre l'annuncio di un articolo

  const blank = () => ({
    productId: '', variant: 0, edited: false, output: null, source: '', usedMarketplace: '',
    input: {
      name: '', brand: '', category: '', condition: '', size: '', color: '', defects: '', features: '',
      keywords: '', marketplace: prefs.marketplace, style: 'professionale', shipping: false, pickup: false, negotiable: false,
    },
  });
  const fromProduct = (product) => {
    const next = blank();
    next.productId = product.id;
    Object.assign(next.input, {
      name: product.name, brand: product.brand, category: product.category, condition: product.condition,
      size: product.size, color: product.color, defects: product.defects,
      marketplace: product.marketplace || prefs.marketplace,
    });
    return next;
  };

  const saved = local.get(draftKey);
  let state = saved?.input ? { ...blank(), ...saved, input: { ...blank().input, ...saved.input } } : blank();
  const requested = products.find((p) => p.id === query.get('articolo'));
  if (requested && state.productId !== requested.id) {
    // Si arriva da un articolo: la bozza che c'era non va persa in silenzio, resta da parte e si può riprendere.
    if (hasListingContent(state)) local.set(previousKey, state);
    state = fromProduct(requested);
    local.set(draftKey, state);
  }
  if (state.productId && !products.some((p) => p.id === state.productId)) state.productId = '';

  const input = state.input;
  const fields = {
    name: textField({ label: 'Nome prodotto', name: 'name', value: input.name, required: true, placeholder: 'Es. Giacca di jeans', autocapitalize: 'sentences' }),
    brand: textField({ label: 'Marca', name: 'brand', value: input.brand, maxlength: 80 }),
    category: selectField({ label: 'Categoria', name: 'category', value: input.category, options: [{ id: '', label: 'Non specificata' }, ...CATEGORIES] }),
    condition: selectField({ label: 'Condizioni', name: 'condition', value: input.condition, options: [{ id: '', label: 'Non specificate' }, ...CONDITIONS] }),
    size: textField({ label: 'Taglia o dimensioni', name: 'size', value: input.size, maxlength: 60 }),
    color: textField({ label: 'Colore', name: 'color', value: input.color, maxlength: 60 }),
    defects: textareaField({ label: 'Difetti', name: 'defects', value: input.defects, rows: 2, maxlength: 1000, hint: 'Uno per riga. Se lasci vuoto, l’annuncio non ne parla.' }),
    features: textareaField({ label: 'Caratteristiche', name: 'features', value: input.features, rows: 3, maxlength: 1500, hint: 'Separale con una virgola o andando a capo.' }),
    keywords: textField({ label: 'Parole chiave', name: 'keywords', value: input.keywords, maxlength: 300, hint: 'Separate da virgole.' }),
    marketplace: selectField({
      label: 'Marketplace di destinazione', name: 'marketplace', value: input.marketplace,
      options: [{ id: '', label: 'Non specificato' }, ...MARKETPLACES.filter((m) => m !== 'Di persona').map((m) => ({ id: m, label: m }))],
    }),
  };
  const style = segmented({ label: 'Stile', name: 'style', options: LISTING_STYLES, value: input.style });
  const switches = {
    shipping: switchField({ label: 'Spedizione disponibile', name: 'shipping', checked: input.shipping }),
    pickup: switchField({ label: 'Ritiro a mano', name: 'pickup', checked: input.pickup }),
    negotiable: switchField({ label: 'Prezzo trattabile', name: 'negotiable', checked: input.negotiable }),
  };

  const brandLabel = fields.brand.el.querySelector('label');
  const updateBrandLabel = () => { brandLabel.textContent = fields.category.value === 'libri' ? 'Autore o editore' : 'Marca'; };

  const readInput = () => ({
    ...Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.value])),
    style: style.value,
    shipping: switches.shipping.value,
    pickup: switches.pickup.value,
    negotiable: switches.negotiable.value,
  });
  const persist = () => { state.input = readInput(); local.set(draftKey, state); };

  const stale = h('p', { class: 'live-note', hidden: true }, 'Hai cambiato i dati: tocca «Genera annuncio» per aggiornare il testo.');
  const updateStale = () => { stale.hidden = !state.output || JSON.stringify(readInput()) === state.source; };
  const results = h('div', { class: 'listing-results' });

  const grow = (area) => {
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + 2}px`;
  };

  function renderResults() {
    if (!state.output) {
      results.replaceChildren(h('div', { class: 'card placeholder-card' },
        icon('edit', 28),
        h('p', {}, 'Compila i dati e tocca «Genera annuncio». Il testo usa solo quello che scrivi e funziona senza internet.')));
      return;
    }
    const counter = h('p', { class: 'field-hint' });
    const updateCounter = () => {
      const length = state.output.title.length;
      const limit = TITLE_LIMITS[state.usedMarketplace];
      counter.textContent = limit ? `${length} caratteri su ${limit} (limite eBay)` : `${length} caratteri`;
      counter.classList.toggle('neg', Boolean(limit) && length > limit);
    };

    const output = (key, label, rows) => {
      const id = `output-${key}`;
      const control = rows
        ? h('textarea', { id, rows, value: state.output[key] })
        : h('input', { id, type: 'text', value: state.output[key], maxlength: 200 });
      control.addEventListener('input', () => {
        state.output[key] = control.value;
        state.edited = true;
        local.set(draftKey, state);
        if (rows) grow(control);
        else updateCounter();
      });
      if (rows) requestAnimationFrame(() => grow(control));
      return h('div', { class: 'output' },
        h('div', { class: 'output-head' },
          h('label', { for: id }, label),
          h('button', {
            type: 'button', class: 'icon-btn', 'aria-label': `Copia: ${label.toLowerCase()}`,
            onClick: () => copyWithFeedback(state.output[key], label.toLowerCase()),
          }, icon('copy', 18))),
        control,
        key === 'title' ? counter : null);
    };

    const everything = () => {
      const o = state.output;
      return [['Titolo', o.title], ['Descrizione', o.description], ['Descrizione breve', o.short],
        ['Parole chiave', o.keywords], ['Hashtag', o.hashtags]]
        .filter(([, text]) => text.trim())
        .map(([label, text]) => `${label}:\n${text}`)
        .join('\n\n');
    };

    const product = products.find((p) => p.id === state.productId);
    const saveToProduct = async () => {
      if (product.description && !(await confirmDialog({
        title: 'Sostituire la descrizione?',
        message: `«${product.name}» ha già una descrizione: verrà sostituita con quella dell’annuncio.`,
        confirmLabel: 'Sostituisci',
      }))) return;
      try {
        await app.db.saveProduct({ ...app.data.products.find((p) => p.id === product.id), description: state.output.description.slice(0, 5000) });
        await app.reload();
        toast('Descrizione salvata nell’articolo.', { type: 'success' });
      } catch (error) { showError(error); }
    };

    results.replaceChildren(h('section', { class: 'card' },
      h('h2', {}, 'Il tuo annuncio'),
      h('p', { class: 'muted' }, 'Puoi correggere ogni testo prima di copiarlo.'),
      output('title', 'Titolo'),
      output('description', 'Descrizione completa', 10),
      output('short', 'Descrizione breve', 3),
      output('keywords', 'Parole chiave', 2),
      output('hashtags', 'Hashtag', 2),
      h('div', { class: 'listing-actions' },
        button('Copia tutto', { variant: 'primary', iconName: 'copy', full: true, onClick: () => copyWithFeedback(everything(), 'annuncio completo') }),
        h('div', { class: 'action-grid' },
          button('Copia titolo', { onClick: () => copyWithFeedback(state.output.title, 'titolo') }),
          button('Copia descrizione', { onClick: () => copyWithFeedback(state.output.description, 'descrizione') }),
          button('Rigenera', { iconName: 'refresh', onClick: () => generate((state.variant + 1) % 9) }),
          product ? button('Salva nell’articolo', { iconName: 'box', onClick: saveToProduct }) : null))));
    updateCounter();
  }

  async function generate(variant) {
    const values = readInput();
    if (!values.name.trim()) {
      fields.name.setError('Scrivi almeno il nome del prodotto.');
      fields.name.input.focus();
      return;
    }
    if (state.output && state.edited && !(await confirmDialog({
      title: 'Sostituire il testo?',
      message: 'Le modifiche che hai fatto a mano andranno perse.',
      confirmLabel: 'Sostituisci',
    }))) return;
    Object.assign(state, {
      variant,
      output: generateListing(values, { style: values.style, variant }),
      input: values,
      source: JSON.stringify(values),
      usedMarketplace: values.marketplace,
      edited: false,
    });
    local.set(draftKey, state);
    updateStale();
    renderResults();
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const picker = selectField({
    label: 'Parti da un articolo', name: 'product', value: state.productId,
    options: productOptions(products, 'Nessuno, inserisco a mano'),
  });
  picker.input.addEventListener('change', async () => {
    const product = products.find((p) => p.id === picker.value);
    const current = { ...state, input: readInput() };
    // Partire da un altro articolo sostituisce quello che c'è nel modulo: prima si chiede.
    if (product && product.id !== state.productId && hasListingContent(current) && !(await confirmDialog({
      title: 'Cambiare articolo?',
      message: 'Quello che hai scritto e il testo già generato vengono sostituiti con i dati dell’articolo scelto.',
      confirmLabel: 'Cambia articolo',
    }))) {
      picker.value = state.productId;
      return;
    }
    local.set(draftKey, product ? fromProduct(product) : { ...current, productId: '' });
    app.go(product ? `/annuncio?articolo=${product.id}` : '/annuncio', { replace: true });
  });

  // Bozza messa da parte quando si è aperto l'annuncio di un articolo: la si può riprendere (le due si scambiano, nulla si perde).
  const previous = local.get(previousKey);
  const aside = previous?.input && hasListingContent(previous)
    ? banner({
      title: 'C’è un’altra bozza messa da parte',
      text: `${previous.input.name ? `«${previous.input.name}»: ` : ''}è una bozza di annuncio che avevi iniziato. Non è stata cancellata: puoi riprenderla.`,
      actions: [
        button('Riprendila', {
          small: true,
          onClick: () => {
            local.set(previousKey, { ...state, input: readInput() }); // quella di adesso passa da parte, al suo posto
            local.set(draftKey, previous);
            app.go('/annuncio', { replace: true });
          },
        }),
        button('Eliminala', {
          small: true,
          variant: 'danger-quiet',
          onClick: async () => {
            if (!(await confirmDialog({ title: 'Eliminare la bozza messa da parte?', message: 'Non si può annullare.', confirmLabel: 'Elimina', danger: true }))) return;
            local.remove(previousKey);
            app.refresh();
          },
        }),
      ],
    })
    : null;

  const form = h('form', {
    class: 'form', novalidate: true,
    onSubmit: (event) => { event.preventDefault(); generate(0); },
    onInput: (event) => { if (event.target === picker.input) return; persist(); updateStale(); },
    onChange: (event) => { if (event.target === picker.input) return; updateBrandLabel(); persist(); updateStale(); },
  },
  products.length ? h('div', { class: 'card' }, picker.el) : null,
  h('fieldset', { class: 'card' }, h('legend', {}, 'Prodotto'),
    fields.name.el, formRow(fields.brand, fields.category), fields.condition.el, formRow(fields.size, fields.color)),
  h('fieldset', { class: 'card' }, h('legend', {}, 'Dettagli'),
    fields.defects.el, fields.features.el, fields.keywords.el),
  h('fieldset', { class: 'card' }, h('legend', {}, 'Annuncio'),
    fields.marketplace.el, style.el, switches.shipping.el, switches.pickup.el, switches.negotiable.el),
  h('div', { class: 'form-actions' }, stale, button('Genera annuncio', { type: 'submit', variant: 'primary', full: true })));

  updateBrandLabel();
  updateStale();
  renderResults();

  return h('div', { class: 'view view-listing' },
    pageHeader({
      title: 'Crea annuncio',
      actions: [button('Svuota', {
        small: true,
        onClick: async () => {
          if (hasListingContent({ ...state, input: readInput() }) && !(await confirmDialog({
            title: 'Svuotare il modulo?',
            message: 'Quello che hai scritto e il testo generato vengono cancellati.',
            confirmLabel: 'Svuota',
            danger: true,
          }))) return;
          local.remove(draftKey);
          app.go('/annuncio', { replace: true });
        },
      })],
    }),
    aside,
    h('div', { class: 'columns' }, h('div', { class: 'column' }, form), h('div', { class: 'column' }, results)));
}

/* ------------------------------------------------------------------ */
/* Calcolatore                                                         */
/* ------------------------------------------------------------------ */

// Legge più campi insieme: restituisce null se almeno uno non è valido.
function readAll(fields) {
  const values = {};
  let valid = true;
  for (const [key, field] of Object.entries(fields)) {
    const result = field.read();
    if (!result.ok) valid = false;
    values[key] = result.cents !== undefined ? result.cents : result.value;
  }
  return valid ? values : null;
}

const priceText = (cents, currency) => (cents === null ? 'Impossibile' : formatMoney(cents, currency));

export function calculatorView({ app, query }) {
  const { products, prefs } = app.data;
  const currency = prefs.currency;
  const requested = products.find((p) => p.id === query.get('articolo'));

  const picker = selectField({
    label: 'Usa i dati di un articolo', name: 'product', value: requested?.id ?? '',
    options: productOptions(products, 'Nessuno, inserisco a mano'),
  });
  const fields = {
    purchase: moneyField({ label: 'Prezzo di acquisto', name: 'purchase', currency, cents: requested?.purchasePriceCents ?? null }),
    buyFees: moneyField({ label: 'Spese di acquisto', name: 'buyFees', currency, cents: requested?.purchaseFeesCents || null }),
    sale: moneyField({ label: 'Prezzo di vendita', name: 'sale', currency, cents: requested?.expectedPriceCents ?? null }),
    percent: percentField({ label: 'Commissioni in percentuale', name: 'percent', value: prefs.feePercent || null }),
    fixed: moneyField({ label: 'Commissioni fisse', name: 'fixed', currency, cents: prefs.feeFixedCents || null }),
    shipping: moneyField({ label: 'Spedizione a tuo carico', name: 'shipping', currency, cents: prefs.shippingCents || null }),
    other: moneyField({ label: 'Altre spese', name: 'other', currency }),
    target: moneyField({ label: 'Profitto che vuoi ottenere', name: 'target', currency, cents: prefs.targetProfitCents }),
  };
  const results = h('div', { class: 'stack', 'aria-live': 'polite' });

  function update() {
    const v = readAll(fields);
    if (!v) {
      results.replaceChildren(h('p', { class: 'card placeholder' }, 'Correggi i campi segnati in rosso.'));
      return;
    }
    const costs = {
      purchasePriceCents: v.purchase ?? 0, purchaseFeesCents: v.buyFees ?? 0,
      shippingCents: v.shipping ?? 0, otherCents: v.other ?? 0,
    };
    const options = {
      costCents: costs.purchasePriceCents + costs.purchaseFeesCents + costs.shippingCents + costs.otherCents,
      feePercent: v.percent ?? 0,
      feeFixedCents: v.fixed ?? 0,
    };
    const breakEven = priceForProfit({ ...options, targetCents: 0 });
    const targetPrice = v.target === null ? undefined : priceForProfit({ ...options, targetCents: v.target });

    let main;
    if (v.sale === null) {
      main = h('p', { class: 'card placeholder' }, 'Inserisci il prezzo di vendita per vedere profitto, margine e ROI.');
    } else {
      const result = profitBreakdown({
        ...costs, salePriceCents: v.sale, feesCents: commissionFor(v.sale, options.feePercent, options.feeFixedCents),
      });
      main = h('section', { class: 'card' },
        h('p', { class: 'big-label' }, 'Profitto netto'),
        h('p', { class: `big-value ${tone(result.netCents)}` }, formatMoney(result.netCents, currency, { sign: true })),
        statGrid([
          { label: 'Margine sul ricavo', value: formatPercent(result.margin), className: tone(result.netCents) },
          { label: 'ROI sul costo totale', value: formatPercent(result.roi), className: tone(result.netCents) },
        ]),
        receipt({ currency, expected: true, rows: breakdownRows(result), total: { label: 'Profitto netto', cents: result.netCents } }));
    }
    results.replaceChildren(main, statGrid([
      { label: 'Prezzo di pareggio', value: priceText(breakEven, currency), note: 'profitto zero' },
      {
        label: 'Prezzo obiettivo',
        value: targetPrice === undefined ? '—' : priceText(targetPrice, currency),
        note: v.target === null ? 'inserisci il profitto voluto' : `per guadagnare ${formatMoney(v.target, currency)}`,
      },
    ]));
  }

  picker.input.addEventListener('change', () => {
    const product = products.find((p) => p.id === picker.value);
    if (!product) return;
    fields.purchase.value = centsToInput(product.purchasePriceCents);
    fields.buyFees.value = centsToInput(product.purchaseFeesCents || null);
    fields.sale.value = centsToInput(product.expectedPriceCents);
    update();
  });

  const form = h('form', { class: 'form', novalidate: true, onSubmit: (e) => e.preventDefault(), onInput: update },
    products.length ? h('div', { class: 'card' }, picker.el) : null,
    h('fieldset', { class: 'card' }, h('legend', {}, 'Acquisto e vendita'),
      formRow(fields.purchase, fields.buyFees), fields.sale.el),
    h('fieldset', { class: 'card' }, h('legend', {}, 'Costi della vendita'),
      formRow(fields.percent, fields.fixed), formRow(fields.shipping, fields.other),
      h('p', { class: 'field-hint' }, 'Ogni marketplace ha commissioni diverse: inserisci quelle che paghi davvero.')),
    h('fieldset', { class: 'card' }, h('legend', {}, 'Obiettivo'), fields.target.el),
    h('details', { class: 'card explain' },
      h('summary', {}, 'Come si calcola'),
      h('p', {}, 'Profitto netto = vendita − acquisto − spese di acquisto − commissioni − spedizione − altre spese.'),
      h('p', {}, 'Margine = profitto netto ÷ prezzo di vendita. ROI = profitto netto ÷ costo totale sostenuto (tutte le voci sottratte).')));

  update();
  return h('div', { class: 'view' },
    pageHeader({
      title: 'Calcolatore',
      onBack: () => app.back('/altro'),
      actions: [button('Azzera', { small: true, onClick: () => app.go('/calcolatore', { replace: true }) })],
    }),
    h('div', { class: 'columns' }, h('div', { class: 'column' }, form), h('div', { class: 'column column-sticky' }, results)));
}

/* ------------------------------------------------------------------ */
/* Assistente prezzi                                                   */
/* ------------------------------------------------------------------ */

const table = (headers, rows) => h('div', { class: 'table-wrap' }, h('table', {},
  h('thead', {}, h('tr', {}, headers.map((t) => h('th', { scope: 'col' }, t)))),
  h('tbody', {}, rows)));

export function priceView({ app, query }) {
  const { products, prefs } = app.data;
  const currency = prefs.currency;
  const requested = products.find((p) => p.id === query.get('articolo'));

  const picker = selectField({
    label: 'Usa i dati di un articolo', name: 'product', value: requested?.id ?? '',
    options: productOptions(products, 'Nessuno, inserisco a mano'),
  });
  const fields = {
    purchase: moneyField({ label: 'Prezzo di acquisto', name: 'purchase', currency, cents: requested?.purchasePriceCents ?? null }),
    expenses: moneyField({ label: 'Spese', name: 'expenses', currency, cents: requested?.purchaseFeesCents || null, hint: 'Acquisto, spedizione e altro.' }),
    percent: percentField({ label: 'Commissioni in percentuale', name: 'percent', value: prefs.feePercent || null }),
    fixed: moneyField({ label: 'Commissioni fisse', name: 'fixed', currency, cents: prefs.feeFixedCents || null }),
    target: moneyField({ label: 'Profitto desiderato', name: 'target', currency, cents: prefs.targetProfitCents }),
    negotiation: percentField({ label: 'Margine di trattativa', name: 'negotiation', hint: 'Lo sconto che vuoi poter concedere.' }),
    list: moneyField({ label: 'Prezzo da simulare', name: 'list', currency, hint: 'Facoltativo. Se vuoto uso quello consigliato.' }),
  };
  const results = h('div', { class: 'stack', 'aria-live': 'polite' });

  function update() {
    const v = readAll(fields);
    const placeholder = (text) => results.replaceChildren(h('p', { class: 'card placeholder' }, text));
    if (!v) return placeholder('Correggi i campi segnati in rosso.');
    if (v.purchase === null) return placeholder('Inserisci il prezzo di acquisto per iniziare.');
    const options = { costCents: v.purchase + (v.expenses ?? 0), feePercent: v.percent ?? 0, feeFixedCents: v.fixed ?? 0 };
    if (options.feePercent >= 100) return placeholder('Con commissioni del 100% nessun prezzo permette di coprire i costi.');
    const negotiation = v.negotiation ?? 0;
    if (negotiation >= 100) return placeholder('Il margine di trattativa deve essere inferiore al 100%.');

    const profitAt = (price) => price - options.costCents - commissionFor(price, options.feePercent, options.feeFixedCents);
    const marginAt = (price) => (price > 0 ? profitAt(price) / price : null);

    const recommended = v.target === null ? null
      : recommendedPrice({ ...options, targetCents: v.target, negotiationPercent: negotiation });
    const recommendation = h('section', { class: 'card recommendation' },
      h('p', { class: 'big-label' }, 'Prezzo di vendita consigliato'),
      h('p', { class: 'big-value' }, recommended === null ? '—' : formatMoney(recommended, currency)),
      h('p', {}, recommended === null
        ? 'Inserisci il profitto desiderato.'
        : negotiation > 0
          ? `Anche con il ${formatPercent(negotiation / 100)} di sconto guadagni ${formatMoney(profitAt(discountedPrice(recommended, negotiation)), currency)} (obiettivo ${formatMoney(v.target, currency)}).`
          : `Guadagni ${formatMoney(profitAt(recommended), currency)} (obiettivo ${formatMoney(v.target, currency)}).`),
      h('p', { class: 'muted' }, 'Calcolato dai tuoi costi, arrotondato all’unità superiore. STOKLY non conosce i prezzi di mercato: confrontalo con annunci simili.'));

    const goals = [['Pareggio', 0], [`+${formatMoney(500, currency)}`, 500], [`+${formatMoney(1000, currency)}`, 1000], [`+${formatMoney(2000, currency)}`, 2000]];
    const goalTable = section('Prezzo minimo per ogni obiettivo', table(['Obiettivo', 'Prezzo', 'Margine'], goals.map(([label, target]) => {
      const price = priceForProfit({ ...options, targetCents: target });
      return h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, formatMoney(price, currency)), h('td', {}, formatPercent(marginAt(price))));
    })), { className: 'card' });

    const base = v.list ?? recommended;
    const discounts = section('Simulazione sconti', base === null
      ? h('p', { class: 'placeholder' }, 'Inserisci un prezzo da simulare o un profitto desiderato.')
      : [
        h('p', { class: 'muted' }, `Partendo da ${formatMoney(base, currency)}.`),
        table(['Sconto', 'Prezzo', 'Profitto', 'Margine'], [0, 5, 10, 15, 20].map((discount) => {
          const price = discountedPrice(base, discount);
          const profit = profitAt(price);
          return h('tr', {},
            h('th', { scope: 'row' }, discount ? `${discount}%` : 'Nessuno'),
            h('td', {}, formatMoney(price, currency)),
            h('td', { class: tone(profit) }, formatMoney(profit, currency, { sign: true })),
            h('td', {}, formatPercent(marginAt(price))));
        })),
      ], { className: 'card' });

    return results.replaceChildren(recommendation, goalTable, discounts);
  }

  picker.input.addEventListener('change', () => {
    const product = products.find((p) => p.id === picker.value);
    if (!product) return;
    fields.purchase.value = centsToInput(product.purchasePriceCents);
    fields.expenses.value = centsToInput(product.purchaseFeesCents || null);
    update();
  });

  const form = h('form', { class: 'form', novalidate: true, onSubmit: (e) => e.preventDefault(), onInput: update },
    products.length ? h('div', { class: 'card' }, picker.el) : null,
    h('fieldset', { class: 'card' }, h('legend', {}, 'Costi'),
      formRow(fields.purchase, fields.expenses), formRow(fields.percent, fields.fixed)),
    h('fieldset', { class: 'card' }, h('legend', {}, 'Obiettivi'),
      formRow(fields.target, fields.negotiation), fields.list.el));

  update();
  return h('div', { class: 'view' },
    pageHeader({ title: 'Assistente prezzi', onBack: () => app.back('/altro') }),
    h('div', { class: 'columns' }, h('div', { class: 'column' }, form), h('div', { class: 'column' }, results)));
}

/* ------------------------------------------------------------------ */
/* Assistente foto                                                     */
/* ------------------------------------------------------------------ */

const CHECKLIST = [
  'Articolo pulito, spazzolato o spolverato',
  'Obiettivo della fotocamera pulito',
  'Luce naturale, senza flash',
  'Sfondo semplice, senza oggetti estranei',
  'Foto frontale a figura intera',
  'Foto del retro',
  'Etichetta con marca, taglia o modello',
  'Particolari importanti da vicino',
  'Tutti i difetti fotografati',
  'Accessori inclusi, insieme in una foto',
];

const GUIDES = [
  ['Illuminazione', [
    'Scatta di giorno vicino a una finestra: la luce naturale rende i colori più fedeli.',
    'Evita il sole diretto, che crea ombre dure. Una tenda chiara lo ammorbidisce.',
    'Spegni le lampade: mescolare luci diverse altera i colori.',
    'Non usare il flash: appiattisce le superfici e crea riflessi.',
    'Se un lato resta in ombra, appoggia un foglio bianco di fronte alla finestra.',
  ]],
  ['Sfondo', [
    'Usa una parete liscia, un telo ben teso o un cartoncino bianco o grigio chiaro.',
    'Oggetti chiari risaltano su un fondo più scuro, oggetti scuri su un fondo chiaro.',
    'Togli ciò che non vendi, compresi documenti, volti e oggetti personali.',
    'Tieni lo stesso sfondo in tutti gli annunci: il profilo risulta ordinato.',
  ]],
  ['Fotografie dei dettagli', [
    'Etichette: marca, taglia, composizione, codice del modello.',
    'Materiali e trame da vicino.',
    'Chiusure, cuciture, bottoni, porte e connettori.',
    'Metti un metro o un righello nell’inquadratura quando le misure contano.',
    'Tocca lo schermo sul particolare per metterlo a fuoco.',
  ]],
  ['Fotografie dei difetti', [
    'Fotografa ogni difetto da vicino e a fuoco: macchie, graffi, strappi, parti mancanti.',
    'Aggiungi una foto più larga che mostri dove si trova.',
    'Una luce di lato rende visibili graffi e ammaccature.',
    'Non ritoccare e non coprire: foto oneste evitano resi e discussioni.',
    'Scrivi gli stessi difetti anche nell’annuncio.',
  ]],
];

const ANGLES = [
  'Fronte, centrato e intero: è la copertina.',
  'Retro.',
  'Lato sinistro e lato destro.',
  'Tre quarti, circa 45 gradi, per dare volume.',
  'Dall’alto, se aiuta a capire forma e profondità.',
];

const BY_CATEGORY = [
  { id: 'vestiti', label: 'Vestiti', tips: [
    'Stira o passa il vapore prima di scattare.',
    'Appendi su una gruccia semplice oppure stendi su una superficie piana.',
    'Fotografa davanti, dietro, etichetta di taglia e composizione, colletto, polsini e orlo.',
    'Una foto indossata fa capire la vestibilità, anche senza viso.',
    'Aggiungi le misure con il metro: spalle, petto, lunghezza.',
  ] },
  { id: 'scarpe', label: 'Scarpe', tips: [
    'Pulisci tomaia e suola, e riempile di carta per dare forma.',
    'Fotografa la coppia di lato, di fronte, dal tallone e dall’alto.',
    'Mostra la suola di entrambe e l’etichetta interna con la taglia.',
    'Rendi ben visibili usura della suola e pieghe.',
    'Includi scatola e lacci di ricambio, se li hai.',
  ] },
  { id: 'elettronica', label: 'Elettronica', tips: [
    'Pulisci schermo e superfici con un panno in microfibra.',
    'Mostra il dispositivo acceso, con lo schermo leggibile.',
    'Fotografa fronte, retro, lati, porte ed etichetta del modello.',
    'Nascondi numero di serie, IMEI, account e dati personali.',
    'Metti caricatore, cavi e scatola in un’unica foto.',
  ] },
  { id: 'accessori', label: 'Accessori', tips: [
    'Scegli un fondo neutro che faccia contrasto.',
    'Fotografa l’insieme, l’interno, le chiusure e il marchio.',
    'Per le borse mostra angoli e fondo, dove l’usura si vede prima.',
    'Per gioielli e orologi usa luce diffusa per evitare riflessi.',
    'Aggiungi un riferimento per far capire le dimensioni.',
  ] },
  { id: 'casa', label: 'Casa', tips: [
    'Fotografa l’oggetto da solo e poi, se vuoi, ambientato.',
    'Mostra le dimensioni con un metro.',
    'Se si può, fallo vedere in funzione, per esempio la lampada accesa.',
    'Per i servizi, tutti i pezzi in una foto e il numero scritto nell’annuncio.',
    'Cerca scheggiature e crepe con la luce di lato.',
  ] },
];

export function photoView({ app }) {
  // Le spunte si salvano con il testo della voce, non con la posizione: se l'elenco cambia in una versione futura
  // non finiscono sulla voce sbagliata. La 1.0.0 salvava la posizione (un numero): qui si converte.
  const done = new Set(local.get('photoChecklist', [])
    .map((saved) => (typeof saved === 'number' ? CHECKLIST[saved] : saved))
    .filter((saved) => CHECKLIST.includes(saved)));
  const progress = h('p', { class: 'muted', role: 'status' });
  const updateProgress = () => { progress.textContent = `${done.size} di ${CHECKLIST.length} fatti`; };
  const boxes = CHECKLIST.map((text) => h('input', {
    type: 'checkbox', checked: done.has(text),
    onChange: (event) => {
      if (event.target.checked) done.add(text);
      else done.delete(text);
      local.set('photoChecklist', [...done]);
      updateProgress();
    },
  }));
  updateProgress();

  let current = local.get('photoCategory', 'vestiti');
  const tips = h('ul', { class: 'tips' });
  const tabs = h('div', { class: 'chips', role: 'group', 'aria-label': 'Tipo di oggetto' });
  const renderTabs = () => {
    const group = BY_CATEGORY.find((c) => c.id === current) ?? BY_CATEGORY[0];
    tabs.replaceChildren(...BY_CATEGORY.map((c) => h('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(c.id === group.id),
      onClick: () => { current = c.id; local.set('photoCategory', c.id); renderTabs(); },
    }, c.label)));
    tips.replaceChildren(...group.tips.map((t) => h('li', {}, t)));
  };
  renderTabs();

  const guide = ([title, items]) => section(title, h('ul', { class: 'tips' }, items.map((t) => h('li', {}, t))), { className: 'card' });

  return h('div', { class: 'view' },
    pageHeader({ title: 'Assistente foto', subtitle: 'Consigli pratici. STOKLY non analizza le immagini.', onBack: () => app.back('/altro') }),
    h('div', { class: 'columns' },
      h('div', { class: 'column' },
        section('Checklist fotografica', [
          progress,
          h('ul', { class: 'checklist' }, CHECKLIST.map((text, i) => h('li', {}, h('label', {}, boxes[i], h('span', {}, text))))),
          button('Azzera checklist', {
            small: true,
            onClick: () => { done.clear(); local.set('photoChecklist', []); boxes.forEach((b) => { b.checked = false; }); updateProgress(); },
          }),
        ], { className: 'card' }),
        section('Consigli per tipo di oggetto', [tabs, tips], { className: 'card' }),
        linkButton('Aggiungi le foto a un articolo', '#/inventario', { variant: 'primary', iconName: 'camera', full: true })),
      h('div', { class: 'column' },
        guide(GUIDES[0]),
        guide(GUIDES[1]),
        section('Angolazioni, in quest’ordine', [
          h('ol', { class: 'tips' }, ANGLES.map((t) => h('li', {}, t))),
          h('p', { class: 'muted' }, 'Tieni il telefono dritto. Se hai lo zoom 2×, allontanati e usalo: riduce le distorsioni.'),
        ], { className: 'card' }),
        guide(GUIDES[2]),
        guide(GUIDES[3]))));
}
