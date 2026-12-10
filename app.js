// STOKLY — avvio, navigazione e funzioni condivise.

import { APP_VERSION, DEFAULT_PREFS } from './core.js';
import { DB_NAME, DEMO_DB_NAME, openDatabase } from './database.js';
import { button, h, icon, initUI, local, logoMark, openDialog, showError, toast } from './ui.js';
import { homeView, inventoryView, productDetailView, productFormView, saleFormView, salesView } from './views-main.js';
import { calculatorView, listingView, photoView, priceView } from './views-tools.js';
import { exitDemo, expenseFormView, expensesView, moreView, reportsView, settingsView } from './views-data.js';

const ID = '([\\w-]+)';
const route = (path, view, tab, title, sectionId = tab) => ({ pattern: new RegExp(`^${path}$`), view, tab, title, sectionId });

const ROUTES = [
  route('/home', homeView, 'home', 'Home'),
  route('/inventario', inventoryView, 'inventario', 'Inventario'),
  route('/inventario/nuovo', productFormView, 'inventario', 'Nuovo articolo'),
  route(`/inventario/${ID}`, productDetailView, 'inventario', 'Articolo'),
  route(`/inventario/${ID}/modifica`, productFormView, 'inventario', 'Modifica articolo'),
  route('/annuncio', listingView, 'annuncio', 'Crea annuncio'),
  route('/vendite', salesView, 'vendite', 'Vendite'),
  route('/vendite/nuova', saleFormView, 'vendite', 'Registra vendita'),
  route(`/vendite/${ID}`, saleFormView, 'vendite', 'Modifica vendita'),
  route('/altro', moreView, 'altro', 'Altro'),
  route('/calcolatore', calculatorView, 'altro', 'Calcolatore', 'calcolatore'),
  route('/prezzi', priceView, 'altro', 'Assistente prezzi', 'prezzi'),
  route('/foto', photoView, 'altro', 'Assistente foto', 'foto'),
  route('/report', reportsView, 'altro', 'Report', 'report'),
  route('/spese', expensesView, 'altro', 'Spese', 'spese'),
  route('/spese/nuova', expenseFormView, 'altro', 'Nuova spesa', 'spese'),
  route(`/spese/${ID}`, expenseFormView, 'altro', 'Modifica spesa', 'spese'),
  route('/impostazioni', settingsView, 'altro', 'Impostazioni', 'impostazioni'),
];

const TABS = [
  ['home', 'home', 'Home'],
  ['inventario', 'box', 'Inventario'],
  ['annuncio', 'plus', 'Crea annuncio'],
  ['vendite', 'receipt', 'Vendite'],
  ['altro', 'more', 'Altro'],
];

const SIDEBAR = [
  ['home', 'home', 'Home'],
  ['inventario', 'box', 'Inventario'],
  ['annuncio', 'edit', 'Crea annuncio'],
  ['vendite', 'receipt', 'Vendite'],
  null,
  ['calcolatore', 'calculator', 'Calcolatore'],
  ['prezzi', 'tag', 'Assistente prezzi'],
  ['foto', 'camera', 'Assistente foto'],
  ['report', 'chart', 'Report'],
  ['spese', 'wallet', 'Spese'],
  ['impostazioni', 'sliders', 'Impostazioni'],
];

let viewHost = null;
let bannerHost = null;
let historyIndex = 0;
let renderedHash = '';
const scrollPositions = new Map();

