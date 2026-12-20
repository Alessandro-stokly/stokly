// STOKLY — Vendite: elenco e modulo di registrazione.

import {
  COST_SOURCES, PERIODS, STATUSES, centsToInput, commissionFor, costOf, formatDate, formatMoney, formatNumber, formatPercent,
  inRange, isValidISODate, isVerifiedCost, joinSales, labelOf, parseMoney, percentToInput, periodRange, profitBreakdown,
  saleCostBasis, summarize, todayISO,
} from './core.js';
import {
  newId,
} from './database.js';
import {
  breakdownRows, button, chips, confirmDialog, emptyState, formRow, h, linkButton, local, moneyField, pageHeader,
  percentField, receipt, section, selectField, showError, singleFlight, statGrid, switchField, textField, textareaField, toast,
  tone,
} from './ui.js';
import { salesHave } from './economics-ui.js';
import {
  MARKET_OPTIONS, notFound, saleRow,
} from './views-shared.js';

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
      { label: 'Profitto delle vendite', value: formatMoney(stats.profitCents, currency), className: tone(stats.profitCents) },
    ]),
    stats.unverifiedCount
      ? h('p', { class: 'muted' }, `${salesHave(stats.unverifiedCount)} costi ricostruiti o stimati (vendite fatte con STOKLY 1.0.0): il profitto è indicativo. Il profitto delle vendite non include le spese generali.`)
      : h('p', { class: 'muted' }, 'Profitto di ogni vendita dopo costo dell’articolo, commissioni e spedizione. Le spese generali sono nella Dashboard.'),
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
      ? centsToInput(commissionFor(parsed.cents, prefs.feePercent, prefs.feeFixedCents))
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
        fields.fees.value = centsToInput(commissionFor(salePrice.cents, percent.value ?? 0, fixed.cents ?? 0));
        feesTouched = true;
        update();
      },
    }));

  const expectedHint = h('div', { class: 'live-note' });
  const preview = h('div', { 'aria-live': 'polite' });
  const costNote = h('div', { class: 'cost-note' });
  // Con vendita già salvata i costi sono quelli fissati allora, anche se l'articolo è stato modificato dopo.
  // Solo se lo scegli tu («Usa i costi attuali») si rifissano sui valori di oggi.
  const refresh = switchField({ label: 'Usa i costi attuali dell’articolo e segnali come verificati', name: 'refreshCosts', checked: false });
  const costsFor = (product) => {
    if (editing && !refresh.value && product.id === editing.productId) return saleCostBasis(editing, product);
    return { purchasePriceCents: product.purchasePriceCents, purchaseFeesCents: product.purchaseFeesCents, source: 'registrato', known: true };
  };
  const cents = (field) => { const p = parseMoney(field.value); return p.ok ? p.cents ?? 0 : null; };
  function update() {
    const product = productById(fields.product.value);
    expectedHint.replaceChildren();
    if (product && product.expectedPriceCents !== null && product.expectedPriceCents !== undefined && !editing) {
      expectedHint.append(
        `Prezzo previsto: ${formatMoney(product.expectedPriceCents, currency)} `,
        h('button', {
          type: 'button', class: 'text-button',
          onClick: () => { fields.price.value = centsToInput(product.expectedPriceCents); autoFees(); update(); },
        }, 'Usa'));
    }
    const values = [cents(fields.price), cents(fields.fees), cents(fields.shipping), cents(fields.other)];
    if (!product || parseMoney(fields.price.value).cents === null || values.includes(null)) {
      preview.replaceChildren(h('p', { class: 'placeholder' }, 'Scegli l’articolo e il prezzo per vedere il profitto.'));
      return;
    }
    const basis = costsFor(product);
    showCosts(product, basis);
    const result = profitBreakdown({
      salePriceCents: values[0], feesCents: values[1], shippingCents: values[2], otherCents: values[3],
      purchasePriceCents: basis.purchasePriceCents, purchaseFeesCents: basis.purchaseFeesCents,
    });
    preview.replaceChildren(
      receipt({ currency, rows: breakdownRows(result), total: { label: 'Profitto netto', cents: result.netCents } }),
      h('p', { class: 'ratios' }, `Margine ${formatPercent(result.margin)}, ROI ${formatPercent(result.roi)}`));
  }

  // Da dove vengono i costi usati per il profitto: registrati, ricostruiti, stimati o non disponibili.
  function showCosts(product, basis) {
    const verified = isVerifiedCost(basis.source);
    const label = labelOf(COST_SOURCES, basis.source);
    const changed = editing && product.id === editing.productId
      && (product.purchasePriceCents !== basis.purchasePriceCents || product.purchaseFeesCents !== basis.purchaseFeesCents);
    const explain = {
      registrato: 'Fissati nel momento della vendita: non cambiano se modifichi l’articolo.',
      ricostruito: 'Questa vendita è di STOKLY 1.0.0, che non salvava i costi. Sono stati ricostruiti dall’articolo, che non risulta modificato dopo la vendita.',
      stimato: 'Questa vendita è di STOKLY 1.0.0, che non salvava i costi, e l’articolo è stato modificato dopo la vendita: i costi sono quelli di oggi e potrebbero non essere quelli di allora.',
      'non-disponibile': 'Non si conoscono i costi di questa vendita (l’articolo non è più presente). Il profitto mostrato non li include.',
    }[basis.source];
    costNote.replaceChildren(
      h('p', {}, h('strong', {}, 'Costi dell’articolo: '),
        basis.known ? `${formatMoney(basis.purchasePriceCents, currency)} + spese ${formatMoney(basis.purchaseFeesCents, currency)}. ` : 'non disponibili. ',
        h('span', { class: `badge ${verified ? 'badge-ok' : 'badge-warn'}` }, label)),
      h('p', { class: 'muted' }, explain),
      changed && verified ? h('p', { class: 'muted' }, `Oggi l’articolo costa ${formatMoney(costOf(product), currency)}: la vendita resta calcolata con i costi di allora.`) : null);
  }

  const submit = button(editing ? 'Salva modifiche' : 'Registra vendita', { type: 'submit', variant: 'primary', full: true });
  const saver = singleFlight(submit);

  const onSubmit = async (event) => {
    event.preventDefault();
    if (saver.busy) return;
    const product = productById(fields.product.value);
    if (!product) fields.product.setError('Scegli l’articolo venduto.');
    const salePrice = fields.price.read();
    const fees = fields.fees.read();
    const shipping = fields.shipping.read();
    const other = fields.other.read();
    const date = fields.date.value;
    const dateError = !isValidISODate(date) ? 'Scegli la data della vendita.' : date > todayISO() ? 'La data non può essere nel futuro.' : '';
    fields.date.setError(dateError);
    if (!product || !salePrice.ok || salePrice.cents === null || !fees.ok || !shipping.ok || !other.ok || dateError) {
      form.querySelector('.field.invalid input, .field.invalid select')?.focus();
      toast('Controlla i campi segnati in rosso.', { type: 'error' });
      return;
    }
    await saver.run(async () => {
      if (product.purchaseDate && date < product.purchaseDate && !(await confirmDialog({
        title: 'Controlla la data',
        message: `La vendita (${formatDate(date)}) risulta precedente all’acquisto (${formatDate(product.purchaseDate)}). Salvare comunque?`,
        confirmLabel: 'Salva comunque',
      }))) return;
      if (salePrice.cents === 0 && !(await confirmDialog({
        title: 'Vendita a 0 €',
        message: 'L’articolo risulta venduto senza incasso (per esempio un regalo o un articolo smaltito). Costo dell’articolo e spese restano come perdita. Salvare?',
        confirmLabel: 'Salva a 0 €',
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
      }, { refreshCosts: refresh.value });
      await app.reload();
      app.protectStorage();
      app.back('/vendite');
      toast(editing ? 'Vendita aggiornata.' : `Vendita registrata: «${product.name}» è ora Venduto.`, { type: 'success' });
    });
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
  section('Quanto ti resta', [costNote, editing ? refresh.el : null, preview], { className: 'card' }),
  h('div', { class: 'form-actions' }, submit,
    editing ? button('Elimina vendita', { variant: 'danger-quiet', iconName: 'trash', full: true, onClick: remove }) : null));

  refresh.input.addEventListener('change', update);
  fields.product.input.addEventListener('change', () => {
    const product = productById(fields.product.value);
    if (product?.marketplace) fields.marketplace.value = product.marketplace;
    update();
  });
  autoFees();
  update();
  return h('div', { class: 'view view-form' }, header, form);
}
