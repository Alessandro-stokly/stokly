// STOKLY — componenti d'interfaccia riutilizzabili.
// Regola di sicurezza: i testi dell'utente passano solo da textContent e
// createTextNode. In tutta l'app non si usa mai innerHTML.

import {
  STATUSES, centsToInput, currencySymbol, formatMoney, formatNumber, labelOf, parseMoney, parsePercent, percentToInput,
  userMessage,
} from './core.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const BOOLEAN_PROPS = new Set(['checked', 'disabled', 'hidden', 'selected', 'multiple', 'readOnly', 'open']);

export function add(parent, ...children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false || child === '') continue;
    parent.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return parent;
}

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  let value;
  for (const [key, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (key === 'class') el.className = v;
    else if (key === 'text') el.textContent = v;
    else if (key === 'value') value = v;
    else if (key === 'style') Object.assign(el.style, v);
    else if (key === 'dataset') Object.assign(el.dataset, v);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), v);
    else if (BOOLEAN_PROPS.has(key)) el[key] = Boolean(v);
    else el.setAttribute(key, v === true ? '' : String(v));
  }
  add(el, children);
  if (value !== undefined) el.value = value;
  return el;
}

export function s(tag, attributes = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== null) el.setAttribute(key, value);
  }
  el.append(...children);
  return el;
}

/* ------------------------------------------------------------------ */
/* Icone e logo                                                        */
/* ------------------------------------------------------------------ */

const ICONS = {
  home: 'M3 11 12 4l9 7M5.5 9.5V20h4.5v-6h4v6h4.5V9.5',
  box: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  plus: 'M12 5v14M5 12h14',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  calculator: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01',
  tag: 'M4 4h8.5l7.5 7.5-8.5 8.5L4 12.5zM8.5 8.5h.01',
  camera: 'M3 8h4l2-3h6l2 3h4v12H3zM15.5 13.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z',
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  dashboard: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  chart: 'M5 20v-8M12 20V5M19 20v-5M3 20.5h18',
  sliders: 'M4 7h9M17 7h3M13 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0zM4 17h3M11 17h9M7 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0z',
  wallet: 'M4 6h13v3M4 6v13h16V9H4.5A2 2 0 0 1 4 6zM16 14h.01',
  search: 'M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15.5 15.5 20 20',
  back: 'M15 5l-7 7 7 7',
  chevron: 'M9 5l7 7-7 7',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  refresh: 'M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5l2-2.5M20 20v-5h-5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6 6 18',
  download: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 9.5l5-5 5 5M5 20h14',
  share: 'M12 15V3M8 7l4-4 4 4M8 11H5v10h14V11h-3',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5M12 8h.01',
  alert: 'M12 3.5 2.5 20h19zM12 10v4M12 17h.01',
  image: 'M4 5h16v14H4zM9 10h.01M20 15l-5-5-9 9',
  sell: 'M12 3a9 9 0 1 0 9 9M12 3v9h9M12 3a9 9 0 0 1 9 9',
  offline: 'M3 3l18 18M8.5 15.5a5 5 0 0 1 7 0M5 12a10 10 0 0 1 4.5-2.5M19 12a10 10 0 0 0-4-2.4M2 8.5a15 15 0 0 1 4-2.4M22 8.5a15 15 0 0 0-11-3.4M12 19h.01',
};

export function icon(name, size = 22) {
  return s('svg', {
    viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    'stroke-width': name === 'more' ? 3 : 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    'aria-hidden': 'true', focusable: 'false', class: 'icon',
  }, s('path', { d: ICONS[name] ?? ICONS.box }));
}

export function logoMark(size = 28) {
  return s('svg', { viewBox: '0 0 512 512', width: size, height: size, class: 'logo-mark', 'aria-hidden': 'true' },
    s('rect', { width: 512, height: 512, rx: 112, class: 'logo-bg' }),
    s('path', { class: 'logo-fg', d: 'M198 112h180a14 14 0 0 1 14 14v52a14 14 0 0 1-14 14H198a40 40 0 0 1 0-80z' }),
    s('rect', { class: 'logo-fg', x: 136, y: 216, width: 240, height: 80, rx: 40 }),
    s('path', { class: 'logo-fg', d: 'M134 320h180a40 40 0 0 1 0 80H134a14 14 0 0 1-14-14v-52a14 14 0 0 1 14-14z' }));
}

