// STOKLY — installazione dell'app sul dispositivo (PWA).
//
// Regole:
//  - il pulsante «Installa» nativo compare solo se il browser ha davvero offerto l'installazione (evento beforeinstallprompt);
//  - si scrive «installata» solo quando il browser lo conferma (evento appinstalled) o quando l'app è aperta come app;
//  - dopo il tocco su «Installa» si mostra «in corso» e, se il browser non conferma entro un minuto, un messaggio neutro;
//  - quando l'installazione nativa non c'è (browser non supportato, Android vecchi, iPhone...) si mostrano le istruzioni
//    per aggiungere STOKLY alla schermata Home, scelte in base al browser;
//  - nessun collegamento al Play Store: STOKLY non è un'app dello store e non ne ha uno.
// Questo file non tocca il DOM né i dati: si può provare anche fuori dal browser.

export const CONFIRM_WAIT_MS = 60_000;

/** Riconosce sistema e browser dai dati forniti (non legge nulla di globale: così si può provare). */
export function detectEnvironment({ userAgent = '', maxTouchPoints = 0, navigatorStandalone = false, displayModeStandalone = false } = {}) {
  const ua = userAgent;
  const isIpadOS = /Macintosh/.test(ua) && maxTouchPoints > 1; // iPad che si presenta come Mac
  const platform = /iPhone|iPad|iPod/.test(ua) || isIpadOS ? 'ios' : /Android/.test(ua) ? 'android' : /Windows|Macintosh|Linux|CrOS/.test(ua) ? 'desktop' : 'other';
  let browser = 'other';
  if (platform === 'ios') {
    browser = /CriOS/.test(ua) ? 'chrome' : /FxiOS/.test(ua) ? 'firefox' : /EdgiOS/.test(ua) ? 'edge' : /OPiOS|OPT\//.test(ua) ? 'opera' : /Safari/.test(ua) ? 'safari' : 'other';
  } else if (/SamsungBrowser/.test(ua)) browser = 'samsung';
  else if (/HuaweiBrowser|HBPC|HMSCore/.test(ua)) browser = 'huawei';
  else if (/MiuiBrowser/.test(ua)) browser = 'miui';
  else if (/UCBrowser/.test(ua)) browser = 'uc';
  else if (/OPR\/|Opera/.test(ua)) browser = 'opera';
  else if (/EdgA\/|Edg\//.test(ua)) browser = 'edge';
  else if (/Firefox\//.test(ua)) browser = 'firefox';
  else if (/Chrome\//.test(ua)) browser = 'chrome';
  else if (/Safari\//.test(ua)) browser = 'safari';
  const inAppWebView = platform === 'android' && /; wv\)/.test(ua);
  const androidVersion = platform === 'android' ? Number(/Android (\d+)/.exec(ua)?.[1]) || null : null;
  return {
    platform, browser, inAppWebView, androidVersion,
    standalone: Boolean(navigatorStandalone || displayModeStandalone),
  };
}

export function currentEnvironment() {
  return detectEnvironment({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    navigatorStandalone: navigator.standalone === true,
    displayModeStandalone: ['standalone', 'fullscreen', 'minimal-ui'].some((mode) => matchMedia(`(display-mode: ${mode})`).matches),
  });
}

/**
 * Stato dell'installazione:
 *  installata   → STOKLY è aperta come app (o il browser ha appena confermato l'installazione)
 *  pronta       → il browser offre l'installazione nativa: il pulsante «Installa» funziona
 *  in-corso     → l'utente ha accettato, si aspetta la conferma del browser
 *  non-confermata → il browser non ha confermato entro un minuto
 *  annullata    → l'utente ha chiuso la finestra di installazione
 *  manuale      → nessuna installazione nativa disponibile: servono le istruzioni
 */
export class Installer {
  // I timer si avvolgono in funzioni: nei browser «setTimeout» chiamato come metodo di un altro oggetto dà «Illegal invocation».
  constructor(env, { setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id) } = {}) {
    this.env = env;
    this.event = null;
    this.status = env.standalone ? 'installata' : 'manuale';
    this.confirmed = false; // true solo se il browser ha detto «appinstalled» in questa sessione
    this.listeners = new Set();
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.timer = null;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  set(status) {
    if (status === this.status) return;
    this.status = status;
    for (const listener of this.listeners) listener(status);
  }

  /** Il browser offre l'installazione nativa (evento beforeinstallprompt). */
  offer(event) {
    this.event = event;
    if (this.status !== 'installata' && this.status !== 'in-corso') this.set('pronta');
  }

  /** Il browser dice che l'app è stata installata (evento appinstalled). */
  installed() {
    this.clearTimer(this.timer);
    this.event = null;
    this.confirmed = true;
    this.set('installata');
  }

  /** L'utente ha toccato «Installa». Restituisce 'accettata', 'annullata' o 'non-disponibile'. */
  async prompt() {
    const event = this.event;
    if (!event) return 'non-disponibile';
    this.event = null; // un evento si può usare una volta sola
    this.set('in-corso');
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice?.outcome === 'accepted') {
        this.clearTimer(this.timer);
        this.timer = this.setTimer(() => { if (this.status === 'in-corso') this.set('non-confermata'); }, CONFIRM_WAIT_MS);
        return 'accettata';
      }
    } catch {
      /* il browser ha rifiutato di mostrare la finestra: si passa alle istruzioni */
    }
    this.set('annullata');
    return 'annullata';
  }
}

/* ---- Istruzioni per aggiungere STOKLY alla schermata Home ----------------------------------- */

const NOTE = 'Le voci possono avere un nome leggermente diverso a seconda della versione del browser.';

export const INSTRUCTIONS = {
  'ios-safari': {
    title: 'iPhone o iPad, con Safari',
    steps: [
      'Apri STOKLY in Safari (non dentro un’altra app).',
      'Tocca il pulsante Condividi: il quadrato con la freccia verso l’alto.',
      'Scorri l’elenco e tocca «Aggiungi alla schermata Home».',
      'Tocca «Aggiungi». Da ora apri STOKLY dall’icona nella schermata Home.',
    ],
  },
  'ios-other': {
    title: 'iPhone o iPad, con un altro browser',
    steps: [
      'Apri il menu del browser (Condividi o ⋯) e cerca «Aggiungi alla schermata Home».',
      'Se non c’è, apri questo indirizzo con Safari e segui i passaggi di Safari.',
    ],
  },
  'android-chrome': {
    title: 'Android, con Chrome',
    steps: [
      'Tocca il menu ⋮ in alto a destra.',
      'Tocca «Installa app» se c’è, altrimenti «Aggiungi a schermata Home».',
      'Conferma. L’icona di STOKLY compare nella schermata Home o nell’elenco delle app.',
    ],
    note: '«Installa app» crea un’app vera; «Aggiungi a schermata Home» può creare solo un collegamento. Per STOKLY funzionano allo stesso modo e i dati restano nel browser.',
  },
  'android-samsung': {
    title: 'Android, con Samsung Internet',
    steps: ['Tocca il menu ≡.', 'Tocca «Aggiungi pagina a» e poi «Schermata Home».', 'Conferma.'],
  },
  'android-firefox': {
    title: 'Android, con Firefox',
    steps: ['Tocca il menu ⋮.', 'Tocca «Installa» oppure «Aggiungi a schermata Home».', 'Conferma.'],
  },
  'android-other': {
    title: 'Android, con un altro browser (Huawei, Opera, Edge, Xiaomi...)',
    steps: [
      'Apri il menu del browser.',
      'Cerca una voce come «Aggiungi alla schermata Home», «Aggiungi collegamento» o «Installa».',
      'Se non la trovi, apri questo indirizzo con Chrome e segui i passaggi di Chrome.',
    ],
  },
  'desktop-chromium': {
    title: 'Computer, con Chrome o Edge',
    steps: [
      'Cerca l’icona di installazione a destra nella barra dell’indirizzo.',
      'In alternativa apri il menu ⋮ e scegli «Installa STOKLY» (in Edge: «App» e poi «Installa questo sito come app»).',
      'Conferma.',
    ],
  },
  'desktop-safari': {
    title: 'Mac, con Safari',
    steps: ['Dal menu «File» scegli «Aggiungi al Dock» (richiede macOS Sonoma o successivo).'],
  },
  'desktop-firefox': {
    title: 'Computer, con Firefox',
    steps: ['Firefox sul computer non installa le app web. Per averla come app apri STOKLY con Chrome o Edge; altrimenti aggiungila ai preferiti.'],
  },
};

/** Istruzioni per il browser in uso (prima) e per gli altri (dopo). */
export function instructionsFor(env) {
  let first;
  if (env.platform === 'ios') first = env.browser === 'safari' ? 'ios-safari' : 'ios-other';
  else if (env.platform === 'android') {
    first = env.browser === 'chrome' && !env.inAppWebView ? 'android-chrome' : env.browser === 'samsung' ? 'android-samsung' : env.browser === 'firefox' ? 'android-firefox' : 'android-other';
  } else if (env.platform === 'desktop') {
    first = env.browser === 'safari' ? 'desktop-safari' : env.browser === 'firefox' ? 'desktop-firefox' : 'desktop-chromium';
  }
  const order = first ? [first, ...Object.keys(INSTRUCTIONS).filter((key) => key !== first)] : Object.keys(INSTRUCTIONS);
  return { first: first ?? null, items: order.map((key) => ({ key, ...INSTRUCTIONS[key] })), note: NOTE };
}

/** Testi dello stato (stessi per Home e Impostazioni). Nessuno dice «installata» se non lo è davvero. */
export function statusText(installer) {
  switch (installer.status) {
    case 'installata':
      return installer.confirmed
        ? { title: 'STOKLY è stata installata', body: 'Il browser ha confermato l’installazione. Da ora puoi aprirla dall’icona.' }
        : { title: 'Stai usando STOKLY come app', body: 'È già installata su questo dispositivo.' };
    case 'pronta':
      return { title: 'Puoi installare STOKLY', body: 'Il browser permette di installarla con un tocco. Resta gratuita e funziona anche offline.' };
    case 'in-corso':
      return { title: 'Installazione in corso…', body: 'Attendi la conferma del browser. Può volerci qualche istante.' };
    case 'non-confermata':
      return {
        title: 'Il browser non ha confermato l’installazione',
        body: 'Controlla se l’icona di STOKLY è comparsa nella schermata Home o nell’elenco delle app: se c’è, puoi usarla. Altrimenti segui i passaggi qui sotto.',
      };
    case 'annullata':
      return { title: 'Installazione annullata', body: 'Nessun problema: puoi riprovare quando vuoi con i passaggi qui sotto.' };
    default:
      return { title: 'Aggiungi STOKLY alla schermata Home', body: 'Su questo dispositivo l’installazione guidata non è disponibile: bastano pochi passaggi dal menu del browser.' };
  }
}

export const STORE_NOTE = 'STOKLY non è nel Play Store né nell’App Store e non ne ha bisogno. Se nelle informazioni dell’app il collegamento allo store risulta vuoto o non si apre, è normale: le app installate dal browser non hanno una pagina nello store.';
