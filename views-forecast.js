// STOKLY — Previsioni: stime semplici fatte solo con i dati reali dell'utente.
// I numeri veri e quelli previsti sono sempre separati (barre piene = reali, barre a righe = previsione).
// Nessuna previsione è presentata come una certezza o come una promessa di guadagno.

import {
  capitalize, formatMoney, formatNumber, joinSales, monthLabel,
} from './core.js';
import { FORECAST_MIN_MONTHS, FORECAST_MIN_SALES, buildForecast } from './forecast.js';
import {
  barChart, emptyState, h, linkButton, pageHeader, section, statGrid, tone,
} from './ui.js';

const longMonth = (key) => capitalize(monthLabel(key, { long: true }));

const plural = (n, one, many) => `${formatNumber(n)} ${n === 1 ? one : many}`;

function progressRow(label, done, needed) {
  const reached = done >= needed;
  const text = `${label}: ${formatNumber(done)}, ne servono almeno ${formatNumber(needed)}${reached ? ' (soglia raggiunta)' : ''}`;
  return h('div', { class: 'progress-row' },
    h('p', { class: 'progress-text' }, text),
    h('progress', { class: 'progress-bar', max: needed, value: Math.min(done, needed), 'aria-label': text }));
}

function introCard() {
  return h('p', { class: 'card forecast-intro' },
    'Le previsioni usano solo le tue vendite e le tue spese di prima, con calcoli semplici fatti qui sul dispositivo. '
    + 'Sono stime, non promesse di guadagno: il futuro può andare diversamente. '
    + 'I numeri già successi sono sempre separati da quelli solo previsti.');
}

/** Barre dei mesi veri (piene), del mese in corso (chiaro, non finito) e, se c'è, della previsione (a righe). */
function chartData(forecast, pick, forecastValue) {
  const data = forecast.months.map((m) => ({
    label: monthLabel(m.key), longLabel: longMonth(m.key), cents: pick(m),
  }));
  const current = forecast.currentMonth;
  data.push({
    label: monthLabel(forecast.currentKey),
    longLabel: `${longMonth(forecast.currentKey)} (in corso, non finito)`,
    cents: pick(current),
    muted: true,
  });
  if (forecastValue) {
    data.push({
      label: monthLabel(forecast.nextMonthKey),
      longLabel: longMonth(forecast.nextMonthKey),
      cents: forecastValue.expectedCents,
      low: forecastValue.lowCents,
      high: forecastValue.highCents,
      forecast: true,
    });
  }
  return data;
}

function legend(withForecast) {
  return h('ul', { class: 'chart-legend' },
    h('li', {}, h('span', { class: 'swatch swatch-real', 'aria-hidden': 'true' }), 'Mesi finiti (dati reali)'),
    h('li', {}, h('span', { class: 'swatch swatch-open', 'aria-hidden': 'true' }), 'Mese in corso (reale, non ancora finito)'),
    withForecast ? h('li', {}, h('span', { class: 'swatch swatch-forecast', 'aria-hidden': 'true' }), 'Previsione (stima, con intervallo osservato)') : null);
}