/* ------------------------------------------------------------------ */
/* Preferenze semplici e informazioni sul dispositivo                  */
/* ------------------------------------------------------------------ */

export const local = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(`stokly:${key}`);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem(`stokly:${key}`, JSON.stringify(value)); } catch { /* non essenziale */ }
  },
  remove(key) {
    try { localStorage.removeItem(`stokly:${key}`); } catch { /* non essenziale */ }
  },
  clearAll() {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith('stokly:')).forEach((k) => localStorage.removeItem(k));
    } catch { /* non essenziale */ }
  },
};

export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/* ------------------------------------------------------------------ */
/* Elementi di pagina                                                  */
/* ------------------------------------------------------------------ */

const buttonClass = ({ variant = 'secondary', full, small }) =>
  `btn btn-${variant}${full ? ' btn-full' : ''}${small ? ' btn-small' : ''}`;

export function button(label, options = {}) {
  const { iconName, onClick, type = 'button', ariaLabel, disabled } = options;
  return h('button', { type, class: buttonClass(options), onClick, 'aria-label': ariaLabel, disabled },
    iconName ? icon(iconName, 18) : null, label ? h('span', {}, label) : null);
}

export function linkButton(label, href, options = {}) {
  return h('a', { class: buttonClass(options), href, 'aria-label': options.ariaLabel },
    options.iconName ? icon(options.iconName, 18) : null, label ? h('span', {}, label) : null);
}

export function pageHeader({ title, subtitle, onBack, actions = [] }) {
  return h('header', { class: 'page-header' },
    onBack ? h('button', { type: 'button', class: 'icon-btn back-btn', 'aria-label': 'Indietro', onClick: onBack }, icon('back')) : null,
    h('div', { class: 'page-title' }, h('h1', {}, title), subtitle ? h('p', {}, subtitle) : null),
    actions.length ? h('div', { class: 'page-actions' }, actions) : null);
}

export function section(title, content, { action, className = '' } = {}) {
  return h('section', { class: `section ${className}` },
    title || action ? h('div', { class: 'section-head' }, h('h2', {}, title), action ?? null) : null,
    content);
}

export function emptyState({ iconName = 'box', title, text, actions }) {
  return h('div', { class: 'empty' },
    h('span', { class: 'empty-icon' }, icon(iconName, 28)),
    h('h2', {}, title),
    text ? h('p', {}, text) : null,
    actions ? h('div', { class: 'empty-actions' }, actions) : null);
}

export function banner({ iconName = 'info', tone = 'info', title, text, actions = [] }) {
  return h('div', { class: `banner banner-${tone}` },
    icon(iconName, 20),
    h('div', { class: 'banner-body' },
      title ? h('strong', {}, title) : null,
      text ? h('p', {}, text) : null,
      actions.length ? h('div', { class: 'banner-actions' }, actions) : null));
}

export const statusBadge = (status) => h('span', { class: `badge badge-${status}` }, labelOf(STATUSES, status));

export function thumb(product) {
  if (product.thumb) return h('img', { class: 'thumb', src: product.thumb, alt: '', loading: 'lazy', decoding: 'async' });
  return h('span', { class: 'thumb thumb-empty', 'aria-hidden': 'true' }, (product.name || '?').trim().charAt(0).toUpperCase());
}

export function listRow({ href, leading, title, subtitle, badge, value, valueNote, valueClass = '' }) {
  return h('li', {}, h('a', { class: 'row', href },
    leading ?? null,
    h('span', { class: 'row-main' },
      h('span', { class: 'row-title' }, title),
      subtitle ? h('span', { class: 'row-sub' }, subtitle) : null,
      badge ?? null),
    value !== undefined ? h('span', { class: 'row-value' },
      h('span', { class: valueClass }, value),
      valueNote ? h('span', { class: 'row-sub' }, valueNote) : null) : null));
}

