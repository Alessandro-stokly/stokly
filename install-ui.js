// STOKLY — pezzi di interfaccia per l'installazione dell'app (Home e Impostazioni).
// La logica (stati, istruzioni, testi) sta in install.js.

import { STORE_NOTE, instructionsFor, statusText } from './install.js';
import { banner, button, copyWithFeedback, h, local, section } from './ui.js';

const PLATFORMS = { ios: 'iPhone o iPad', android: 'Android', desktop: 'Computer', other: 'Altro' };
const BROWSERS = {
  safari: 'Safari', chrome: 'Chrome', firefox: 'Firefox', edge: 'Edge', opera: 'Opera', samsung: 'Samsung Internet',
  huawei: 'Huawei Browser', miui: 'Browser Xiaomi', uc: 'UC Browser', other: 'non riconosciuto',
};

const yesNo = (value) => (value ? 'sì' : 'no');

/** Righe di diagnosi: servono a capire cosa permette (o non permette) il dispositivo, senza toccare i dati. */
export function diagnosticLines(app) {
  const { env, installer } = app;
  const offered = installer.status === 'pronta' || installer.status === 'in-corso' || installer.confirmed || installer.status === 'annullata';
  return [
    `STOKLY: ${app.version}`,
    `Sistema: ${PLATFORMS[env.platform]}${env.androidVersion ? ` (Android ${env.androidVersion})` : ''}`,
    `Browser: ${BROWSERS[env.browser]}${env.inAppWebView ? ' (dentro un’altra app)' : ''}`,
    `Aperta come app installata: ${yesNo(env.standalone)}`,
    `Connessione protetta (https): ${yesNo(window.isSecureContext)}`,
    `Funzionamento offline attivo: ${yesNo(Boolean(navigator.serviceWorker?.controller))}`,
    `Il browser ha offerto l’installazione: ${yesNo(offered)}`,
    `Spazio protetto dalla cancellazione automatica: ${app.persisted === null ? 'non noto' : yesNo(app.persisted)}`,
    `User agent: ${navigator.userAgent}`,
  ];
}

function instructionList(entry, { open }) {
  return h('details', { open },
    h('summary', {}, entry.title),
    h('ol', { class: 'tips' }, entry.steps.map((step) => h('li', {}, step))),
    entry.note ? h('p', { class: 'muted' }, entry.note) : null);
}

/** Riquadro completo (Impostazioni): stato, pulsante nativo se disponibile, istruzioni, diagnosi. */
export function installCard(app) {
  const { installer, env } = app;
  const status = statusText(installer);
  const installed = installer.status === 'installata';
  const { first, items, note } = instructionsFor(env);
  const lines = diagnosticLines(app);

  const body = [
    h('p', { class: installed ? 'pos' : '' }, h('strong', {}, status.title)),
    h('p', { class: 'muted' }, status.body),
    installer.status === 'pronta'
      ? button('Installa STOKLY', { variant: 'primary', full: true, onClick: () => app.promptInstall() })
      : null,
    installer.status === 'in-corso' ? h('p', { class: 'muted', role: 'status' }, 'In attesa del browser…') : null,
  ];
  if (!installed) {
    body.push(
      h('h3', {}, 'Aggiungila alla schermata Home a mano'),
      ...items.map((entry) => instructionList(entry, { open: entry.key === first })),
      note ? h('p', { class: 'muted' }, note) : null);
  }
  body.push(
    h('p', { class: 'muted' }, STORE_NOTE),
    h('details', {},
      h('summary', {}, 'Dettagli tecnici del dispositivo'),
      h('ul', { class: 'tips tech-list' }, lines.map((line) => h('li', {}, line))),
      button('Copia questi dettagli', { small: true, onClick: () => copyWithFeedback(lines.join('\n'), 'dettagli del dispositivo') })));

  const card = section('Installa sul telefono o sul tablet', body, { className: 'card' });
  card.id = 'installa';
  return card;
}

/** Avviso nella Home: compare solo se l'app non è già installata e solo finché non lo si chiude. */
export function installBanner(app) {
  const { installer, env } = app;
  if (installer.status === 'installata' && !installer.confirmed) return null;
  if (local.get('installHintDismissed')) return null;
  const mobile = env.platform === 'ios' || env.platform === 'android';
  if (!mobile && installer.status !== 'pronta' && installer.status !== 'in-corso') return null;

  const status = statusText(installer);
  const actions = [];
  if (installer.status === 'pronta') actions.push(button('Installa', { variant: 'primary', small: true, onClick: () => app.promptInstall() }));
  if (installer.status !== 'installata' && installer.status !== 'in-corso') {
    actions.push(button(installer.status === 'pronta' ? 'Come funziona' : 'Come si fa', {
      small: true, onClick: () => app.go('/impostazioni?sezione=installa'),
    }));
  }
  if (installer.status !== 'in-corso') actions.push(button('Non ora', { small: true, variant: 'quiet', onClick: () => { local.set('installHintDismissed', true); app.refresh(); } }));
  return banner({ iconName: 'download', title: status.title, text: status.body, actions });
}
