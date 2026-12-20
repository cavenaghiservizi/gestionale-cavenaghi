/* Gestionale Cavenaghi Servizi – app (PWA).
 * Tiene una copia locale dei dati per funzionare senza rete; le modifiche
 * fatte offline restano in coda e partono appena torna la connessione.
 */
(function () {
  'use strict';

  var TABELLE = ['Clienti', 'Articoli', 'Categorie', 'Fornitori', 'Impostazioni'];
  var K = { config: 'gc.config', dati: 'gc.dati', coda: 'gc.coda', sync: 'gc.ultimaSync' };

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
  var inCorso = false;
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
    'nuvola-spenta': '<path d="M17.5 19a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 6.2 9.1 5 5 0 0 0 7 19z"/><path d="m3 3 18 18"/>'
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
  function registra(op) {
    applicaLocale(op);
    coda.push(op);
    salva(K.dati, dati);
    salva(K.coda, coda);
    aggiornaStato();
    sincronizza();
  }

  function sincronizza(manuale) {
    if (!config || inCorso) return Promise.resolve();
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

    return invio.then(function () {
      return chiama({ azione: 'leggi', tabelle: TABELLE });
    }).then(function (j) {
      TABELLE.forEach(function (t) { dati[t] = j.tabelle[t] || []; });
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
      mostra();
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
    { sezione: 'Prezzi e scorte' },
    { id: 'prezzo_vendita', etichetta: 'Prezzo di vendita (€)', tipo: 'numero', meta: true },
    { id: 'costo_acquisto', etichetta: 'Costo di acquisto (€)', tipo: 'numero', meta: true },
    { id: 'giacenza', etichetta: 'Giacenza', tipo: 'numero', meta: true },
    { id: 'scorta_minima', etichetta: 'Scorta minima', tipo: 'numero', meta: true },
    { id: 'fornitore', etichetta: 'Fornitore', elenco: 'fornitore' },
    { id: 'note_costo', etichetta: 'Note sul costo' },
    { id: 'note', etichetta: 'Note', tipo: 'area' }
  ];

  function valoriElenco(nome) {
    var visti = {};
    var sorgente = nome === 'fornitore'
      ? dati.Fornitori.map(function (f) { return f.nome; }).concat(dati.Articoli.map(function (a) { return a.fornitore; }))
      : dati.Categorie.map(function (c) { return c[nome]; }).concat(dati.Articoli.map(function (a) { return a[nome]; }));
    return sorgente.filter(function (v) {
      if (!v || visti[v]) return false;
      visti[v] = true;
      return true;
    }).sort(function (a, b) { return a.localeCompare(b, 'it'); });
  }

  function htmlCampo(c, r) {
    var v = r[c.id];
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
      corpo = '<input type="number" step="any" inputmode="decimal"' + attr + ' value="' + esc(v === null ? '' : v) + '">';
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
    return '<div class="campo" data-solo="' + (c.solo || '') + '"><label for="f-' + c.id + '">' + esc(c.etichetta) + '</label>' + corpo + '</div>';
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
        html += '<fieldset><legend>' + esc(c.sezione) + '</legend>';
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
      if (!c.id) return;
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
  var filtro = { clienti: { testo: '', tipo: '' }, articoli: { testo: '', categoria: '' } };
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

  function vistaHome() {
    intestazione('Cavenaghi Servizi');
    var scarsi = dati.Articoli.filter(sottoScorta);
    vista.innerHTML =
      '<div class="griglia">' +
      '<a class="riquadro primario" href="#/clienti">' + icona('persone') + '<b>' + dati.Clienti.length + '</b><small>Clienti</small></a>' +
      '<a class="riquadro terziario" href="#/articoli">' + icona('scatola') + '<b>' + dati.Articoli.length + '</b><small>Articoli a magazzino</small></a>' +
      '</div>' +
      '<div class="griglia">' +
      '<a class="bottone pieno alto" href="#/clienti/nuovo">' + icona('piu', 18) + 'Nuovo cliente</a>' +
      '<a class="bottone tonale alto" href="#/articoli/nuovo">' + icona('piu', 18) + 'Nuovo articolo</a>' +
      '</div>' +
      (scarsi.length
        ? '<div class="carta"><h2 class="grande">Sotto scorta minima<span class="conteggio">' + scarsi.length + '</span></h2>' +
          '<ul class="elenco">' + scarsi.slice(0, 5).map(rigaScorta).join('') + '</ul></div>'
        : '') +
      '<div class="carta contorno"><h2 class="grande">In arrivo</h2><p class="nota">Spesa e incasso rapido, preventivi, rapporti di lavoro e fatture arriveranno con le prossime fasi.</p></div>';
  }

  function rigaCliente(c) {
    var sotto = [c.citta, c.telefono].filter(Boolean).join(' · ');
    return '<li><a href="#/clienti/' + esc(c.id) + '">' + avatar(c) +
      '<div class="principale"><b>' + esc(nomeCliente(c)) + '</b><small>' + esc(sotto) + '</small></div>' +
      (c.tipo === 'azienda' ? '<span class="etichetta">' + (c.intermediario ? 'Intermediario' : 'Azienda') + '</span>' : '') +
      '</a></li>';
  }

  /** Il campo di ricerca e i filtri in cima agli elenchi. */
  function htmlRicerca(etichetta, segnaposto, testo) {
    return '<label class="ricerca">' + icona('cerca') + '<input id="cerca" type="search" aria-label="' + esc(etichetta) +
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
      (c.note ? '<div class="carta"><h2>Note</h2><p class="testo-libero">' + esc(c.note) + '</p></div>' : '');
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
    intestazione(nuovo ? opz.titoloNuovo : 'Modifica', opz.indietro, {
      azioni: '<button class="bottone pieno" type="submit" form="modulo">Salva</button>'
    });
    vista.innerHTML = '<form id="modulo" novalidate>' + htmlModulo(opz.campi, r) +
      '<div class="errore-campo" id="m-errore" role="alert"></div>' +
      (nuovo ? '' : '<div class="azioni"><button class="bottone pericolo" type="button" id="elimina">' +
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
      if (nuovo) record.id = nuovoId();
      registra({ op: 'salva', tabella: opz.tabella, record: record });
      avviso('Salvato.');
      location.hash = opz.dopo(record);
    };
    if (!nuovo) {
      $('elimina').onclick = function () {
        if (!confirm(opz.confermaElimina)) return;
        registra({ op: 'elimina', tabella: opz.tabella, id: r.id });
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
    var costi = rigaDato('Costo di acquisto', euro(a.costo_acquisto)) + rigaDato('Margine', margine === null ? '' : euro(margine)) +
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
      '<div class="carta"><h2>Costi</h2>' +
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
        return '';
      }
    });
  }

  function vistaImpostazioni() {
    intestazione('Altro');
    var quando = ultimaSync ? new Date(ultimaSync).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : 'mai';
    vista.innerHTML =
      '<div class="carta"><h2>Dati</h2><dl class="dati">' +
      rigaDato('Ultimo aggiornamento', quando) +
      rigaDato('Modifiche in coda', String(coda.length)) +
      (ultimoErrore ? rigaDato('Ultimo errore', ultimoErrore) : '') +
      '</dl><div class="azioni"><button class="bottone pieno" id="aggiorna">' + icona('aggiorna', 18) + 'Aggiorna adesso</button></div></div>' +
      '<div class="carta"><h2>Collegamento al foglio</h2>' +
      '<p class="nota">Questo dispositivo è collegato al foglio Google. Se cambi la chiave dal menu Gestionale del foglio, ricollega l\'app.</p>' +
      '<div class="azioni"><button class="bottone tonale" id="ricollega">Ricollega</button>' +
      '<button class="bottone pericolo" id="scollega">Scollega questo dispositivo</button></div></div>' +
      '<p class="nota centrata">Gestionale Cavenaghi Servizi · versione 0.2</p>';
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
    var p = location.hash.replace(/^#\/?/, '').split('/');
    var scheda = p[0] || 'home';
    document.querySelectorAll('#schede a').forEach(function (a) {
      a.classList.toggle('attiva', a.dataset.scheda === scheda);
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
    } else if (scheda === 'impostazioni') {
      vistaImpostazioni();
    } else {
      vistaHome();
    }
    aggiornaStato();
  }

  window.addEventListener('hashchange', function () {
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