function insufficientView({ forecast, currency, header }) {
  const { progress } = forecast;
  const hasSales = progress.sales > 0 || forecast.currentMonth.count > 0;
  return h('div', { class: 'view view-forecast' },
    header,
    introCard(),
    section('Dati non ancora sufficienti', [
      h('p', {}, `Per darti una stima servono almeno ${plural(FORECAST_MIN_MONTHS, 'mese completo', 'mesi completi')} di attività e ${plural(FORECAST_MIN_SALES, 'vendita', 'vendite')} in quei mesi. `
        + 'Il mese in corso non conta finché non è finito, perché è incompleto.'),
      progressRow('Mesi completi', progress.months, progress.neededMonths),
      progressRow('Vendite nei mesi completi', progress.sales, progress.neededSales),
      h('p', { class: 'muted' }, 'Continua a registrare le vendite: quando i dati bastano la stima compare da sola e si aggiorna a ogni nuova vendita. Finché non bastano, STOKLY non mostra nessun numero previsto.'),
    ], { className: 'card' }),
    hasSales
      ? section('Quello che hai fatto finora (dati reali)', [
        barChart({
          currency, title: 'Profitto netto per mese, dati reali', column: 'Profitto netto',
          data: chartData(forecast, (m) => m.netProfitCents, null),
        }),
        legend(false),
      ], { className: 'card' })
      : emptyState({
        iconName: 'trend',
        title: 'Ancora nessuna vendita',
        text: 'Registra la prima vendita per iniziare a costruire il tuo storico.',
        actions: [linkButton('Registra una vendita', '#/vendite/nuova', { variant: 'primary', iconName: 'plus' })],
      }));
}

function rangeText(value, currency) {
  return `tra ${formatMoney(value.lowCents, currency)} e ${formatMoney(value.highCents, currency)}`;
}

const VARIABILITY = {
  bassa: 'bassa: i mesi passati sono stati simili, quindi la stima è meno incerta',
  media: 'media: i mesi passati sono stati abbastanza diversi tra loro',
  alta: 'alta: i mesi passati sono stati molto diversi, quindi la stima è molto incerta',
};

