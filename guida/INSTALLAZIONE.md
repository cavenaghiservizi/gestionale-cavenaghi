# Installazione

Servono circa 10 minuti, una volta sola. Tutti i passaggi della parte A vanno fatti
con l'account Google **cavenaghiservizi@gmail.com**, che è il proprietario del foglio.

Questa è la strada manuale, con copia e incolla. Se usi Cursor e `clasp`, segui invece
[SVILUPPO.md](SVILUPPO.md): le parti A e B qui sotto sono sostituite dai suoi punti 4 e 5.

## A. Il motore nel foglio Google

1. Apri il foglio **Gestionale Cavenaghi Servizi**.
2. Menu **Estensioni → Apps Script**. Si apre l'editor con un file `Codice.gs`.
3. Cancella tutto quello che c'è in `Codice.gs` e incolla al suo posto il contenuto di
   [`apps-script/Codice.gs`](../apps-script/Codice.gs) (su GitHub usa il pulsante "Copy raw file").
4. Premi il dischetto **Salva**. In alto a sinistra dai un nome al progetto, per esempio "Gestionale".
5. Nel menu a tendina delle funzioni scegli **installa** e premi **Esegui**.
6. Google chiede l'autorizzazione: scegli l'account cavenaghiservizi, poi
   **Avanzate → Apri Gestionale (non sicuro) → Consenti**. L'avviso compare perché lo script è
   tuo e non è stato verificato da Google: è normale.
7. Aspetta che finisca (circa un minuto). Torna al foglio e ricarica la pagina: trovi le nuove
   schede blu (Clienti, Articoli, Rapporti, …) e il menu **Gestionale**.

Cosa ha fatto `installa`:

- una copia di sicurezza del file nella cartella Drive "Gestionale Cavenaghi - Backup";
- le nuove schede, con i dati copiati da Privati, Aziendali, Magazzino, Lavori, Windows11 e data;
- un backup automatico ogni notte (tiene gli ultimi 30).

Le schede vecchie non vengono toccate. Si può rilanciare `installa` senza rischi: non duplica nulla.

## B. L'indirizzo per l'app

1. Nell'editor Apps Script premi **Esegui il deployment → Nuovo deployment**.
2. Dall'ingranaggio scegli il tipo **Applicazione web**.
3. Imposta **Esegui come: Me** e **Utenti autorizzati: Chiunque**.
4. Premi **Esegui il deployment** e copia l'**URL dell'applicazione web** (finisce con `/exec`).

"Chiunque" significa che l'indirizzo è raggiungibile senza login Google, ma senza la chiave
dell'app non risponde nulla. La chiave la vedi dal foglio, menu **Gestionale → Mostra la chiave dell'app**.
Trattala come una password; se la perdi o la vuoi cambiare usa **Gestionale → Cambia la chiave dell'app**.

## C. L'app sul telefono

1. Apri l'indirizzo dell'app con Chrome sul telefono.
2. Incolla l'URL del punto B e la chiave, poi premi **Collega**.
3. Dal menu di Chrome scegli **Aggiungi a schermata Home** (o **Installa app**).

Sul PC è uguale: apri l'indirizzo con Chrome e premi l'icona di installazione nella barra dell'indirizzo.

## Aggiornare il motore

Quando cambia `Codice.gs`: incolla la nuova versione nell'editor, salva, lancia di nuovo `installa`,
poi **Esegui il deployment → Gestisci deployment → matita → Versione: Nuova versione → Esegui il deployment**.
L'URL resta lo stesso.

## Se qualcosa va storto

- **Ripristinare i dati:** nella cartella "Gestionale Cavenaghi - Backup" c'è una copia per ogni notte.
  In più, dal foglio: **File → Cronologia versioni**.
- **L'app dice "Chiave non valida":** ricopia la chiave dal menu Gestionale e ricollega dall'app (Altro → Ricollega).
- **Modifiche a mano nel foglio:** puoi cambiare i valori delle righe. Non rinominare le schede blu,
  non cambiare la riga di intestazione e non toccare la colonna `id`.
