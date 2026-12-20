// STOKLY — avvio, navigazione e funzioni condivise.

import { APP_VERSION, DEFAULT_PREFS, userMessage } from './core.js';
import { DB_NAME, DEMO_DB_NAME, openDatabase } from './database.js';
import { exitDemo } from './actions.js';
import { recoverInterruptedRestore } from './backup.js';
import { Installer, currentEnvironment } from './install.js';
import { createSafetyCopy } from './safety.js';
import { button, confirmDialog, h, icon, initUI, local, logoMark, openDialog, showError, toast } from './ui.js';
import { homeView } from './views-home.js';
import { inventoryView, productDetailView } from './views-inventory.js';
import { productFormView } from './views-product-form.js';
import { saleFormView, salesView } from './views-sales.js';
import { calculatorView, listingView, photoView, priceView } from './views-tools.js';
import { expenseFormView, expensesView, moreView, reportsView } from './views-data.js';
import { dashboardView } from './views-dashboard.js';
import { forecastView } from './views-forecast.js';
import { settingsView } from './views-settings.js';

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
  route('/dashboard', dashboardView, 'altro', 'Dashboard', 'dashboard'),
  route('/previsioni', forecastView, 'altro', 'Previsioni', 'previsioni'),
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
  ['dashboard', 'dashboard', 'Dashboard'],
  ['previsioni', 'trend', 'Previsioni'],
  ['report', 'chart', 'Report'],
  ['spese', 'wallet', 'Spese'],
  ['impostazioni', 'sliders', 'Impostazioni'],
];

let viewHost = null;
let bannerHost = null;
let announcer = null;
let historyIndex = 0;
let firstRender = true; // la prima schermata dell'app non sposta il focus
let renderedHash = '';
const scrollPositions = new Map();

// Apre un archivio. Se i dati sono di una versione precedente di STOKLY, prima di aggiornarli salva una copia di sicurezza
// (senza foto: l'aggiornamento non le tocca). Se la copia non riesce, i dati non vengono toccati.
const openArchive = (name) => openDatabase(name, {
  beforeMigrate: (database) => createSafetyCopy(database, 'migrazione', { includePhotos: false }),
});

const env = currentEnvironment();

const app = {
  version: APP_VERSION,
  db: null,
  mode: local.get('mode') === 'demo' ? 'demo' : 'real',
  data: { products: [], sales: [], expenses: [], prefs: { ...DEFAULT_PREFS }, schema: null },
  env,
  installer: new Installer(env),
  persisted: null,
  registration: null,
  offerUpdate: null,
  startNotice: null, // avviso mostrato una sola volta dopo un aggiornamento dei dati o un recupero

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
    const next = await openArchive(mode === 'demo' ? DEMO_DB_NAME : DB_NAME);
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
      if (navigator.storage?.persisted) this.persisted = await navigator.storage.persisted();
    } catch { /* non disponibile: resta il backup */ }
  },

  // Installazione nativa: solo se il browser l'ha offerta. Lo stato mostrato dipende da ciò che il browser conferma davvero.
  async promptInstall() {
    const outcome = await this.installer.prompt();
    if (outcome === 'non-disponibile') toast('Il browser non offre l’installazione guidata: segui i passaggi nelle Impostazioni.');
    this.refresh();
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
  if (!viewHost) return; // l'app si sta ancora avviando: la prima schermata la disegna l'avvio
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
  // Cambio pagina: lo dice anche a chi usa VoiceOver e riporta il focus sul contenuto.
  // All'apertura dell'app no: il primo Tab deve trovare «Vai al contenuto», che sta prima del contenuto.
  if (!keepScroll && !firstRender) {
    if (announcer) announcer.textContent = match.title;
    viewHost.focus({ preventScroll: true });
  }
  firstRender = false;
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
  // tabindex -1: il contenuto può ricevere il focus quando si cambia pagina (tastiera e VoiceOver ripartono da lì).
  viewHost = h('main', { id: 'view', tabindex: '-1' });
  announcer = h('div', { class: 'sr-only', id: 'route-announcer', role: 'status', 'aria-live': 'polite' });
  document.getElementById('app').replaceChildren(sidebar, h('div', { class: 'main-col' }, bannerHost, viewHost, announcer), tabbar);
}

