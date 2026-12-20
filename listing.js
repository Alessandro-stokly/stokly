// STOKLY — generatore di annunci.
// Nessuna intelligenza artificiale e nessuna connessione: solo modelli di frase
// combinati con i dati scritti dall'utente. Stessi dati e stessa variante
// producono sempre lo stesso testo. Se un dato manca, la frase non compare.

import { CATEGORIES, UserError, labelOf } from './core.js';

export const LISTING_STYLES = [
  { id: 'professionale', label: 'Professionale' },
  { id: 'semplice', label: 'Semplice' },
  { id: 'commerciale', label: 'Commerciale' },
];

export const TITLE_LIMITS = { eBay: 80 };

const CONDITION_TEXT = {
  'nuovo-etichetta': { sentence: 'Articolo nuovo, con etichetta.', title: 'nuovo con etichetta', detail: 'nuovo con etichetta' },
  nuovo: { sentence: 'Articolo nuovo, senza etichetta.', title: 'nuovo', detail: 'nuovo senza etichetta' },
  ottimo: { sentence: 'In ottime condizioni.', title: 'ottime condizioni', detail: 'ottime' },
  buono: { sentence: 'In buone condizioni.', title: 'buone condizioni', detail: 'buone' },
  discreto: { sentence: 'In condizioni discrete.', title: '', detail: 'discrete' },
  ricambi: { sentence: 'Da riparare o per ricambi.', title: 'da riparare o per ricambi', detail: 'da riparare o per ricambi' },
};

const STOPWORDS = new Set(['con', 'per', 'del', 'della', 'dello', 'dei', 'degli', 'delle', 'nel', 'nella', 'una', 'uno',
  'gli', 'dal', 'dalla', 'sul', 'sulla', 'tra', 'fra', 'senza', 'the', 'and', 'alla', 'allo']);

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const capitalize = (value) => (value ? value.charAt(0).toUpperCase() + value.slice(1) : value);
// "Blu" diventa "blu"; sigle come "XL" restano invariate.
const softLower = (value) => (/^\p{Lu}\p{Ll}/u.test(value) ? value.charAt(0).toLowerCase() + value.slice(1) : value);
const words = (value) => clean(value).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const unique = (list) => [...new Set(list)];

function containsPhrase(haystack, needle) {
  const target = words(needle).join(' ');
  return target !== '' && ` ${words(haystack).join(' ')} `.includes(` ${target} `);
}

// "nero" è già presente anche se il nome dice "borsa nera".
function mentionsColor(name, color) {
  if (containsPhrase(name, color)) return true;
  const lower = color.toLowerCase();
  if (lower.length < 4 || !/[aoei]$/.test(lower)) return false;
  return words(name).some((w) => w.length === lower.length && w.startsWith(lower.slice(0, -1)) && /[aoei]$/.test(w));
}

const splitBy = (text, pattern) => String(text ?? '')
  .split(pattern)
  .map((part) => clean(part.replace(/\u0001/g, ',')).replace(/^[-•*]\s*/, '').replace(/[.\s]+$/, ''))
  .filter(Boolean);

// Elenchi separati da virgole (i decimali come "6,1" restano uniti).
export const splitList = (text) => splitBy(String(text ?? '').replace(/(\d),(?=\d)/g, '$1\u0001'), /[\n;,]+/);
// I difetti sono frasi: si separano solo andando a capo o con il punto e virgola.
export const splitLines = (text) => splitBy(text, /[\n;]+/);

