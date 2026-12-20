# STOKLY

Il gestionale gratuito per chi compra, organizza e rivende articoli usati: inventario, annunci, calcolo del profitto, vendite, report, dashboard, storico dei prezzi e previsioni.
Si usa dal telefono come una vera app (iPhone, Android) e funziona anche senza connessione.

- Nessun account, nessun abbonamento, nessun server: i dati restano **solo sul tuo dispositivo**.
- Nessuna intelligenza artificiale e nessun servizio esterno. Il generatore di annunci lavora sul telefono con modelli di testo e regole fisse, e non inventa mai caratteristiche che non hai scritto tu.
- Italiano, euro, numeri e date all'italiana. **Versione 2.0.0.**

---

## Novità della 2.0.0

**Tre funzioni nuove** (tutte in *Altro*, o dalla scheda dell'articolo)

- **Dashboard avanzata**: ricavi, costo del venduto, profitto lordo e netto, margine e ROI per il periodo scelto, confronto con il periodo precedente e grafici mese per mese. Le cifre sono le stesse di Home e Report.
- **Storico prezzi**: nella scheda di ogni articolo, come sono cambiati nel tempo il prezzo previsto, il prezzo di acquisto e le spese di acquisto. Parte da quando usi la 2.0.0: per gli articoli già presenti c'è solo il valore di oggi, niente viene inventato.
- **Previsioni economiche**: una stima semplice dei prossimi mesi, calcolata solo sulle tue vendite e spese reali. Sotto una soglia minima di dati non mostra nessun numero (vedi [Come funzionano le previsioni](#come-funzionano-le-previsioni)).

**Dati più al sicuro**

- Il **backup** viene riletto e controllato prima di darti il file. Esiste in due versioni: *completo* (con le foto) e *leggero* (senza foto, di pochi KB).
- Prima di ogni **ripristino** e prima di ogni **aggiornamento dei dati**, STOKLY salva da sola una copia di sicurezza nel browser, e ti permette di tornare indietro.
- **Promemoria di backup** per tempo *e* per numero di modifiche; l'app dice chiaramente che i dati stanno solo in questo browser e su questo dispositivo.
- Le versioni dell'archivio sono gestite: i dati della 1.0.0 vengono aggiornati senza essere cancellati (vedi [Aggiornare da 1.0.0](#aggiornare-da-100)).

**Profitti storici fedeli**

- Ogni vendita conserva il **costo che aveva l'articolo quando l'hai venduto**: se poi cambi il prezzo di acquisto, i profitti passati non si muovono.
- Per le vendite fatte con la 1.0.0 quel costo non era stato salvato: STOKLY lo ricostruisce o lo stima e lo **segna come tale** (*ricostruito*, *stimato*, *non disponibile*), distinguendolo da quello *registrato* dalla 2.0.0 in poi.

**Altri miglioramenti**

- Aggiornamenti dell'app più affidabili: versione e impronta dei file si generano da `package.json` con un solo comando, un controllo automatico segnala le incoerenze e, quando c'è una versione nuova, compare l'avviso con il pulsante «Aggiorna».
- Installazione guidata più chiara su Android, anche sui dispositivi dove il browser non la offre.
- Messaggi d'errore sempre in italiano e comprensibili; ricerca più veloce; bozze che non si sovrascrivono per sbaglio; conferma prima di cambiare la valuta o svuotare un modulo.
- Accessibilità: uso da tastiera, etichette per i lettori di schermo, finestre con il focus gestito, aree da toccare di almeno 44 px.
- Immagini di avvio per i modelli di iPhone più diffusi.

---

## Installarla

Usa l'indirizzo con cui è pubblicata (con GitHub Pages: `https://TUO-NOME.github.io/stokly/`).

**iPhone e iPad** — usa Safari (le altre app non possono aggiungere app web alla Home):

1. Apri l'indirizzo dell'app.
2. Tocca **Condividi** (il quadrato con la freccia verso l'alto).
3. Scorri e tocca **Aggiungi alla schermata Home**.
4. Lascia attivo **Apri come app web** e tocca **Aggiungi**.
5. Apri STOKLY dalla nuova icona.

> **Molto importante.** L'app sulla schermata Home ha uno spazio dati **separato** da quello di Safari.
> Inserisci i tuoi articoli solo dopo averla aperta dall'icona. Se hai già inserito dati dentro Safari,
> vai su *Altro → Impostazioni → Backup completo*, apri l'app dall'icona e usa *Importa backup*.
> Se rimuovi l'icona dalla schermata Home, considera persi anche i dati: tieni sempre un backup.

**Android** — usa Chrome (o il browser del telefono):

1. Apri l'indirizzo dell'app.
2. Se compare il pulsante **Installa** (nella Home o in *Altro → Impostazioni → Installa sul telefono o sul tablet*), toccalo. Il browser chiede conferma.
3. Altrimenti tocca il menu **⋮** del browser, poi **Installa app** oppure **Aggiungi a schermata Home**.

STOKLY dice «installata» **solo** quando il browser lo conferma davvero (oppure quando la stai già usando come app). Se il browser non conferma, lo scrive e mostra i passaggi da fare a mano.

**Non è nel Play Store né nell'App Store, e non ne ha bisogno.** Un'app installata dal browser non ha una pagina nello store: se, nelle informazioni dell'app sul telefono, il collegamento allo store risulta vuoto o non si apre, è normale e non indica un errore di STOKLY. In *Impostazioni → Installa* trovi anche i «Dettagli tecnici del dispositivo» da copiare se qualcosa non va.

## Aggiornare da 1.0.0

I dati della 1.0.0 restano dove sono e vengono portati alla 2.0.0 al primo avvio, **senza cancellarli**. Prima di toccarli STOKLY salva una copia di sicurezza nel browser e controlla il risultato; se qualcosa non torna, li lascia come stavano.

Prima di aggiornare, fai comunque **un backup con la 1.0.0** (*Altro → Impostazioni → Esporta backup*) e conservalo in *File*: è la tua rete di sicurezza.

I file si aggiornano caricando quelli nuovi nello stesso repository, con gli stessi nomi (GitHub sostituisce i vecchi). L'indirizzo **non deve cambiare**: i dati sono legati all'indirizzo del sito. Il file `views-main.js` della 1.0.0 non esiste più nella 2.0.0: si può cancellare dal repository. Alla prima apertura la Home mostra **«I tuoi dati sono stati aggiornati alla versione 2.0»**, con il riepilogo di quante vendite hanno il costo ricostruito o stimato (finché non tocchi *Ho capito*).

Per tornare alla 1.0.0, ricarica i file della 1.0.0: i dati restano leggibili, perché la 2.0.0 non cambia la struttura dell'archivio. La 1.0.0 però non usa le informazioni nuove (costi storici delle vendite, storico prezzi): se poi riaggiorni alla 2.0.0, le vendite registrate nel frattempo risultano *stimate*. E i **backup fatti con la 2.0.0 non si possono importare nella 1.0.0**: per questo serve il backup fatto prima di aggiornare.

---

## Come si usa

| Scheda | A cosa serve |
| --- | --- |
| **Home** | Profitto netto, ricavi, margine, valore del magazzino, grafico mensile, ultime vendite. Il **previsto** è sempre separato da ciò che hai **già incassato**. |
| **Inventario** | Articoli con foto, ricerca, filtri per categoria e stato, ordinamento. Stati: Da pubblicare, Pubblicato, Venduto, Archiviato. Nella scheda: storico prezzi. |
| **Crea annuncio** | Titolo, descrizione completa e breve, parole chiave e hashtag in tre stili. Si può correggere a mano e copiare con un tocco. |
| **Vendite** | Registra una vendita: l'articolo passa a *Venduto* e la vendita conserva il costo di quel momento. Se elimini la vendita, l'articolo torna allo stato di prima. |
| **Altro** | Calcolatore, Assistente prezzi, Assistente foto, Dashboard, Previsioni, Report, Spese, Impostazioni. |

### Come leggere i numeri

- **Ricavi** = somma dei prezzi di vendita.
- **Costo del venduto** = prezzo di acquisto + spese di acquisto degli articoli venduti, **come erano al momento della vendita**.
- **Profitto lordo** = Ricavi − Costo del venduto.
- **Costi di vendita** = commissioni + spedizione + altre spese delle singole vendite.
- **Spese generali** = le voci della sezione *Spese* (imballaggi, promozioni…): ognuna conta una sola volta, nel mese della sua data.
- **Profitto netto** = Profitto lordo − Costi di vendita − Spese generali.
- **Margine netto** = Profitto netto ÷ Ricavi. Se i ricavi sono 0 € (per esempio una vendita a 0 €), il margine non esiste e si vede «—» invece di un numero senza senso. **ROI** = Profitto netto ÷ costi totali.
- **Linea piena** = soldi già incassati. **Linea tratteggiata** = stima, non ancora incassata.
- **Vendite con costo ricostruito o stimato**: sono quelle fatte con la 1.0.0. I totali le includono ma un avviso ti dice quante sono e perché non sono «verificate». Dalla modifica di una vendita puoi scegliere *Usa i costi attuali dell'articolo e segnali come verificati*, se sai che sono giusti.
- L'Assistente prezzi non conosce i prezzi di mercato: ti fa solo i conti (aumenti e sconti) sui tuoi numeri. L'Assistente foto è una lista di controlli per scattare bene: non analizza le immagini.

### Come funzionano le previsioni

- Si guardano gli **ultimi mesi completi** (al massimo 6; il mese in corso è escluso perché non è finito).
- La stima per il mese prossimo è la **media** di quei mesi. Non viene aggiunta nessuna crescita inventata. L'intervallo mostrato va dal mese peggiore al mese migliore **realmente avuti**.
- La tendenza (crescita o calo) è solo un'informazione: non viene proiettata nel futuro.
- Servono **almeno 3 mesi completi e 10 vendite**. Sotto questa soglia l'app scrive che i dati non bastano e non mostra nessun numero previsto.
- I dati reali e quelli previsti sono sempre separati (linee piene e tratteggiate, etichette diverse). Le previsioni si aggiornano da sole quando registri nuove vendite o spese.
- Sono stime, **non una promessa di guadagno**: dipendono da stagione, disponibilità di articoli, prezzi e da tutto ciò che nei tuoi dati non c'è. Non vengono usati servizi esterni né dati di mercato.

## Backup: l'unica cosa da non dimenticare

I dati vivono nel telefono, non in un servizio online. Non c'è sincronizzazione tra dispositivi e non c'è cloud.

- **Altro → Impostazioni → Backup e ripristino**: *Backup completo* (con le foto, può essere grande), *Backup leggero (senza foto)* (articoli, vendite, spese, prezzi: pochi KB), *Importa backup*. Salva il file in **File**, su iCloud Drive o su Google Drive.
- Prima di consegnarti il file, STOKLY lo rilegge e controlla che sia completo. Se qualcosa non torna, te lo dice invece di darti un file incompleto.
- Importare un backup **sostituisce** i dati di oggi: l'app mostra il confronto («oggi» contro «backup»), chiede conferma e, prima di cambiare qualcosa, salva una **copia di sicurezza automatica** da cui puoi tornare indietro (*Impostazioni → Copie di sicurezza automatiche*). Se il file non è valido o l'operazione si interrompe, i dati restano com'erano.
- I backup della 1.0.0 si importano nella 2.0.0. Quelli della 2.0.0 non si importano nella 1.0.0.
- Il **promemoria** compare nella Home quando passa il tempo scelto o quando hai fatto abbastanza modifiche dall'ultimo backup.
- Le copie di sicurezza automatiche stanno nello stesso browser dei dati: se cancelli i dati del sito spariscono anche loro. **Non sostituiscono il backup su file.**
- I CSV (vendite, inventario, spese) sono per Numbers, Excel e Fogli Google: non servono per i backup.
- I dati sono legati all'**indirizzo** dell'app (`origine`): se cambia il nome del sito o dell'account che la pubblica, il browser la tratta come un'app nuova e vuota. L'indirizzo usato è scritto in *Impostazioni → Backup e ripristino*.
- Usata solo come pagina di Safari, STOKLY può perdere i dati se il sito non viene aperto per circa una settimana. Installata sulla schermata Home non ha questo limite. Per questo conviene sempre installarla.

---

## Come è stata verificata, senza giri di parole

**Eseguito davvero**, in un ambiente di prova (Linux, Node 22, Chromium con Playwright 1.63.0, schermi simulati da telefono, tablet e computer; archivi IndexedDB veri):

| Controllo | Comando | Risultato alla consegna |
| --- | --- | --- |
| Coerenza di versione, manifest, service worker, immagini di avvio e moduli | `npm run check` | superato |
| Prove sulla logica (senza browser): formati e calcoli, economia, previsioni, ricerca, lettura a flusso dei backup, migrazioni e storico prezzi, installazione, controllo di rilascio | `npm test` | **88 su 88** superate |
| Prove nel browser: migrazione 1.0.0 → 2.0.0 (anche con il vero aggiornamento tramite service worker e il ritorno alla 1.0.0), backup e ripristino, vendite con costo storico, spese, inventario, bozze e demo, dashboard, storico prezzi, previsioni, installazione, offline e aggiornamento, prestazioni, accessibilità, ripieghi per browser vecchi | `npm run test:browser` | **92 su 92** superate |

Che cosa dicono queste prove, in concreto:

- **Migrazione**: un archivio nel formato 1.0.0 (ricostruito da un backup vero della 1.0.0 e, nelle prove più complete, scritto dal **codice 1.0.0 vero**) viene portato alla 2.0.0 senza perdere né cambiare nessun campo esistente. Dopo la migrazione la 1.0.0 riesce ancora ad aprire gli stessi dati. Se la copia di sicurezza non si può salvare, i dati non vengono toccati.
- **Aggiornamento vero**: con il service worker della 1.0.0 in uso, la pubblicazione dei file 2.0.0 offre «Aggiorna», i dati vengono migrati; ripubblicando i file 1.0.0 la 1.0.0 riparte con gli stessi dati; e riaggiornando alla 2.0.0 le vendite fatte nel frattempo risultano *stimate*, mai verificate.
- **Backup e ripristino**: andata e ritorno con archivi vuoti, piccoli, da 300 articoli e da **1000 articoli con oltre 100 MB di foto** (ripristino identico all'originale; la memoria usata resta sotto un quarto della dimensione del file; il backup leggero resta sotto 1,5 MB). File non validi (testo, vuoti, di altre app, troncati, di formato troppo nuovo) vengono rifiutati senza toccare i dati.
- **Costi storici**: vendita registrata, costo dell'articolo cambiato dopo, profitto invariato; modifica della vendita; eliminazione; vendite a 0 €; vendite prima dell'acquisto; spese generali contate una sola volta; doppio tocco sul pulsante *Salva* che salva una sola volta.
- **Novità**: dashboard con e senza dati; storico prezzi anche dopo aver chiuso e riaperto l'app; previsioni con dati insufficienti, con dati sufficienti e aggiornate dopo nuove vendite.
- **Errori**: nessun messaggio tecnico mostrato all'utente nei casi provati (import, export, archivio non apribile, operazioni fallite); il dettaglio tecnico va solo nella console degli sviluppatori.
- **Accessibilità**: controlli automatici scritti per questo progetto (titoli, riferimenti, nomi accessibili, etichette dei campi, contrasto del testo di almeno 4,5:1 in tema chiaro e scuro, finestre con focus e tasto Esc, tastiera, testo ingrandito al 150 %, «riduci movimento», aree da toccare di almeno 44 px su ogni schermata). **Non sostituiscono** una prova con VoiceOver, TalkBack o una tastiera su un dispositivo vero.
- **Prove «al contrario»**: per accertare che le prove servano davvero, sono state introdotte di proposito modifiche sbagliate al codice (per esempio un ripristino senza copia di sicurezza, un errore tecnico mostrato così com'è, un costo storico sovrascritto) e si è controllato che almeno una prova le scoprisse. Tutte quelle tentate sono state scoperte.

**Non provato**, perché non ho a disposizione i dispositivi o l'accesso:

- Safari e iPhone/iPad veri. Chromium **non è** Safari (motore WebKit): le prove dicono come si comporta il codice, non come lo mostra Safari.
- Un tablet o telefono Android vero (compreso il Huawei con Android 8 segnalato). L'invito a installare di Chrome è **simulato**; non ho potuto provare un'installazione vera.
- VoiceOver e TalkBack; la fotocamera, gli appunti e il menu «Salva su File» di iOS; le prestazioni su telefoni veri; il limite di spazio reale di Safari.
- La pubblicazione su GitHub Pages, la creazione del ramo `stokly-2.0-development` e l'esecuzione del controllo automatico `.github/workflows/ci.yml` (scritto ma **mai eseguito**).
- Le immagini di avvio su un iPhone vero: la misura è controllata dal programma, ma se iOS le userà dipende dal modello.

## Requisiti e limiti noti

- **Browser**: Safari **15.4 o successivo** su iPhone e iPad; Chrome, Edge o Firefox aggiornati altrove. Il requisito deriva dalle funzioni usate dall'app (per esempio il ricordo dei dati sul dispositivo con IndexedDB, le finestre `<dialog>`, le regole CSS moderne); **non è stato provato su ogni versione**. Dove una funzione manca ci sono dei ripieghi: finestre di conferma senza `<dialog>`, codici univoci senza `crypto.randomUUID`, avviso dopo 8 secondi se l'app non riesce ad avviarsi («probabilmente il browser è troppo vecchio»), spiegazione in italiano se il salvataggio locale non è disponibile (per esempio in navigazione privata).
- **Android 8 e dispositivi datati**: se il browser è molto vecchio, l'installazione guidata può non essere offerta. In quel caso STOKLY non finge: dice che non è disponibile e mostra come aggiungerla alla Home dal menu del browser.
- **I dati stanno in un solo posto**: questo browser, su questo dispositivo, per questo indirizzo. Non seguono il cambio di telefono, di browser o di indirizzo del sito. Su iPhone l'app sulla Home e Safari hanno memorie separate.
- **Cancellazione da parte del browser**: Safari può eliminare i dati di un sito aperto solo nel browser dopo circa una settimana senza visite (regola di Safari, non verificata da me su un dispositivo); le app installate sulla Home non hanno questo limite. Per questo l'app chiede al browser di proteggere i dati e consiglia di installarla e fare backup.
- **Sicurezza e intestazioni del sito**: GitHub Pages non permette di impostare intestazioni HTTP. La politica di sicurezza (CSP) è quindi scritta in un tag `<meta>` di `index.html`: blocca script e risorse non dell'app, ma le regole che il browser accetta solo come intestazione (`frame-ancestors`, `report-uri`, `sandbox`) non si possono usare. In pratica non si può impedire a un altro sito di incorporare le pagine di STOKLY. L'app non ha account né password, e i dati non lasciano il dispositivo.
- **Immagini di avvio**: ci sono per i modelli di iPhone elencati in `tools/make-splash.mjs` (solo verticale, sempre in tema chiaro). Su altri modelli iOS mostra la schermata di avvio normale.
- **Valuta**: cambiarla modifica solo il simbolo, non converte gli importi (l'app lo dice e chiede conferma).
- **Vendite della 1.0.0**: il costo è ricostruito o stimato, mai «verificato» finché non lo confermi tu. I totali di profitto che le includono lo segnalano.
- **Previsioni**: sono medie dei mesi passati, non modelli di mercato. Non tengono conto di stagionalità, prezzi o disponibilità.
- **Storico prezzi**: comincia con la 2.0.0; non ricostruisce modifiche fatte prima.
- **Nessun backup automatico**: l'app può ricordarti di farlo, ma non può salvare file da sola. Non c'è cloud né sincronizzazione.

---

## Privacy e sicurezza

- Nessuna richiesta di rete verso servizi esterni: nessun tracciamento, nessuna pubblicità, nessun caricamento di font o librerie da internet. Le prove e gli strumenti di sviluppo (Playwright) non fanno parte dell'app.
- I testi che inserisci non vengono mai trattati come codice. L'app non usa `eval()` e la politica di sicurezza (CSP) blocca qualsiasi script che non sia dell'app.
- Le operazioni che cancellano o sostituiscono dati chiedono sempre conferma. I file CSV neutralizzano le formule che potrebbero essere eseguite da Excel.
- Un file di backup contiene i tuoi dati personali e le tue foto: **non caricarlo mai nel repository GitHub** (che è pubblico). Il repository contiene solo il codice.

## Se qualcosa non va

| Problema | Cosa fare |
| --- | --- |
| Errore 404 dopo la pubblicazione | Aspetta due minuti. Controlla che `index.html` sia nella pagina principale del repository e non dentro una cartella. |
| L'app mostra ancora la vecchia versione | Chiudila e riaprila, oppure *Impostazioni → Informazioni → Controlla aggiornamenti*. |
| Dopo l'aggiornamento o l'installazione l'app è vuota | Controlla l'indirizzo (è scritto in *Impostazioni → Backup e ripristino*): un indirizzo diverso è un archivio diverso. Su iPhone l'app della Home ha una memoria separata da Safari. Importa il backup, oppure guarda in *Copie di sicurezza automatiche*. |
| «Backup non importato» | Il messaggio dice perché; i dati non sono stati modificati. Riprova con il file giusto. |
| «STOKLY non riesce ad aprire i dati» | Chiudi le altre schede di STOKLY ed evita la navigazione privata. |
| L'app resta sulla schermata del logo | Dopo 8 secondi compare un avviso: probabilmente il browser è troppo vecchio. Aggiornalo. |
| Android: nelle informazioni dell'app il collegamento allo store è vuoto | È normale: STOKLY non è negli store (vedi *Installarla*). |
| Il browser dice che lo spazio è finito | Fai un *Backup leggero*, poi un *Backup completo* e togli le foto più pesanti dagli articoli già venduti. |

---

## Per chi sviluppa

Tecnologie: HTML, CSS e JavaScript puri (moduli ES), IndexedDB per i dati e LocalStorage solo per preferenze semplici. **Nessuna libreria nell'app.** Per le prove serve Node.js 22 e Playwright (solo strumento di sviluppo).

**File** — la struttura è piatta di proposito: tutti i file dell'app stanno nella cartella principale, così si pubblicano e si caricano da iPhone senza sottocartelle.

| Gruppo | File |
| --- | --- |
| Pagina e avvio | `index.html`, `boot.js`, `app.js`, `release.js` (generato), `service-worker.js`, `manifest.webmanifest`, `offline.html`, `install.js`, `install-ui.js`, icone `icon*.png`, `icon.svg`, `apple-touch-icon.png` |
| Dati | `database.js`, `migrations.js`, `priceHistory.js`, `backup.js`, `backup-validate.js`, `jsonstream.js`, `safety.js`, `actions.js` |
| Calcoli | `core.js` (formati, profitto per vendita, ricerca), `economics.js` (totali), `forecast.js` |
| Schermate | `views-home.js`, `views-inventory.js`, `views-product-form.js`, `views-sales.js`, `views-data.js` (menu *Altro*, spese, report), `views-tools.js` (calcolatore, assistenti prezzi e foto, annunci), `views-dashboard.js`, `views-forecast.js`, `views-settings.js`, `views-shared.js`, `price-history-ui.js`, `economics-ui.js`, `listing.js`, `demo.js`, `ui.js`, `styles.css` |
| Fuori dall'app | `splash/` (immagini di avvio iPhone), `tools/`, `tests/`, `.github/workflows/ci.yml`, `package.json`, `.gitignore` |

**Comandi**

```
npm install                          # una sola volta: scarica Playwright
npx playwright install chromium      # una sola volta: il browser delle prove
npm run check                        # coerenza di versione, file, manifest, immagini di avvio
npm test                             # prove sulla logica
npm run test:browser                 # prove nel browser (qualche minuto)
npm run release                      # rigenera release.js dopo OGNI modifica ai file dell'app
```

La prova di migrazione con il **codice 1.0.0 vero** è facoltativa: `STOKLY_V1_DIR=/percorso/della/cartella-1.0.0 npm run test:browser`. Senza quella cartella la prova viene saltata (le altre usano comunque un backup vero della 1.0.0, in `tests/fixtures/`).

**Pubblicare una nuova versione** (solo dopo l'approvazione del proprietario)

1. Cambia `"version"` in `package.json` e, con lo stesso valore, la versione di riserva in `core.js` (il controllo si lamenta se non coincidono).
2. `npm run release` (aggiorna `release.js`: versione, impronta dei file, elenco dei file) e poi `npm run check`.
3. `npm test` e `npm run test:browser`.
4. Carica i file nel ramo di pubblicazione (con GitHub Pages: `main`). Se aggiungi un file all'app **in questa cartella**, `npm run release` lo mette da solo nell'elenco per l'uso offline.
5. Il browser dell'utente si accorge del cambiamento perché `service-worker.js` importa `release.js`: la cache si chiama `stokly-static-<versione>-<impronta>` e cambia a ogni modifica.

**Regole che non vanno rotte**: indirizzo e percorso dell'app non cambiano mai (`start_url` e `scope` restano `./`, `id` resta `/stokly/`); l'archivio IndexedDB resta alla versione 1 (così si può sempre tornare alla 1.0.0) e le migrazioni passano da `migrations.js` con copia di sicurezza; niente `unsafe-inline` o `unsafe-eval` nella CSP; nessun dato lascia il dispositivo.
