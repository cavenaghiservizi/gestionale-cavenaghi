# Gestionale Cavenaghi Servizi

Gestionale di una ditta individuale in regime forfettario (un solo utente, Marcos).
Rispondi sempre in italiano e spiega i passaggi in modo semplice: Marcos non è uno sviluppatore.

## Come è fatto

- **Dati:** il foglio Google "Gestionale Cavenaghi Servizi". Ogni tabella è una scheda
  (Clienti, Articoli, Rapporti, Fatture, PrimaNota, …) con la colonna `id` per prima.
- **Motore:** `apps-script/Codice.gs`, script legato al foglio. Crea le schede (`installa`),
  fa il backup notturno e risponde all'app con `doPost` (azioni `ping`, `leggi`, `scrivi`),
  protetto da una chiave salvata nelle proprietà dello script.
- **App:** `docs/`, web app installabile in JavaScript semplice, senza framework e senza
  compilazione. Tiene i dati in `localStorage` e mette in coda le modifiche fatte offline.
  La cartella si chiama `docs/` perché è quella che GitHub Pages pubblica.
- **Guide:** `guida/` (installazione e ambiente di sviluppo).

## Comandi

```
npm test               # test del motore su un finto foglio Google (test/finto-google.js)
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
  Dopo il rilascio Marcos deve lanciare dal foglio **Gestionale → Installa o aggiorna**.
- Le funzioni di `Codice.gs` che finiscono con `_` usano i servizi Google; quelle senza sono
  pure e si provano in `test/`. Ogni modifica al motore va accompagnata da un test.
- A ogni modifica dell'app cambia `VERSIONE` in `docs/sw.js`, altrimenti i telefoni
  continuano a usare i file vecchi. A ogni modifica del motore cambia `VERSIONE` in `Codice.gs`.
- L'app parla con il motore con POST `text/plain` (evita il preflight CORS di Apps Script).
- Tutto il testo che l'utente vede è in italiano; anche nomi di tabelle, colonne e funzioni.
- Aspetto dell'app: Material Design 3. I colori (chiaro e scuro) sono le variabili in cima a
  `docs/style.css`; le icone sono disegni SVG nell'elenco `ICONE` di `docs/app.js` (niente emoji,
  niente caratteri o icone scaricati da internet: l'app deve aprirsi offline).

## Regole fiscali già decise

- Forfettario: niente IVA sui documenti, il prezzo di vendita è quello finale.
- Rivalsa INPS 4% solo per i clienti azienda (da confermare col commercialista).
- Bollo da 2 € sopra 77,47 €, anche nei rapporti per gli intermediari.
- Prezzo per gli intermediari (ditte che passano il lavoro) deciso caso per caso.
- Fatture: prima XML da caricare a mano su "Fatture e Corrispettivi", poi invio con Openapi.
  Modello: regime RF19, natura N2.2, numerazione "FPR n/aa".

## Piano

Vedi la tabella in `README.md`. Prossima fase: spesa e incasso rapido (tabella `PrimaNota`).
