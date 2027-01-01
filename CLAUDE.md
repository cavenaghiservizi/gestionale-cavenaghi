# Gestionale Cavenaghi Servizi

Gestionale di una ditta individuale in regime forfettario (un solo utente, Marcos).
Rispondi sempre in italiano e spiega i passaggi in modo semplice: Marcos non è uno sviluppatore.

## Come è fatto

- **Dati:** il foglio Google "Gestionale Cavenaghi Servizi". Ogni tabella è una scheda
  (Clienti, Articoli, Rapporti, Fatture, PrimaNota, …) con la colonna `id` per prima.
- **Motore:** `apps-script/Codice.gs`, script legato al foglio. Crea le schede (`installa`),
  fa il backup notturno e risponde all'app con `doPost` (azioni `ping`, `leggi`, `scrivi`,
  `numera`), protetto da una chiave salvata nelle proprietà dello script.
- **App:** `docs/`, web app installabile in JavaScript semplice, senza framework e senza
  compilazione. Tiene i dati in `localStorage` e mette in coda le modifiche fatte offline.
  La cartella si chiama `docs/` perché è quella che GitHub Pages pubblica.
  - `docs/app.js`: schermate e sincronizzazione.
  - `docs/calcoli.js`: funzioni pure (totali, bollo, rivalsa, fattura elettronica XML, conti,
    puntamento parabola, LNB, canali). Non tocca né la pagina né la rete: si prova in `test/calcoli.test.js`.
  - `docs/dati-utili.js`: tabelle delle frequenze SAT e DTT della sezione Utili (si aggiornano qui).
- **Guide:** `guida/` (installazione e ambiente di sviluppo).

## Comandi

```
npm test               # test del motore su un finto foglio Google (test/finto-google.js) e dei calcoli dell'app
npm run prova          # app + finto foglio su http://localhost:8765, stampa la chiave di prova
npm run gas:push       # carica apps-script/ nel progetto Apps Script (clasp)
npm run gas:rilascia   # test + push + aggiorna l'app web (l'indirizzo /exec non cambia)
```

## Regole

- Nel repository non vanno mai dati dei clienti, chiavi, token o l'indirizzo `/exec`.
  `.clasp.json` e `.deployment-id` restano solo sul PC (sono in `.gitignore`).
- Negli esempi e nei test usa solo nomi inventati.
- Prima di `gas:rilascia` i test devono passare. Non lanciare `clasp push` senza che
  Marcos lo abbia chiesto: sovrascrive il codice che gira sul foglio vero.
- Una nuova tabella o colonna si aggiunge in `SCHEMA` dentro `Codice.gs`; `installa` aggiunge
  le colonne mancanti senza toccare i dati. Non rinominare né togliere colonne esistenti.
  Dopo il rilascio le schede si aggiornano da sole alla prima chiamata dell'app
  (`aggiornaSchemaSeServe_`); **Gestionale → Installa o aggiorna** dal foglio resta come alternativa.
- Se l'app ha bisogno di un motore più nuovo, alza `MOTORE_MINIMO` in `docs/app.js`: finché il
  motore è vecchio le sezioni nuove mostrano "Serve aggiornare il motore".
- Il numero delle fatture lo assegna solo il motore (azione `numera`, sotto blocco): l'app non può
  scrivere `numero` e `anno` di `Fatture` (`CAMPI_RISERVATI`) né eliminare una fattura numerata.
  Una fattura senza numero è una bozza. I preventivi invece si numerano nell'app, anche offline.
- Ogni calcolo nuovo dell'app va in `docs/calcoli.js` con il suo test, non dentro `app.js`.
- Le funzioni di `Codice.gs` che finiscono con `_` usano i servizi Google; quelle senza sono
  pure e si provano in `test/`. Ogni modifica al motore va accompagnata da un test.
- A ogni modifica dell'app cambia `VERSIONE` in `docs/sw.js`, altrimenti i telefoni
  continuano a usare i file vecchi. A ogni modifica del motore cambia `VERSIONE` in `Codice.gs`.
- L'app parla con il motore con POST `text/plain` (evita il preflight CORS di Apps Script).
- Tutto il testo che l'utente vede è in italiano; anche nomi di tabelle, colonne e funzioni.
- Stampa di preventivi e fatture (`stampaDocumento` in `docs/app.js`, regole `@media print` in fondo a
  `docs/style.css`): segue i modelli di carta di Marcos, cioè preventivo con titoli rossi e logo, fattura
  come la copia di cortesia che ha sempre mandato ai clienti. Il logo è `docs/icons/logo-documenti.jpg`.
  I dati della ditta e le note del preventivo arrivano dalle impostazioni, mai dal codice. Niente colonna
  IVA sui preventivi. I modelli originali (con dati veri) non vanno nel repository.
- Aspetto dell'app: Material Design 3. I colori (chiaro e scuro) sono le variabili in cima a
  `docs/style.css`; le icone sono disegni SVG nell'elenco `ICONE` di `docs/app.js` (niente emoji,
  niente caratteri o icone scaricati da internet: l'app deve aprirsi offline).

## Regole fiscali già decise

- Forfettario: niente IVA sui documenti, il prezzo di vendita è quello finale.
- Articoli: `prezzo_vendita` e `costo_acquisto` sono gli importi con l'IVA al 22% compresa (quello che paga
  il cliente e quello che paga Marcos). Nella scheda dell'articolo ci sono due campi collegati, "IVA esente" e
  "IVA 22%": scrivendo in uno si calcola l'altro (`conIva`, `senzaIva` in `calcoli.js`). Nel foglio si salva
  solo quello con IVA; quello senza IVA si ricalcola ogni volta, non ha una colonna.
- Rivalsa INPS 4% solo per i clienti azienda (da confermare col commercialista).
- Bollo da 2 € sopra 77,47 €, anche nei rapporti per gli intermediari.
- Prezzo per gli intermediari (ditte che passano il lavoro) deciso caso per caso.
- Sconto sul totale (es. 20% alle ditte): si toglie dalla somma delle voci; rivalsa e bollo si calcolano su
  quello che resta. Nell'XML è una riga negativa di tipo `SC`, mai uno sconto a livello di documento.
- Fatture: prima XML da caricare a mano su "Fatture e Corrispettivi", poi invio con Openapi.
  Modello: regime RF19, natura N2.2, numerazione "FPR n/aa". La rivalsa va nell'XML come cassa
  TC22, il bollo addebitato come riga N2.2 più `DatiBollo`. L'XML va controllato con lo schema
  ufficiale FatturaPA 1.2.3 quando si cambia `fatturaXml`.
- Limiti del forfettario: sono impostazioni (`soglia_iva` 85.000, `soglia_redditi` 100.000 dal 2027,
  da confermare col commercialista), non numeri fissi nel codice. Conta quello che si incassa nell'anno.

## Piano

Vedi la tabella in `README.md`. Fatte le fasi 1–4 e 6 e la sezione Utili.
Prossime: rapporti di lavoro con firma (fase 5) e invio delle fatture con Openapi (fase 7).