function sizeInfo(category, raw) {
  const value = clean(raw).replace(/^(taglia|tg\.?|misura|numero|num\.|n\.|dimensioni)\s*:?\s+/i, '');
  if (!value) return null;
  const named = /^(altezza|larghezza|lunghezza|profondità|diametro)\b/i.test(value);
  const dimension = named || /\d\s*(cm|mm|m|pollici)(?![\p{L}])|\d\s*[x×]\s*\d|\d\s*(″|")/iu.test(value);
  const wearable = ['abbigliamento', 'sneakers', 'accessori', 'sport', ''].includes(category);
  const label = dimension ? 'Dimensioni' : wearable ? 'Taglia' : 'Misura';
  return { value, label, phrase: named ? softLower(value) : `${label.toLowerCase()} ${value}` };
}

function prepare(input) {
  const category = input.category ?? '';
  return {
    name: capitalize(clean(input.name)),
    brand: clean(input.brand),
    category,
    categoryLabel: category && category !== 'altro' ? labelOf(CATEGORIES, category) : '',
    conditionId: input.condition ?? '',
    condition: CONDITION_TEXT[input.condition] ?? null,
    size: sizeInfo(category, input.size),
    color: clean(input.color),
    defects: splitLines(input.defects),
    features: splitList(input.features),
    keywords: splitList(String(input.keywords ?? '').replace(/#/g, ',')),
    marketplace: input.marketplace ?? '',
    shipping: Boolean(input.shipping),
    pickup: Boolean(input.pickup),
    negotiable: Boolean(input.negotiable),
  };
}

const brandLabel = (d) => (d.category === 'libri' ? 'Autore o editore' : 'Marca');
const itemName = (d) => (d.brand && !containsPhrase(d.name, d.brand) ? `${d.name} di ${d.brand}` : d.name);

function buildTitle(d, variant, limit) {
  const brand = d.brand && !containsPhrase(d.name, d.brand) ? d.brand : '';
  const color = d.color && !mentionsColor(d.name, d.color) ? softLower(d.color) : '';
  const sizeRepeated = d.size && containsPhrase(d.name, d.size.value.length > 1 ? d.size.value : d.size.phrase);
  const size = d.size && !sizeRepeated ? d.size.phrase : '';
  const condition = d.condition?.title ?? '';
  const mustSay = d.conditionId === 'nuovo-etichetta' || d.conditionId === 'ricambi' ? condition : '';

  const layouts = [
    { main: [brand, d.name], extras: [color, size, mustSay], lead: ' ', joiner: ' ' },
    { main: [d.name, brand], extras: [size, color, mustSay], lead: ' - ', joiner: ', ' },
    { main: [brand, d.name], extras: [size, condition || color], lead: ' - ', joiner: ', ' },
  ];
  const layout = layouts[variant % layouts.length];
  const main = layout.main.filter(Boolean).join(' ');
  const extras = layout.extras.filter(Boolean);
  const assemble = () => (extras.length ? `${main}${layout.lead}${extras.join(layout.joiner)}` : main);
  while (assemble().length > limit && extras.length) extras.pop();
  let title = assemble();
  if (title.length > limit) {
    const cut = title.slice(0, limit + 1);
    title = cut.slice(0, cut.lastIndexOf(' ') > limit / 2 ? cut.lastIndexOf(' ') : limit).trim();
  }
  return capitalize(title);
}

function details(d) {
  return [
    d.brand ? `${brandLabel(d)}: ${d.brand}` : '',
    d.categoryLabel ? `Categoria: ${d.categoryLabel}` : '',
    d.size ? `${d.size.label}: ${d.size.value}` : '',
    d.color ? `Colore: ${softLower(d.color)}` : '',
    d.condition ? `Condizioni: ${d.condition.detail}` : '',
  ].filter(Boolean);
}

const delivery = (d) => [
  d.shipping ? 'Spedizione disponibile.' : '',
  d.pickup ? 'Possibile il ritiro a mano.' : '',
  d.negotiable ? 'Prezzo trattabile.' : '',
].filter(Boolean).join(' ');

const bullets = (list) => list.map((item) => `• ${capitalize(item)}`).join('\n');
const block = (heading, list) => (list.length ? `${heading}\n${bullets(list)}` : '');
const pick = (list, index) => list[index % list.length];

const BUILDERS = {
  professionale(d, v, w) {
    return [
      `${pick(['In vendita', 'Proposta di vendita', 'Annuncio di vendita'], v)}: ${itemName(d)}.`,
      block(pick(['Dettagli', 'Informazioni principali', 'Scheda'], v), details(d)),
      block('Caratteristiche', d.features),
      block('Difetti da segnalare', d.defects),
      delivery(d),
      pick(['Per ulteriori informazioni, inviami un messaggio.', 'Resto a disposizione per qualsiasi domanda.',
        'Per qualsiasi chiarimento, scrivimi.'], w),
    ].filter(Boolean).join('\n\n');
  },

  semplice(d, v, w) {
    const line = [d.size?.phrase, d.color ? `colore ${softLower(d.color)}` : ''].filter(Boolean).join(', ');
    return [
      `${pick(['Vendo', 'In vendita', 'Ciao! Vendo'], v)}: ${itemName(d)}.`,
      [line ? `${capitalize(line)}.` : '', d.condition?.sentence ?? ''].filter(Boolean).join(' '),
      d.features.length ? `Caratteristiche: ${d.features.join(', ')}.` : '',
      d.defects.length ? `Difetti: ${d.defects.join('; ')}.` : '',
      delivery(d),
      pick(['Se ti interessa, scrivimi.', 'Per domande scrivimi pure.', 'Scrivimi per informazioni.'], w),
    ].filter(Boolean).join('\n');
  },

  commerciale(d, v, w) {
    const emoji = d.marketplace !== 'eBay';
    const icon = (symbol, text) => (emoji ? `${symbol} ${text}` : text);
    const openings = emoji
      ? [`✨ ${itemName(d)} ✨`, `👀 Dai un’occhiata: ${itemName(d)}!`, `📣 Ora in vendita: ${itemName(d)}!`]
      : [`${itemName(d)} in vendita!`, `Dai un’occhiata: ${itemName(d)}!`, `Ora in vendita: ${itemName(d)}!`];
    const extra = delivery(d);
    return [
      pick(openings, v),
      block(icon('📌', pick(['In breve', 'Cosa trovi', 'I dettagli'], v)), details(d)),
      block(icon('⭐', 'Caratteristiche'), d.features),
      block(icon('⚠️', 'Da segnalare'), d.defects),
      extra ? icon('📦', extra) : '',
      icon('💬', pick(['Ti interessa? Scrivimi!', 'Scrivimi ora per saperne di più!', 'Contattami: ti rispondo in chat!'], w)),
    ].filter(Boolean).join('\n\n');
  },
};

function buildShort(d, style) {
  const head = [itemName(d), d.size?.phrase, d.color ? `colore ${softLower(d.color)}` : ''].filter(Boolean).join(', ');
  const prefix = style === 'semplice' ? 'Vendo: ' : '';
  const suffix = style === 'commerciale' ? ' Scrivimi!' : '';
  const base = `${prefix}${head}.${d.condition ? ` ${d.condition.sentence}` : ''}`;
  if (!d.defects.length) return `${base}${suffix}`;
  const withDefects = `${base} Difetti: ${d.defects.join('; ')}.${suffix}`;
  return withDefects.length <= 300 ? withDefects : `${base} Presenta difetti, indicati nella descrizione completa.${suffix}`;
}

function buildKeywords(d) {
  return unique([
    ...d.keywords,
    d.brand,
    d.name,
    d.brand && !containsPhrase(d.name, d.brand) ? `${d.name} ${d.brand}` : '',
    ...words(d.name).filter((w) => w.length > 2 && !STOPWORDS.has(w)),
    d.categoryLabel,
    d.color,
    d.size?.label === 'Taglia' ? `taglia ${d.size.value}` : '',
    ...d.features.filter((f) => f.split(' ').length <= 3),
  ].map((k) => clean(k).toLowerCase()).filter(Boolean)).slice(0, 20);
}

function toHashtag(value) {
  const tag = clean(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  return tag.length > 1 && tag.length <= 40 ? `#${tag}` : '';
}

function buildHashtags(d) {
  const isNew = d.conditionId === 'nuovo' || d.conditionId === 'nuovo-etichetta';
  const isUsed = ['ottimo', 'buono', 'discreto'].includes(d.conditionId);
  // Prima ciò che l'utente ha scelto (marca e parole chiave), poi il resto.
  return unique([
    d.brand,
    ...d.keywords,
    d.name,
    d.categoryLabel,
    d.color,
    d.size?.label === 'Taglia' ? `taglia${d.size.value}` : '',
    isNew ? 'nuovo' : '',
    isUsed ? 'secondamano' : '',
    ...words(d.name).filter((w) => w.length > 3 && !STOPWORDS.has(w)),
  ].map(toHashtag).filter(Boolean)).slice(0, 12);
}

export function generateListing(input, { style = 'professionale', variant = 0 } = {}) {
  const d = prepare(input);
  if (!d.name) throw new UserError('Inserisci il nome del prodotto.');
  const step = Math.abs(Math.trunc(variant)) % 9;
  const opening = step % 3;
  const closing = (step + Math.floor(step / 3)) % 3;
  const titleLimit = TITLE_LIMITS[d.marketplace] ?? 100;
  const build = BUILDERS[style] ?? BUILDERS.professionale;
  return {
    title: buildTitle(d, opening, titleLimit),
    description: build(d, opening, closing),
    short: buildShort(d, style),
    keywords: buildKeywords(d).join(', '),
    hashtags: buildHashtags(d).join(' '),
  };
}