export const tone = (cents) => (cents > 0 ? 'pos' : cents < 0 ? 'neg' : '');

export function chips({ options, value, onChange, label }) {
  const row = h('div', { class: 'chips', role: 'group', 'aria-label': label },
    options.map((option) => h('button', {
      type: 'button',
      class: 'chip',
      'aria-pressed': String(option.id === value),
      dataset: { id: option.id },
      onClick: () => onChange(option.id),
    }, option.label)));
  requestAnimationFrame(() => {
    const active = row.querySelector('[aria-pressed="true"]');
    if (active) row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  });
  return row;
}

export function statGrid(items) {
  return h('div', { class: 'stats' }, items.map((item) => h(item.href ? 'a' : 'div', { class: 'stat', href: item.href },
    h('span', { class: 'stat-label' }, item.label),
    h('span', { class: `stat-value ${item.className ?? ''}` }, item.value),
    item.note ? h('span', { class: 'stat-note' }, item.note) : null)));
}

// Il profitto mostrato come uno scontrino: si vede da dove viene ogni cifra.
export function receipt({ rows, total, currency, expected = false }) {
  return h('dl', { class: `receipt${expected ? ' receipt-expected' : ''}` },
    rows.map((row) => h('div', { class: `receipt-row${row.cents ? '' : ' zero'}` },
      h('dt', {}, row.label),
      h('dd', {}, row.subtract && row.cents ? `−${formatMoney(row.cents, currency)}` : formatMoney(row.cents, currency)))),
    total ? h('div', { class: 'receipt-row receipt-total' },
      h('dt', {}, total.label),
      h('dd', { class: tone(total.cents) }, formatMoney(total.cents, currency, { sign: true }))) : null);
}

export const breakdownRows = (result) => [
  { label: 'Prezzo di vendita', cents: result.salePriceCents },
  { label: 'Prezzo di acquisto', cents: result.purchasePriceCents, subtract: true },
  { label: 'Spese di acquisto', cents: result.purchaseFeesCents, subtract: true },
  { label: 'Commissioni', cents: result.feesCents, subtract: true },
  { label: 'Spedizione a tuo carico', cents: result.shippingCents, subtract: true },
  { label: 'Altre spese', cents: result.otherCents, subtract: true },
];

/* ------------------------------------------------------------------ */
/* Campi dei moduli                                                    */
/* ------------------------------------------------------------------ */

let fieldCounter = 0;
const nextId = (name) => `f${(fieldCounter += 1)}-${name}`;

function wrapField({ id, label, hint, required, control, input }) {
  const error = h('p', { class: 'field-error', id: `${id}-error`, 'aria-live': 'polite' });
  const el = h('div', { class: 'field' },
    h('label', { for: id }, label, required ? h('span', { class: 'required', 'aria-hidden': 'true' }, ' *') : null),
    control,
    hint ? h('p', { class: 'field-hint' }, hint) : null,
    error);
  const setError = (message) => {
    error.textContent = message ?? '';
    el.classList.toggle('invalid', Boolean(message));
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  };
  input.setAttribute('aria-describedby', `${id}-error`);
  input.addEventListener('input', () => setError(''));
  input.addEventListener('change', () => setError(''));
  return {
    el,
    input,
    setError,
    get value() { return input.value; },
    set value(v) { input.value = v ?? ''; setError(''); },
  };
}

export function textField({ label, name, value = '', type = 'text', placeholder, hint, required, inputmode, maxlength = 120, suffix, max, autocapitalize }) {
  const id = nextId(name);
  const input = h('input', {
    id, name, type, value, placeholder, inputmode, max, autocapitalize,
    maxlength: type === 'date' ? undefined : maxlength,
    autocomplete: 'off',
    'aria-required': required ? 'true' : undefined,
  });
  const control = suffix ? h('div', { class: 'affix' }, input, h('span', { 'aria-hidden': 'true' }, suffix)) : input;
  return wrapField({ id, label, hint, required, control, input });
}

