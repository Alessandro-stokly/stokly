// STOKLY — dati dimostrativi.
// Vengono caricati solo se l'utente lo chiede, in un archivio separato
// (stokly-db-demo) che non si mescola mai con i dati veri.

import { DEFAULT_PREFS, addDays, fromISODate, todayISO } from './core.js';

export function buildDemoData(today = todayISO()) {
  const ago = (days) => addDays(today, -days);
  const stamp = (days) => fromISODate(ago(days)).toISOString();

  // Storico prezzi dimostrativo: prezzo iniziale + qualche ribasso (priceMoves: [giorniFa, nuovoPrezzo, origine]).
  const priceHistory = (boughtAgo, cost, fees, expected, { startExpected = expected, priceMoves = [] } = {}) => {
    const entry = (daysAgo, type, from, to, origin) => ({ at: stamp(daysAgo), type, from, to, origin });
    const list = [];
    if (startExpected !== null) list.push(entry(boughtAgo, 'previsto', null, startExpected, 'creazione'));
    list.push(entry(boughtAgo, 'acquisto', null, cost, 'creazione'));
    if (fees > 0) list.push(entry(boughtAgo, 'spese', null, fees, 'creazione'));
    let last = startExpected;
    for (const [daysAgo, to, origin = 'modifica'] of priceMoves) {
      list.push(entry(daysAgo, 'previsto', last, to, origin));
      last = to;
    }
    if (last !== expected) throw new Error('Demo: lo storico prezzi non porta al prezzo attuale.');
    return list;
  };

  const product = (id, boughtAgo, name, brand, category, cost, fees, expected, status, extra = {}) => {
    const { history, ...details } = extra;
    return {
      id: `demo-p${id}`,
      name,
      brand,
      category,
      description: '',
      purchasePriceCents: cost,
      purchaseFeesCents: fees,
      expectedPriceCents: expected,
      purchaseDate: ago(boughtAgo),
      marketplace: '',
      size: '',
      color: '',
      condition: 'buono',
      defects: '',
      status,
      thumb: '',
      photoCount: 0,
      createdAt: stamp(boughtAgo),
      updatedAt: stamp(boughtAgo),
      ...details,
      priceHistory: priceHistory(boughtAgo, cost, fees, expected, history),
    };
  };

  const products = [
    product(1, 160, 'Giacca di jeans', 'Levi’s', 'abbigliamento', 800, 0, 3200, 'venduto', { size: 'M', color: 'blu', condition: 'ottimo', marketplace: 'Vinted' }),
    product(2, 110, 'Sneakers Air Max', 'Nike', 'sneakers', 3500, 500, 7500, 'venduto', { size: '42', color: 'bianco', defects: 'Leggera usura della suola', marketplace: 'eBay' }),
    product(3, 70, 'Console Switch Lite', 'Nintendo', 'videogiochi', 9000, 0, 14000, 'venduto', { color: 'turchese', defects: 'Graffi leggeri sul retro', marketplace: 'Subito', history: { startExpected: 15000, priceMoves: [[55, 14000]] } }),
    product(4, 48, 'Borsa in pelle', '', 'accessori', 1200, 0, 3000, 'venduto', { color: 'marrone', condition: 'ottimo', marketplace: 'Vinted' }),
    product(5, 25, 'Lampada da tavolo', '', 'casa', 500, 0, 2000, 'venduto', { size: 'altezza 40 cm', color: 'nero', marketplace: 'Facebook Marketplace' }),
    product(6, 30, 'Felpa con cappuccio', 'Carhartt', 'abbigliamento', 1500, 0, 3800, 'pubblicato', { size: 'L', color: 'grigio', condition: 'ottimo', marketplace: 'Vinted', history: { startExpected: 4500, priceMoves: [[14, 4000], [5, 3800]] } }),
    product(7, 20, 'Cuffie wireless', 'Sony', 'elettronica', 4000, 600, 8500, 'pubblicato', { color: 'nero', condition: 'ottimo', marketplace: 'eBay', history: { startExpected: 9500, priceMoves: [[8, 8500]] } }),
    product(8, 12, 'Romanzo illustrato', '', 'libri', 300, 0, 900, 'pubblicato', { marketplace: 'Vinted' }),
    product(9, 6, 'Racchetta da tennis', 'Wilson', 'sport', 1800, 0, 4500, 'da-pubblicare', { color: 'rosso', condition: 'discreto', defects: 'Corde da sostituire' }),
    product(10, 2, 'Orologio vintage', '', 'accessori', 2500, 300, null, 'da-pubblicare', { condition: '' }),
  ];

  const sale = (id, productId, soldAgo, price, fees, shipping, other, marketplace) => ({
    id: `demo-s${id}`,
    productId: `demo-p${productId}`,
    // Costi dell'articolo fissati al momento della vendita (come fa STOKLY 2.0 per ogni vendita nuova).
    purchasePriceCents: products.find((p) => p.id === `demo-p${productId}`).purchasePriceCents,
    purchaseFeesCents: products.find((p) => p.id === `demo-p${productId}`).purchaseFeesCents,
    costSource: 'registrato',
    costCapturedAt: stamp(soldAgo),
    date: ago(soldAgo),
    salePriceCents: price,
    feesCents: fees,
    shippingCents: shipping,
    otherCents: other,
    marketplace,
    notes: '',
    previousStatus: 'pubblicato',
    createdAt: stamp(soldAgo),
    updatedAt: stamp(soldAgo),
  });

  const sales = [
    sale(1, 1, 130, 3000, 0, 0, 100, 'Vinted'),
    sale(2, 2, 75, 7200, 650, 0, 100, 'eBay'),
    sale(3, 3, 40, 13500, 0, 900, 150, 'Subito'),
    sale(4, 4, 18, 2800, 0, 0, 80, 'Vinted'),
    sale(5, 5, 0, 1800, 0, 0, 0, 'Facebook Marketplace'),
  ];

  const expense = (id, days, category, description, amountCents) => ({
    id: `demo-e${id}`, date: ago(days), category, description, amountCents, createdAt: stamp(days), updatedAt: stamp(days),
  });

  return {
    products,
    sales,
    expenses: [
      expense(1, 90, 'imballaggio', 'Scatole per spedizioni', 1250),
      expense(2, 20, 'imballaggio', 'Buste e nastro adesivo', 790),
      expense(3, 3, 'promozione', 'Annuncio in evidenza', 199),
    ],
    photos: [],
    preferences: { ...DEFAULT_PREFS },
  };
}