const app = {
  db: null,
  mode: local.get('mode') === 'demo' ? 'demo' : 'real',
  data: { products: [], sales: [], expenses: [], prefs: { ...DEFAULT_PREFS } },
  installPrompt: null,
  registration: null,
  offerUpdate: null,

  go(path, { replace = false } = {}) {
    scrollPositions.set(renderedHash, window.scrollY);
    if (replace) history.replaceState({ index: historyIndex }, '', `#${path}`);
    else history.pushState({ index: (historyIndex += 1) }, '', `#${path}`);
    render();
  },

  back(fallback) {
    if (historyIndex > 0) history.back();
    else this.go(fallback, { replace: true });
  },

  // Ridisegna la pagina corrente senza perdere la posizione.
  refresh() {
    render({ keepScroll: true });
  },

  async reload() {
    this.data = await this.db.loadAll();
  },

  async switchMode(mode) {
    const next = await openDatabase(mode === 'demo' ? DEMO_DB_NAME : DB_NAME);
    this.db?.close();
    this.db = next;
    this.mode = mode;
    local.set('mode', mode);
    await this.reload();
  },

  setTheme(theme) {
    local.set('theme', theme);
    applyTheme();
  },

  // Chiede al browser di non cancellare i dati quando manca spazio.
  async protectStorage() {
    try {
      if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
    } catch { /* non disponibile: resta il backup */ }
  },

  promptInstall() {
    const prompt = this.installPrompt;
    if (!prompt) return;
    this.installPrompt = null;
    prompt.prompt();
    prompt.userChoice?.finally(() => this.refresh());
  },

  async checkForUpdate() {
    if (!this.registration) {
      toast('Gli aggiornamenti si controllano quando l’app è pubblicata online.');
      return;
    }
    if (!navigator.onLine) {
      toast('Sei offline: riprova quando hai la connessione.');
      return;
    }
    try {
      await this.registration.update();
      if (this.registration.waiting) this.offerUpdate?.(this.registration.waiting);
      else if (!this.registration.installing) toast(`Hai già l’ultima versione (${APP_VERSION}).`, { type: 'success' });
    } catch {
      toast('Controllo non riuscito: riprova più tardi.', { type: 'error' });
    }
  },
};

function parseHash() {
  const hash = location.hash.replace(/^#/, '') || '/home';
  const [path, search = ''] = hash.split('?');
  return { path, query: new URLSearchParams(search) };
}

function render({ keepScroll = false } = {}) {
  const { path, query } = parseHash();
  const match = ROUTES.find((r) => r.pattern.test(path)) ?? ROUTES[0];
  const params = path.match(match.pattern)?.slice(1) ?? [];
  const scroll = window.scrollY;
  let view;
  try {
    view = match.view({ app, params, query });
  } catch (error) {
    console.error(error);
    view = h('div', { class: 'view' },
      h('div', { class: 'empty' },
        h('h2', {}, 'Questa pagina ha avuto un problema'),
        h('p', {}, 'I tuoi dati sono al sicuro. Torna alla Home e riprova.'),
        button('Vai alla Home', { variant: 'primary', onClick: () => app.go('/home') })));
  }
  document.querySelectorAll('dialog[open]').forEach((dialog) => dialog.dispatchEvent(new Event('cancel')));
  viewHost.replaceChildren(view);
  renderedHash = location.hash;
  updateNavigation(match);
  updateBanners();
  document.title = `${match.title} - STOKLY`;
  window.scrollTo(0, keepScroll ? scroll : 0);
}

function updateNavigation(match) {
  for (const link of document.querySelectorAll('[data-tab]')) {
    if (link.dataset.tab === match.tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  for (const link of document.querySelectorAll('[data-section]')) {
    if (link.dataset.section === match.sectionId) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function updateBanners() {
  const list = [];
  document.body.classList.toggle('demo-mode', app.mode === 'demo');
  if (app.mode === 'demo') {
    list.push(h('div', { class: 'demo-bar', role: 'status' },
      h('strong', {}, 'DEMO'),
      h('span', {}, 'Dati di esempio, separati dai tuoi.'),
      h('button', { type: 'button', onClick: () => exitDemo(app) }, 'Esci e cancella')));
  }
  if (!navigator.onLine) {
    list.push(h('div', { class: 'offline-bar', role: 'status' }, icon('offline', 16), h('span', {}, 'Sei offline. STOKLY funziona lo stesso.')));
  }
  bannerHost.replaceChildren(...list);
}

function buildShell() {
  const sidebar = h('aside', { class: 'sidebar' },
    h('a', { class: 'brand', href: '#/home' }, logoMark(34), h('span', {}, 'STOKLY')),
    h('nav', { 'aria-label': 'Sezioni' }, SIDEBAR.map((item) => (item
      ? h('a', { href: `#/${item[0]}`, dataset: { section: item[0] } }, icon(item[1], 20), h('span', {}, item[2]))
      : h('hr')))),
    h('p', { class: 'sidebar-note' }, 'I dati restano su questo dispositivo.'));

  const tabbar = h('nav', { class: 'tabbar', 'aria-label': 'Navigazione principale' },
    TABS.map(([id, iconName, label]) => h('a', { href: `#/${id}`, class: id === 'annuncio' ? 'tab tab-create' : 'tab', dataset: { tab: id } },
      h('span', { class: 'tab-icon' }, icon(iconName, 23)),
      h('span', { class: 'tab-label' }, label))));

  bannerHost = h('div', { class: 'global-banners' });
  viewHost = h('main', { id: 'view' });
  document.getElementById('app').replaceChildren(sidebar, h('div', { class: 'main-col' }, bannerHost, viewHost), tabbar);
}

function applyTheme() {
  const theme = local.get('theme', 'light');
  const dark = theme === 'dark' || (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b111f' : '#edf0f5');
}

function registerEvents() {
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href^="#/"]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const hash = link.getAttribute('href');
    if (hash === location.hash) window.scrollTo({ top: 0, behavior: 'smooth' });
    else app.go(hash.slice(1));
  });

  window.addEventListener('popstate', (event) => {
    scrollPositions.set(renderedHash, window.scrollY);
    historyIndex = event.state?.index ?? 0;
    render();
    window.scrollTo(0, scrollPositions.get(location.hash) ?? 0);
  });

  window.addEventListener('online', updateBanners);
  window.addEventListener('offline', updateBanners);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

  // Quando si torna all'app, rilegge i dati (utile con più schede aperte),
  // ma senza disturbare chi sta compilando un modulo.
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !app.db) return;
    app.registration?.update().catch(() => {});
    if (document.querySelector('form, dialog[open]') || document.activeElement?.matches('input, textarea, select')) return;
    try {
      await app.reload();
      app.refresh();
    } catch (error) { showError(error); }
  });

  window.addEventListener('stokly:db-outdated', async () => {
    await openDialog({
      title: 'STOKLY è stata aggiornata',
      body: 'Ricarica per continuare. I tuoi dati restano dove sono.',
      actions: [{ label: 'Ricarica', value: true, variant: 'primary' }],
    });
    location.reload();
  });

  window.addEventListener('unhandledrejection', (event) => {
    console.error(event.reason);
    if (event.reason?.name === 'StorageError') showError(event.reason);
  });
}