export function textareaField({ label, name, value = '', rows = 3, placeholder, hint, maxlength = 2000 }) {
  const id = nextId(name);
  const input = h('textarea', { id, name, rows, placeholder, maxlength, value });
  return wrapField({ id, label, hint, control: input, input });
}

export function selectField({ label, name, options, value = '', hint, required }) {
  const id = nextId(name);
  const input = h('select', { id, name }, options.map((o) => h('option', { value: o.id }, o.label)));
  input.value = value;
  if (input.selectedIndex < 0) input.selectedIndex = 0;
  return wrapField({ id, label, hint, required, control: input, input });
}

export function moneyField({ cents = null, currency, required, ...options }) {
  const f = textField({
    inputmode: 'decimal', maxlength: 16, placeholder: '0,00', ...options,
    required, suffix: currencySymbol(currency), value: centsToInput(cents),
  });
  // Legge e controlla il valore. Restituisce { ok, cents }.
  f.read = () => {
    const parsed = parseMoney(f.input.value);
    const error = !parsed.ok ? parsed.error : required && parsed.cents === null ? 'Campo obbligatorio.' : '';
    f.setError(error);
    return error ? { ok: false, cents: null } : { ok: true, cents: parsed.cents };
  };
  f.input.addEventListener('blur', () => { if (f.input.value.trim()) f.read(); });
  return f;
}

export function percentField({ value = null, ...options }) {
  const f = textField({ inputmode: 'decimal', maxlength: 6, placeholder: '0', ...options, suffix: '%', value: percentToInput(value) });
  f.read = () => {
    const parsed = parsePercent(f.input.value);
    f.setError(parsed.ok ? '' : parsed.error);
    return parsed;
  };
  f.input.addEventListener('blur', () => { if (f.input.value.trim()) f.read(); });
  return f;
}

export function switchField({ label, name, checked = false }) {
  const input = h('input', { type: 'checkbox', name, checked, role: 'switch' });
  return {
    el: h('label', { class: 'switch' }, h('span', {}, label), input),
    input,
    get value() { return input.checked; },
    set value(v) { input.checked = Boolean(v); },
  };
}

export function segmented({ label, name, options, value, onChange }) {
  const inputs = options.map((o) => h('input', {
    type: 'radio', name, value: o.id, checked: o.id === value, onChange: () => onChange?.(o.id),
  }));
  const el = h('fieldset', { class: 'segmented' },
    h('legend', {}, label),
    h('div', { class: 'segmented-row' }, options.map((o, i) => h('label', {}, inputs[i], h('span', {}, o.label)))));
  return {
    el,
    get value() { return inputs.find((i) => i.checked)?.value ?? value; },
    set value(v) { inputs.forEach((i) => { i.checked = i.value === v; }); },
  };
}

export const formRow = (...fields) => h('div', { class: 'form-row' }, fields.map((f) => f.el ?? f));

/* ------------------------------------------------------------------ */
/* Finestre di dialogo e avvisi                                        */
/* ------------------------------------------------------------------ */

let dialogCounter = 0;

// Apre la finestra: con showModal() il resto della pagina resta bloccato e la tastiera non esce dalla finestra.
// Dove <dialog> non esiste (Safari prima della 15.4) la finestra si apre comunque, senza sfondo bloccato.
function showDialog(dialog) {
  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.classList.add('dialog-fallback');
    dialog.setAttribute('open', '');
  }
}

function closeDialog(dialog) {
  try {
    if (typeof dialog.close === 'function') dialog.close();
  } catch { /* già chiusa */ }
  dialog.remove();
}