export function forecastView({ app }) {
  const { products, sales, expenses, prefs } = app.data;
  const currency = prefs.currency;
  const header = pageHeader({
    title: 'Previsioni',
    subtitle: 'Stime semplici dai tuoi dati',
    onBack: () => app.back('/dashboard'),
  });
  const forecast = buildForecast(joinSales(sales, products), expenses);
  if (forecast.status !== 'ok') return insufficientView({ forecast, currency, header });

  const { reference, progress } = forecast;
  const next = longMonth(forecast.nextMonthKey);
  const referenceText = `${longMonth(reference.fromKey)} – ${longMonth(reference.toKey)}`;

  const summary = section(`Stima per ${next}`, [
    h('p', { class: 'muted' }, 'Se il prossimo mese somiglia ai mesi passati, potresti avere circa:'),
    statGrid([
      { label: 'Profitto netto', value: `circa ${formatMoney(forecast.netProfit.expectedCents, currency)}`, className: tone(forecast.netProfit.expectedCents), note: `nei mesi passati: ${rangeText(forecast.netProfit, currency)}` },
      { label: 'Ricavi', value: `circa ${formatMoney(forecast.revenue.expectedCents, currency)}`, note: `nei mesi passati: ${rangeText(forecast.revenue, currency)}` },
      { label: 'Vendite', value: `circa ${formatNumber(forecast.salesCount.expected)}`, note: `nei mesi passati: da ${formatNumber(forecast.salesCount.low)} a ${formatNumber(forecast.salesCount.high)}` },
    ]),
    h('p', { class: 'muted' }, 'È una stima: il risultato vero può stare dentro o fuori da questi intervalli.'),
  ], { className: 'card forecast-card' });

  const threeMonths = section('Scenario dei prossimi 3 mesi', [
    h('p', { class: 'muted' }, `${longMonth(forecast.nextKeys[0])}, ${longMonth(forecast.nextKeys[1])} e ${longMonth(forecast.nextKeys[2])}: tre volte la stima di un mese. L’intervallo è largo perché prende tre mesi tutti andati al meglio o tutti al peggio.`),
    statGrid([
      { label: 'Profitto netto, 3 mesi', value: `circa ${formatMoney(forecast.threeMonths.netProfit.expectedCents, currency)}`, className: tone(forecast.threeMonths.netProfit.expectedCents), note: rangeText(forecast.threeMonths.netProfit, currency) },
      { label: 'Ricavi, 3 mesi', value: `circa ${formatMoney(forecast.threeMonths.revenue.expectedCents, currency)}`, note: rangeText(forecast.threeMonths.revenue, currency) },
    ]),
  ], { className: 'card forecast-card' });

  const current = forecast.currentMonth;
  const openMonth = section(`${longMonth(forecast.currentKey)}: finora (dato reale)`, [
    h('p', { class: 'muted' }, 'Il mese è ancora aperto: questi numeri sono veri ma parziali, non sono una previsione e non entrano nel calcolo della stima.'),
    statGrid([
      { label: 'Profitto netto finora', value: formatMoney(current.netProfitCents, currency), className: tone(current.netProfitCents) },
      { label: 'Ricavi finora', value: formatMoney(current.revenueCents, currency) },
      { label: 'Vendite finora', value: formatNumber(current.count) },
    ]),
  ], { className: 'card' });

  const charts = h('div', { class: 'columns' },
    h('div', { class: 'column' },
      section('Profitto netto: reale e previsto', [
        barChart({
          currency, title: 'Profitto netto per mese: dati reali e previsione', column: 'Profitto netto',
          data: chartData(forecast, (m) => m.netProfitCents, forecast.netProfit),
        }),
        legend(true),
      ], { className: 'card' })),
    h('div', { class: 'column' },
      section('Ricavi: reali e previsti', [
        barChart({
          currency, title: 'Ricavi per mese: dati reali e previsione', column: 'Ricavi', neutral: true,
          data: chartData(forecast, (m) => m.revenueCents, forecast.revenue),
        }),
        legend(true),
      ], { className: 'card' })));

  const basis = section('Su che cosa si basa', [
    h('dl', { class: 'facts' },
      h('div', {}, h('dt', {}, 'Periodo di riferimento'), h('dd', {}, `${referenceText} (${plural(reference.months, 'mese completo', 'mesi completi')}, ${plural(progress.sales, 'vendita', 'vendite')})`)),
      h('div', {}, h('dt', {}, 'Metodo'), h('dd', {}, 'Media dei mesi completi di riferimento: profitto netto, ricavi e numero di vendite. Il mese in corso è escluso.')),
      h('div', {}, h('dt', {}, 'Intervallo'), h('dd', {}, 'Dal mese andato peggio al mese andato meglio nel periodo di riferimento. Non è un intervallo statistico garantito.')),
      h('div', {}, h('dt', {}, 'Variabilità dei mesi passati'), h('dd', {}, VARIABILITY[forecast.variability])),
      h('div', {}, h('dt', {}, 'Tendenza'), h('dd', {}, forecast.trend.note))),
  ], { className: 'card' });

  const assumptions = section('Che cosa può cambiare il risultato', [
    h('ul', { class: 'bullets' },
      h('li', {}, 'La stima suppone che i prossimi mesi siano simili a quelli passati: nessuna crescita e nessun calo viene inventato.'),
      h('li', {}, 'Non conosce gli articoli che comprerai, i prezzi del mercato, le stagioni, le feste o le spese straordinarie.'),
      h('li', {}, 'Un solo articolo molto redditizio (o in perdita) in un mese può spostare molto la media.'),
      h('li', {}, 'Le vendite con costi ricostruiti da STOKLY 1.0.0 rendono i numeri meno precisi.'),
      h('li', {}, 'Si aggiorna da sola ogni volta che registri una vendita o una spesa.')),
    h('p', { class: 'muted' }, 'Usala per farti un’idea, non per decidere da sola quanto spendere o quanto guadagnerai.'),
  ], { className: 'card' });

  return h('div', { class: 'view view-forecast' },
    header,
    introCard(),
    h('div', { class: 'columns' },
      h('div', { class: 'column' }, summary, openMonth),
      h('div', { class: 'column' }, threeMonths)),
    h('h2', { class: 'divider-title' }, 'Reale e previsto'),
    charts,
    h('div', { class: 'columns' },
      h('div', { class: 'column' }, basis),
      h('div', { class: 'column' }, assumptions)));
}