// Android e desktop: il browser avvisa quando l'app si può installare.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  app.installPrompt = event;
  const showsInstall = ['', '#/home', '#/impostazioni'].includes(location.hash);
  if (viewHost?.firstChild && showsInstall && !document.querySelector('dialog[open]')) app.refresh();
});
window.addEventListener('appinstalled', () => {
  app.installPrompt = null;
  toast('STOKLY è installata.', { type: 'success' });
});

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  let updateRequested = false;
  let offered = null;
  app.offerUpdate = (worker) => {
    if (offered?.isConnected) return;
    offered = toast('È pronta una nuova versione di STOKLY.', {
      actionLabel: 'Aggiorna',
      duration: 0,
      onAction: () => { updateRequested = true; worker.postMessage('skip-waiting'); },
    });
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updateRequested) location.reload();
  });
  try {
    const registration = await navigator.serviceWorker.register('service-worker.js');
    app.registration = registration;
    if (registration.waiting && navigator.serviceWorker.controller) app.offerUpdate(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) app.offerUpdate(worker);
      });
    });
  } catch (error) {
    console.warn('Funzionamento offline non disponibile:', error);
  }
}

function showStartError(error) {
  console.error(error);
  document.getElementById('app').replaceChildren(h('div', { class: 'empty start-error' },
    h('h1', {}, 'STOKLY non riesce ad aprire i dati'),
    h('p', {}, error?.message ?? 'Errore sconosciuto.'),
    h('p', {}, 'Chiudi le altre schede di STOKLY e controlla di non essere in navigazione privata.'),
    button('Riprova', { variant: 'primary', onClick: () => location.reload() })));
}

async function start() {
  applyTheme();
  initUI();
  registerEvents();
  history.scrollRestoration = 'manual';
  try {
    app.db = await openDatabase(app.mode === 'demo' ? DEMO_DB_NAME : DB_NAME);
    await app.reload();
  } catch (error) {
    showStartError(error);
    registerServiceWorker();
    return;
  }
  buildShell();
  historyIndex = history.state?.index ?? 0;
  history.replaceState({ index: historyIndex }, '', location.hash || '#/home');
  render();
  registerServiceWorker();
}

start();