export function openDialog({ title, body, actions, onOpen }) {
  return new Promise((resolve) => {
    let settled = false;
    let dialog = null;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogCounter += 1;
    const titleId = `dialog-title-${dialogCounter}`;
    const bodyId = `dialog-body-${dialogCounter}`;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      closeDialog(dialog);
      if (opener?.isConnected) opener.focus({ preventScroll: true }); // la tastiera riprende da dove era
      resolve(value);
    };
    dialog = h('dialog', { class: 'dialog', 'aria-labelledby': titleId, 'aria-describedby': bodyId },
      h('div', { class: 'dialog-panel' },
        h('h2', { id: titleId }, title),
        h('div', { class: 'dialog-body', id: bodyId }, body),
        h('div', { class: 'dialog-actions' }, actions.map((action) => h('button', {
          type: 'button',
          class: `btn btn-${action.variant ?? 'secondary'}`,
          disabled: action.disabled,
          dataset: { value: String(action.value) },
          // run() viene eseguito dentro il tocco: serve per la condivisione su iPhone.
          onClick: () => { action.run?.(); finish(action.value); },
        }, action.label)))));
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); finish(null); });
    dialog.addEventListener('click', (event) => { if (event.target === dialog) finish(null); });
    document.body.append(dialog);
    showDialog(dialog);
    onOpen?.(dialog);
  });
}

/**
 * Finestra di avanzamento per operazioni lunghe (backup, ripristino): non si chiude con «Esc» né toccando fuori.
 * update(testo, frazione) cambia il messaggio (frazione 0–1; senza frazione la barra è «indeterminata»).
 */
export function progressDialog({ title, text = '' }) {
  dialogCounter += 1;
  const titleId = `dialog-title-${dialogCounter}`;
  const status = h('p', { class: 'progress-text', role: 'status', 'aria-live': 'polite' }, text);
  const bar = h('progress', { class: 'progress-bar', max: 100, 'aria-label': title });
  const dialog = h('dialog', { class: 'dialog', 'aria-labelledby': titleId },
    h('div', { class: 'dialog-panel' },
      h('h2', { id: titleId }, title),
      h('div', { class: 'dialog-body' }, status, bar,
        h('p', { class: 'muted' }, 'Non chiudere STOKLY e non cambiare app finché non finisce.'))));
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  document.body.append(dialog);
  showDialog(dialog);
  return {
    update(message, fraction = null) {
      if (message) status.textContent = message;
      if (fraction === null) bar.removeAttribute('value');
      else bar.value = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
    },
    close() {
      closeDialog(dialog);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    },
  };
}

export async function confirmDialog({ title, message, confirmLabel = 'Conferma', cancelLabel = 'Annulla', danger = false, requireText }) {
  const input = requireText
    ? h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' })
    : null;
  const result = await openDialog({
    title,
    body: [
      h('p', {}, message),
      input ? h('label', { class: 'confirm-text' }, `Scrivi ${requireText} per confermare`, input) : null,
    ],
    actions: [
      { label: cancelLabel, value: false },
      { label: confirmLabel, value: true, variant: danger ? 'danger' : 'primary', disabled: Boolean(requireText) },
    ],
    onOpen: (dialog) => {
      if (!input) return;
      const confirm = dialog.querySelector('[data-value="true"]');
      input.addEventListener('input', () => { confirm.disabled = input.value.trim().toUpperCase() !== requireText; });
    },
  });
  return result === true;
}

export function toast(message, { type = 'info', actionLabel, onAction, duration = 3500 } = {}) {
  const host = document.getElementById('toasts');
  const el = h('div', { class: `toast toast-${type}`, role: type === 'error' ? 'alert' : 'status' },
    type === 'success' ? icon('check', 18) : type === 'error' ? icon('alert', 18) : null,
    h('span', {}, message),
    actionLabel ? h('button', { type: 'button', onClick: () => { el.remove(); onAction?.(); } }, actionLabel) : null);
  if (!duration) el.dataset.sticky = 'true'; // resta finché non viene toccato
  host.append(el);
  const temporary = [...host.children].filter((child) => !child.dataset.sticky);
  while (temporary.length > 3) temporary.shift().remove();
  if (duration) setTimeout(() => el.remove(), type === 'error' ? Math.max(duration, 5000) : duration);
  return el;
}

// All'utente solo frasi scritte per lui (vedi UserError in core.js); il dettaglio tecnico resta nella console.
export function showError(error) {
  if (error?.userFacing !== true || error.cause) console.error(error?.cause ?? error);
  toast(userMessage(error), { type: 'error' });
}

