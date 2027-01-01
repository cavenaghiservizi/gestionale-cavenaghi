# Ambiente di sviluppo: Cursor, Claude Code e clasp

Con questo ambiente modifichi il gestionale dal PC con Claude Code dentro Cursor e carichi
il motore nel foglio Google da terminale con `clasp`, senza copia e incolla.

Ci sono due account diversi, non confonderli:

| Dove | Account |
|---|---|
| GitHub, Google (foglio, clasp) | cavenaghiservizi@gmail.com |
| Claude Code | il tuo account Claude personale (piano Max) |

## 1. Programmi (una volta sola)

1. Installa [Git per Windows](https://git-scm.com/download/win) lasciando le opzioni proposte.
2. Installa [Node.js](https://nodejs.org/) versione LTS (22 o successiva).
3. Installa [Cursor](https://cursor.com/) se non l'hai già.
4. Apri Cursor, poi **Terminal → New Terminal** e controlla:

   ```
   git --version
   node --version
   ```

   Se uno dei due non viene riconosciuto, chiudi e riapri Cursor.
5. Usa il terminale **Command Prompt**, non PowerShell: con PowerShell `npm` e `npx` possono
   fermarsi con l'errore "running scripts is disabled on this system". Premi Ctrl+Shift+P,
   scrivi **Terminal: Select Default Profile**, scegli **Command Prompt** e apri un nuovo terminale.
   I comandi di questa guida sono scritti per Command Prompt.

## 2. Scarica il progetto

Nel terminale di Cursor:

```
cd %USERPROFILE%\Documents
git clone https://github.com/cavenaghiservizi/gestionale-cavenaghi.git
```

Si apre il browser per l'accesso a GitHub: entra con l'account **cavenaghiservizi**.
Poi in Cursor: **File → Open Folder** e scegli `Documents\gestionale-cavenaghi`.
Nel terminale (che ora è dentro la cartella del progetto):

```
npm install
npm test
```

`npm test` deve finire con `fail 0`.

## 3. Claude Code in Cursor

1. In Cursor apri **Extensions** (Ctrl+Shift+X), cerca **Claude Code** (autore Anthropic) e premi **Install**.
2. Apri un file qualsiasi e premi l'icona arancione di Claude in alto a destra.
3. Scegli **Claude.ai subscription** e completa l'accesso nel browser con il tuo account Claude personale.

Claude Code legge da solo il file `CLAUDE.md` del progetto, dove ci sono le regole del gestionale.

## 4. Collega clasp al foglio (una volta sola)

1. Con l'account cavenaghiservizi apri <https://script.google.com/home/usersettings> e attiva **API Google Apps Script**.
2. Apri il foglio "Gestionale Cavenaghi Servizi", menu **Estensioni → Apps Script**.
   Se è la prima volta, questo crea il progetto dello script.
3. Nell'editor: ingranaggio **Impostazioni progetto** → copia l'**ID script**.
4. Nel terminale di Cursor:

   ```
   npx clasp login
   ```

   Nel browser scegli **cavenaghiservizi@gmail.com** e consenti.
5. Crea il collegamento: copia `.clasp.json.example` in `.clasp.json` e sostituisci
   `INCOLLA_QUI_L_ID_SCRIPT` con l'ID copiato al punto 3.

   ```
   copy .clasp.json.example .clasp.json
   ```

6. Controlla e carica il motore:

   ```
   npx clasp show-file-status
   npm run gas:push
   ```

   Il primo comando deve elencare solo `Codice.gs` e `appsscript.json`.

Non usare `clasp clone-script` né `clasp pull` in questa cartella: scaricherebbero il file
vuoto creato da Google sopra il codice del gestionale.

## 5. Prima installazione nel foglio

1. `npm run gas:apri` apre l'editor Apps Script. Ricarica la pagina se era già aperta.
2. Scegli la funzione **installa**, premi **Esegui** e autorizza
   (**Avanzate → Apri Gestionale (non sicuro) → Consenti**).
3. Nel foglio compaiono le schede blu e il menu **Gestionale**.
4. Crea l'app web, una volta sola:

   ```
   npx clasp create-deployment -d "Gestionale"
   ```

   Il comando stampa un ID che comincia con `AKfycb…`. Salvalo in un file `.deployment-id`
   nella cartella del progetto (una sola riga). L'indirizzo per l'app è:

   ```
   https://script.google.com/macros/s/ID_DEL_DEPLOYMENT/exec
   ```

5. La chiave dell'app la trovi nel foglio: **Gestionale → Mostra la chiave dell'app**.

Se aprendo l'indirizzo `/exec` nel browser non vedi `{"ok":true,…}`, apri nell'editor
**Esegui il deployment → Gestisci deployment** e controlla che ci sia scritto
"Esegui come: Me" e "Utenti autorizzati: Chiunque".

## 6. Il lavoro di tutti i giorni

1. Chiedi la modifica a Claude Code nel pannello di Cursor.
2. Provala in locale: `npm run prova`, poi apri <http://localhost:8765> e usa indirizzo e
   chiave stampati nel terminale. Qui i dati sono finti, non tocchi il foglio vero.
3. Pubblica il motore: `npm run gas:rilascia` (fa i test, carica il codice e aggiorna l'app web).
4. Se sono cambiate le schede non devi fare niente: si aggiornano da sole la prima volta che apri l'app.
   (Se preferisci, puoi sempre lanciare dal foglio **Gestionale → Installa o aggiorna**.)
5. Salva su GitHub: chiedi a Claude Code "fai il commit e il push". L'app sul telefono si
   aggiorna da sola quando il codice arriva sul ramo `main`.

## File che restano solo sul tuo PC

`.clasp.json`, `.deployment-id` e le credenziali di clasp (`.clasprc.json` nella tua cartella
utente) non finiscono su GitHub. Se cambi PC, ripeti i punti 4 e 5.4 (senza creare un nuovo
deployment: riusa l'ID che vedi con `npx clasp list-deployments`).