function applyTheme() {
  const theme = local.get('theme', 'light');
  const dark = theme === 'dark' || (theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b111f' : '#edf0f5');
}

function registerEvents() {
  document.getElementById('skip-link')?.addEventListener('click', (event) => {
    event.preventDefault();
    viewHost?.focus();
  });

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

  // Errori imprevisti: restano nel registro del browser (console) per chi ci aiuta, ma l'utente vede sempre un messaggio chiaro.
  window.addEventListener('unhandledrejection', (event) => {
    console.error(event.reason);
    reportProblem(event.reason);
  });
  window.addEventListener('error', (event) => {
    // Gli errori di altre origini (estensioni del browser) arrivano senza dettagli: non sono di STOKLY.
    if (!event.filename || new URL(event.filename, location.href).origin !== location.origin) return;
    console.error(event.error ?? event.message);
    reportProblem(event.error);
  });
}

// Il browser avvisa quando l'app si può installare (Chrome, Edge, Samsung Internet...). Su iPhone e su molti altri
// browser questo evento non esiste: lì restano le istruzioni a mano.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  app.installer.offer(event);
});
// Il browser conferma l'installazione: solo ora si può dire «installata».
window.addEventListener('appinstalled', () => {
  app.installer.installed();
  toast('Il browser ha installato STOKLY.', { type: 'success' });
});
// Home e Impostazioni mostrano lo stato dell'installazione: si aggiornano quando cambia.
app.installer.subscribe(() => {
  const showsInstall = ['', '#/home', '#/impostazioni'].includes(location.hash.split('?')[0]);
  if (viewHost?.firstChild && showsInstall && !document.querySelector('dialog[open]')) app.refresh();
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
    // updateViaCache: 'none' → il browser controlla sempre online service-worker.js e release.js (versione e file da conservare).
    const registration = await navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' });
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

function showStartError(error, retry) {
  console.error(error);
  const actions = [button('Riprova', { variant: 'primary', onClick: () => location.reload() })];
  // La copia di sicurezza prima dell'aggiornamento dei dati non è riuscita: i dati non sono stati toccati.
  // Si può proseguire senza copia solo con una conferma scritta.
  if (error?.code === 'no-safety-copy' && retry) {
    actions.push(button('Aggiorna i dati senza copia di sicurezza', {
      variant: 'danger-quiet',
      onClick: async () => {
        const go = await confirmDialog({
          title: 'Aggiornare senza copia di sicurezza?',
          message: 'L’aggiornamento dei dati è un’operazione unica: o riesce tutta o non cambia nulla. Ma senza copia di sicurezza non potresti tornare ai dati di prima. Meglio fare prima un backup con STOKLY 1.0.0, se puoi.',
          confirmLabel: 'Aggiorna lo stesso',
          danger: true,
          requireText: 'AGGIORNA',
        });
        if (go) retry();
      },
    }));
  }
  document.getElementById('app').replaceChildren(h('div', { class: 'empty start-error' },
    h('h1', {}, 'STOKLY non riesce ad aprire i dati'),
    h('p', {}, userMessage(error)),
    error?.code === 'no-safety-copy'
      ? h('p', {}, 'I tuoi dati sono intatti: libera un po’ di spazio sul dispositivo e riprova.')
      : h('p', {}, 'Chiudi le altre schede di STOKLY e controlla di non essere in navigazione privata.'),
    h('div', { class: 'empty-actions' }, actions)));
}

// Dopo un ripristino interrotto (telefono spento, app chiusa): rimette i dati di prima e lo dice.
async function recoverIfNeeded() {
  if (app.mode !== 'real') return;
  const recovery = await recoverInterruptedRestore(app.db);
  if (!recovery) return;
  if (recovery.recovered) {
    await app.db.ensureSchema({ beforeMigrate: (database) => createSafetyCopy(database, 'migrazione', { includePhotos: false }) });
    app.startNotice = {
      title: 'Un ripristino si era interrotto',
      body: 'Ho rimesso i dati com’erano prima. Se vuoi, rifai il ripristino dalle Impostazioni.',
    };
  } else {
    app.startNotice = {
      title: 'Un ripristino si era interrotto',
      body: recovery.reason === 'senza-copia'
        ? 'Il ripristino era stato avviato senza copia di sicurezza, quindi non posso rimettere i dati di prima. Controlla articoli e vendite e, se manca qualcosa, importa di nuovo il backup.'
        : 'Non riesco a rimettere subito i dati di prima. La copia di sicurezza è ancora salvata: aprila da Impostazioni → Copie di sicurezza.',
    };
  }
}

async function openMain({ withSafetyCopy = true } = {}) {
  const name = app.mode === 'demo' ? DEMO_DB_NAME : DB_NAME;
  app.db = withSafetyCopy ? await openArchive(name) : await openDatabase(name);
  await recoverIfNeeded();
  await app.reload();
}

// Messaggio comprensibile per un errore imprevisto: mai testo tecnico, e i dati restano al sicuro.
let lastProblemAt = 0;
function reportProblem(reason) {
  if (Date.now() - lastProblemAt < 5000) return;
  lastProblemAt = Date.now();
  toast(userMessage(reason), { type: 'error' });
}

async function start() {
  applyTheme();
  initUI();
  registerEvents();
  history.scrollRestoration = 'manual';
  try {
    await openMain();
  } catch (error) {
    showStartError(error, async () => {
      try {
        await openMain({ withSafetyCopy: false });
        finishStart();
      } catch (second) { showStartError(second); }
    });
    registerServiceWorker();
    return;
  }
  finishStart();
}

function finishStart() {
  buildShell();
  historyIndex = history.state?.index ?? 0;
  history.replaceState({ index: historyIndex }, '', location.hash || '#/home');
  render();
  registerServiceWorker();
  if (app.startNotice) {
    const notice = app.startNotice;
    app.startNotice = null;
    openDialog({ title: notice.title, body: [h('p', {}, notice.body)], actions: [{ label: 'Ho capito', value: true, variant: 'primary' }] });
  }
}

start();