/**
 * Salvataggio di un modulo, una volta sola alla volta: tiene spento il pulsante mentre lavora, mostra l'errore
 * se qualcosa va storto e riaccende il pulsante alla fine. Un secondo tocco durante il salvataggio non fa nulla.
 */
export function singleFlight(submitButton) {
  let busy = false;
  return {
    get busy() { return busy; },
    async run(work) {
      if (busy) return;
      busy = true;
      submitButton.disabled = true;
      try {
        await work();
      } catch (error) {
        showError(error);
      } finally {
        busy = false;
        submitButton.disabled = false;
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Appunti e file                                                      */
/* ------------------------------------------------------------------ */

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* si prova il metodo di riserva */ }
  const area = h('textarea', { class: 'sr-only', readOnly: true, value: text, tabindex: '-1', 'aria-hidden': 'true' });
  document.body.append(area);
  area.focus();
  area.select();
  area.setSelectionRange(0, text.length);
  let copied = false;
  try { copied = document.execCommand('copy'); } catch { copied = false; }
  area.remove();
  return copied;
}

export async function copyWithFeedback(text, what) {
  if (!text.trim()) toast('Non c’è nulla da copiare.');
  else if (await copyText(text)) toast(`Copiato negli appunti: ${what}.`, { type: 'success' });
  else toast('Copia non riuscita: seleziona il testo e copialo a mano.', { type: 'error' });
}

// Un solo formattatore per i numeri con al massimo un decimale (dimensioni dei file, assi dei grafici).
const oneDecimal = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
const format = (n) => oneDecimal.format(n);

export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} byte`;
  if (bytes < 1024 ** 2) return `${format(bytes / 1024)} KB`;
  if (bytes < 1024 ** 3) return `${format(bytes / 1024 ** 2)} MB`;
  return `${format(bytes / 1024 ** 3)} GB`;
}

export function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const link = h('a', { href: url, download: file.name, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

// Consegna un file all'utente. Su telefono propone il menu di condivisione
// (da cui "Salva su File"), altrove scarica. Restituisce true se è stato consegnato.
export async function offerFile({ name, type, content }) {
  const file = new File([content], name, { type });
  let shareable = false;
  try {
    shareable = window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] }) === true;
  } catch { shareable = false; }
  if (!shareable) {
    downloadFile(file);
    toast(`File scaricato: ${name}`, { type: 'success' });
    return true;
  }
  let sharing = null;
  const choice = await openDialog({
    title: 'File pronto',
    body: [
      h('p', { class: 'file-name' }, `${name} (${formatSize(file.size)})`),
      h('p', { class: 'muted' }, 'Con «Salva o condividi» puoi scegliere «Salva su File» oppure inviarlo a te stesso.'),
    ],
    actions: [
      { label: 'Annulla', value: 'cancel' },
      { label: 'Scarica', value: 'download', run: () => downloadFile(file) },
      { label: 'Salva o condividi', value: 'share', variant: 'primary', run: () => { sharing = navigator.share({ files: [file] }); } },
    ],
  });
  if (choice === 'download') return true;
  if (choice !== 'share') return false;
  try {
    await sharing;
    return true;
  } catch (error) {
    if (error?.name === 'AbortError') return false;
    downloadFile(file);
    toast('Condivisione non riuscita: ho scaricato il file.');
    return true;
  }
}

export function pickFile(accept) {
  return new Promise((resolve) => {
    document.querySelector('input[data-picker]')?.remove();
    const input = h('input', { type: 'file', accept, class: 'sr-only', 'data-picker': true, tabindex: '-1', 'aria-hidden': 'true' });
    const finish = () => { resolve(input.files?.[0] ?? null); input.remove(); };
    input.addEventListener('change', finish);
    input.addEventListener('cancel', finish);
    document.body.append(input);
    input.click();
  });
}

/* ------------------------------------------------------------------ */
/* Grafici                                                             */
/* ------------------------------------------------------------------ */

function niceStep(value) {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const fraction = value / magnitude;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * magnitude;
}

function axisLabel(cents, currency) {
  const units = cents / 100;
  const text = Math.abs(units) >= 1000 ? `${format(units / 1000)}k` : format(units);
  return `${text.replace('-', '−')} ${currencySymbol(currency)}`;
}

let chartCounter = 0;

// Grafico a barre mensile. data: [{ label, longLabel, cents, muted, forecast, low, high }]
//  unit 'money' (default): cents sono centesimi; unit 'count': cents è un numero intero (es. numero di vendite).
//  forecast: barra tratteggiata (valore previsto, non reale); low/high: intervallo mostrato come linea verticale.
export function barChart({ data, currency, title, column, neutral = false, unit = 'money' }) {
  const counts = unit === 'count';
  const fmt = (value) => (counts ? formatNumber(value) : formatMoney(value, currency));
  chartCounter += 1;
  const hatchId = `hatch-${chartCounter}`;
  const HEIGHT = 180;
  const TOP = 12;
  const BOTTOM = 24;
  const tip = h('div', { class: 'chart-tip', hidden: true });
  const plot = h('div', { class: 'chart-plot' }, tip);
  let width = 0;

  const draw = () => {
    const values = data.flatMap((d) => [d.cents, d.low, d.high]).filter((v) => v !== undefined && v !== null);
    let max = Math.max(0, ...values);
    const min = Math.min(0, ...values);
    if (max === 0 && min === 0) max = counts ? 4 : 10_000;
    const step = Math.max(counts ? 1 : 100, niceStep((max - min) / 3));
    const top = Math.ceil(max / step) * step;
    const bottom = Math.floor(min / step) * step;
    const ticks = [];
    for (let v = bottom; v <= top + step / 2; v += step) ticks.push(Math.round(v));
    const labels = ticks.map((v) => (counts ? String(v) : axisLabel(v, currency)));
    const left = Math.min(70, Math.max(...labels.map((l) => l.length)) * 6.2 + 8);
    const slot = (width - left) / data.length;
    const barWidth = Math.max(3, Math.min(24, slot * 0.62));
    const y = (v) => TOP + ((top - v) / (top - bottom)) * (HEIGHT - TOP - BOTTOM);
    const every = slot < 20 ? 4 : slot < 30 ? 2 : 1;

    const svg = s('svg', { width, height: HEIGHT, viewBox: `0 0 ${width} ${HEIGHT}`, role: 'group', 'aria-label': title });
    // Tratteggio per i valori previsti: si distinguono dai dati reali anche senza colori.
    const hatch = s('pattern', { id: hatchId, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
    hatch.append(s('line', { x1: 0, y1: 0, x2: 0, y2: 6, class: 'hatch-line' }));
    svg.append(s('defs', {}, hatch));
    ticks.forEach((v, i) => {
      svg.append(s('line', { x1: left, x2: width, y1: y(v), y2: y(v), class: v === 0 ? 'axis' : 'grid' }));
      const text = s('text', { x: left - 6, y: y(v) + 3.5, 'text-anchor': 'end' });
      text.textContent = labels[i];
      svg.append(text);
    });

    data.forEach((d, i) => {
      const center = left + slot * i + slot / 2;
      const x = center - barWidth / 2;
      const zero = y(0);
      const end = y(d.cents);
      if (d.cents !== 0) {
        const size = Math.max(1.5, Math.abs(end - zero));
        const r = Math.min(4, barWidth / 2, size);
        const sign = d.cents > 0 ? -1 : 1;
        const tipY = zero + sign * size;
        const path = `M${x} ${zero}V${tipY - sign * r}Q${x} ${tipY} ${x + r} ${tipY}H${x + barWidth - r}`
          + `Q${x + barWidth} ${tipY} ${x + barWidth} ${tipY - sign * r}V${zero}Z`;
        const kind = neutral || d.forecast ? 'bar-neutral' : d.cents > 0 ? 'bar-pos' : 'bar-neg';
        const bar = s('path', { d: path, class: `bar ${kind}${d.muted ? ' bar-muted' : ''}${d.forecast ? ' bar-forecast' : ''}` });
        if (d.forecast) bar.style.fill = `url(#${hatchId})`; // lo stile diretto vince sul colore del foglio di stile
        svg.append(bar);
      }
      if (d.low !== undefined && d.high !== undefined) {
        // Intervallo osservato: linea con due tacche, dal valore più basso al più alto.
        svg.append(s('path', { d: `M${center} ${y(d.low)}V${y(d.high)}M${center - 4} ${y(d.low)}H${center + 4}M${center - 4} ${y(d.high)}H${center + 4}`, class: 'range-line' }));
      }
      if ((data.length - 1 - i) % every === 0) {
        const text = s('text', { x: center, y: HEIGHT - 7, 'text-anchor': 'middle' });
        text.textContent = d.label;
        svg.append(text);
      }
      const hit = s('rect', {
        x: left + slot * i, y: 0, width: slot, height: HEIGHT, class: 'hit', tabindex: 0,
        role: 'img', 'aria-label': `${d.longLabel}${d.forecast ? ' (previsione)' : ''}: ${fmt(d.cents)}${d.low !== undefined ? `, da ${fmt(d.low)} a ${fmt(d.high)}` : ''}`,
      });
      const show = () => {
        tip.replaceChildren(
          h('strong', {}, fmt(d.cents)),
          h('span', {}, d.forecast ? `${d.longLabel} (previsione)` : d.longLabel),
          d.low !== undefined ? h('span', {}, `Da ${fmt(d.low)} a ${fmt(d.high)}`) : null);
        tip.hidden = false;
        tip.style.left = `${Math.min(width - tip.offsetWidth, Math.max(0, center - tip.offsetWidth / 2))}px`;
        tip.style.top = `${Math.max(0, Math.min(zero, end) - tip.offsetHeight - 6)}px`;
      };
      hit.addEventListener('pointerenter', show);
      hit.addEventListener('click', show);
      hit.addEventListener('focus', show);
      hit.addEventListener('blur', () => { tip.hidden = true; });
      hit.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') tip.hidden = true; });
      svg.append(hit);
    });
    plot.querySelector('svg')?.remove();
    plot.prepend(svg);
  };

  new ResizeObserver(() => {
    const next = Math.floor(plot.clientWidth);
    if (next > 0 && next !== width) {
      width = next;
      tip.hidden = true;
      draw();
    }
  }).observe(plot);

  return h('div', { class: 'chart' },
    plot,
    h('details', { class: 'chart-table' },
      h('summary', {}, 'Mostra come tabella'),
      h('table', {},
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Mese'), h('th', { scope: 'col' }, column))),
        h('tbody', {}, data.map((d) => h('tr', {},
          h('th', { scope: 'row' }, d.longLabel),
          h('td', {}, `${fmt(d.cents)}${d.forecast ? ' (previsione)' : ''}`)))))));
}

export function rankingList(items, currency) {
  const max = Math.max(1, ...items.map((i) => Math.abs(i.cents)));
  return h('ol', { class: 'ranking' }, items.map((item) => h('li', {},
    h('div', { class: 'ranking-head' },
      h('span', {}, item.label),
      h('strong', { class: tone(item.cents) }, formatMoney(item.cents, currency, { sign: true }))),
    h('div', { class: 'ranking-track', 'aria-hidden': 'true' },
      h('span', {
        class: item.cents < 0 ? 'ranking-bar bar-neg' : 'ranking-bar bar-pos',
        style: { width: `${Math.max(1.5, (Math.abs(item.cents) / max) * 100)}%` },
      })),
    item.note ? h('p', { class: 'ranking-note' }, item.note) : null)));
}

// Chiude i fumetti dei grafici quando si tocca altrove.
export function initUI() {
  document.addEventListener('pointerdown', (event) => {
    for (const tip of document.querySelectorAll('.chart-tip')) {
      if (!tip.parentElement.contains(event.target)) tip.hidden = true;
    }
  });
}
