# STOKLY

Il gestionale gratuito per chi compra, organizza e rivende articoli usati: inventario, annunci, calcolo del profitto, vendite e report.
Si usa dal telefono come una vera app (iPhone, Android) e funziona anche senza connessione.

- Nessun account, nessun abbonamento, nessun server: i dati restano **solo sul tuo dispositivo**.
- Nessuna intelligenza artificiale e nessun servizio esterno. Il generatore di annunci lavora sul telefono con modelli di testo e regole fisse, e non inventa mai caratteristiche che non hai scritto tu.
- Italiano, euro, numeri e date all'italiana. Versione 1.0.0.

---

## Pubblicarla e installarla: 8 passi, solo con l'iPhone

Ti serve circa un quarto d'ora, una volta sola.

### 1. Scarica i file

1. Apri `STOKLY.zip` e scegli **Salva su File**.
2. Apri l'app **File**, tocca `STOKLY.zip`: l'iPhone crea la cartella `STOKLY` con **21 file** dentro.
3. Non rinominare i file e non metterli in sottocartelle.

### 2. Crea il tuo spazio su GitHub (gratis)

1. Da Safari vai su **github.com** e crea un account (o accedi se ce l'hai già).
2. Tocca **+** in alto, poi **New repository**.
3. In *Repository name* scrivi `stokly` (minuscolo, senza spazi).
4. Scegli **Public**. Serve per pubblicare gratis: nel repository ci sono solo i file dell'app, mai i tuoi dati.
5. Spunta **Add a README file** e tocca **Create repository**.

### 3. Carica i file

1. Nel repository tocca **Add file**, poi **Upload files**, poi **choose your files**.
2. Si apre il selettore dei file. Entra nella cartella `STOKLY`, tocca **Seleziona** e poi **Seleziona tutto**, quindi **Apri**.
3. Aspetta che finisca il caricamento e tocca **Commit changes**.
4. Controlla che `index.html` compaia nell'elenco del repository, non dentro una cartella.

### 4. Attiva GitHub Pages

1. Nel repository tocca **Settings** (se non lo vedi, tocca i tre puntini accanto alle schede in alto).
2. Scegli **Pages**.
3. In *Build and deployment* scegli **Deploy from a branch**, poi branch **main** e cartella **/ (root)**, e tocca **Save**.
4. Dopo uno o due minuti ricarica la pagina: in alto compare *Your site is live at* `https://TUO-NOME.github.io/stokly/`.

### 5. Apri l'app

Tocca quell'indirizzo. Se vedi un errore 404, aspetta ancora un minuto e riprova.

### 6. Installala sull'iPhone

Usa Safari (le altre app del telefono non possono aggiungere app web alla Home).

1. Apri l'indirizzo dell'app.
2. Tocca **Condividi** (il quadrato con la freccia verso l'alto).
3. Scorri e tocca **Aggiungi alla schermata Home**.
4. Lascia attivo **Apri come app web** e tocca **Aggiungi**.
5. Apri STOKLY dalla nuova icona.

> **Molto importante.** L'app sulla schermata Home ha uno spazio dati **separato** da quello di Safari.
> Inserisci i tuoi articoli solo dopo averla aperta dall'icona. Se hai già inserito dati dentro Safari,
> vai su *Altro → Impostazioni → Esporta backup*, apri l'app dall'icona e usa *Importa backup*.
> Se rimuovi l'icona dalla schermata Home, considera persi anche i dati: tieni sempre un backup.

### 7. Installala su Android

1. Apri l'indirizzo dell'app con Chrome.
2. Tocca il menu **⋮**, poi **Installa app** (oppure **Aggiungi a schermata Home**).
3. Conferma con **Installa**.

### 8. Aggiornarla

Quando ricevi una nuova versione di `STOKLY.zip`:

1. Ripeti i passi 1 e 3: carica i file con gli stessi nomi, GitHub sostituisce quelli vecchi.
2. Dopo uno o due minuti apri l'app. Compare **«È pronta una nuova versione di STOKLY»**: tocca **Aggiorna**.
3. Se non compare, vai su *Altro → Impostazioni → Controlla aggiornamenti*.

I tuoi articoli, foto e vendite non vengono toccati dagli aggiornamenti.

Se modifichi i file da solo: cambia il numero di versione in **due** posti, con lo stesso valore. In `service-worker.js` la riga `const VERSION` e in `core.js` la riga `APP_VERSION`. Senza questo il telefono non si accorge che c'è qualcosa di nuovo. Se aggiungi un file all'app, aggiungilo anche all'elenco `FILES` di `service-worker.js`.

---

## Come si usa

| Scheda | A cosa serve |
| --- | --- |
| **Home** | Profitto netto realizzato, ricavi, margine medio, valore del magazzino, grafico mensile, ultime vendite. Il **previsto** è sempre separato da ciò che hai **già incassato**. |
| **Inventario** | Articoli con foto, ricerca, filtri per categoria e stato, ordinamento. Stati: Da pubblicare, Pubblicato, Venduto, Archiviato. |
| **Crea annuncio** | Titolo, descrizione completa e breve, parole chiave e hashtag in tre stili. Si può correggere a mano e copiare con un tocco. |
| **Vendite** | Registra una vendita: l'articolo passa a *Venduto*. Se elimini la vendita, torna allo stato di prima. |
| **Altro** | Calcolatore profitto, Assistente prezzi, Assistente foto, Spese generali, Report, Impostazioni. |

Come leggere i numeri:

- **Linea piena** = soldi già incassati. **Linea tratteggiata** = stima, non ancora incassata.
- **Margine** = profitto ÷ ricavo. **ROI** = profitto ÷ costo totale sostenuto.
- **Prezzo di pareggio** = il prezzo minimo con cui non perdi nulla.
- L'Assistente prezzi non conosce i prezzi di mercato: ti fa solo i conti (aumenti e sconti) sui tuoi numeri.
- L'Assistente foto è una lista di controlli per scattare bene: non analizza le immagini.

## Backup: l'unica cosa da non dimenticare

I dati vivono nel telefono, non in un servizio online. Non c'è sincronizzazione tra dispositivi.

- Fai **Esporta backup** ogni tanto (per default l'app te lo ricorda ogni settimana) e salva il file in **File** o su iCloud Drive.
- Per spostare i dati su un altro telefono: esporta il backup sul vecchio, importalo nel nuovo.
- Il backup (JSON) contiene tutto, foto comprese. I CSV (vendite, inventario, spese) si aprono con Numbers, Excel e Fogli Google.
- Usata solo come pagina di Safari, STOKLY può perdere i dati se il sito non viene aperto per circa una settimana. Installata sulla schermata Home non ha questo limite. Per questo conviene sempre installarla.

---

## Come è stata verificata, senza giri di parole

**Provato in automatico** su una copia identica dell'app, con un browser Chromium simulato come iPhone, Android, iPad e computer:

- 15 test sui calcoli (formati numerici e valute, profitto, margine, ROI, prezzo di pareggio, ricerca, CSV, backup, generatore di annunci).
- 320 verifiche di uso reale dall'interfaccia: creare, modificare, eliminare e cercare articoli; generare annunci e copiarli negli appunti; calcolatore; vendite (creazione, modifica, eliminazione e stati dell'articolo); aggiornamento della dashboard; esportazione CSV; esportazione, ripristino e controllo dei file di backup non validi; dati demo; tema chiaro e scuro; sicurezza dei testi inseriti dall'utente.
- Dati ancora presenti dopo aver chiuso e riaperto il browser.
- Uso senza connessione, compresa l'aggiunta di articoli e vendite senza rete.
- Requisiti di installazione (manifest, icone, service worker) controllati con gli strumenti di Chrome.
- Aggiornamento a una nuova versione senza perdere i dati.
- Menu «Salva su File» di iPhone **simulato** (non quello vero).
- Nessuno scorrimento orizzontale e nessun errore in console su 7 larghezze di schermo, da 320 a 1280 pixel, in tema chiaro e scuro.

**Non provato**, perché non ho a disposizione i dispositivi:

- Safari su un iPhone vero e Chrome su un telefono Android vero.
- La pubblicazione reale su GitHub Pages e l'installazione reale sulla schermata Home.
- Il comportamento vero degli appunti, della fotocamera e del menu «Salva su File» di iOS.

Per questo qui sotto trovi una lista da spuntare sul tuo iPhone.

### Verifica manuale (circa 15 minuti)

**Installazione**
- [ ] L'indirizzo `https://TUO-NOME.github.io/stokly/` si apre in Safari.
- [ ] «Aggiungi alla schermata Home» crea l'icona blu con la «S» bianca.
- [ ] Aperta dall'icona, l'app occupa tutto lo schermo, senza barre di Safari, e rispetta tacca e barra in basso.

**Articoli**
- [ ] Crea un articolo con una foto scattata o scelta dalla galleria. La foto compare in elenco.
- [ ] Modificalo (cambia il prezzo previsto): in elenco e nella scheda il valore è aggiornato.
- [ ] Cerca con una parte del nome, e con un nome con apostrofo (cercando `levis` trovi «Levi's»).
- [ ] Filtra per categoria e per stato, cambia l'ordinamento.
- [ ] Eliminalo: prima chiede conferma, poi sparisce.

**Annunci**
- [ ] Da un articolo, tocca «Crea annuncio» e genera. Cambia stile: il testo cambia.
- [ ] Modifica a mano il titolo, poi tocca «Copia titolo» e incollalo in Note.
- [ ] Prova «Copia tutto». Controlla che non ci siano caratteristiche o condizioni che non hai inserito.

**Calcolatore**
- [ ] Acquisto 12,50, spese di acquisto 1,50, vendita 45, commissioni 10 %, spedizione 3.
      Atteso: profitto **23,50 €**, margine **52,2 %**, ROI **109,3 %**, prezzo di pareggio **18,89 €**.
- [ ] Con vendita vuota o con lettere nei campi non succede nulla di strano e compaiono messaggi chiari.

**Vendite e Home**
- [ ] Registra la vendita di un articolo: diventa *Venduto* e la Home aggiorna profitto e ricavi.
- [ ] Modifica la vendita: i numeri si aggiornano.
- [ ] Eliminala: l'articolo torna allo stato di prima e la Home si aggiorna.

**Report, esportazioni e backup**
- [ ] Apri Report: grafici e classifiche coerenti con le vendite registrate.
- [ ] Esporta il CSV vendite e aprilo in Numbers.
- [ ] Esporta il backup, scegli «Salva su File».
- [ ] In Impostazioni usa «Elimina tutti i dati» (chiede conferma), poi «Importa backup» con il file salvato: tutto torna com'era.

**Funzionamento nel tempo**
- [ ] Chiudi l'app dal selettore delle app e riaprila: i dati ci sono.
- [ ] Attiva la modalità aereo e apri l'app dall'icona: si apre, vedi l'avviso «offline» e puoi aggiungere un articolo.
- [ ] Imposta il tema Scuro, poi Automatico: l'aspetto segue il telefono.
- [ ] «Prova con dati demo»: compare la barra DEMO, i tuoi dati veri non cambiano. Tocca «Esci e cancella» sulla barra DEMO per chiuderla.

---

## Privacy e sicurezza

- Nessuna richiesta di rete verso servizi esterni: nessun tracciamento, nessuna pubblicità, nessun caricamento di font o librerie da internet.
- I testi che inserisci non vengono mai trattati come codice. L'app non usa `eval()` e una politica di sicurezza del browser (CSP) blocca qualsiasi script che non sia dell'app.
- Le operazioni che cancellano dati chiedono sempre conferma. I file CSV neutralizzano le formule che potrebbero essere eseguite da Excel.
- Il repository GitHub è pubblico, ma contiene solo il codice. I tuoi articoli, foto e vendite non lasciano mai il telefono.

## Se qualcosa non va

| Problema | Cosa fare |
| --- | --- |
| Errore 404 dopo il passo 4 | Aspetta due minuti. Controlla che `index.html` sia nella pagina principale del repository e non dentro una cartella. |
| L'app mostra ancora la vecchia versione | Chiudila e riaprila, oppure *Impostazioni → Controlla aggiornamenti*. |
| Dopo l'installazione l'app è vuota | È normale: lo spazio dati è separato da Safari (passo 6). Importa un backup. |
| «STOKLY non riesce ad aprire i dati» | Chiudi le altre schede di STOKLY ed evita la navigazione privata. |
| Il browser dice che lo spazio è finito | Esporta un backup, poi elimina le foto più pesanti dagli articoli già venduti. |

## I file

`index.html` (pagina), `boot.js` (tema all'avvio), `app.js` (navigazione e avvio), `core.js` (calcoli e formati), `database.js` (archivio sul dispositivo), `listing.js` (generatore di annunci), `demo.js` (dati di prova), `ui.js` (componenti), `views-main.js`, `views-tools.js`, `views-data.js` (schermate), `styles.css` (aspetto), `service-worker.js` (uso offline e aggiornamenti), `manifest.webmanifest` (installazione), `offline.html`, `icon.svg` e le icone PNG.

Tecnologie: HTML, CSS e JavaScript puri. Archivio dati IndexedDB, preferenze semplici in LocalStorage. Nessuna libreria esterna.
