# Gestionale Cavenaghi Servizi

Gestionale per Cavenaghi Servizi: clienti, magazzino, preventivi, rapporti di lavoro,
contabilità e fatture. Si usa dal telefono (anche senza rete) e dal PC.

- **Dati:** il foglio Google "Gestionale Cavenaghi Servizi".
- **Motore:** Google Apps Script dentro il foglio ([`apps-script/Codice.gs`](apps-script/Codice.gs)).
- **App:** web app installabile, senza passaggi di compilazione ([`docs/`](docs/)).

Questo repository contiene solo codice: nessun dato dei clienti e nessuna chiave.

## Stato

| Fase | Contenuto | Stato |
|---|---|---|
| 1 | Foglio ordinato: backup, nuove schede, importazione dati | fatto |
| 2 | App base: clienti e magazzino, anche offline | fatto |
| 3 | Spesa e incasso rapido, conti dell'anno e limite del forfettario | fatto |
| 4 | Preventivi (voci dal magazzino, stampa o PDF, da preventivo a fattura) | fatto |
| 5 | Rapporti di lavoro con firma del cliente | da fare |
| 6 | Fatture con XML da caricare su "Fatture e Corrispettivi" | fatto |
| 7 | Invio fatture con Openapi | da fare |
| – | Utili: frequenze SAT e DTT, puntamento della parabola, canali e LNB | fatto |

## Installazione

- Con Cursor, Claude Code e clasp: [guida/SVILUPPO.md](guida/SVILUPPO.md)
- A mano, con copia e incolla: [guida/INSTALLAZIONE.md](guida/INSTALLAZIONE.md)

## Sviluppo

```
npm install
npm test               # test del motore (su un finto foglio Google) e dei calcoli dell'app
npm run prova          # app + finto foglio su http://localhost:8765
npm run gas:rilascia   # test, clasp push e aggiornamento dell'app web
```

A ogni rilascio dell'app va cambiata `VERSIONE` in `docs/sw.js`, altrimenti i telefoni
continuano a usare i file vecchi.
