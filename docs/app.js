/* Gestionale Cavenaghi Servizi – app (PWA).
 * Tiene una copia locale dei dati per funzionare senza rete; le modifiche
 * fatte offline restano in coda e partono appena torna la connessione.
 */
(function () {
  'use strict';

  var TABELLE = ['Clienti', 'Articoli', 'Categorie', 'Fornitori', 'Impostazioni',
    'Preventivi', 'RighePreventivo', 'Fatture', 'RigheFattura', 'PrimaNota'];
  var K = { config: 'gc.config', dati: 'gc.dati', coda: 'gc.coda', sync: 'gc.ultimaSync', motore: 'gc.motore', posto: 'gc.posto' };
  var VERSIONE_APP = '0.3';
  // Preventivi, fatture e conti hanno bisogno almeno di questa versione del motore (Codice.gs).
  var MOTORE_MINIMO = '0.2.0';
  var C = window.Calcoli;       // calcoli.js
  var UTILI = window.DATI_UTILI; // dati-utili.js

  /* ---------------- Memoria locale ---------------- */

  function leggi(chiave, predefinito) {
    try {
      var v = localStorage.getItem(chiave);
      return v ? JSON.parse(v) : predefinito;
    } catch (e) { return predefinito; }
  }
  function salva(chiave, valore) { localStorage.setItem(chiave, JSON.stringify(valore)); }

  var config = leggi(K.config, null);
  var dati = leggi(K.dati, {});
  var coda = leggi(K.coda, []);
  var ultimaSync = leggi(K.sync, null);
  var versioneMotore = leggi(K.motore, '');
  var inCorso = false;
  var promessaSync = Promise.resolve();
  var ultimoErrore = '';

  TABELLE.forEach(function (t) { if (!dati[t]) dati[t] = []; });

  /* ---------------- Utilità ---------------- */

  var $ = function (id) { return document.getElementById(id); };

  function esc(v) {
    return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function nuovoId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }

  function euro(n) {
    if (n === null || n === undefined || n === '') return '';
    return Number(n).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
  }

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  var timerAvviso;
  function avviso(testo) {
    var el = $('avviso');
    el.textContent = testo;
    el.hidden = false;
    clearTimeout(timerAvviso);
    timerAvviso = setTimeout(function () { el.hidden = true; }, 3500);
  }

  function nomeCliente(c) {
    if (c.tipo === 'azienda') return c.ragione_sociale || '(senza nome)';
    return ((c.cognome || '') + ' ' + (c.nome || '')).trim() || '(senza nome)';
  }

  /* ---------------- Icone e segni grafici ---------------- */

  // Disegni delle icone (SVG a tratto): stanno qui dentro, così l'app non scarica niente.
  var ICONE = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    persone: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    persona: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    scatola: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>',
    altro: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    cerca: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    piu: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    telefono: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.7a8.5 8.5 0 1 1 16.1-3.8z"/>',
    posta: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    mappa: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    indietro: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    freccia: '<path d="m9 18 6-6-6-6"/>',
    spunta: '<path d="M20 6 9 17l-5-5"/>',
    matita: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    cestino: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/>',
    aggiorna: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
    attenzione: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    nuvola: '<path d="M17.5 19a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 6.2 9.1 5 5 0 0 0 7 19z"/><path d="m9.5 14 2 2 3.5-3.5"/>',
    'nuvola-invio': '<path d="M17.5 19a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 6.2 9.1 5 5 0 0 0 7 19z"/><path d="M12 16.5v-5"/><path d="m9.75 13.5 2.25-2.25 2.25 2.25"/>',
    'nuvola-spenta': '<path d="M17.5 19a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 6.2 9.1 5 5 0 0 0 7 19z"/><path d="m3 3 18 18"/>',
    documento: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6"/><path d="M9 17h6"/>',
    portafoglio: '<path d="M20 7H5a2 2 0 0 1 0-4h12v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1"/><path d="M16.5 14h.01"/>',
    entrata: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8"/><path d="m8.5 12.5 3.5 3.5 3.5-3.5"/>',
    uscita: '<circle cx="12" cy="12" r="9"/><path d="M12 16V8"/><path d="m8.5 11.5 3.5-3.5 3.5 3.5"/>',
    stampa: '<path d="M6 9V3h12v6"/><rect x="6" y="14" width="12" height="7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>',
    scarica: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    condividi: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4"/><path d="m15.4 6.5-6.8 4"/>',
    parabola: '<path d="M4 10a7.3 7.3 0 0 0 10 10z"/><path d="m9 15 3-3"/><path d="M17 13a6 6 0 0 0-6-6"/><path d="M21 13A10 10 0 0 0 11 3"/>',
    ditta: '<path d="M3 21h18"/><path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16"/><path d="M9 7h2"/><path d="M13 7h2"/><path d="M9 11h2"/><path d="M13 11h2"/><path d="M10 21v-4h4v4"/>',
    tv: '<rect x="2" y="7" width="20" height="13" rx="2"/><path d="m8 2 4 5 4-5"/>',
    bussola: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    elenco: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
    copia: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    posizione: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4"/><path d="M12 18v4"/><path d="M2 12h4"/><path d="M18 12h4"/>',
    chiudi: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
  };

  function icona(nome, lato) {
    lato = lato || 24;
    return '<svg aria-hidden="true" width="' + lato + '" height="' + lato + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONE[nome] + '</svg>';
  }

  /** Le iniziali da mostrare nel cerchio accanto al nome del cliente. */
  function sigla(c) {
    var parole = nomeCliente(c).replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/);
    return ((parole[0] || '?').charAt(0) + (parole[1] || '').charAt(0)).toUpperCase();
  }

  function avatar(c, classe) {
    return '<span class="avatar' + (c.tipo === 'azienda' ? ' azienda' : '') + (classe ? ' ' + classe : '') +
      '" aria-hidden="true">' + esc(sigla(c)) + '</span>';
  }

  function vuota(v) { return v === null || v === undefined || v === ''; }

  function oggi() {
    var d = new Date();
    var due = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + due(d.getMonth() + 1) + '-' + due(d.getDate());
  }

  function dataIt(v) { return C.dataItaliana(v); }

  /** Numero scritto all'italiana, senza zeri inutili: 1.5 → "1,5". */
  function cifra(n) { return Number(n).toLocaleString('it-IT', { maximumFractionDigits: 3 }); }

  /** Valore di un'impostazione (scheda Impostazioni del foglio), sempre come testo. */
  function imp(id) {
    var r = dati.Impostazioni.find(function (x) { return x.id === id; });
    return r && !vuota(r.valore) ? String(r.valore) : '';
  }
  function impNumero(id, predefinito) { return C.numero(imp(id), predefinito); }

  /** I dati della ditta che servono sui documenti. */
  function ditta() {
    var d = {};
    ['ragione_sociale', 'titolare', 'titolare_nome', 'titolare_cognome', 'partita_iva', 'codice_fiscale', 'indirizzo', 'cap',
      'citta', 'provincia', 'telefono', 'email', 'pec', 'sito_web', 'codice_sdi', 'iban', 'banca', 'regime_fiscale'].forEach(function (k) { d[k] = imp(k); });
    return d;
  }

  function trovaCliente(id) { return id ? dati.Clienti.find(function (x) { return x.id === id; }) : null; }

  function confrontaVersioni(a, b) {
    var x = String(a || '0').split('.');
    var y = String(b || '0').split('.');
    for (var i = 0; i < 3; i++) {
      var d = (parseInt(x[i], 10) || 0) - (parseInt(y[i], 10) || 0);
      if (d) return d;
    }
    return 0;
  }

  /** Vero finché nel foglio gira un motore troppo vecchio per preventivi, fatture e conti. */
  function motoreVecchio() { return confrontaVersioni(versioneMotore, MOTORE_MINIMO) < 0; }

  /** Fa scaricare un file creato dall'app (XML della fattura, elenco per il commercialista). */
  function scaricaFile(nome, testo, tipo) {
    var url = URL.createObjectURL(new Blob([testo], { type: tipo }));
    var a = document.createElement('a');
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /** Apre il pannello di condivisione del telefono; sul PC copia il testo. */
  function condividi(testo) {
    if (navigator.share) {
      navigator.share({ text: testo }).catch(function () { /* annullato */ });
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(testo).then(function () { avviso('Testo copiato: incollalo dove vuoi.'); });
    } else {
      avviso(testo);
    }
  }

  /* ---------------- Sincronizzazione ---------------- */

  function chiama(corpo, cfg) {
    cfg = cfg || config;
    corpo.token = cfg.token;
    // text/plain evita il preflight CORS, che Apps Script non gestisce.
    return fetch(cfg.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(corpo),
      redirect: 'follow'
    }).then(function (r) {
      if (!r.ok) throw new Error('Il server ha risposto ' + r.status);
      return r.json();
    }).then(function (j) {
      if (!j.ok) throw new Error(j.errore || 'Errore sconosciuto');
      return j;
    });
  }

  function applicaLocale(op) {
    var tab = dati[op.tabella];
    var id = op.op === 'elimina' ? op.id : op.record.id;
    var i = tab.findIndex(function (r) { return r.id === id; });
    if (op.op === 'elimina') {
      if (i !== -1) tab.splice(i, 1);
    } else if (i === -1) {
      tab.push(op.record);
    } else {
      tab[i] = Object.assign({}, tab[i], op.record);
    }
  }

  /** Registra una modifica: subito in locale, poi in coda verso il foglio. */
  function registra(op) { registraTutte([op]); }

  /** Come registra, ma per più modifiche insieme (un documento con le sue righe). */
  function registraTutte(operazioni) {
    operazioni.forEach(function (op) {
      applicaLocale(op);
      coda.push(op);
    });
    salva(K.dati, dati);
    salva(K.coda, coda);
    aggiornaStato();
    sincronizza();
  }

  function sincronizza(manuale) {
    if (!config) return Promise.resolve();
    if (inCorso) return promessaSync;
    if (!navigator.onLine) {
      aggiornaStato();
      if (manuale) avviso('Sei offline: le modifiche partiranno appena torna la rete.');
      return Promise.resolve();
    }
    inCorso = true;
    ultimoErrore = '';
    aggiornaStato();

    var inviate = coda.slice();
    var invio = inviate.length
      ? chiama({ azione: 'scrivi', operazioni: inviate }).then(function (j) {
        var fallite = [];
        (j.esiti || []).forEach(function (e, i) { if (!e.ok) fallite.push(inviate[i]); });
        // Restano in coda le fallite e quelle aggiunte durante l'invio.
        coda = fallite.concat(coda.slice(inviate.length));
        salva(K.coda, coda);
        if (fallite.length) ultimoErrore = fallite.length + ' modifiche non salvate nel foglio';
      })
      : Promise.resolve();

    promessaSync = invio.then(function () {
      return chiama({ azione: 'leggi', tabelle: TABELLE });
    }).then(function (j) {
      TABELLE.forEach(function (t) { dati[t] = j.tabelle[t] || []; });
      versioneMotore = j.versione || '';
      salva(K.motore, versioneMotore);
      coda.forEach(applicaLocale); // le modifiche ancora in coda restano visibili
      ultimaSync = new Date().toISOString();
      salva(K.dati, dati);
      salva(K.sync, ultimaSync);
      if (manuale) avviso('Dati aggiornati.');
    }).catch(function (err) {
      ultimoErrore = navigator.onLine ? String(err.message || err) : '';
      if (manuale) avviso('Aggiornamento non riuscito: ' + (ultimoErrore || 'sei offline'));
    }).then(function () {
      inCorso = false;
      aggiornaStato();
      // Un modulo aperto non va ridisegnato: si perderebbe quello che si sta scrivendo.
      if (!$('modulo')) mostra();
    });
    return promessaSync;
  }

  /** Manda al foglio tutto quello che è in coda. Rifiuta se non ci riesce. */
  function svuotaCoda() {
    return sincronizza().then(function () {
      return coda.length ? sincronizza() : null;
    }).then(function () {
      if (coda.length || ultimoErrore) throw new Error(ultimoErrore || 'ci sono modifiche non ancora salvate nel foglio');
    });
  }

  function aggiornaStato() {
    var el = $('stato-sync');
    if (!config) { el.hidden = true; return; }
    el.hidden = false;
    var segno, testo, classe;
    if (inCorso) {
      segno = 'aggiorna'; testo = 'Aggiorno…'; classe = 'gira';
    } else if (!navigator.onLine) {
      segno = 'nuvola-spenta'; testo = coda.length ? 'Offline · ' + coda.length + ' in coda' : 'Offline'; classe = 'attesa';
    } else if (ultimoErrore) {
      segno = 'attenzione'; testo = 'Errore · riprova'; classe = 'errore';
    } else if (coda.length) {
      segno = 'nuvola-invio'; testo = coda.length + ' da inviare'; classe = 'attesa';
    } else {
      segno = 'nuvola'; testo = 'Aggiornato'; classe = 'ok';
    }
    // Quando la barra ha altri pulsanti (Salva, Modifica) resta solo l'icona.
    el.className = 'pillola ' + classe + (barraCompatta ? ' compatta' : '');
    el.title = testo;
    el.innerHTML = icona(segno, 18) + '<span>' + esc(testo) + '</span>';
  }

  /* ---------------- Definizione dei moduli ---------------- */

  var CAMPI_CLIENTE = [
    { sezione: 'Chi è' },
    { id: 'tipo', etichetta: 'Tipo', tipo: 'scelta', opzioni: [['privato', 'Privato'], ['azienda', 'Azienda']] },
    { id: 'nome', etichetta: 'Nome', solo: 'privato', meta: true },
    { id: 'cognome', etichetta: 'Cognome', solo: 'privato', meta: true },
    { id: 'ragione_sociale', etichetta: 'Ragione sociale', solo: 'azienda' },
    { id: 'intermediario', etichetta: 'È un intermediario (mi passa i lavori)', tipo: 'spunta', solo: 'azienda' },
    { sezione: 'Contatti' },
    { id: 'telefono', etichetta: 'Telefono', input: 'tel' },
    { id: 'email', etichetta: 'Email', input: 'email' },
    { id: 'referente', etichetta: 'Persona di riferimento', solo: 'azienda' },
    { id: 'telefono_referente', etichetta: 'Telefono referente', input: 'tel', solo: 'azienda', meta: true },
    { id: 'email_referente', etichetta: 'Email referente', input: 'email', solo: 'azienda', meta: true },
    { sezione: 'Indirizzo' },
    { id: 'indirizzo', etichetta: 'Via' },
    { id: 'civico', etichetta: 'Civico', meta: true },
    { id: 'cap', etichetta: 'CAP', modo: 'numeric', meta: true },
    { id: 'citta', etichetta: 'Città', meta: true },
    { id: 'provincia', etichetta: 'Provincia', max: 2, meta: true },
    { sezione: 'Dati per la fattura' },
    { id: 'codice_fiscale', etichetta: 'Codice fiscale' },
    { id: 'partita_iva', etichetta: 'Partita IVA', modo: 'numeric', solo: 'azienda' },
    { id: 'codice_sdi', etichetta: 'Codice SDI', max: 7, solo: 'azienda', meta: true },
    { id: 'pec', etichetta: 'PEC', input: 'email', solo: 'azienda', meta: true },
    { sezione: 'Altro' },
    { id: 'note', etichetta: 'Note', tipo: 'area' }
  ];

  var NOTA_IVA = 'Scrivi uno dei due importi: l\'altro si calcola da solo.';

  var CAMPI_ARTICOLO = [
    { sezione: 'Articolo' },
    { id: 'descrizione', etichetta: 'Descrizione', obbligatorio: true },
    { id: 'marca', etichetta: 'Marca', meta: true },
    { id: 'modello', etichetta: 'Modello', meta: true },
    { id: 'specifiche', etichetta: 'Specifiche', meta: true },
    { id: 'colore', etichetta: 'Colore', meta: true },
    { sezione: 'Categoria' },
    { id: 'categoria', etichetta: 'Categoria', elenco: 'categoria' },
    { id: 'sottocategoria', etichetta: 'Sottocategoria', elenco: 'sottocategoria', meta: true },
    { id: 'tipologia', etichetta: 'Tipologia', elenco: 'tipologia', meta: true },
    // Nel foglio resta solo il prezzo con IVA (prezzo_vendita, costo_acquisto). Il campo "IVA esente"
    // (senzaIvaDi) non si salva: si calcola dall'altro, e scrivendo in uno dei due cambia l'altro.
    { sezione: 'Prezzo di vendita', nota: NOTA_IVA },
    { id: 'prezzo_vendita_senza_iva', etichetta: 'IVA esente (€)', tipo: 'numero', meta: true, senzaIvaDi: 'prezzo_vendita' },
    { id: 'prezzo_vendita', etichetta: 'IVA 22% (€)', tipo: 'numero', meta: true },
    { sezione: 'Costo di acquisto', nota: NOTA_IVA },
    { id: 'costo_acquisto_senza_iva', etichetta: 'IVA esente (€)', tipo: 'numero', meta: true, senzaIvaDi: 'costo_acquisto' },
    { id: 'costo_acquisto', etichetta: 'IVA 22% (€)', tipo: 'numero', meta: true },
    { id: 'fornitore', etichetta: 'Fornitore', elenco: 'fornitore' },
    { id: 'note_costo', etichetta: 'Note sul costo' },
    { sezione: 'Scorte' },
    { id: 'giacenza', etichetta: 'Giacenza', tipo: 'numero', meta: true },
    { id: 'scorta_minima', etichetta: 'Scorta minima', tipo: 'numero', meta: true },
    { sezione: 'Altro' },
    { id: 'note', etichetta: 'Note', tipo: 'area' }
  ];

  var CATEGORIE_CONTI = ['Lavori e prestazioni', 'Vendita materiale', 'Fatture', 'Materiale', 'Attrezzatura', 'Carburante',
    'Telefono e internet', 'Assicurazione', 'Commercialista', 'Tasse e contributi', 'Altro'];

  function valoriElenco(nome) {
    var visti = {};
    var sorgente;
    if (nome === 'fornitore') {
      sorgente = dati.Fornitori.map(function (f) { return f.nome; })
        .concat(dati.Articoli.map(function (a) { return a.fornitore; }))
        .concat(dati.PrimaNota.map(function (m) { return m.fornitore; }));
    } else if (nome === 'categoria_conti') {
      sorgente = CATEGORIE_CONTI.concat(dati.PrimaNota.map(function (m) { return m.categoria; }));
    } else {
      sorgente = dati.Categorie.map(function (c) { return c[nome]; }).concat(dati.Articoli.map(function (a) { return a[nome]; }));
    }
    var unici = sorgente.filter(function (v) {
      if (!v || visti[v]) return false;
      visti[v] = true;
      return true;
    });
    // Le categorie dei conti restano nell'ordine scelto (prima gli incassi, poi le spese).
    return nome === 'categoria_conti' ? unici : unici.sort(function (a, b) { return a.localeCompare(b, 'it'); });
  }

  /** Importo da mettere in un campo numerico: due decimali, vuoto se manca. */
  function importoCampo(n) {
    return n === null || n === undefined || n === '' ? '' : Number(n).toFixed(2);
  }

  function htmlCampo(c, r) {
    var v = c.senzaIvaDi ? importoCampo(Calcoli.senzaIva(r[c.senzaIvaDi])) : r[c.id];
    var attr = ' id="f-' + c.id + '" name="' + c.id + '"';
    var corpo;
    if (c.tipo === 'scelta') {
      // Pulsanti affiancati, uno solo attivo. Se il valore non è fra le opzioni vale la prima,
      // come succedeva con il menu a tendina.
      var scelto = c.opzioni.some(function (o) { return o[0] === v; }) ? v : c.opzioni[0][0];
      return '<div class="segmenti" role="radiogroup" aria-label="' + esc(c.etichetta) + '" data-solo="' + (c.solo || '') + '">' +
        c.opzioni.map(function (o) {
          return '<label><input type="radio" name="' + c.id + '" value="' + esc(o[0]) + '"' +
            (scelto === o[0] ? ' checked' : '') + '><span>' + icona('spunta', 18) + esc(o[1]) + '</span></label>';
        }).join('') + '</div>';
    } else if (c.tipo === 'spunta') {
      return '<label class="spunta" data-solo="' + (c.solo || '') + '"><span class="testo">' + esc(c.etichetta) +
        '</span><input type="checkbox"' + attr + (v ? ' checked' : '') + '><span class="traccia"></span></label>';
    } else if (c.tipo === 'area') {
      corpo = '<textarea' + attr + '>' + esc(v) + '</textarea>';
    } else if (c.tipo === 'numero') {
      corpo = '<input type="number" step="any" inputmode="decimal"' + attr +
        (c.senzaIvaDi ? ' data-senza-iva-di="' + c.senzaIvaDi + '"' : '') + ' value="' + esc(v === null ? '' : v) + '">';
    } else if (c.tipo === 'data') {
      corpo = '<input type="date"' + attr + ' value="' + esc(String(v || '').slice(0, 10)) + '">';
    } else if (c.tipo === 'tendina') {
      var voci = typeof c.opzioni === 'function' ? c.opzioni() : c.opzioni;
      corpo = '<select' + attr + '>' + voci.map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (String(v || '') === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
      }).join('') + '</select>';
    } else {
      var lista = '';
      if (c.elenco) {
        lista = ' list="l-' + c.id + '"';
        corpo = '<datalist id="l-' + c.id + '">' + valoriElenco(c.elenco).map(function (o) {
          return '<option value="' + esc(o) + '">';
        }).join('') + '</datalist>';
      } else { corpo = ''; }
      corpo = '<input type="' + (c.input || 'text') + '"' + attr + lista +
        (c.modo ? ' inputmode="' + c.modo + '"' : '') + (c.max ? ' maxlength="' + c.max + '"' : '') +
        (c.obbligatorio ? ' required' : '') + ' value="' + esc(v) + '" autocomplete="off">' + corpo;
    }
    return '<div class="campo" data-solo="' + (c.solo || '') + '"><label for="f-' + c.id + '">' + esc(c.etichetta) + '</label>' + corpo +
      (c.aiuto ? '<small class="aiuto">' + esc(c.aiuto) + '</small>' : '') + '</div>';
  }

  /** Costruisce il modulo; i campi "meta" consecutivi vanno affiancati a due a due. */
  function htmlModulo(campi, r) {
    var html = '';
    var aperto = false;
    var i = 0;
    while (i < campi.length) {
      var c = campi[i];
      if (c.sezione) {
        if (aperto) html += '</fieldset>';
        html += '<fieldset><legend>' + esc(c.sezione) + '</legend>' + (c.nota ? '<p class="nota">' + esc(c.nota) + '</p>' : '');
        aperto = true;
        i++;
      } else if (c.meta && campi[i + 1] && campi[i + 1].meta && (campi[i + 1].solo || '') === (c.solo || '')) {
        html += '<div class="riga" data-solo="' + (c.solo || '') + '">' + htmlCampo(c, r) + htmlCampo(campi[i + 1], r) + '</div>';
        i += 2;
      } else {
        html += htmlCampo(c, r);
        i++;
      }
    }
    return html + (aperto ? '</fieldset>' : '');
  }

  function leggiModulo(form, campi) {
    var o = {};
    campi.forEach(function (c) {
      if (!c.id || c.senzaIvaDi) return; // i campi "IVA esente" sono solo calcolati: non si salvano
      var el = form.elements[c.id];
      if (!el) return;
      if (c.tipo === 'spunta') o[c.id] = el.checked;
      else if (c.tipo === 'numero') o[c.id] = el.value === '' ? null : Number(el.value);
      else o[c.id] = el.value.trim();
    });
    return o;
  }

  /* ---------------- Viste ---------------- */

  var vista = $('vista');
  var filtro = {
    clienti: { testo: '', tipo: '' }, articoli: { testo: '', categoria: '' },
    preventivi: { testo: '', stato: '' }, fatture: { testo: '', stato: '' }, conti: { testo: '', tipo: '' }
  };
  var ultimiDocumenti = 'preventivi'; // quale elenco apre la scheda "Documenti"
  var barraCompatta = false;

  /** Titolo e pulsanti della barra in alto. opz.azioni: pulsanti a destra; opz.titoloNascosto:
   *  il titolo resta solo per i lettori di schermo (lo mostra già la pagina, più in grande). */
  function intestazione(titolo, indietro, opz) {
    opz = opz || {};
    $('titolo').textContent = titolo;
    $('titolo').classList.toggle('solo-lettori', !!opz.titoloNascosto);
    $('indietro').hidden = !indietro;
    $('indietro').onclick = function () { location.hash = indietro; };
    $('azioni-barra').innerHTML = opz.azioni || '';
    barraCompatta = !!opz.azioni;
  }

  function pulsanteModifica(href) {
    return '<a class="icona" href="' + esc(href) + '" aria-label="Modifica" title="Modifica">' + icona('matita') + '</a>';
  }

  function vistaConfigurazione() {
    intestazione('Collega il foglio');
    $('schede').hidden = true;
    vista.innerHTML =
      '<div class="benvenuto"><h2>Primo avvio</h2>' +
      '<p>Inserisci l\'indirizzo e la chiave che trovi nel foglio Google, menu <b>Gestionale</b>. ' +
      'Servono una sola volta su questo dispositivo.</p></div>' +
      '<form id="f-config">' +
      '<div class="campo"><label for="c-url">Indirizzo dell\'app web (finisce con /exec)</label>' +
      '<input id="c-url" type="url" inputmode="url" required placeholder="https://script.google.com/macros/s/…/exec" value="' + esc(config ? config.url : '') + '"></div>' +
      '<div class="campo"><label for="c-token">Chiave dell\'app</label>' +
      '<input id="c-token" type="password" required autocomplete="off" value="' + esc(config ? config.token : '') + '"></div>' +
      '<div class="errore-campo" id="c-errore"></div>' +
      '<div class="azioni"><button class="bottone pieno" id="c-invia">Collega</button></div>' +
      '</form>';
    $('f-config').onsubmit = function (ev) {
      ev.preventDefault();
      var nuova = { url: $('c-url').value.trim(), token: $('c-token').value.trim() };
      if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(nuova.url) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(nuova.url)) {
        $('c-errore').textContent = 'L\'indirizzo deve iniziare con https://script.google.com/ e finire con /exec.';
        return;
      }
      $('c-invia').disabled = true;
      $('c-errore').textContent = '';
      chiama({ azione: 'ping' }, nuova).then(function () {
        config = nuova;
        salva(K.config, config);
        location.hash = '#/home';
        mostra();
        sincronizza(true);
      }).catch(function (err) {
        $('c-invia').disabled = false;
        $('c-errore').textContent = 'Collegamento non riuscito: ' + (err.message || err);
      });
    };
  }

  function sottoScorta(a) {
    return a.scorta_minima !== null && a.scorta_minima !== '' && a.scorta_minima !== undefined &&
      Number(a.giacenza || 0) <= Number(a.scorta_minima);
  }

  function rigaDaFare(href, segno, nome, sotto, lato) {
    return '<li><a href="' + href + '"><span class="tondo">' + icona(segno) + '</span><div class="principale"><b>' + esc(nome) + '</b><small>' +
      esc(sotto) + '</small></div>' + (lato ? '<div class="lato">' + esc(lato) + '</div>' : '') +
      '<span class="freccia">' + icona('freccia') + '</span></a></li>';
  }

  function vistaHome() {
    intestazione('Cavenaghi Servizi');
    var scarsi = dati.Articoli.filter(sottoScorta);
    var vecchio = motoreVecchio();
    var adesso = new Date();
    var r = C.riepilogoAnno(dati.PrimaNota, adesso.getFullYear());
    var mese = r.mesi[adesso.getMonth()];

    var daFare = '';
    if (!vecchio) {
      var bozze = dati.Fatture.filter(function (f) { return !f.numero; });
      var daInviare = dati.Fatture.filter(function (f) { return f.numero && (!f.stato_sdi || f.stato_sdi === 'scartata'); });
      var aperte = fattureDaIncassare().filter(function (f) { return f.stato_sdi; });
      var scadute = aperte.filter(function (f) { return statoDocumento('fatture', f).codice === 'scaduta'; });
      var inAttesa = dati.Preventivi.filter(function (p) { return p.stato === 'inviato'; });
      var plurale = function (n, uno, tanti) { return n + ' ' + (n === 1 ? uno : tanti); };
      if (daInviare.length) daFare += rigaDaFare('#/fatture?stato=da_inviare', 'documento', plurale(daInviare.length, 'fattura da inviare', 'fatture da inviare'), 'Vanno caricate su Fatture e Corrispettivi', euro(somma(daInviare, 'totale')));
      if (bozze.length) daFare += rigaDaFare('#/fatture?stato=bozza', 'matita', plurale(bozze.length, 'fattura in bozza', 'fatture in bozza'), 'Ancora senza numero', euro(somma(bozze, 'totale')));
      if (aperte.length) daFare += rigaDaFare('#/fatture?stato=da_incassare', 'entrata', plurale(aperte.length, 'fattura da incassare', 'fatture da incassare'), scadute.length ? plurale(scadute.length, 'è scaduta', 'sono scadute') : 'Nessuna scaduta', euro(somma(aperte, 'totale')));
      if (inAttesa.length) daFare += rigaDaFare('#/preventivi?stato=inviato', 'chat', plurale(inAttesa.length, 'preventivo in attesa', 'preventivi in attesa'), 'Inviati, il cliente non ha ancora risposto', euro(somma(inAttesa, 'totale')));
    }

    vista.innerHTML =
      '<div class="scorciatoie">' +
      scorciatoia('entrata', 'Incasso', '#/conti/nuovo/entrata') + scorciatoia('uscita', 'Spesa', '#/conti/nuovo/uscita') +
      scorciatoia('documento', 'Preventivo', '#/preventivi/nuovo') + scorciatoia('documento', 'Fattura', '#/fatture/nuova') +
      '</div>' +
      (vecchio ? htmlMotoreVecchio() :
        '<div class="griglia">' +
        '<a class="riquadro valore primario" href="#/conti"><b>' + esc(euro(mese.entrate)) + '</b><small>Incassato a ' + MESI[adesso.getMonth()].toLowerCase() + '</small></a>' +
        '<a class="riquadro valore terziario" href="#/conti"><b>' + esc(euro(r.ricavi)) + '</b><small>Incassato nel ' + adesso.getFullYear() + '</small></a>' +
        '</div>') +
      (daFare ? '<div class="carta"><h2 class="grande">Da fare</h2><ul class="elenco">' + daFare + '</ul></div>' : '') +
      (scarsi.length
        ? '<div class="carta"><h2 class="grande">Sotto scorta minima<span class="conteggio">' + scarsi.length + '</span></h2>' +
          '<ul class="elenco">' + scarsi.slice(0, 5).map(rigaScorta).join('') + '</ul></div>'
        : '') +
      '<div class="griglia">' +
      '<a class="riquadro" href="#/clienti">' + icona('persone') + '<b>' + dati.Clienti.length + '</b><small>Clienti</small></a>' +
      '<a class="riquadro" href="#/articoli">' + icona('scatola') + '<b>' + dati.Articoli.length + '</b><small>Articoli a magazzino</small></a>' +
      '</div>';
    if (vecchio) $('riprova-motore').onclick = function () { sincronizza(true); };
  }

  function rigaCliente(c) {
    var sotto = [c.citta, c.telefono].filter(Boolean).join(' · ');
    return '<li><a href="#/clienti/' + esc(c.id) + '">' + avatar(c) +
      '<div class="principale"><b>' + esc(nomeCliente(c)) + '</b><small>' + esc(sotto) + '</small></div>' +
      (c.tipo === 'azienda' ? '<span class="etichetta">' + (c.intermediario ? 'Intermediario' : 'Azienda') + '</span>' : '') +
      '</a></li>';
  }

  /** Il campo di ricerca e i filtri in cima agli elenchi. */
  function htmlRicerca(etichetta, segnaposto, testo, id) {
    return '<label class="ricerca">' + icona('cerca') + '<input id="' + (id || 'cerca') + '" type="search" aria-label="' + esc(etichetta) +
      '" placeholder="' + esc(segnaposto) + '" value="' + esc(testo) + '"></label>';
  }

  function htmlFiltro(attributo, valore, nome, attivo) {
    return '<button ' + attributo + '="' + esc(valore) + '"' + (attivo ? ' class="attivo" aria-pressed="true"' : ' aria-pressed="false"') + '>' +
      (attivo ? icona('spunta', 18) : '') + esc(nome) + '</button>';
  }

  function vistaClienti() {
    intestazione('Clienti');
    var f = filtro.clienti;
    vista.innerHTML =
      htmlRicerca('Cerca clienti', 'Cerca per nome, città, telefono…', f.testo) +
      '<div class="filtri" id="filtri">' +
      [['', 'Tutti'], ['privato', 'Privati'], ['azienda', 'Aziende']].map(function (o) {
        return htmlFiltro('data-tipo', o[0], o[1], f.tipo === o[0]);
      }).join('') + '</div>' +
      '<ul class="elenco" id="elenco"></ul>' +
      '<a class="fab" href="#/clienti/nuovo">' + icona('piu') + 'Nuovo cliente</a>';

    function riempi() {
      var q = norm(f.testo);
      var righe = dati.Clienti.filter(function (c) {
        if (f.tipo && c.tipo !== f.tipo) return false;
        return !q || norm([nomeCliente(c), c.nome, c.citta, c.telefono, c.email, c.partita_iva, c.referente].join(' ')).indexOf(q) !== -1;
      }).sort(function (a, b) { return nomeCliente(a).localeCompare(nomeCliente(b), 'it'); });
      $('elenco').innerHTML = righe.length ? righe.map(rigaCliente).join('')
        : '<li class="vuoto">' + (dati.Clienti.length ? 'Nessun cliente trovato.' : 'Ancora nessun cliente.') + '</li>';
    }
    $('cerca').oninput = function () { f.testo = this.value; riempi(); };
    $('filtri').onclick = function (ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      f.tipo = b.dataset.tipo;
      vistaClienti();
    };
    riempi();
  }

  function rigaDato(etichetta, valore, href) {
    if (valore === null || valore === undefined || valore === '') return '';
    var v = href ? '<a href="' + esc(href) + '">' + esc(valore) + '</a>' : esc(valore);
    return '<dt>' + esc(etichetta) + '</dt><dd>' + v + '</dd>';
  }

  function telPulito(t) { return String(t || '').replace(/[^\d+]/g, ''); }

  function linkWhatsApp(t) {
    var n = telPulito(t).replace(/^\+/, '').replace(/^00/, '');
    if (!n) return '';
    if (n.length <= 10) n = '39' + n; // numero italiano senza prefisso
    return 'https://wa.me/' + n;
  }

  function vistaCliente(id) {
    var c = dati.Clienti.find(function (x) { return x.id === id; });
    if (!c) { location.hash = '#/clienti'; return; }
    intestazione(nomeCliente(c), '#/clienti', {
      titoloNascosto: true,
      azioni: pulsanteModifica('#/clienti/' + c.id + '/modifica')
    });
    var indirizzo = [[c.indirizzo, c.civico].filter(Boolean).join(' '), [c.cap, c.citta, c.provincia ? '(' + c.provincia + ')' : ''].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    var tel = c.telefono || c.telefono_referente;
    var contatti = rigaContatto('telefono', c.telefono, 'Telefono') + rigaContatto('posta', c.email, 'Email') +
      rigaContatto('mappa', indirizzo, 'Indirizzo') + rigaContatto('persona', c.referente, 'Referente') +
      rigaContatto('telefono', c.telefono_referente, 'Telefono referente') +
      rigaContatto('posta', c.email_referente, 'Email referente');
    var fattura = rigaDato('Codice fiscale', c.codice_fiscale) + rigaDato('Partita IVA', c.partita_iva) +
      rigaDato('Codice SDI', c.codice_sdi) + rigaDato('PEC', c.pec);
    vista.innerHTML =
      '<div class="testata">' + avatar(c, 'grande') + '<div><h2>' + esc(nomeCliente(c)) + '</h2><div class="etichette">' +
      '<span class="etichetta">' + (c.tipo === 'azienda' ? 'Azienda' : 'Privato') + '</span>' +
      (c.tipo === 'azienda' && c.intermediario ? '<span class="etichetta">Intermediario</span>' : '') +
      '</div></div></div>' +
      '<div class="scorciatoie">' +
      (tel ? scorciatoia('telefono', 'Chiama', 'tel:' + telPulito(tel)) +
        scorciatoia('chat', 'WhatsApp', linkWhatsApp(tel), true) : '') +
      (c.email ? scorciatoia('posta', 'Email', 'mailto:' + c.email) : '') +
      (indirizzo ? scorciatoia('mappa', 'Mappa', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(indirizzo), true) : '') +
      '</div>' +
      '<div class="carta"><h2>Contatti</h2>' +
      (contatti ? '<ul class="righe">' + contatti + '</ul>' : '<p class="nota">Ancora da compilare.</p>') + '</div>' +
      '<div class="carta"><h2>Dati per la fattura</h2>' +
      (fattura ? '<dl class="dati">' + fattura + '</dl>' : '<p class="nota">Ancora da compilare.</p>') + '</div>' +
      (c.note ? '<div class="carta"><h2>Note</h2><p class="testo-libero">' + esc(c.note) + '</p></div>' : '') +
      (motoreVecchio() ? '' : htmlStoriaCliente(c));
  }

  /** Preventivi, fatture e incassi di un cliente, con i pulsanti per farne di nuovi. */
  function htmlStoriaCliente(c) {
    var miei = function (tabella) { return dati[tabella].filter(function (x) { return x.cliente_id === c.id; }); };
    var blocco = function (titolo, tipo) {
      var righe = miei(DOC[tipo].tabella).sort(ordinaDocumenti);
      return righe.length ? '<div class="carta"><h2>' + titolo + '</h2><ul class="elenco">' +
        righe.slice(0, 20).map(function (d) { return rigaDocumento(tipo, d, true); }).join('') + '</ul></div>' : '';
    };
    var incassi = miei('PrimaNota').filter(function (m) { return m.tipo !== 'uscita'; });
    return '<div class="azioni">' +
      '<a class="bottone tonale" href="#/preventivi/nuovo?cliente=' + esc(c.id) + '">' + icona('piu', 18) + 'Preventivo</a>' +
      '<a class="bottone tonale" href="#/fatture/nuova?cliente=' + esc(c.id) + '">' + icona('piu', 18) + 'Fattura</a></div>' +
      blocco('Preventivi', 'preventivi') + blocco('Fatture', 'fatture') +
      (incassi.length ? '<div class="carta"><h2>Incassi</h2><p class="nota">' + incassi.length + (incassi.length === 1 ? ' incasso' : ' incassi') +
        ' per un totale di ' + esc(euro(somma(incassi, 'importo'))) + '.</p></div>' : '');
  }

  /** Pulsante rotondo con l'icona e il nome sotto (Chiama, WhatsApp, …). */
  function scorciatoia(segno, nome, href, fuori) {
    return '<a href="' + esc(href) + '"' + (fuori ? ' target="_blank" rel="noopener"' : '') + '>' +
      '<span class="cerchio">' + icona(segno) + '</span>' + esc(nome) + '</a>';
  }

  /** Riga con icona, valore e sotto il nome del dato. Vuota se il valore manca. */
  function rigaContatto(segno, valore, nome) {
    if (vuota(valore)) return '';
    return '<li>' + icona(segno) + '<div class="principale">' + esc(valore) + '<small>' + esc(nome) + '</small></div></li>';
  }

  function vistaModulo(opz) {
    var nuovo = !opz.record;
    var r = opz.record || opz.predefinito;
    // "Salva" sta nella barra in alto: resta a portata di dito anche con la tastiera aperta.
    intestazione(nuovo ? opz.titoloNuovo : (opz.titolo || 'Modifica'), opz.indietro, {
      azioni: '<button class="bottone pieno" type="submit" form="modulo">Salva</button>'
    });
    vista.innerHTML = '<form id="modulo" novalidate>' + htmlModulo(opz.campi, r) +
      '<div class="errore-campo" id="m-errore" role="alert"></div>' +
      (nuovo || opz.senzaElimina ? '' : '<div class="azioni"><button class="bottone pericolo" type="button" id="elimina">' +
        icona('cestino', 18) + 'Elimina</button></div>') +
      '</form>';
    var form = $('modulo');

    function mostraSolo() {
      var tipo = form.elements.tipo ? form.elements.tipo.value : '';
      form.querySelectorAll('[data-solo]').forEach(function (el) {
        var solo = el.dataset.solo;
        el.hidden = !!solo && solo !== tipo;
      });
    }
    form.onchange = function (ev) { if (ev.target.name === 'tipo') mostraSolo(); };
    mostraSolo();

    // Campi collegati "IVA esente" e "IVA 22%": scrivendo in uno si ricalcola l'altro.
    form.oninput = function (ev) {
      var campo = ev.target;
      if (campo.dataset.senzaIvaDi) {
        form.elements[campo.dataset.senzaIvaDi].value = importoCampo(Calcoli.conIva(campo.value));
      } else if (campo.name) {
        var senza = form.querySelector('[data-senza-iva-di="' + campo.name + '"]');
        if (senza) senza.value = importoCampo(Calcoli.senzaIva(campo.value));
      }
    };

    form.onsubmit = function (ev) {
      ev.preventDefault();
      var valori = leggiModulo(form, opz.campi);
      var errore = opz.valida(valori);
      if (errore) {
        $('m-errore').textContent = errore;
        avviso(errore); // l'errore è in fondo al modulo: l'avviso si vede comunque
        return;
      }
      var record = Object.assign({}, r, valori);
      if (opz.salva) {
        opz.salva(record); // salvataggio fatto dalla schermata (es. i dati della ditta)
      } else {
        if (nuovo) record.id = nuovoId();
        registra({ op: 'salva', tabella: opz.tabella, record: record });
      }
      avviso('Salvato.');
      location.hash = opz.dopo(record);
    };
    if (!nuovo && !opz.senzaElimina) {
      $('elimina').onclick = function () {
        if (!confirm(opz.confermaElimina)) return;
        // opz.altreModifiche: quello che va sistemato insieme (es. la fattura torna "da incassare").
        registraTutte([{ op: 'elimina', tabella: opz.tabella, id: r.id }].concat(opz.altreModifiche ? opz.altreModifiche(r) : []));
        avviso('Eliminato.');
        location.hash = opz.indietroElenco;
      };
    }
  }

  function vistaModuloCliente(id) {
    var c = id ? dati.Clienti.find(function (x) { return x.id === id; }) : null;
    if (id && !c) { location.hash = '#/clienti'; return; }
    vistaModulo({
      tabella: 'Clienti', campi: CAMPI_CLIENTE, record: c,
      predefinito: { tipo: 'privato', nazione: 'Italia', intermediario: false },
      titoloNuovo: 'Nuovo cliente',
      indietro: c ? '#/clienti/' + c.id : '#/clienti', indietroElenco: '#/clienti',
      confermaElimina: 'Eliminare questo cliente?',
      dopo: function (r) { return '#/clienti/' + r.id; },
      valida: function (v) {
        if (v.tipo === 'azienda') {
          if (!v.ragione_sociale) return 'Scrivi la ragione sociale.';
          v.nome = ''; v.cognome = '';
        } else {
          if (!v.nome && !v.cognome) return 'Scrivi almeno il nome o il cognome.';
          v.ragione_sociale = ''; v.intermediario = false;
        }
        v.provincia = v.provincia.toUpperCase();
        v.codice_fiscale = v.codice_fiscale.toUpperCase();
        v.codice_sdi = v.codice_sdi.toUpperCase();
        v.partita_iva = v.partita_iva.replace(/^IT/i, '').replace(/\s/g, '');
        if (v.partita_iva && !/^\d{11}$/.test(v.partita_iva)) return 'La partita IVA deve avere 11 cifre.';
        if (v.codice_sdi && !/^[A-Z0-9]{6,7}$/.test(v.codice_sdi)) return 'Il codice SDI ha 7 caratteri (6 per gli enti pubblici).';
        return '';
      }
    });
  }

  /** Il quadratino con la giacenza: rosso quando l'articolo è sotto la scorta minima. */
  function htmlQuantita(a) {
    var g = vuota(a.giacenza) ? '—' : Number(a.giacenza);
    return '<span class="quantita' + (sottoScorta(a) ? ' bassa' : '') + '" title="Giacenza">' +
      '<span class="solo-lettori">Giacenza </span>' + esc(g) + '</span>';
  }

  function rigaArticolo(a) {
    var sotto = [a.marca, a.modello, a.categoria].filter(Boolean).join(' · ');
    return '<li><a href="#/articoli/' + esc(a.id) + '">' + htmlQuantita(a) +
      '<div class="principale"><b>' + esc(a.descrizione || '(senza descrizione)') + '</b><small>' +
      (sottoScorta(a) ? '<span class="testo-allarme">Scorta bassa</span>' + (sotto ? ' · ' : '') : '') + esc(sotto) + '</small></div>' +
      '<div class="lato">' + esc(euro(a.prezzo_vendita)) + '</div></a></li>';
  }

  /** Riga della Home per gli articoli sotto scorta: dice anche qual è il minimo. */
  function rigaScorta(a) {
    var sotto = ['Minimo ' + Number(a.scorta_minima), a.categoria].filter(Boolean).join(' · ');
    return '<li><a href="#/articoli/' + esc(a.id) + '">' + htmlQuantita(a) +
      '<div class="principale"><b>' + esc(a.descrizione || '(senza descrizione)') + '</b><small>' + esc(sotto) + '</small></div>' +
      '<span class="freccia">' + icona('freccia') + '</span></a></li>';
  }

  function vistaArticoli() {
    intestazione('Magazzino');
    var f = filtro.articoli;
    var categorie = valoriElenco('categoria');
    vista.innerHTML =
      htmlRicerca('Cerca articoli', 'Cerca per descrizione, marca…', f.testo) +
      '<div class="filtri" id="filtri">' + htmlFiltro('data-cat', '', 'Tutte', !f.categoria) +
      categorie.map(function (c) {
        return htmlFiltro('data-cat', c, c, f.categoria === c);
      }).join('') + '</div>' +
      '<ul class="elenco" id="elenco"></ul>' +
      '<a class="fab" href="#/articoli/nuovo">' + icona('piu') + 'Nuovo articolo</a>';

    function riempi() {
      var q = norm(f.testo);
      var righe = dati.Articoli.filter(function (a) {
        if (f.categoria && a.categoria !== f.categoria) return false;
        return !q || norm([a.descrizione, a.marca, a.modello, a.specifiche, a.tipologia, a.sottocategoria, a.fornitore].join(' ')).indexOf(q) !== -1;
      }).sort(function (a, b) { return String(a.descrizione).localeCompare(String(b.descrizione), 'it'); });
      var mostrati = righe.slice(0, 200);
      $('elenco').innerHTML = righe.length
        ? mostrati.map(rigaArticolo).join('') +
          (righe.length > mostrati.length ? '<li class="vuoto">Altri ' + (righe.length - mostrati.length) + ' articoli: affina la ricerca.</li>' : '')
        : '<li class="vuoto">' + (dati.Articoli.length ? 'Nessun articolo trovato.' : 'Magazzino vuoto.') + '</li>';
    }
    $('cerca').oninput = function () { f.testo = this.value; riempi(); };
    $('filtri').onclick = function (ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      f.categoria = b.dataset.cat;
      vistaArticoli();
    };
    riempi();
  }

  function vistaArticolo(id) {
    var a = dati.Articoli.find(function (x) { return x.id === id; });
    if (!a) { location.hash = '#/articoli'; return; }
    intestazione(a.descrizione || 'Articolo', '#/articoli', {
      titoloNascosto: true,
      azioni: pulsanteModifica('#/articoli/' + a.id + '/modifica')
    });
    var margine = a.prezzo_vendita !== null && a.prezzo_vendita !== '' && a.costo_acquisto !== null && a.costo_acquisto !== ''
      ? Number(a.prezzo_vendita) - Number(a.costo_acquisto) : null;
    var scheda = rigaDato('Marca', a.marca) + rigaDato('Modello', a.modello) + rigaDato('Specifiche', a.specifiche) + rigaDato('Colore', a.colore) +
      rigaDato('Categoria', [a.categoria, a.sottocategoria, a.tipologia].filter(Boolean).join(' › '));
    var costi = rigaDato('Prezzo IVA esente', euro(Calcoli.senzaIva(a.prezzo_vendita))) +
      rigaDato('Prezzo IVA 22%', euro(a.prezzo_vendita)) +
      rigaDato('Costo IVA esente', euro(Calcoli.senzaIva(a.costo_acquisto))) +
      rigaDato('Costo IVA 22%', euro(a.costo_acquisto)) + rigaDato('Margine', margine === null ? '' : euro(margine)) +
      rigaDato('Fornitore', a.fornitore) + rigaDato('Note sul costo', a.note_costo) +
      rigaDato('Scorta minima', a.scorta_minima === null || a.scorta_minima === undefined ? '' : a.scorta_minima);
    vista.innerHTML =
      '<div class="testata"><div><h2>' + esc(a.descrizione || 'Articolo') + '</h2><div class="etichette">' +
      (a.categoria ? '<span class="etichetta">' + esc(a.categoria) + '</span>' : '') +
      (sottoScorta(a) ? '<span class="etichetta allarme">Scorta bassa</span>' : '') +
      '</div></div></div>' +
      '<div class="griglia">' +
      '<div class="riquadro valore primario"><b>' + esc(euro(a.prezzo_vendita) || '—') + '</b><small>Prezzo di vendita</small></div>' +
      '<div class="riquadro valore ' + (sottoScorta(a) ? 'allarme' : 'terziario') + '"><b>' + esc(vuota(a.giacenza) ? '—' : Number(a.giacenza)) + '</b><small>Giacenza</small></div>' +
      '</div>' +
      '<div class="carta"><h2>Articolo</h2>' +
      (scheda ? '<dl class="dati">' + scheda + '</dl>' : '<p class="nota">Ancora da compilare.</p>') + '</div>' +
      '<div class="carta"><h2>Prezzi e costi</h2>' +
      (costi ? '<dl class="dati">' + costi + '</dl>' : '<p class="nota">Ancora da compilare.</p>') + '</div>' +
      (a.note ? '<div class="carta"><h2>Note</h2><p class="testo-libero">' + esc(a.note) + '</p></div>' : '');
  }

  function vistaModuloArticolo(id) {
    var a = id ? dati.Articoli.find(function (x) { return x.id === id; }) : null;
    if (id && !a) { location.hash = '#/articoli'; return; }
    vistaModulo({
      tabella: 'Articoli', campi: CAMPI_ARTICOLO, record: a, predefinito: {},
      titoloNuovo: 'Nuovo articolo',
      indietro: a ? '#/articoli/' + a.id : '#/articoli', indietroElenco: '#/articoli',
      confermaElimina: 'Eliminare questo articolo?',
      dopo: function (r) { return '#/articoli/' + r.id; },
      valida: function (v) {
        if (!v.descrizione) return 'Scrivi la descrizione.';
        if (v.prezzo_vendita !== null && v.prezzo_vendita < 0) return 'Il prezzo non può essere negativo.';
        if (v.costo_acquisto !== null && v.costo_acquisto < 0) return 'Il costo non può essere negativo.';
        return '';
      }
    });
  }

  /* ---------------- Finestre (scelte e conferme) ---------------- */

  var finestra = $('finestra');

  /** Apre una finestra sopra la pagina. Con opz.suOk compare "Conferma": se suOk ritorna un testo, è un errore da mostrare. */
  function apriFinestra(titolo, corpo, opz) {
    opz = opz || {};
    finestra.innerHTML = '<form method="dialog" novalidate><h2>' + esc(titolo) + '</h2><div class="corpo">' + corpo + '</div>' +
      '<div class="errore-campo" role="alert"></div><div class="azioni">' +
      '<button class="bottone" type="button" data-chiudi>' + (opz.suOk ? 'Annulla' : 'Chiudi') + '</button>' +
      (opz.suOk ? '<button class="bottone pieno" type="submit">' + esc(opz.conferma || 'Conferma') + '</button>' : '') +
      '</div></form>';
    var form = finestra.querySelector('form');
    form.onsubmit = function (ev) {
      ev.preventDefault();
      var errore = opz.suOk ? opz.suOk(form) : '';
      if (errore) { form.querySelector('.errore-campo').textContent = errore; return; }
      finestra.close();
    };
    form.querySelector('[data-chiudi]').onclick = function () { finestra.close(); };
    finestra.showModal();
    return form;
  }

  /** Elenco con ricerca da cui scegliere una voce (un cliente, un articolo). voci: [{ id, testo, sotto, lato }] */
  function scegli(titolo, voci, fatto) {
    var form = apriFinestra(titolo, htmlRicerca('Cerca', 'Cerca…', '', 'cerca-scelta') + '<ul class="elenco scelte"></ul>');
    var lista = form.querySelector('.scelte');
    function riempi(q) {
      var trovate = voci.filter(function (v) { return !q || norm(v.testo + ' ' + (v.sotto || '')).indexOf(q) !== -1; });
      lista.innerHTML = trovate.length
        ? trovate.slice(0, 60).map(function (v) {
          return '<li><button type="button" data-id="' + esc(v.id) + '"><div class="principale"><b>' + esc(v.testo) + '</b><small>' +
            esc(v.sotto || '') + '</small></div>' + (v.lato ? '<span class="lato">' + esc(v.lato) + '</span>' : '') + '</button></li>';
        }).join('') + (trovate.length > 60 ? '<li class="vuoto">Altre ' + (trovate.length - 60) + ' voci: affina la ricerca.</li>' : '')
        : '<li class="vuoto">Nessun risultato.</li>';
    }
    $('cerca-scelta').oninput = function () { riempi(norm(this.value)); };
    lista.onclick = function (ev) {
      var b = ev.target.closest('button[data-id]');
      if (!b) return;
      finestra.close();
      fatto(b.dataset.id);
    };
    riempi('');
    // Niente tastiera aperta finché non serve cercare: il fuoco va alla finestra, non al campo.
    finestra.setAttribute('tabindex', '-1');
    finestra.focus();
  }

  function vociClienti() {
    return dati.Clienti.slice().sort(function (a, b) { return nomeCliente(a).localeCompare(nomeCliente(b), 'it'); }).map(function (c) {
      return { id: c.id, testo: nomeCliente(c), sotto: [c.tipo === 'azienda' ? 'Azienda' : 'Privato', c.citta].filter(Boolean).join(' · ') };
    });
  }

  /** Avviso mostrato al posto di preventivi, fatture e conti finché il motore nel foglio è quello vecchio. */
  function htmlMotoreVecchio() {
    return '<div class="carta"><h2 class="grande">' + icona('attenzione') + 'Serve aggiornare il motore</h2>' +
      '<p class="nota">Questa sezione salva dati nuovi nel foglio Google, e il motore installato nel foglio è ancora quello vecchio' +
      (versioneMotore ? ' (versione ' + esc(versioneMotore) + ')' : '') + '. Dal PC, nella cartella del progetto, lancia ' +
      '<code>npm run gas:rilascia</code> e poi premi qui sotto.</p>' +
      '<div class="azioni"><button class="bottone pieno" id="riprova-motore">' + icona('aggiorna', 18) + 'Ho aggiornato: riprova</button></div></div>';
  }

  function seMotoreVecchio(titolo, indietro) {
    if (!motoreVecchio()) return false;
    intestazione(titolo, indietro);
    vista.innerHTML = htmlMotoreVecchio();
    $('riprova-motore').onclick = function () { sincronizza(true); };
    return true;
  }

  /* ---------------- Documenti: preventivi e fatture ---------------- */

  var DOC = {
    preventivi: { tabella: 'Preventivi', righe: 'RighePreventivo', chiave: 'preventivo_id', nome: 'Preventivo', nuovo: 'Nuovo preventivo', hashNuovo: '#/preventivi/nuovo' },
    fatture: { tabella: 'Fatture', righe: 'RigheFattura', chiave: 'fattura_id', nome: 'Fattura', nuovo: 'Nuova fattura', hashNuovo: '#/fatture/nuova' }
  };
  var STATI_PREVENTIVO = [['bozza', 'Bozza'], ['inviato', 'Inviato'], ['accettato', 'Accettato'], ['rifiutato', 'Rifiutato']];
  var CLASSE_STATO = { bozza: '', inviato: 'attesa', accettato: 'ok', rifiutato: 'spenta', da_inviare: 'attesa', scartata: 'allarme',
    incassata: 'ok', scaduta: 'allarme', da_incassare: 'attesa' };
  var NOME_STATO_FATTURA = { bozza: 'Bozza', da_inviare: 'Da inviare', scartata: 'Scartata', incassata: 'Incassata', scaduta: 'Scaduta', da_incassare: 'Da incassare' };

  function righeDi(tipo, id) {
    var def = DOC[tipo];
    return dati[def.righe].filter(function (r) { return r[def.chiave] === id; })
      .sort(function (a, b) { return (a.ordine || 0) - (b.ordine || 0); });
  }

  function nomeDelCliente(d) {
    var c = trovaCliente(d.cliente_id);
    return c ? nomeCliente(c) : (d.cliente_nome || '(senza cliente)');
  }

  /** Lo stato di un documento in una parola: { codice, nome, classe } */
  function statoDocumento(tipo, d) {
    var codice;
    if (tipo === 'preventivi') {
      codice = d.stato || 'bozza';
      var voce = STATI_PREVENTIVO.filter(function (s) { return s[0] === codice; })[0];
      return { codice: codice, nome: voce ? voce[1] : codice, classe: CLASSE_STATO[codice] || '' };
    }
    if (!d.numero) codice = 'bozza';
    else if (d.stato_sdi === 'scartata') codice = 'scartata';
    else if (!d.stato_sdi) codice = 'da_inviare';
    else if (d.data_incasso) codice = 'incassata';
    else if (d.scadenza && String(d.scadenza).slice(0, 10) < oggi()) codice = 'scaduta';
    else codice = 'da_incassare';
    return { codice: codice, nome: NOME_STATO_FATTURA[codice], classe: CLASSE_STATO[codice] };
  }

  function titoloDocumento(tipo, d) {
    if (tipo === 'preventivi') return 'Preventivo ' + (d.numero || '');
    return d.numero ? 'Fattura ' + d.numero : 'Fattura in bozza';
  }

  /** Una fattura già mandata allo SdI non si modifica più (se serve, si fa una nota di credito). */
  function fatturaChiusa(f) { return !!f.numero && !!f.stato_sdi && f.stato_sdi !== 'scartata'; }

  function htmlStato(st) { return '<span class="etichetta ' + st.classe + '">' + esc(st.nome) + '</span>'; }

  /** Riga di un elenco di documenti. Nella scheda del cliente (senzaNome) il titolo è il numero. */
  function rigaDocumento(tipo, d, senzaNome) {
    var numero = tipo === 'preventivi' ? 'n. ' + (d.numero || '—') : (d.numero || 'Bozza');
    var sotto = [senzaNome ? '' : numero, dataIt(d.data), d.oggetto].filter(Boolean).join(' · ');
    return '<li><a href="#/' + tipo + '/' + esc(d.id) + '"><span class="tondo">' + icona('documento') + '</span>' +
      '<div class="principale"><b>' + esc(senzaNome ? titoloDocumento(tipo, d) : nomeDelCliente(d)) + '</b><small>' + esc(sotto) + '</small></div>' +
      '<div class="lato colonna">' + esc(euro(d.totale)) + htmlStato(statoDocumento(tipo, d)) + '</div></a></li>';
  }

  function ordinaDocumenti(a, b) {
    var da = String(a.data || ''), db = String(b.data || '');
    if (da !== db) return da < db ? 1 : -1;
    return C.pesoNumero(b.numero) - C.pesoNumero(a.numero);
  }

  function htmlLinguette(attiva) {
    return '<div class="linguette" role="tablist">' +
      [['preventivi', 'Preventivi'], ['fatture', 'Fatture']].map(function (l) {
        return '<a role="tab" href="#/' + l[0] + '"' + (l[0] === attiva ? ' class="attiva" aria-selected="true"' : ' aria-selected="false"') + '>' +
          esc(l[1]) + '<span class="conta">' + dati[DOC[l[0]].tabella].length + '</span></a>';
      }).join('') + '</div>';
  }

  function vistaDocumenti(tipo) {
    if (seMotoreVecchio('Documenti')) return;
    intestazione('Documenti');
    var def = DOC[tipo];
    var f = filtro[tipo];
    var stati = tipo === 'preventivi'
      ? [['', 'Tutti']].concat(STATI_PREVENTIVO)
      : [['', 'Tutte'], ['bozza', 'Bozze'], ['da_inviare', 'Da inviare'], ['da_incassare', 'Da incassare'], ['incassata', 'Incassate']];
    vista.innerHTML = htmlLinguette(tipo) +
      htmlRicerca('Cerca ' + tipo, 'Cerca per cliente, numero, oggetto…', f.testo) +
      '<div class="filtri" id="filtri">' + stati.map(function (s) { return htmlFiltro('data-stato', s[0], s[1], f.stato === s[0]); }).join('') + '</div>' +
      '<ul class="elenco" id="elenco"></ul>' +
      '<a class="fab" href="' + def.hashNuovo + '">' + icona('piu') + def.nuovo + '</a>';

    function riempi() {
      var q = norm(f.testo);
      var righe = dati[def.tabella].filter(function (d) {
        var st = statoDocumento(tipo, d).codice;
        // "Da incassare" comprende anche le scadute.
        if (f.stato && st !== f.stato && !(f.stato === 'da_incassare' && st === 'scaduta')) return false;
        return !q || norm([nomeDelCliente(d), d.numero, d.oggetto].join(' ')).indexOf(q) !== -1;
      }).sort(ordinaDocumenti);
      var nessuno = tipo === 'preventivi' ? 'Ancora nessun preventivo.' : 'Ancora nessuna fattura.';
      $('elenco').innerHTML = righe.length
        ? righe.slice(0, 200).map(function (d) { return rigaDocumento(tipo, d); }).join('')
        : '<li class="vuoto">' + (dati[def.tabella].length ? 'Nessun documento trovato.' : nessuno) + '</li>';
    }
    $('cerca').oninput = function () { f.testo = this.value; riempi(); };
    $('filtri').onclick = function (ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      f.stato = b.dataset.stato;
      vistaDocumenti(tipo);
    };
    riempi();
  }

  /** Opzioni per Calcoli.totali prese dalle impostazioni. */
  function regoleTotali(testa) {
    return {
      rivalsaPercento: impNumero('rivalsa_inps_percentuale', 0), applicaRivalsa: !!testa.applica_rivalsa,
      bolloSoglia: impNumero('bollo_soglia', 77.47), bolloImporto: impNumero('bollo_importo', 2),
      applicaBollo: testa.applica_bollo === undefined ? undefined : !!testa.applica_bollo,
      scontoPercento: Number(testa.sconto_percento) || 0
    };
  }

  function htmlRigaVoce(r) {
    var q = vuota(r.quantita) ? 1 : Number(r.quantita);
    var dettaglio = cifra(q) + ' × ' + euro(r.prezzo_unitario || 0) + (Number(r.sconto) ? ' − ' + cifra(r.sconto) + '%' : '');
    return '<li><div class="principale">' + esc(r.descrizione) + '<small>' + esc(dettaglio) + '</small></div>' +
      '<span class="lato">' + esc(euro(C.importoRiga(r))) + '</span></li>';
  }

  function htmlTotaliDocumento(d) {
    var percento = impNumero('rivalsa_inps_percentuale', 0);
    var sconto = Number(d.sconto_importo) || 0;
    return '<dl class="totali">' +
      (sconto ? '<div><dt>Somma delle voci</dt><dd>' + esc(euro(C.arrotonda((Number(d.imponibile) || 0) + sconto))) + '</dd></div>' +
        '<div><dt>' + esc(C.vociSconto(d.sconto_percento)) + '</dt><dd>− ' + esc(euro(sconto)) + '</dd></div>' : '') +
      '<div><dt>Imponibile</dt><dd>' + esc(euro(d.imponibile || 0)) + '</dd></div>' +
      (Number(d.rivalsa_inps) ? '<div><dt>Rivalsa INPS ' + cifra(percento) + '%</dt><dd>' + esc(euro(d.rivalsa_inps)) + '</dd></div>' : '') +
      (Number(d.bollo) ? '<div><dt>Imposta di bollo</dt><dd>' + esc(euro(d.bollo)) + '</dd></div>' : '') +
      '<div class="finale"><dt>Totale</dt><dd>' + esc(euro(d.totale || 0)) + '</dd></div></dl>';
  }

  /** Il documento scritto a parole, da mandare su WhatsApp o per email. */
  function testoDocumento(tipo, d) {
    var righe = righeDi(tipo, d.id);
    var out = [titoloDocumento(tipo, d).replace('Preventivo ', 'Preventivo n. ') + ' del ' + dataIt(d.data)];
    if (d.oggetto) out.push('Oggetto: ' + d.oggetto);
    out.push('');
    righe.forEach(function (r) {
      var q = vuota(r.quantita) ? 1 : Number(r.quantita);
      out.push('• ' + (q !== 1 ? cifra(q) + ' × ' : '') + r.descrizione + ': ' + euro(C.importoRiga(r)));
    });
    out.push('');
    if (Number(d.sconto_importo)) out.push(C.vociSconto(d.sconto_percento) + ': − ' + euro(d.sconto_importo));
    if (Number(d.rivalsa_inps)) out.push('Rivalsa INPS: ' + euro(d.rivalsa_inps));
    if (Number(d.bollo)) out.push('Imposta di bollo: ' + euro(d.bollo));
    out.push('Totale: ' + euro(d.totale || 0) + ' (senza IVA, regime forfettario)');
    if (tipo === 'preventivi' && Number(d.validita_giorni)) out.push('Il preventivo vale ' + cifra(d.validita_giorni) + ' giorni.');
    if (tipo === 'fatture' && d.metodo_pagamento === 'bonifico' && imp('iban')) out.push('Pagamento con bonifico: IBAN ' + imp('iban'));
    out.push('', imp('ragione_sociale') || 'Cavenaghi Servizi');
    if (imp('telefono')) out.push('Tel. ' + imp('telefono'));
    return out.join('\n');
  }

  function vistaDocumento(tipo, id) {
    var def = DOC[tipo];
    if (seMotoreVecchio(def.nome, '#/' + tipo)) return;
    var d = dati[def.tabella].find(function (x) { return x.id === id; });
    if (!d) { location.hash = '#/' + tipo; return; }
    var fattura = tipo === 'fatture';
    var modificabile = !fattura || !fatturaChiusa(d);
    var st = statoDocumento(tipo, d);
    var c = trovaCliente(d.cliente_id);
    var righe = righeDi(tipo, id);
    intestazione(titoloDocumento(tipo, d), '#/' + tipo, {
      titoloNascosto: true,
      azioni: modificabile ? pulsanteModifica('#/' + tipo + '/' + d.id + '/modifica') : ''
    });

    var dettagli = rigaDato('Data', dataIt(d.data)) + rigaDato('Oggetto', d.oggetto);
    if (fattura) {
      dettagli += rigaDato('Pagamento', C.nomePagamento(d.metodo_pagamento)) + rigaDato('Scadenza', dataIt(d.scadenza)) +
        rigaDato('Incassata il', dataIt(d.data_incasso)) +
        rigaDato('Invio allo SdI', { inviata: 'Inviata', consegnata: 'Consegnata', scartata: 'Scartata' }[d.stato_sdi] || (d.numero ? 'Non ancora inviata' : ''));
      var origine = d.preventivo_id ? dati.Preventivi.find(function (p) { return p.id === d.preventivo_id; }) : null;
      if (origine) dettagli += rigaDato('Dal preventivo', 'n. ' + origine.numero, '#/preventivi/' + origine.id);
    } else {
      dettagli += rigaDato('Vale fino al', Number(d.validita_giorni) ? dataIt(C.aggiungiGiorni(d.data, d.validita_giorni)) : '');
      var nata = d.fattura_id ? dati.Fatture.find(function (x) { return x.id === d.fattura_id; }) : null;
      if (nata) dettagli += rigaDato('Fattura', nata.numero || 'in bozza', '#/fatture/' + nata.id);
    }

    vista.innerHTML =
      '<div class="testata"><span class="tondo grande">' + icona('documento', 32) + '</span><div><h2>' + esc(titoloDocumento(tipo, d)) + '</h2>' +
      '<div class="etichette">' + htmlStato(st) + '</div></div></div>' +
      (fattura ? htmlPassiFattura(d, righe, c) : htmlStatoPreventivo(d)) +
      '<div class="carta"><h2>Cliente</h2>' + (c
        ? '<ul class="elenco"><li><a href="#/clienti/' + esc(c.id) + '">' + avatar(c) + '<div class="principale"><b>' + esc(nomeCliente(c)) +
          '</b><small>' + esc([c.citta, c.telefono].filter(Boolean).join(' · ')) + '</small></div><span class="freccia">' + icona('freccia') + '</span></a></li></ul>'
        : '<p class="nota">' + esc(nomeDelCliente(d)) + '</p>') + '</div>' +
      '<div class="carta"><h2>Voci</h2>' + (righe.length ? '<ul class="voci">' + righe.map(htmlRigaVoce).join('') + '</ul>' : '<p class="nota">Nessuna voce.</p>') +
      htmlTotaliDocumento(d) + '</div>' +
      '<div class="carta"><h2>Dettagli</h2><dl class="dati">' + dettagli + '</dl></div>' +
      (d.note ? '<div class="carta"><h2>Note</h2><p class="testo-libero">' + esc(d.note) + '</p></div>' : '') +
      '<div class="azioni">' +
      '<button class="bottone tonale" id="a-stampa">' + icona('stampa', 18) + 'Stampa o PDF</button>' +
      '<button class="bottone tonale" id="a-condividi">' + icona('condividi', 18) + 'Condividi</button>' +
      (fattura || (d.fattura_id && dati.Fatture.some(function (x) { return x.id === d.fattura_id; })) ? ''
        : '<a class="bottone" href="#/fatture/nuova?da=' + esc(d.id) + '">' + icona('documento', 18) + 'Crea fattura</a>') +
      '<a class="bottone" href="' + def.hashNuovo + '?copia=' + esc(d.id) + '">' + icona('copia', 18) + 'Duplica</a>' +
      '</div>';

    $('a-stampa').onclick = function () { stampaDocumento(tipo, d); };
    $('a-condividi').onclick = function () { condividi(testoDocumento(tipo, d)); };
    if (fattura) collegaPassiFattura(d, righe, c);
    else {
      $('stati').onclick = function (ev) {
        var b = ev.target.closest('button');
        if (!b || b.dataset.stato === (d.stato || 'bozza')) return;
        registra({ op: 'salva', tabella: 'Preventivi', record: { id: d.id, stato: b.dataset.stato } });
        vistaDocumento(tipo, id);
      };
    }
  }

  function htmlStatoPreventivo(d) {
    var attuale = d.stato || 'bozza';
    return '<div class="carta"><h2>A che punto è</h2><div class="filtri in-carta" id="stati">' +
      STATI_PREVENTIVO.map(function (s) { return htmlFiltro('data-stato', s[0], s[1], attuale === s[0]); }).join('') + '</div></div>';
  }

  /** La carta "cosa fare adesso" di una fattura: numero, invio allo SdI, incasso. */
  function htmlPassiFattura(f, righe, c) {
    var html = '';
    if (!f.numero) {
      var controllo = C.controllaFattura(f, righe, c, ditta());
      html += '<div class="carta evidenza"><h2 class="grande">Bozza</h2>';
      if (controllo.errori.length) {
        html += '<p class="nota">Per poterla emettere manca ancora:</p><ul class="puntato">' +
          controllo.errori.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>';
      } else {
        html += '<p class="nota">Controlla voci e totale. Quando è pronta assegna il numero: da quel momento è una fattura vera e il numero non si può più cambiare. Serve la rete.</p>' +
          '<div class="azioni"><button class="bottone pieno" id="a-numera">' + icona('spunta', 18) + 'Assegna il numero</button></div>';
      }
      return html + '</div>';
    }
    if (!f.stato_sdi || f.stato_sdi === 'scartata') {
      html += '<div class="carta evidenza"><h2 class="grande">' + (f.stato_sdi === 'scartata' ? 'Scartata: correggi e rimanda' : 'Da inviare all\'Agenzia delle Entrate') + '</h2>' +
        '<ol class="passi"><li>Scarica il file XML.</li><li>Entra in <a href="https://ivaservizi.agenziaentrate.gov.it/portale/" target="_blank" rel="noopener">Fatture e Corrispettivi</a>, ' +
        'poi <b>Fatture elettroniche → Trasmissione</b> e carica il file.</li><li>Torna qui e segna la fattura come inviata.</li></ol>' +
        '<div class="azioni"><button class="bottone pieno" id="a-xml">' + icona('scarica', 18) + 'Scarica XML</button>' +
        '<button class="bottone" id="a-inviata">' + icona('spunta', 18) + 'L\'ho inviata</button></div></div>';
    } else {
      html += '<div class="carta"><h2>Agenzia delle Entrate</h2><p class="nota">' +
        (f.stato_sdi === 'consegnata' ? 'Fattura consegnata.' : 'Fattura inviata. Quando sul portale risulta consegnata (o scartata) segnalo qui.') + '</p>' +
        '<div class="azioni">' + (f.stato_sdi === 'consegnata' ? '' : '<button class="bottone tonale" data-sdi="consegnata">Consegnata</button>') +
        '<button class="bottone" data-sdi="scartata">Scartata</button>' +
        '<button class="bottone" id="a-xml">' + icona('scarica', 18) + 'XML</button></div></div>';
    }
    html += '<div class="carta"><h2>Incasso</h2>' + (f.data_incasso
      ? '<p class="nota">Incassata il ' + esc(dataIt(f.data_incasso)) + '. L\'incasso è registrato nei conti.</p>' +
        '<div class="azioni"><button class="bottone" id="a-annulla-incasso">Annulla l\'incasso</button></div>'
      : '<p class="nota">Non ancora incassata' + (f.scadenza ? ' · scade il ' + esc(dataIt(f.scadenza)) : '') + '.</p>' +
        '<div class="azioni"><button class="bottone tonale" id="a-incassa">' + icona('entrata', 18) + 'Segna incassata</button></div>') + '</div>';
    return html;
  }

  function collegaPassiFattura(f, righe, c) {
    var ridisegna = function () { vistaDocumento('fatture', f.id); };
    var aggiorna = function (campi) {
      registra({ op: 'salva', tabella: 'Fatture', record: Object.assign({ id: f.id }, campi) });
      ridisegna();
    };
    if ($('a-numera')) $('a-numera').onclick = function () { numeraFattura(f, this); };
    if ($('a-xml')) {
      $('a-xml').onclick = function () {
        var controllo = C.controllaFattura(f, righe, c, ditta());
        if (controllo.errori.length) { avviso('Manca: ' + controllo.errori.join('; ') + '.'); return; }
        var dati_ = Object.assign({}, f, {
          rivalsa_percento: impNumero('rivalsa_inps_percentuale', 4),
          bollo_soglia: impNumero('bollo_soglia', 77.47), bollo_importo: impNumero('bollo_importo', 2)
        });
        scaricaFile(C.nomeFileXml(ditta(), f), C.fatturaXml(dati_, righe, c, ditta()), 'application/xml');
        if (controllo.avvisi.length) avviso(controllo.avvisi[0]);
      };
    }
    if ($('a-inviata')) $('a-inviata').onclick = function () { aggiorna({ stato_sdi: 'inviata' }); };
    vista.querySelectorAll('[data-sdi]').forEach(function (b) {
      b.onclick = function () { aggiorna({ stato_sdi: b.dataset.sdi }); };
    });
    if ($('a-incassa')) {
      $('a-incassa').onclick = function () {
        apriFinestra('Incasso della fattura',
          htmlCampo({ id: 'data', etichetta: 'Incassata il', tipo: 'data' }, { data: oggi() }) +
          htmlCampo({ id: 'metodo', etichetta: 'Pagata con', tipo: 'tendina', opzioni: opzioniPagamento }, { metodo: f.metodo_pagamento || 'bonifico' }) +
          '<p class="nota">Registro anche l\'incasso di ' + esc(euro(f.totale)) + ' nei conti.</p>',
          {
            conferma: 'Registra',
            suOk: function (form) {
              var giorno = form.elements.data.value;
              if (!giorno) return 'Scegli la data.';
              registraTutte([
                { op: 'salva', tabella: 'Fatture', record: { id: f.id, data_incasso: giorno } },
                { op: 'salva', tabella: 'PrimaNota', record: {
                  id: nuovoId(), data: giorno, tipo: 'entrata', importo: f.totale, categoria: 'Fatture', metodo: form.elements.metodo.value,
                  cliente_id: f.cliente_id, descrizione: 'Incasso fattura ' + f.numero, documento_id: f.id, non_ricavo: false
                } }
              ]);
              avviso('Incasso registrato.');
              ridisegna();
              return '';
            }
          });
      };
    }
    if ($('a-annulla-incasso')) {
      $('a-annulla-incasso').onclick = function () {
        if (!confirm('Annullare l\'incasso? Tolgo anche il movimento dai conti.')) return;
        registraTutte([{ op: 'salva', tabella: 'Fatture', record: { id: f.id, data_incasso: '' } }].concat(
          dati.PrimaNota.filter(function (m) { return m.documento_id === f.id; })
            .map(function (m) { return { op: 'elimina', tabella: 'PrimaNota', id: m.id }; })));
        ridisegna();
      };
    }
  }

  /** Chiede al foglio il numero della fattura: lo assegna il motore, uno alla volta, così non nascono doppioni. */
  function numeraFattura(f, bottone) {
    if (!navigator.onLine) {
      avviso('Per assegnare il numero serve la rete: lo decide il foglio, così non nascono doppioni.');
      return;
    }
    bottone.disabled = true;
    svuotaCoda().then(function () {
      return chiama({ azione: 'numera', id: f.id });
    }).then(function (j) {
      applicaLocale({ op: 'salva', tabella: 'Fatture', record: { id: f.id, numero: j.numero, anno: j.anno } });
      salva(K.dati, dati);
      avviso('Fattura ' + j.numero + ' emessa.');
      mostra();
      sincronizza();
    }).catch(function (err) {
      bottone.disabled = false;
      avviso('Numero non assegnato: ' + (err.message || err));
    });
  }

  var opzioniPagamento = C.PAGAMENTI.map(function (p) { return [p[0], p[1]]; });

  /** Modulo di un preventivo o di una fattura, con le voci e il totale che si aggiorna mentre scrivi. */
  function vistaModuloDocumento(tipo, id, q) {
    var def = DOC[tipo];
    if (seMotoreVecchio(def.nome, '#/' + tipo)) return;
    var fattura = tipo === 'fatture';
    var esistente = id ? dati[def.tabella].find(function (x) { return x.id === id; }) : null;
    if (id && !esistente) { location.hash = '#/' + tipo; return; }
    if (esistente && fattura && fatturaChiusa(esistente)) { location.hash = '#/fatture/' + id; return; }

    var percento = impNumero('rivalsa_inps_percentuale', 0);
    var t;              // la testata del documento
    var righe;          // le voci
    var righeSalvate = [];
    var copiaRiga = function (r) {
      return { articolo_id: r.articolo_id || '', tipo: r.tipo || 'libera', descrizione: r.descrizione || '',
        quantita: vuota(r.quantita) ? 1 : r.quantita, prezzo_unitario: r.prezzo_unitario, sconto: r.sconto };
    };

    function rivalsaDiRegola() {
      var c = trovaCliente(t.cliente_id);
      return percento > 0 && !!c && c.tipo === 'azienda';
    }
    function bolloDiRegola() {
      return C.totali(righe, Object.assign(regoleTotali(t), { applicaBollo: undefined })).bolloDovuto;
    }

    if (esistente) {
      t = Object.assign({}, esistente);
      righe = righeDi(tipo, id).map(function (r) { return Object.assign(copiaRiga(r), { id: r.id }); });
      righeSalvate = righe.map(function (r) { return r.id; });
    } else {
      var sorgente = null;
      var tipoSorgente = tipo;
      if (q.da) { sorgente = dati.Preventivi.find(function (x) { return x.id === q.da; }); tipoSorgente = 'preventivi'; }
      else if (q.copia) sorgente = dati[def.tabella].find(function (x) { return x.id === q.copia; });
      t = { id: nuovoId(), numero: '', data: oggi(), cliente_id: q.cliente || '', oggetto: '', note: '' };
      if (fattura) {
        t.metodo_pagamento = 'bonifico';
        t.scadenza = C.aggiungiGiorni(t.data, impNumero('giorni_pagamento', 30));
        t.stato_sdi = '';
      } else {
        t.stato = 'bozza';
        t.validita_giorni = impNumero('validita_preventivo_giorni', 30);
      }
      righe = [];
      if (sorgente) {
        t.cliente_id = sorgente.cliente_id || '';
        t.oggetto = sorgente.oggetto || '';
        t.applica_rivalsa = !!sorgente.applica_rivalsa;
        t.applica_bollo = !!sorgente.applica_bollo;
        if (q.da) t.preventivo_id = sorgente.id; else t.note = sorgente.note || '';
        if (sorgente.metodo_pagamento) t.metodo_pagamento = sorgente.metodo_pagamento;
        if (Number(sorgente.sconto_percento)) t.sconto_percento = Number(sorgente.sconto_percento);
        righe = righeDi(tipoSorgente, sorgente.id).map(copiaRiga);
      }
    }
    // Rivalsa e bollo seguono la regola finché non li cambi a mano.
    var rivalsaAMano = t.applica_rivalsa !== undefined && !!t.applica_rivalsa !== rivalsaDiRegola();
    var bolloAMano = t.applica_bollo !== undefined && !!t.applica_bollo !== bolloDiRegola();

    function totali() {
      if (!rivalsaAMano) t.applica_rivalsa = rivalsaDiRegola();
      if (!bolloAMano) t.applica_bollo = bolloDiRegola();
      return C.totali(righe, regoleTotali(t));
    }

    function htmlCliente() {
      var c = trovaCliente(t.cliente_id);
      return (c ? avatar(c) : '<span class="tondo">' + icona('persona') + '</span>') +
        '<span class="principale"><b>' + esc(c ? nomeCliente(c) : 'Scegli il cliente') + '</b><small>' +
        esc(c ? [c.tipo === 'azienda' ? 'Azienda' : 'Privato', c.citta].filter(Boolean).join(' · ') : 'Tocca per cercarlo in anagrafica') +
        '</small></span><span class="freccia">' + icona('freccia') + '</span>';
    }

    function htmlVoce(r, i) {
      var campo = function (nome, etichetta, valore) {
        return '<div class="campo"><label for="v-' + nome + '-' + i + '">' + etichetta + '</label><input id="v-' + nome + '-' + i +
          '" type="number" step="any" inputmode="decimal" data-voce="' + nome + '" value="' + esc(vuota(valore) ? '' : valore) + '"></div>';
      };
      return '<div class="voce" data-i="' + i + '">' +
        '<div class="campo"><label for="v-descrizione-' + i + '">Descrizione</label><textarea id="v-descrizione-' + i + '" data-voce="descrizione" rows="2">' +
        esc(r.descrizione) + '</textarea></div>' +
        '<div class="riga tre">' + campo('quantita', 'Quantità', r.quantita) + campo('prezzo_unitario', 'Prezzo €', r.prezzo_unitario) +
        campo('sconto', 'Sconto %', r.sconto) + '</div>' +
        '<div class="piede"><button type="button" class="icona" data-togli aria-label="Togli questa voce" title="Togli questa voce">' + icona('cestino') + '</button>' +
        '<span class="importo" data-importo>' + esc(euro(C.importoRiga(r))) + '</span></div></div>';
    }

    function htmlTotali() {
      var tot = totali();
      var interruttore = function (idCampo, nome, sotto, acceso) {
        return '<label class="spunta"><span class="testo">' + esc(nome) + '<small>' + esc(sotto) + '</small></span>' +
          '<input type="checkbox" id="' + idCampo + '"' + (acceso ? ' checked' : '') + '><span class="traccia"></span></label>';
      };
      return '<dl class="totali">' +
        (tot.sconto ? '<div><dt>Somma delle voci</dt><dd>' + esc(euro(tot.lordo)) + '</dd></div>' +
          '<div><dt>' + esc(C.vociSconto(tot.scontoPercento)) + '</dt><dd>− ' + esc(euro(tot.sconto)) + '</dd></div>' : '') +
        '<div><dt>Imponibile</dt><dd>' + esc(euro(tot.imponibile)) + '</dd></div></dl>' +
        (percento > 0 ? interruttore('d-rivalsa', 'Rivalsa INPS ' + cifra(percento) + '%',
          t.applica_rivalsa ? euro(tot.rivalsa) : 'Di regola solo per le aziende', t.applica_rivalsa) : '') +
        interruttore('d-bollo', 'Bollo a carico del cliente', t.applica_bollo ? euro(tot.bollo)
          : (tot.bolloDovuto ? 'È dovuto: così lo paghi tu' : 'Dovuto sopra ' + euro(impNumero('bollo_soglia', 77.47))), t.applica_bollo) +
        '<dl class="totali"><div class="finale"><dt>Totale</dt><dd>' + esc(euro(tot.totale)) + '</dd></div></dl>';
    }

    intestazione(esistente ? 'Modifica' : def.nuovo, esistente ? '#/' + tipo + '/' + id : '#/' + tipo, {
      azioni: '<button class="bottone pieno" type="submit" form="modulo">Salva</button>'
    });
    var tariffa = impNumero('tariffa_oraria', null);
    vista.innerHTML = '<form id="modulo" novalidate>' +
      '<fieldset><legend>Cliente</legend><button type="button" class="campo-scelta" id="d-cliente">' + htmlCliente() + '</button></fieldset>' +
      '<fieldset><legend>' + def.nome + '</legend><div class="riga">' +
      htmlCampo({ id: 'data', etichetta: 'Data', tipo: 'data' }, t) +
      (fattura ? htmlCampo({ id: 'scadenza', etichetta: 'Scadenza', tipo: 'data' }, t)
        : htmlCampo({ id: 'validita_giorni', etichetta: 'Vale (giorni)', tipo: 'numero' }, t)) + '</div>' +
      htmlCampo({ id: 'oggetto', etichetta: 'Oggetto (es. impianto TV)' }, t) +
      htmlCampo({ id: 'metodo_pagamento', etichetta: 'Pagamento', tipo: 'tendina',
        opzioni: fattura ? opzioniPagamento : [['', 'Da definire']].concat(opzioniPagamento) }, t) +
      '</fieldset>' +
      '<fieldset><legend>Voci</legend><div id="d-voci"></div>' +
      '<div class="azioni"><button type="button" class="bottone tonale" id="d-magazzino">' + icona('scatola', 18) + 'Dal magazzino</button>' +
      '<button type="button" class="bottone tonale" id="d-manodopera">' + icona('piu', 18) + 'Manodopera</button>' +
      '<button type="button" class="bottone" id="d-libera">' + icona('piu', 18) + 'Voce libera</button></div></fieldset>' +
      '<fieldset><legend>Totale</legend>' +
      htmlCampo({ id: 'sconto_percento', etichetta: 'Sconto sul totale %', tipo: 'numero',
        aiuto: 'Lascia vuoto se non fai sconto. Esempio: 20 per togliere il 20% dalla somma delle voci.' }, t) +
      '<div id="d-totali"></div></fieldset>' +
      '<fieldset><legend>Altro</legend>' + htmlCampo({ id: 'note', etichetta: 'Note (compaiono sul documento)', tipo: 'area' }, t) + '</fieldset>' +
      '<div class="errore-campo" id="m-errore" role="alert"></div>' +
      (esistente && !(fattura && esistente.numero) ? '<div class="azioni"><button class="bottone pericolo" type="button" id="elimina">' +
        icona('cestino', 18) + 'Elimina</button></div>' : '') +
      '</form>';
    var form = $('modulo');

    function disegnaVoci() {
      $('d-voci').innerHTML = righe.length ? righe.map(htmlVoce).join('')
        : '<p class="nota">Ancora nessuna voce: aggiungila con i pulsanti qui sotto.</p>';
    }
    function disegnaTotali() { $('d-totali').innerHTML = htmlTotali(); }
    function aggiungi(r) {
      righe.push(r);
      disegnaVoci();
      disegnaTotali();
      var nuova = $('d-voci').lastElementChild;
      if (nuova && nuova.scrollIntoView) nuova.scrollIntoView({ block: 'center' });
    }
    disegnaVoci();
    disegnaTotali();

    form.oninput = function (ev) {
      var el = ev.target;
      if (el.dataset.voce) {
        var blocco = el.closest('.voce');
        var r = righe[+blocco.dataset.i];
        r[el.dataset.voce] = el.dataset.voce === 'descrizione' ? el.value : (el.value === '' ? null : Number(el.value));
        blocco.querySelector('[data-importo]').textContent = euro(C.importoRiga(r));
        disegnaTotali();
      } else if (el.name === 'sconto_percento') {
        t.sconto_percento = el.value === '' ? null : Number(el.value);
        disegnaTotali();
      } else if (el.name === 'data' && fattura && !esistente) {
        // Fattura nuova: la scadenza segue la data finché non la cambi.
        form.elements.scadenza.value = C.aggiungiGiorni(el.value, impNumero('giorni_pagamento', 30));
      }
    };
    form.onchange = function (ev) {
      if (ev.target.id === 'd-rivalsa') { rivalsaAMano = true; t.applica_rivalsa = ev.target.checked; disegnaTotali(); }
      if (ev.target.id === 'd-bollo') { bolloAMano = true; t.applica_bollo = ev.target.checked; disegnaTotali(); }
    };
    form.onclick = function (ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-togli')) {
        righe.splice(+b.closest('.voce').dataset.i, 1);
        disegnaVoci();
        disegnaTotali();
      } else if (b.id === 'd-cliente') {
        if (!dati.Clienti.length) { avviso('Non ci sono ancora clienti: aggiungine uno dalla sezione Clienti.'); return; }
        scegli('Scegli il cliente', vociClienti(), function (scelto) {
          t.cliente_id = scelto;
          $('d-cliente').innerHTML = htmlCliente();
          disegnaTotali();
        });
      } else if (b.id === 'd-magazzino') {
        if (!dati.Articoli.length) { avviso('Il magazzino è vuoto: aggiungi una voce libera.'); return; }
        scegli('Scegli dal magazzino', dati.Articoli.slice().sort(function (x, y) {
          return String(x.descrizione).localeCompare(String(y.descrizione), 'it');
        }).map(function (a) {
          return { id: a.id, testo: a.descrizione || '(senza descrizione)', sotto: [a.marca, a.modello, a.categoria].filter(Boolean).join(' · '), lato: euro(a.prezzo_vendita) };
        }), function (scelto) {
          var a = dati.Articoli.find(function (x) { return x.id === scelto; });
          aggiungi({ articolo_id: a.id, tipo: 'articolo', descrizione: [a.descrizione, a.marca, a.modello].filter(Boolean).join(' '),
            quantita: 1, prezzo_unitario: vuota(a.prezzo_vendita) ? null : a.prezzo_vendita, sconto: null });
        });
      } else if (b.id === 'd-manodopera') {
        aggiungi({ articolo_id: '', tipo: 'manodopera', descrizione: 'Manodopera (ore)', quantita: 1, prezzo_unitario: tariffa, sconto: null });
      } else if (b.id === 'd-libera') {
        aggiungi({ articolo_id: '', tipo: 'libera', descrizione: '', quantita: 1, prezzo_unitario: null, sconto: null });
        var ultima = $('v-descrizione-' + (righe.length - 1));
        if (ultima) ultima.focus();
      }
    };

    form.onsubmit = function (ev) {
      ev.preventDefault();
      var errore = '';
      var giorno = form.elements.data.value;
      var buone = righe.filter(function (r) { return String(r.descrizione || '').trim() || C.importoRiga(r); });
      if (!t.cliente_id) errore = 'Scegli il cliente.';
      else if (!giorno) errore = 'Scegli la data.';
      else if (!buone.length) errore = 'Aggiungi almeno una voce.';
      else if (buone.some(function (r) { return !String(r.descrizione || '').trim(); })) errore = 'Scrivi la descrizione di ogni voce.';
      else if (buone.some(function (r) { return Number(r.sconto) < 0 || Number(r.sconto) > 100; })) errore = 'Lo sconto va da 0 a 100.';
      if (errore) {
        $('m-errore').textContent = errore;
        avviso(errore);
        return;
      }
      righe = buone;
      var tot = totali();
      var c = trovaCliente(t.cliente_id);
      var testa = Object.assign({}, t, {
        data: giorno, oggetto: form.elements.oggetto.value.trim(), note: form.elements.note.value.trim(),
        cliente_nome: c ? nomeCliente(c) : '', imponibile: tot.imponibile, rivalsa_inps: tot.rivalsa, bollo: tot.bollo, totale: tot.totale,
        sconto_percento: tot.sconto ? tot.scontoPercento : null, sconto_importo: tot.sconto || null,
        applica_rivalsa: !!t.applica_rivalsa, applica_bollo: !!t.applica_bollo
      });
      testa.metodo_pagamento = form.elements.metodo_pagamento.value;
      if (fattura) {
        testa.scadenza = form.elements.scadenza.value;
      } else {
        testa.validita_giorni = form.elements.validita_giorni.value === '' ? null : Number(form.elements.validita_giorni.value);
        if (!testa.numero) testa.numero = C.prossimoPreventivo(dati.Preventivi, giorno, imp('ultimo_numero_preventivo'));
      }
      var operazioni = [{ op: 'salva', tabella: def.tabella, record: testa }];
      var tenute = {};
      righe.forEach(function (r, i) {
        var riga = { id: r.id || nuovoId(), ordine: i + 1, articolo_id: r.articolo_id || '', tipo: r.tipo || 'libera',
          descrizione: String(r.descrizione).trim(), quantita: vuota(r.quantita) ? 1 : Number(r.quantita),
          prezzo_unitario: Number(r.prezzo_unitario) || 0, sconto: Number(r.sconto) || null };
        riga.importo = C.importoRiga(riga);
        riga[def.chiave] = testa.id;
        tenute[riga.id] = true;
        operazioni.push({ op: 'salva', tabella: def.righe, record: riga });
      });
      righeSalvate.forEach(function (idRiga) {
        if (!tenute[idRiga]) operazioni.push({ op: 'elimina', tabella: def.righe, id: idRiga });
      });
      // Fattura già incassata e poi corretta: l'incasso registrato nei conti segue il nuovo totale.
      if (fattura && testa.data_incasso) {
        dati.PrimaNota.filter(function (m) { return m.documento_id === testa.id; }).forEach(function (m) {
          operazioni.push({ op: 'salva', tabella: 'PrimaNota', record: { id: m.id, importo: testa.totale, cliente_id: testa.cliente_id } });
        });
      }
      // Fattura nata da un preventivo: il preventivo risulta accettato e porta alla fattura.
      if (fattura && !esistente && testa.preventivo_id) {
        operazioni.push({ op: 'salva', tabella: 'Preventivi', record: { id: testa.preventivo_id, stato: 'accettato', fattura_id: testa.id } });
      }
      registraTutte(operazioni);
      avviso('Salvato.');
      location.hash = '#/' + tipo + '/' + testa.id;
    };

    if ($('elimina')) {
      $('elimina').onclick = function () {
        if (!confirm(fattura ? 'Eliminare questa bozza di fattura?' : 'Eliminare questo preventivo?')) return;
        var operazioni = righeSalvate.map(function (idRiga) { return { op: 'elimina', tabella: def.righe, id: idRiga }; });
        operazioni.push({ op: 'elimina', tabella: def.tabella, id: t.id });
        if (fattura && t.preventivo_id) operazioni.push({ op: 'salva', tabella: 'Preventivi', record: { id: t.preventivo_id, fattura_id: '' } });
        registraTutte(operazioni);
        avviso('Eliminato.');
        location.hash = '#/' + tipo;
      };
    }
  }

  /* ---------------- Stampa dei documenti ---------------- */

  /** Righe di testo una sotto l'altra, saltando quelle vuote. */
  function righeTesto(righe) {
    return righe.filter(function (r) { return !vuota(r); }).map(function (r) { return esc(r); }).join('<br>');
  }

  function capCitta(o, separatore) {
    return [o.cap, [o.citta, o.provincia ? '(' + String(o.provincia).toUpperCase() + ')' : ''].filter(Boolean).join(' ')]
      .filter(Boolean).join(separatore);
  }

  /** Il preventivo, con l'aspetto del modello di carta della ditta. */
  function htmlStampaPreventivo(d, righe, c, ds, titolare) {
    var conSconto = righe.some(function (r) { return Number(r.sconto); });
    var percento = impNumero('rivalsa_inps_percentuale', 0);
    var nomeDitta = [ds.ragione_sociale || 'Cavenaghi Servizi', titolare && titolare !== ds.ragione_sociale ? 'di ' + titolare : ''].filter(Boolean).join(' ');
    var grassetto = function (etichetta, valore) { return vuota(valore) ? '' : esc(etichetta) + ' <b>' + esc(valore) + '</b>'; };
    var note = [];
    if (Number(d.validita_giorni)) note.push({ testo: 'Validità preventivo: ' + cifra(d.validita_giorni) + ' giorni', evidenza: false });
    note = note.concat(C.righeNote(imp('note_preventivo')), C.righeNote(d.note));
    var bonifico = d.metodo_pagamento === 'bonifico' && ds.iban;

    return '<div class="sp-barra"></div>' +
      '<div class="sp-testa"><img class="sp-logo" src="icons/logo-documenti.jpg" alt="">' +
      '<div class="sp-ditta">' + [esc(nomeDitta), esc([ds.indirizzo, capCitta(ds, ', ')].filter(Boolean).join(' - ')),
        [grassetto('tel:', ds.telefono), grassetto('email:', ds.email)].filter(Boolean).join(' '),
        grassetto('web:', ds.sito_web), grassetto('P.IVA:', ds.partita_iva), grassetto('SDI:', ds.codice_sdi)]
        .filter(Boolean).join('<br>') + '</div></div>' +
      '<h1 class="sp-titolo">Preventivo</h1>' +
      '<p class="sp-data">' + (d.numero ? 'n. ' + esc(d.numero) + ' ' : '') + 'del ' + esc(dataIt(d.data)) + '</p>' +
      '<div class="sp-cliente"><div><b>Cliente</b>' + righeTesto([nomeDelCliente(d), [c.indirizzo, c.civico].filter(Boolean).join(' '), capCitta(c, ' ')]) + '</div>' +
      '<div><b>email</b>' + esc(c.email || '-') + '</div><div><b>telefono</b>' + esc(c.telefono || c.cellulare || '-') + '</div></div>' +
      (d.oggetto ? '<p class="sp-oggetto"><b>Oggetto</b> ' + esc(d.oggetto) + '</p>' : '') +
      '<table class="sp-voci"><thead><tr><th>Descrizione</th><th class="centro">Quantità</th><th class="num">Prezzo</th>' +
      (conSconto ? '<th class="num">Sconto</th>' : '') + '<th class="num">Importo</th></tr></thead><tbody>' +
      righe.map(function (r) {
        return '<tr><td>' + esc(r.descrizione).replace(/\n/g, '<br>') + '</td><td class="centro">' + cifra(vuota(r.quantita) ? 1 : r.quantita) +
          '</td><td class="num">' + esc(euro(r.prezzo_unitario || 0)) + '</td>' +
          (conSconto ? '<td class="num">' + (Number(r.sconto) ? cifra(r.sconto) + '%' : '') + '</td>' : '') +
          '<td class="num">' + esc(euro(C.importoRiga(r))) + '</td></tr>';
      }).join('') + '</tbody></table>' +
      (note.length ? '<div class="sp-note"><h2>Note:</h2>' + note.map(function (n) {
        return '<p' + (n.evidenza ? ' class="evidenza"' : '') + '>- ' + esc(n.testo) + '</p>';
      }).join('') + '</div>' : '') +
      '<div class="sp-piede"><div class="sp-pagamento"><h2>Metodo di Pagamento</h2><p>' +
      esc(d.metodo_pagamento ? C.nomePagamento(d.metodo_pagamento) : 'da definire') +
      (bonifico ? '<br>IBAN ' + esc(ds.iban) + (ds.banca ? '<br>' + esc(ds.banca) : '') : '') + '</p></div>' +
      '<div class="sp-calcolo"><h2>Calcolo Preventivo</h2><table><tbody>' +
      '<tr><td>Importo prodotti o servizi</td><td>' + esc(euro(C.arrotonda((Number(d.imponibile) || 0) + (Number(d.sconto_importo) || 0)))) + '</td></tr>' +
      (Number(d.sconto_importo) ? '<tr><td>' + esc(C.vociSconto(d.sconto_percento)) + '</td><td>-' + esc(euro(d.sconto_importo)) + '</td></tr>' : '') +
      (Number(d.rivalsa_inps) ? '<tr><td>Rivalsa INPS ' + cifra(percento) + '%</td><td>' + esc(euro(d.rivalsa_inps)) + '</td></tr>' : '') +
      (Number(d.bollo) ? '<tr><td>Marca da bollo</td><td>' + esc(euro(d.bollo)) + '</td></tr>' : '') +
      '<tr class="sp-totale"><td>Totale Preventivo</td><td>' + esc(euro(d.totale || 0)) + '</td></tr></tbody></table></div></div>' +
      '<p class="sp-regime">' + esc(C.TESTO_REGIME) + '</p>';
  }

  /** La copia di cortesia della fattura, con la stessa disposizione delle fatture già emesse dalla ditta. */
  function htmlStampaFattura(d, righe, c, ds, titolare) {
    var conSconto = righe.some(function (r) { return Number(r.sconto); });
    var percento = impNumero('rivalsa_inps_percentuale', 0);
    var bollo = Number(d.bollo) || 0;
    var rivalsa = Number(d.rivalsa_inps) || 0;
    var imponibile = Number(d.imponibile) || 0;
    var totale = Number(d.totale) || 0;
    var bolloDichiarato = C.bolloDaDichiarare(imponibile, rivalsa, bollo, impNumero('bollo_soglia', 77.47), impNumero('bollo_importo', 2));
    var nomeDitta = [ds.ragione_sociale || 'Cavenaghi Servizi', titolare && titolare !== ds.ragione_sociale ? 'di ' + titolare : ''].filter(Boolean).join(' ');
    var paese = function (v) { return vuota(v) ? '' : (/^\d{11}$/.test(String(v).trim()) ? 'IT' : '') + String(v).trim(); };
    var riferimento = d.numero ? 'nr. ' + d.numero + ' del ' + dataIt(d.data) : 'Bozza del ' + dataIt(d.data);
    var voci = righe.map(function (r) {
      return { descrizione: r.descrizione, quantita: vuota(r.quantita) ? 1 : r.quantita, prezzo: r.prezzo_unitario || 0, sconto: Number(r.sconto) || 0, importo: C.importoRiga(r) };
    });
    if (Number(d.sconto_importo)) {
      voci.push({ descrizione: C.vociSconto(d.sconto_percento), quantita: 1, prezzo: -Number(d.sconto_importo), sconto: 0, importo: -Number(d.sconto_importo) });
    }
    if (bollo > 0) voci.push({ descrizione: 'Marca da bollo', quantita: 1, prezzo: bollo, sconto: 0, importo: bollo });
    var punto = function (titolo, testo) { return '<div class="sf-punto"><b>' + esc(titolo) + '</b><p>' + esc(testo) + '</p></div>'; };

    return '<div class="sf-testa"><img class="sf-logo" src="icons/logo-documenti.jpg" alt="">' +
      '<div class="sf-doc"><strong>FATTURA</strong><br>' + esc(riferimento) +
      (d.scadenza ? '<br>Scadenza: ' + esc(dataIt(d.scadenza)) : '') + '</div></div>' +
      '<div class="sf-parti"><div><h2>FORNITORE</h2><p><b>' + esc(nomeDitta) + '</b><br>' +
      righeTesto([ds.partita_iva ? 'P.IVA: ' + paese(ds.partita_iva) : '', ds.codice_fiscale ? 'C.F.: ' + ds.codice_fiscale : '',
        ds.indirizzo, capCitta(ds, ' - '), ds.telefono ? 'Telefono: ' + ds.telefono : '', ds.email]) + '</p></div>' +
      '<div class="sf-cliente"><h2>CLIENTE</h2><p><b>' + esc(nomeDelCliente(d)) + '</b><br>' +
      righeTesto([c.partita_iva ? 'P.IVA: ' + paese(c.partita_iva) : '', c.codice_fiscale ? 'C.F.: ' + c.codice_fiscale : '',
        [c.indirizzo, c.civico].filter(Boolean).join(', '), capCitta(c, ' - '),
        c.codice_sdi ? 'Codice destinatario: ' + String(c.codice_sdi).toUpperCase() : '', c.pec ? 'PEC: ' + c.pec : '']) + '</p></div></div>' +

      '<h2 class="sf-sezione">PRODOTTI E SERVIZI</h2>' +
      '<table class="sf-tabella"><thead><tr><th>NR</th><th>DESCRIZIONE</th><th class="num">QUANTITA\'</th><th class="num">PREZZO</th>' +
      (conSconto ? '<th class="num">SCONTO</th>' : '') + '<th class="num">IMPORTO</th><th class="centro">IVA</th><th class="centro">NATURA IVA</th></tr></thead><tbody>' +
      voci.map(function (v, i) {
        return '<tr><td>' + (i + 1) + '</td><td>' + esc(v.descrizione).replace(/\n/g, '<br>') + '</td><td class="num">' + cifra(v.quantita) +
          '</td><td class="num">' + esc(euro(v.prezzo)) + '</td>' + (conSconto ? '<td class="num">' + (v.sconto ? cifra(v.sconto) + '%' : '') + '</td>' : '') +
          '<td class="num">' + esc(euro(v.importo)) + '</td><td class="centro">0 %</td><td class="centro">N2.2</td></tr>';
      }).join('') + '</tbody></table>' +

      '<h2 class="sf-sezione">METODO DI PAGAMENTO</h2>' +
      '<table class="sf-tabella sf-pagamento"><thead><tr><th>NR RATA</th><th>MODALITÀ</th><th>PAGAMENTO</th><th>BANCA</th><th>IBAN</th><th>DATA SCADENZA</th><th class="num">IMPORTO</th></tr></thead>' +
      '<tbody><tr><td>1</td><td>' + esc(C.nomePagamento(d.metodo_pagamento)) + '</td><td>Pagamento in unica soluzione</td><td>' +
      esc(d.metodo_pagamento === 'bonifico' ? ds.banca : '') + '</td><td class="intero">' + esc(d.metodo_pagamento === 'bonifico' ? ds.iban : '') + '</td><td>' +
      esc(dataIt(d.scadenza)) + '</td><td class="num">' + esc(euro(totale)) + '</td></tr></tbody></table>' +

      '<h2 class="sf-sezione">REGIME FISCALE</h2><div class="sf-punti">' + punto('REGIME FISCALE', C.TESTO_REGIME) +
      (rivalsa > 0 ? punto('CASSA PREVIDENZIALE', 'TC22 - INPS, aliquota cassa ' + cifra(percento) + '% sull\'imponibile, codice IVA 0% - N2.2 - Non soggette - altri casi') : '') + '</div>' +

      '<h2 class="sf-sezione">DATI AGGIUNTIVI</h2><div class="sf-punti">' +
      (bolloDichiarato > 0 ? punto('DATI BOLLO', 'Importo ' + euro(bolloDichiarato) + ': ' + C.DICITURA_BOLLO) : '') +
      punto('CAUSALE DOCUMENTO', C.causaleFattura(d.oggetto)) +
      (d.note ? punto('NOTE', d.note) : '') + '</div>' +

      '<div class="sf-fondo"><div><h2 class="sf-sezione">RIEPILOGO IVA</h2>' +
      '<table class="sf-tabella"><thead><tr><th>IVA</th><th>NATURA</th><th>NORMATIVA</th><th class="num">IMPONIBILE</th><th class="num">IMPOSTA</th></tr></thead>' +
      '<tbody><tr><td>0%</td><td>N2.2</td><td>Non soggette - altri casi</td><td class="num">' + esc(euro(totale)) + '</td><td class="num">' + esc(euro(0)) + '</td></tr></tbody></table></div>' +
      '<div><h2 class="sf-sezione">CALCOLO FATTURA</h2><table class="sf-calcolo"><tbody>' +
      '<tr><td>Importo prodotti o servizi</td><td>' + esc(euro(C.arrotonda(imponibile + bollo))) + '</td></tr>' +
      (rivalsa > 0 ? '<tr><td>Cassa (INPS)</td><td>' + esc(euro(rivalsa)) + '</td></tr>' : '') +
      '<tr><td>Totale imponibile</td><td>' + esc(euro(0)) + '</td></tr>' +
      '<tr><td>Totale non soggetto IVA (N2)</td><td>' + esc(euro(totale)) + '</td></tr>' +
      '<tr><td>Totale IVA</td><td>' + esc(euro(0)) + '</td></tr>' +
      '<tr class="sf-documento"><td>Totale documento</td><td>' + esc(euro(totale)) + '</td></tr></tbody></table>' +
      '<div class="sf-netto"><span>Netto a pagare</span><b>' + esc(euro(totale)) + '</b></div></div></div>' +

      '<p class="sf-copia">' + (d.numero
        ? 'Copia di cortesia della fattura elettronica inviata al Sistema di Interscambio. Il documento XML originale è disponibile sul portale "Fatture e Corrispettivi" dell\'Agenzia delle Entrate.'
        : 'Bozza senza numero: non è ancora una fattura e non ha valore fiscale.') + '</p>';
  }

  /** Prepara il foglio A4 (nascosto sullo schermo) e apre la stampa: da lì si può anche salvare il PDF. */
  function stampaDocumento(tipo, d) {
    var fattura = tipo === 'fatture';
    var ds = ditta();
    var c = trovaCliente(d.cliente_id) || {};
    var righe = righeDi(tipo, d.id);
    var titolare = [ds.titolare_nome, ds.titolare_cognome].filter(Boolean).join(' ') || ds.titolare;
    var foglio = $('stampa');
    foglio.className = fattura ? 'stampa-fattura' : 'stampa-preventivo';
    foglio.innerHTML = fattura ? htmlStampaFattura(d, righe, c, ds, titolare) : htmlStampaPreventivo(d, righe, c, ds, titolare);

    // Il nome proposto per il PDF è il titolo della pagina.
    var titoloPagina = document.title;
    var avviata = false;
    var stampa = function () {
      if (avviata) return;
      avviata = true;
      document.title = (fattura ? 'Fattura ' : 'Preventivo ') + String(d.numero || 'bozza').replace(/\//g, '-') + ' ' + nomeDelCliente(d);
      window.print();
      setTimeout(function () { document.title = titoloPagina; }, 1000);
    };
    // Prima di stampare aspetta che il logo sia caricato (al massimo un secondo e mezzo).
    var logo = foglio.querySelector('img');
    if (logo && !logo.complete) {
      logo.onload = logo.onerror = stampa;
      setTimeout(stampa, 1500);
    } else {
      stampa();
    }
  }

  /* ---------------- Conti: prima nota e contabilità ---------------- */

  var MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
  var annoConti = new Date().getFullYear();

  /** Fatture emesse e non ancora incassate, dalla scadenza più vicina. */
  function fattureDaIncassare() {
    return dati.Fatture.filter(function (f) { return f.numero && !f.data_incasso && f.stato_sdi !== 'scartata'; })
      .sort(function (a, b) { return String(a.scadenza || a.data || '') < String(b.scadenza || b.data || '') ? -1 : 1; });
  }

  function somma(righe, campo) {
    return C.arrotonda(righe.reduce(function (t, r) { return t + (Number(r[campo]) || 0); }, 0));
  }

  function euroTondo(n) {
    return Number(n).toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  }

  /** Barra "quanto sei vicino al limite": colore e scritta cambiano insieme, mai solo il colore. */
  function htmlLimite(ricavi, sogliaIva, sogliaRedditi) {
    var quota = sogliaIva > 0 ? ricavi / sogliaIva : 0;
    var stato = quota >= 1 ? 'oltre' : (quota >= 0.8 ? 'vicino' : '');
    var frase;
    if (quota >= 1) frase = 'Hai superato ' + euroTondo(sogliaIva) + ': da qui in poi serve l\'IVA. Parlane subito con il commercialista.';
    else if (quota >= 0.8) frase = 'Attenzione: mancano ' + euroTondo(sogliaIva - ricavi) + ' al limite oltre il quale serve l\'IVA.';
    else frase = 'Ti restano ' + euroTondo(sogliaIva - ricavi) + ' prima del limite oltre il quale serve l\'IVA.';
    return '<div class="carta"><h2>Limite del forfettario</h2>' +
      '<p class="valore-misura"><b>' + esc(euroTondo(ricavi)) + '</b> su ' + esc(euroTondo(sogliaIva)) + ' · ' + Math.round(quota * 100) + '%</p>' +
      '<div class="misura ' + stato + '" role="meter" aria-label="Ricavi incassati rispetto al limite" aria-valuemin="0" aria-valuemax="' + sogliaIva +
      '" aria-valuenow="' + ricavi + '"><span style="width:' + Math.min(100, Math.max(0, quota * 100)).toFixed(1) + '%"></span></div>' +
      '<p class="nota">' + (stato ? icona('attenzione', 18) : '') + esc(frase) + ' Per restare nel regime il limite è ' + esc(euroTondo(sogliaRedditi)) +
      '. Conta quello che incassi nell\'anno. I limiti si cambiano in Dati della ditta.</p></div>';
  }

  function rigaMovimento(m) {
    var entrata = m.tipo !== 'uscita';
    var c = entrata ? trovaCliente(m.cliente_id) : null;
    var sotto = [dataIt(m.data), m.categoria, entrata ? (c ? nomeCliente(c) : '') : m.fornitore,
      entrata && m.non_ricavo ? 'non è un ricavo' : ''].filter(Boolean).join(' · ');
    return '<li><a href="#/conti/' + esc(m.id) + '/modifica"><span class="tondo ' + (entrata ? 'entrata' : 'uscita') + '">' + icona(entrata ? 'entrata' : 'uscita') + '</span>' +
      '<div class="principale"><b>' + esc(m.descrizione || m.categoria || (entrata ? 'Incasso' : 'Spesa')) + '</b><small>' + esc(sotto) + '</small></div>' +
      '<div class="lato">' + (entrata ? '+ ' : '− ') + esc(euro(Math.abs(Number(m.importo) || 0))) + '</div></a></li>';
  }

  function htmlAzioniConti() {
    return '<div class="griglia">' +
      '<a class="bottone pieno alto" href="#/conti/nuovo/entrata">' + icona('entrata', 18) + 'Incasso</a>' +
      '<a class="bottone tonale alto" href="#/conti/nuovo/uscita">' + icona('uscita', 18) + 'Spesa</a></div>';
  }

  function vistaConti() {
    if (seMotoreVecchio('Conti', '#/home')) return;
    intestazione('Conti', '#/home');
    var f = filtro.conti;
    var anni = {};
    anni[new Date().getFullYear()] = true;
    dati.PrimaNota.forEach(function (m) { var a = +String(m.data || '').slice(0, 4); if (a) anni[a] = true; });
    var elencoAnni = Object.keys(anni).map(Number).sort(function (a, b) { return b - a; });
    if (!anni[annoConti]) annoConti = elencoAnni[0];
    var r = C.riepilogoAnno(dati.PrimaNota, annoConti);
    var stima = C.stimaImposta(r.ricavi, imp('coefficiente_redditivita'), imp('aliquota_imposta'));
    var aperte = fattureDaIncassare();
    var mesi = r.mesi.map(function (m, i) { return { nome: MESI[i], entrate: m.entrate, uscite: m.uscite }; })
      .filter(function (m) { return m.entrate || m.uscite; });

    vista.innerHTML = htmlAzioniConti() +
      (elencoAnni.length > 1 ? '<div class="filtri" id="anni">' + elencoAnni.map(function (a) {
        return htmlFiltro('data-anno', a, String(a), a === annoConti);
      }).join('') + '</div>' : '') +
      '<div class="griglia">' +
      '<div class="riquadro valore primario"><b>' + esc(euro(r.ricavi)) + '</b><small>Incassato nel ' + annoConti + '</small></div>' +
      '<div class="riquadro valore"><b>' + esc(euro(r.uscite)) + '</b><small>Spese nel ' + annoConti + '</small></div>' +
      '</div><div class="griglia">' +
      '<div class="riquadro valore"><b>' + esc(euro(r.saldo)) + '</b><small>Resta (entrate meno spese)</small></div>' +
      '<div class="riquadro valore"><b>' + esc(stima ? euro(stima.imposta) : '—') + '</b><small>Imposta stimata</small></div>' +
      '</div>' +
      htmlLimite(r.ricavi, impNumero('soglia_iva', 85000), impNumero('soglia_redditi', 100000)) +
      '<div class="carta contorno"><p class="nota">' + (stima
        ? 'Imposta stimata: ' + esc(euro(stima.reddito)) + ' di reddito (' + esc(imp('coefficiente_redditivita')) + '% degli incassi) × ' +
          esc(imp('aliquota_imposta')) + '%. È una stima: i contributi INPS sono a parte.'
        : 'Per vedere la stima dell\'imposta scrivi coefficiente di redditività e aliquota in <a href="#/ditta">Dati della ditta</a>.') +
      ' Nel forfettario le spese non si scaricano: qui servono a te per capire quanto resta davvero.</p></div>' +
      (aperte.length ? '<div class="carta"><h2 class="grande">Da incassare<span class="conteggio neutro">' + esc(euro(somma(aperte, 'totale'))) + '</span></h2>' +
        '<ul class="elenco">' + aperte.slice(0, 5).map(function (d) { return rigaDocumento('fatture', d); }).join('') + '</ul></div>' : '') +
      (mesi.length ? '<div class="carta"><h2>Mese per mese</h2><table class="tabella"><thead><tr><th>Mese</th><th class="num">Entrate</th>' +
        '<th class="num">Spese</th><th class="num">Resta</th></tr></thead><tbody>' + mesi.map(function (m) {
          return '<tr><td>' + m.nome + '</td><td class="num">' + esc(euro(m.entrate)) + '</td><td class="num">' + esc(euro(m.uscite)) +
            '</td><td class="num">' + esc(euro(C.arrotonda(m.entrate - m.uscite))) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '') +
      '<div class="azioni"><button class="bottone" id="esporta-conti">' + icona('scarica', 18) + 'Movimenti ' + annoConti + ' (Excel)</button>' +
      '<button class="bottone" id="esporta-fatture">' + icona('scarica', 18) + 'Fatture ' + annoConti + ' (Excel)</button></div>' +
      '<h2 class="titolo-sezione">Movimenti</h2>' +
      htmlRicerca('Cerca movimenti', 'Cerca per descrizione, categoria…', f.testo) +
      '<div class="filtri" id="filtri">' + [['', 'Tutti'], ['entrata', 'Incassi'], ['uscita', 'Spese']].map(function (o) {
        return htmlFiltro('data-tipo', o[0], o[1], f.tipo === o[0]);
      }).join('') + '</div><ul class="elenco" id="elenco"></ul>';

    function delAnno(righe) {
      return righe.filter(function (x) { return +String(x.data || '').slice(0, 4) === annoConti; })
        .sort(function (a, b) { return String(a.data) < String(b.data) ? -1 : 1; });
    }
    function riempi() {
      var q = norm(f.testo);
      var righe = delAnno(dati.PrimaNota).reverse().filter(function (m) {
        if (f.tipo && (m.tipo === 'uscita' ? 'uscita' : 'entrata') !== f.tipo) return false;
        return !q || norm([m.descrizione, m.categoria, m.fornitore, m.metodo].join(' ')).indexOf(q) !== -1;
      });
      $('elenco').innerHTML = righe.length ? righe.slice(0, 300).map(rigaMovimento).join('')
        : '<li class="vuoto">' + (r.quanti ? 'Nessun movimento trovato.' : 'Ancora nessun movimento nel ' + annoConti + '.') + '</li>';
    }
    $('cerca').oninput = function () { f.testo = this.value; riempi(); };
    $('filtri').onclick = function (ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      f.tipo = b.dataset.tipo;
      vistaConti();
    };
    if ($('anni')) {
      $('anni').onclick = function (ev) {
        var b = ev.target.closest('button');
        if (!b) return;
        annoConti = +b.dataset.anno;
        vistaConti();
      };
    }
    $('esporta-conti').onclick = function () {
      var righe = delAnno(dati.PrimaNota).map(function (m) {
        var c = trovaCliente(m.cliente_id);
        return { data: dataIt(m.data), tipo: m.tipo === 'uscita' ? 'Spesa' : 'Incasso', importo: Number(m.importo) || 0, categoria: m.categoria,
          metodo: C.nomePagamento(m.metodo), chi: m.tipo === 'uscita' ? m.fornitore : (c ? nomeCliente(c) : ''), descrizione: m.descrizione,
          ricavo: m.tipo === 'uscita' ? '' : !m.non_ricavo };
      });
      if (!righe.length) { avviso('Nessun movimento nel ' + annoConti + '.'); return; }
      scaricaFile('movimenti-' + annoConti + '.csv', C.csv(righe, [['data', 'Data'], ['tipo', 'Tipo'], ['importo', 'Importo'], ['categoria', 'Categoria'],
        ['metodo', 'Pagato con'], ['chi', 'Cliente o fornitore'], ['descrizione', 'Descrizione'], ['ricavo', 'Conta come ricavo']]), 'text/csv;charset=utf-8');
    };
    $('esporta-fatture').onclick = function () {
      var righe = delAnno(dati.Fatture.filter(function (x) { return x.numero; })).map(function (x) {
        return { numero: x.numero, data: dataIt(x.data), cliente: nomeDelCliente(x), imponibile: Number(x.imponibile) || 0, rivalsa: Number(x.rivalsa_inps) || 0,
          bollo: Number(x.bollo) || 0, totale: Number(x.totale) || 0, incasso: dataIt(x.data_incasso), stato: statoDocumento('fatture', x).nome };
      });
      if (!righe.length) { avviso('Nessuna fattura emessa nel ' + annoConti + '.'); return; }
      scaricaFile('fatture-' + annoConti + '.csv', C.csv(righe, [['numero', 'Numero'], ['data', 'Data'], ['cliente', 'Cliente'], ['imponibile', 'Imponibile'],
        ['rivalsa', 'Rivalsa INPS'], ['bollo', 'Bollo'], ['totale', 'Totale'], ['incasso', 'Incassata il'], ['stato', 'Stato']]), 'text/csv;charset=utf-8');
    };
    riempi();
  }

  var CAMPI_MOVIMENTO = [
    { sezione: 'Movimento' },
    { id: 'tipo', etichetta: 'Tipo', tipo: 'scelta', opzioni: [['entrata', 'Incasso'], ['uscita', 'Spesa']] },
    { id: 'importo', etichetta: 'Importo (€)', tipo: 'numero', meta: true },
    { id: 'data', etichetta: 'Data', tipo: 'data', meta: true },
    { id: 'descrizione', etichetta: 'Descrizione (es. antenna sig. Rossi)' },
    { id: 'categoria', etichetta: 'Categoria', elenco: 'categoria_conti', meta: true },
    { id: 'metodo', etichetta: 'Pagato con', tipo: 'tendina', opzioni: opzioniPagamento, meta: true },
    { id: 'cliente_id', etichetta: 'Cliente (se c\'è)', tipo: 'tendina', solo: 'entrata',
      opzioni: function () { return [['', '— nessuno —']].concat(vociClienti().map(function (v) { return [v.id, v.testo]; })); } },
    { id: 'fornitore', etichetta: 'Fornitore o negozio', elenco: 'fornitore', solo: 'uscita' },
    { id: 'non_ricavo', etichetta: 'Non è un ricavo (rimborso, prestito…)', tipo: 'spunta', solo: 'entrata' }
  ];

  function vistaModuloMovimento(id, tipoNuovo) {
    if (seMotoreVecchio('Conti', '#/conti')) return;
    var m = id ? dati.PrimaNota.find(function (x) { return x.id === id; }) : null;
    if (id && !m) { location.hash = '#/conti'; return; }
    var spesa = tipoNuovo === 'uscita';
    vistaModulo({
      tabella: 'PrimaNota', campi: CAMPI_MOVIMENTO, record: m,
      predefinito: { tipo: spesa ? 'uscita' : 'entrata', data: oggi(), metodo: 'contanti', non_ricavo: false },
      titoloNuovo: spesa ? 'Nuova spesa' : 'Nuovo incasso',
      indietro: '#/conti', indietroElenco: '#/conti',
      confermaElimina: m && m.documento_id ? 'Eliminare questo incasso? La fattura tornerà da incassare.' : 'Eliminare questo movimento?',
      altreModifiche: function (r) {
        return r.documento_id && dati.Fatture.some(function (x) { return x.id === r.documento_id; })
          ? [{ op: 'salva', tabella: 'Fatture', record: { id: r.documento_id, data_incasso: '' } }] : [];
      },
      dopo: function () { return '#/conti'; },
      valida: function (v) {
        if (!(v.importo > 0)) return 'Scrivi l\'importo.';
        if (!v.data) return 'Scegli la data.';
        if (!v.categoria) v.categoria = 'Altro';
        if (v.tipo === 'uscita') { v.cliente_id = ''; v.non_ricavo = false; } else { v.fornitore = ''; }
        return '';
      }
    });
  }

  /* ---------------- Dati della ditta (scheda Impostazioni del foglio) ---------------- */

  var CAMPI_DITTA = [
    { sezione: 'La ditta' },
    { id: 'ragione_sociale', etichetta: 'Nome della ditta' },
    { id: 'titolare_nome', etichetta: 'Nome del titolare', meta: true },
    { id: 'titolare_cognome', etichetta: 'Cognome del titolare', meta: true },
    { id: 'partita_iva', etichetta: 'Partita IVA', modo: 'numeric', meta: true },
    { id: 'codice_fiscale', etichetta: 'Codice fiscale', meta: true },
    { sezione: 'Sede' },
    { id: 'indirizzo', etichetta: 'Via e numero civico' },
    { id: 'cap', etichetta: 'CAP', modo: 'numeric', max: 5, meta: true },
    { id: 'citta', etichetta: 'Città', meta: true },
    { id: 'provincia', etichetta: 'Provincia (sigla)', max: 2 },
    { sezione: 'Contatti' },
    { id: 'telefono', etichetta: 'Telefono', input: 'tel', meta: true },
    { id: 'email', etichetta: 'Email', input: 'email', meta: true },
    { id: 'pec', etichetta: 'PEC', input: 'email' },
    { id: 'sito_web', etichetta: 'Sito web', meta: true },
    { id: 'codice_sdi', etichetta: 'Il tuo codice SDI', meta: true },
    { sezione: 'Per farti pagare' },
    { id: 'iban', etichetta: 'IBAN' },
    { id: 'banca', etichetta: 'Banca' },
    { sezione: 'Preventivi e fatture' },
    { id: 'tariffa_oraria', etichetta: 'Manodopera, € all\'ora', modo: 'decimal', meta: true },
    { id: 'validita_preventivo_giorni', etichetta: 'Preventivo valido (giorni)', modo: 'numeric', meta: true },
    { id: 'giorni_pagamento', etichetta: 'Fatture: giorni per pagare', modo: 'numeric' },
    { id: 'note_preventivo', etichetta: 'Note in fondo a ogni preventivo', tipo: 'area',
      aiuto: 'Una nota per riga. Se la riga comincia con ! viene stampata in rosso.' },
    { id: 'ultimo_numero_fattura', etichetta: 'Ultima fattura emessa',
      aiuto: 'Esempio: 5/27. Se quest\'anno hai già fatto fatture con un altro programma scrivi qui l\'ultima: il gestionale continua dal numero dopo.' },
    { id: 'ultimo_numero_preventivo', etichetta: 'Ultimo preventivo fatto fuori dal gestionale', aiuto: 'Esempio: 12/27. Lascia vuoto per partire da 1.' },
    { sezione: 'Regole fiscali (chiedi conferma al commercialista)' },
    { id: 'rivalsa_inps_percentuale', etichetta: 'Rivalsa INPS %', modo: 'decimal', aiuto: 'Scrivi 0 per non applicarla mai.' },
    { id: 'bollo_soglia', etichetta: 'Bollo sopra (€)', modo: 'decimal', meta: true },
    { id: 'bollo_importo', etichetta: 'Bollo (€)', modo: 'decimal', meta: true },
    { id: 'soglia_iva', etichetta: 'Limite IVA (€)', modo: 'numeric', meta: true },
    { id: 'soglia_redditi', etichetta: 'Limite del regime (€)', modo: 'numeric', meta: true },
    { id: 'coefficiente_redditivita', etichetta: 'Redditività %', modo: 'decimal', meta: true },
    { id: 'aliquota_imposta', etichetta: 'Imposta % (5 o 15)', modo: 'decimal', meta: true }
  ];
  var NUMERI_DITTA = ['tariffa_oraria', 'validita_preventivo_giorni', 'giorni_pagamento', 'rivalsa_inps_percentuale', 'bollo_soglia',
    'bollo_importo', 'soglia_iva', 'soglia_redditi', 'coefficiente_redditivita', 'aliquota_imposta'];

  function vistaModuloDitta() {
    if (seMotoreVecchio('Dati della ditta', '#/impostazioni')) return;
    var attuali = {};
    CAMPI_DITTA.forEach(function (c) { if (c.id) attuali[c.id] = imp(c.id); });
    vistaModulo({
      campi: CAMPI_DITTA, record: attuali, titolo: 'Dati della ditta', senzaElimina: true,
      indietro: '#/impostazioni',
      dopo: function () { return '#/impostazioni'; },
      valida: function (v) {
        v.partita_iva = v.partita_iva.replace(/^IT/i, '').replace(/\s/g, '');
        v.codice_fiscale = v.codice_fiscale.replace(/\s/g, '').toUpperCase();
        v.provincia = v.provincia.toUpperCase();
        v.iban = v.iban.replace(/\s/g, '').toUpperCase();
        if (v.partita_iva && !/^\d{11}$/.test(v.partita_iva)) return 'La partita IVA deve avere 11 cifre.';
        if (v.codice_fiscale && !/^([A-Z0-9]{16}|\d{11})$/.test(v.codice_fiscale)) return 'Il codice fiscale ha 16 caratteri.';
        if (v.cap && !/^\d{5}$/.test(v.cap)) return 'Il CAP ha 5 cifre.';
        var sbagliato = '';
        NUMERI_DITTA.forEach(function (k) {
          v[k] = v[k].replace(/\s/g, '').replace(',', '.');
          if (v[k] && isNaN(Number(v[k]))) sbagliato = k;
        });
        if (sbagliato) return 'Controlla i numeri: "' + v[sbagliato] + '" non è un numero.';
        if (v.ultimo_numero_fattura && !C.leggiNumero(v.ultimo_numero_fattura)) return 'L\'ultima fattura va scritta come 5/27.';
        if (v.ultimo_numero_preventivo && !C.leggiNumero(v.ultimo_numero_preventivo)) return 'L\'ultimo preventivo va scritto come 12/27.';
        return '';
      },
      salva: function (v) {
        var operazioni = [];
        Object.keys(attuali).forEach(function (k) {
          if (v[k] !== attuali[k]) operazioni.push({ op: 'salva', tabella: 'Impostazioni', record: { id: k, valore: v[k] } });
        });
        if (operazioni.length) registraTutte(operazioni);
      }
    });
  }

  /* ---------------- Utili per le antenne ---------------- */

  function voceMenu(href, segno, nome, sotto) {
    return '<li><a href="' + href + '"><span class="tondo">' + icona(segno) + '</span><div class="principale"><b>' + esc(nome) + '</b><small>' +
      esc(sotto) + '</small></div><span class="freccia">' + icona('freccia') + '</span></a></li>';
  }

  function vistaUtili() {
    intestazione('Utili', '#/impostazioni');
    vista.innerHTML = '<ul class="elenco">' +
      voceMenu('#/utili/frequenze', 'parabola', 'Frequenze SAT e DTT', 'Transponder e MUX da usare per il puntamento') +
      voceMenu('#/utili/parabola', 'bussola', 'Dove puntare la parabola', 'Azimut, elevazione e rotazione dell\'LNB') +
      voceMenu('#/utili/canali', 'tv', 'Canali TV e LNB', 'Da canale a frequenza, tensione e tono 22k') +
      '</ul><p class="nota centrata">Funzionano anche senza rete.</p>';
  }

  var COLORI_USCITE = { VL: 'Nero', HL: 'Verde', VH: 'Rosso', HH: 'Giallo' };

  function testoLnb(freq, pol) {
    var l = C.lnb(freq, pol);
    return l ? l.tensione + ' V' + (l.tono ? ' + 22k' : '') + ' · sul cavo ' + l.cavo + ' MHz' : '';
  }

  function vistaFrequenze() {
    intestazione('SAT e DTT', '#/utili');
    var html = '';
    UTILI.satelliti.forEach(function (g) {
      html += '<div class="carta"><h2 class="grande">' + esc(g.titolo) + '</h2><p class="nota">' + esc(g.sotto) + '</p><ul class="frequenze">' +
        g.righe.map(function (r) {
          return '<li><div class="principale">' +
            (r.uscita ? '<span class="spina ' + r.uscita.toLowerCase() + '" title="' + COLORI_USCITE[r.uscita] + '"></span>' : '') +
            '<b>' + esc(r.nome) + '</b>' + (r.nota ? '<small>Riferimento: ' + esc(r.nota) + '</small>' : '') + '</div>' +
            '<div class="numeri"><b>' + r.freq + ' ' + r.pol + '</b><small>SR ' + r.sr + ' · FEC ' + esc(r.fec) + ' · DVB-' + esc(r.dvb) + '</small><small>' +
            esc(testoLnb(r.freq, r.pol)) + '</small></div></li>';
        }).join('') + '</ul></div>';
    });
    UTILI.terrestre.forEach(function (g) {
      html += '<div class="carta"><h2 class="grande">Digitale terrestre · ' + esc(g.titolo) + '</h2><p class="nota">' + esc(g.sotto) + '</p><ul class="frequenze">' +
        g.mux.map(function (m) {
          return '<li><div class="principale"><b>' + esc(m.nome) + '</b><small>' + esc(m.canali) + '</small></div>' +
            '<div class="numeri"><b>CH ' + m.canale + '</b><small>' + C.frequenzaCanale(m.canale) + ' MHz</small><small>' +
            (m.dvb === 'T2' ? '<span class="etichetta">DVB-T2</span>' : 'DVB-T') + '</small></div></li>';
        }).join('') + '</ul></div>';
    });
    html += '<div class="carta"><h2>Promemoria</h2><dl class="dati">' +
      UTILI.promemoria.map(function (p) { return rigaDato(p[0], p[1]); }).join('') + '</dl></div>' +
      '<p class="nota centrata">Dati controllati ' + esc(UTILI.controllati) + ' (' + esc(UTILI.fonti) + '): possono cambiare.</p>';
    vista.innerHTML = html;
  }

  function vistaParabola() {
    intestazione('Puntamento', '#/utili');
    var posto = leggi(K.posto, { lat: 46, lon: 13.2 });
    vista.innerHTML =
      '<form id="modulo" novalidate><fieldset><legend>Dove sei</legend><div class="riga">' +
      htmlCampo({ id: 'lat', etichetta: 'Latitudine (nord)', tipo: 'numero' }, posto) +
      htmlCampo({ id: 'lon', etichetta: 'Longitudine (est)', tipo: 'numero' }, posto) + '</div>' +
      '<div class="azioni"><button type="button" class="bottone tonale" id="gps">' + icona('posizione', 18) + 'Usa la mia posizione</button></div>' +
      '</fieldset></form><div id="risultati"></div>' +
      '<div class="carta contorno"><p class="nota">L\'azimut è misurato dal nord vero: in Friuli la bussola segna circa 4–5° in meno. ' +
      'L\'elevazione è quella reale verso il satellite (sulle parabole offset il disco resta più verticale: usa la scala del supporto). ' +
      'La rotazione dell\'LNB è indicativa e si intende guardando la parabola dal davanti.</p></div>';

    function calcola() {
      var lat = Number($('f-lat').value);
      var lon = Number($('f-lon').value);
      if ($('f-lat').value === '' || $('f-lon').value === '' || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        $('risultati').innerHTML = '<p class="vuoto">Scrivi latitudine e longitudine.</p>';
        return;
      }
      salva(K.posto, { lat: lat, lon: lon });
      $('risultati').innerHTML = '<ul class="frequenze punti">' + UTILI.orbite.map(function (o) {
        var p = C.puntamento(lat, lon, o[1]);
        var giro = Math.abs(p.rotazione) < 0.5 ? 'LNB dritto' : 'LNB ' + cifra(Math.abs(p.rotazione)) + '° ' + (p.rotazione > 0 ? 'orario' : 'antiorario');
        return '<li><div class="principale"><b>' + esc(o[0]) + '</b><small>' + (p.visibile ? esc(giro) : 'Da qui non si vede') + '</small></div>' +
          (p.visibile ? '<div class="numeri"><b>' + cifra(p.azimut) + '°</b><small>azimut</small></div>' +
            '<div class="numeri"><b>' + cifra(p.elevazione) + '°</b><small>elevazione</small></div>' : '') + '</li>';
      }).join('') + '</ul>';
    }
    $('modulo').oninput = calcola;
    $('modulo').onsubmit = function (ev) { ev.preventDefault(); };
    $('gps').onclick = function () {
      if (!navigator.geolocation) { avviso('Questo dispositivo non dà la posizione.'); return; }
      avviso('Cerco la posizione…');
      navigator.geolocation.getCurrentPosition(function (pos) {
        $('f-lat').value = Math.round(pos.coords.latitude * 1000) / 1000;
        $('f-lon').value = Math.round(pos.coords.longitude * 1000) / 1000;
        calcola();
        avviso('Posizione aggiornata.');
      }, function () { avviso('Posizione non disponibile: scrivi le coordinate a mano.'); }, { enableHighAccuracy: true, timeout: 15000 });
    };
    calcola();
  }

  function vistaCanali() {
    intestazione('Canali e LNB', '#/utili');
    var righe = '';
    for (var ch = 21; ch <= 48; ch++) {
      righe += '<tr><td>CH ' + ch + '</td><td class="num">' + C.frequenzaCanale(ch) + ' MHz</td><td class="num">' +
        (C.frequenzaCanale(ch) - 4) + '–' + (C.frequenzaCanale(ch) + 4) + '</td></tr>';
    }
    vista.innerHTML =
      '<form id="modulo" novalidate>' +
      '<fieldset><legend>Digitale terrestre: canale e frequenza</legend><div class="riga">' +
      htmlCampo({ id: 'canale', etichetta: 'Canale', tipo: 'numero' }, { canale: 30 }) +
      htmlCampo({ id: 'mhz', etichetta: 'Frequenza (MHz)', tipo: 'numero' }, { mhz: 546 }) + '</div>' +
      '<p class="esito" id="esito-canale" aria-live="polite"></p></fieldset>' +
      '<fieldset><legend>Satellite: cosa chiede l\'LNB universale</legend><div class="riga">' +
      htmlCampo({ id: 'freq', etichetta: 'Frequenza (MHz)', tipo: 'numero' }, { freq: 11766 }) +
      htmlCampo({ id: 'pol', etichetta: 'Polarità', tipo: 'tendina', opzioni: [['V', 'Verticale'], ['H', 'Orizzontale']] }, { pol: 'V' }) + '</div>' +
      '<p class="esito" id="esito-lnb" aria-live="polite"></p></fieldset></form>' +
      '<div class="carta"><h2>Canali del digitale terrestre</h2><table class="tabella"><thead><tr><th>Canale</th><th class="num">Centro</th>' +
      '<th class="num">Da–a (MHz)</th></tr></thead><tbody>' + righe + '</tbody></table>' +
      '<p class="nota">Dal 49 al 60 (694–790 MHz) c\'è il 5G e dal 61 al 69 (790–862 MHz) il 4G: la TV finisce al 48 e serve il filtro. ' +
      'In VHF i canali 5–12 vanno da 174 a 230 MHz, larghi 7 MHz.</p></div>';

    function canale() {
      var ch = Number($('f-canale').value);
      var f = C.frequenzaCanale(ch);
      $('esito-canale').textContent = f
        ? 'Canale ' + ch + ': centro ' + cifra(f) + ' MHz (' + (ch >= 21 ? 'da ' + (f - 4) + ' a ' + (f + 4) : 'da ' + cifra(f - 3.5) + ' a ' + cifra(f + 3.5)) + '). ' + C.usoCanale(ch) + '.'
        : 'I canali vanno da 5 a 12 (VHF) e da 21 a 69 (UHF).';
    }
    function lnb() {
      var l = C.lnb($('f-freq').value, $('f-pol').value);
      $('esito-lnb').textContent = l
        ? 'Banda ' + l.banda + ': ' + l.tensione + ' V, tono 22k ' + (l.tono ? 'acceso' : 'spento') + '. Sul cavo arriva a ' + l.cavo +
          ' MHz. Con l\'LNB quattro è l\'uscita ' + l.uscita + ' (' + COLORI_USCITE[l.uscita].toLowerCase() + ' sul promemoria).'
        : 'La banda Ku va da 10700 a 12750 MHz.';
    }
    $('modulo').onsubmit = function (ev) { ev.preventDefault(); };
    $('modulo').oninput = function (ev) {
      if (ev.target.id === 'f-canale') {
        var f = C.frequenzaCanale(Number(ev.target.value));
        if (f) $('f-mhz').value = f;
        canale();
      } else if (ev.target.id === 'f-mhz') {
        var ch = C.canaleDaFrequenza(ev.target.value);
        if (ch) $('f-canale').value = ch;
        canale();
      } else {
        lnb();
      }
    };
    canale();
    lnb();
  }

  /* ---------------- Altro ---------------- */

  function vistaAltro() {
    intestazione('Altro');
    var quando = ultimaSync ? new Date(ultimaSync).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : 'mai';
    vista.innerHTML =
      '<ul class="elenco">' +
      voceMenu('#/conti', 'portafoglio', 'Conti', 'Incassi, spese e limite del forfettario') +
      voceMenu('#/utili', 'parabola', 'Utili per le antenne', 'Frequenze SAT e DTT, puntamento, canali') +
      voceMenu('#/ditta', 'ditta', 'Dati della ditta', 'Intestazione dei documenti, IBAN, regole fiscali') +
      '</ul>' +
      '<div class="carta"><h2>Dati</h2><dl class="dati">' +
      rigaDato('Ultimo aggiornamento', quando) +
      rigaDato('Modifiche in coda', String(coda.length)) +
      rigaDato('Motore nel foglio', versioneMotore ? 'versione ' + versioneMotore : 'da aggiornare') +
      (ultimoErrore ? rigaDato('Ultimo errore', ultimoErrore) : '') +
      '</dl><div class="azioni"><button class="bottone pieno" id="aggiorna">' + icona('aggiorna', 18) + 'Aggiorna adesso</button></div></div>' +
      '<div class="carta"><h2>Collegamento al foglio</h2>' +
      '<p class="nota">Questo dispositivo è collegato al foglio Google. Se cambi la chiave dal menu Gestionale del foglio, ricollega l\'app.</p>' +
      '<div class="azioni"><button class="bottone tonale" id="ricollega">Ricollega</button>' +
      '<button class="bottone pericolo" id="scollega">Scollega questo dispositivo</button></div></div>' +
      '<p class="nota centrata">Gestionale Cavenaghi Servizi · versione ' + VERSIONE_APP + '</p>';
    $('aggiorna').onclick = function () { sincronizza(true); };
    $('ricollega').onclick = function () { vistaConfigurazione(); };
    $('scollega').onclick = function () {
      var msg = coda.length
        ? 'Ci sono ' + coda.length + ' modifiche non ancora inviate che andranno perse. Scollegare comunque?'
        : 'Scollegare questo dispositivo? I dati restano nel foglio Google.';
      if (!confirm(msg)) return;
      Object.keys(K).forEach(function (k) { localStorage.removeItem(K[k]); });
      location.hash = '';
      location.reload();
    };
  }

  /* ---------------- Navigazione ---------------- */

  function mostra() {
    if (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) &&
        document.activeElement.closest('#modulo')) {
      return; // non ridisegnare un modulo mentre si scrive
    }
    if (!config) { vistaConfigurazione(); aggiornaStato(); return; }
    $('schede').hidden = false;
    var pezzi = location.hash.replace(/^#\/?/, '').split('?');
    var p = pezzi[0].split('/');
    var q = {};
    new URLSearchParams(pezzi[1] || '').forEach(function (valore, chiave) { q[chiave] = valore; });
    var scheda = p[0] || 'home';
    // Quale voce della barra in basso resta accesa per ogni sezione.
    var accesa = { preventivi: 'documenti', fatture: 'documenti', conti: 'impostazioni', utili: 'impostazioni', ditta: 'impostazioni' }[scheda] || scheda;
    document.querySelectorAll('#schede a').forEach(function (a) {
      a.classList.toggle('attiva', a.dataset.scheda === accesa);
    });
    if (scheda === 'clienti') {
      if (p[1] === 'nuovo') vistaModuloCliente();
      else if (p[1] && p[2] === 'modifica') vistaModuloCliente(p[1]);
      else if (p[1]) vistaCliente(p[1]);
      else vistaClienti();
    } else if (scheda === 'articoli') {
      if (p[1] === 'nuovo') vistaModuloArticolo();
      else if (p[1] && p[2] === 'modifica') vistaModuloArticolo(p[1]);
      else if (p[1]) vistaArticolo(p[1]);
      else vistaArticoli();
    } else if (scheda === 'documenti' || scheda === 'preventivi' || scheda === 'fatture') {
      if (scheda === 'documenti') scheda = ultimiDocumenti;
      ultimiDocumenti = scheda;
      if (p[1] === 'nuovo' || p[1] === 'nuova') vistaModuloDocumento(scheda, null, q);
      else if (p[1] && p[2] === 'modifica') vistaModuloDocumento(scheda, p[1], q);
      else if (p[1]) vistaDocumento(scheda, p[1]);
      else {
        if (q.stato !== undefined) filtro[scheda].stato = q.stato;
        vistaDocumenti(scheda);
      }
    } else if (scheda === 'conti') {
      if (p[1] === 'nuovo') vistaModuloMovimento(null, p[2]);
      else if (p[1] && p[2] === 'modifica') vistaModuloMovimento(p[1]);
      else vistaConti();
    } else if (scheda === 'utili') {
      if (p[1] === 'frequenze') vistaFrequenze();
      else if (p[1] === 'parabola') vistaParabola();
      else if (p[1] === 'canali') vistaCanali();
      else vistaUtili();
    } else if (scheda === 'ditta') {
      vistaModuloDitta();
    } else if (scheda === 'impostazioni') {
      vistaAltro();
    } else {
      vistaHome();
    }
    aggiornaStato();
  }

  window.addEventListener('hashchange', function () {
    if (finestra.open) finestra.close();
    if (document.activeElement) document.activeElement.blur();
    mostra();
    vista.scrollTop = 0;
  });
  window.addEventListener('online', function () { sincronizza(); });
  window.addEventListener('offline', aggiornaStato);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') sincronizza();
  });
  $('stato-sync').onclick = function () { sincronizza(true); };

  // Icone fisse della pagina (barra in basso, freccia "indietro").
  document.querySelectorAll('[data-icona]').forEach(function (el) { el.innerHTML = icona(el.dataset.icona); });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () { /* l'app funziona anche senza */ });
  }

  mostra();
  sincronizza();
})();
