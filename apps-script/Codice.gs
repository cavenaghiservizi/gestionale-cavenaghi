/**
 * Gestionale Cavenaghi Servizi – motore (Google Apps Script)
 *
 * Questo file va incollato nell'editor Apps Script del foglio
 * "Gestionale Cavenaghi Servizi" (Estensioni → Apps Script).
 * Vedi guida/INSTALLAZIONE.md per i passaggi.
 *
 * Cosa fa:
 *  - crea le schede-tabella del gestionale (Clienti, Articoli, …);
 *  - importa una volta sola i dati dalle schede vecchie, che restano intatte;
 *  - fa una copia di sicurezza del file ogni notte (tiene le ultime 30);
 *  - risponde all'app (doPost) leggendo e scrivendo le tabelle;
 *  - assegna il numero alle fatture, uno alla volta, così non nascono doppioni.
 */

var VERSIONE = '0.2.2';
var CARTELLA_BACKUP = 'Gestionale Cavenaghi - Backup';
var BACKUP_DA_TENERE = 30;
var FUSO = 'Europe/Rome';

/* ------------------------------------------------------------------ */
/* Schema delle tabelle                                                */
/* tipo: t = testo, n = numero, d = data, dt = data e ora, b = sì/no   */
/* ------------------------------------------------------------------ */

var CAMPI_COMUNI = ['creato_il:dt', 'modificato_il:dt', 'eliminato:b'];

var SCHEMA = {
  Clienti: [
    'id:t', 'codice:t', 'tipo:t', 'intermediario:b',
    'nome:t', 'cognome:t', 'ragione_sociale:t',
    'partita_iva:t', 'codice_fiscale:t', 'codice_sdi:t', 'pec:t',
    'email:t', 'telefono:t',
    'indirizzo:t', 'civico:t', 'cap:t', 'citta:t', 'provincia:t', 'nazione:t',
    'referente:t', 'telefono_referente:t', 'email_referente:t',
    'banca:t', 'iban:t', 'note:t'
  ],
  Articoli: [
    'id:t', 'categoria:t', 'sottocategoria:t', 'tipologia:t', 'descrizione:t',
    'marca:t', 'modello:t', 'specifiche:t', 'colore:t',
    'prezzo_vendita:n', 'costo_acquisto:n', 'note_costo:t',
    'fornitore:t', 'giacenza:n', 'scorta_minima:n', 'note:t'
  ],
  MovimentiMagazzino: [
    'id:t', 'data:d', 'articolo_id:t', 'tipo:t', 'quantita:n',
    'riferimento:t', 'note:t'
  ],
  Preventivi: [
    'id:t', 'numero:t', 'data:d', 'cliente_id:t', 'intermediario_id:t',
    'stato:t', 'oggetto:t', 'metodo_pagamento:t', 'totale:n', 'note:t',
    'cliente_nome:t', 'validita_giorni:n', 'imponibile:n', 'rivalsa_inps:n', 'bollo:n',
    'applica_rivalsa:b', 'applica_bollo:b', 'fattura_id:t',
    'sconto_percento:n', 'sconto_importo:n'
  ],
  RighePreventivo: [
    'id:t', 'preventivo_id:t', 'ordine:n', 'articolo_id:t', 'tipo:t',
    'descrizione:t', 'quantita:n', 'prezzo_unitario:n', 'sconto:n', 'importo:n'
  ],
  Rapporti: [
    'id:t', 'numero:t', 'data:dt', 'cliente_id:t', 'cliente_nome:t',
    'intermediario_id:t', 'lavoro_richiesto:t', 'lavoro_svolto:t',
    'vendita:t', 'ore:n', 'totale:n', 'costo:n', 'stato:t', 'note:t',
    'pc_modello:t', 'pc_cpu:t', 'pc_core:t', 'pc_mhz:t', 'pc_ram:t',
    'pc_tpm:t', 'pc_secure_boot:t', 'pc_popcnt:t', 'pc_sse42:t', 'pc_belarc:b',
    'windows_product_key:t', 'office_product_key:t', 'firma_url:t'
  ],
  RigheRapporto: [
    'id:t', 'rapporto_id:t', 'ordine:n', 'articolo_id:t', 'tipo:t',
    'descrizione:t', 'quantita:n', 'prezzo_unitario:n', 'sconto:n', 'importo:n'
  ],
  Fatture: [
    'id:t', 'numero:t', 'anno:n', 'data:d', 'cliente_id:t',
    'rapporto_id:t', 'preventivo_id:t',
    'imponibile:n', 'rivalsa_inps:n', 'bollo:n', 'totale:n',
    'stato_sdi:t', 'file_xml:t', 'file_pdf:t', 'note:t',
    'cliente_nome:t', 'oggetto:t', 'metodo_pagamento:t', 'scadenza:d', 'data_incasso:d',
    'applica_rivalsa:b', 'applica_bollo:b',
    'sconto_percento:n', 'sconto_importo:n'
  ],
  RigheFattura: [
    'id:t', 'fattura_id:t', 'ordine:n', 'descrizione:t',
    'quantita:n', 'prezzo_unitario:n', 'importo:n',
    'articolo_id:t', 'tipo:t', 'sconto:n'
  ],
  PrimaNota: [
    'id:t', 'data:d', 'tipo:t', 'importo:n', 'categoria:t', 'metodo:t',
    'cliente_id:t', 'fornitore:t', 'descrizione:t', 'documento_id:t', 'foto_url:t',
    'non_ricavo:b'
  ],
  Fornitori: ['id:t', 'nome:t', 'note:t'],
  Categorie: ['id:t', 'ambito:t', 'categoria:t', 'sottocategoria:t', 'tipologia:t'],
  Impostazioni: ['id:t', 'valore:t', 'descrizione:t']
};

/** Valori iniziali di Impostazioni (id = nome dell'impostazione). */
var IMPOSTAZIONI_INIZIALI = [
  ['ragione_sociale', 'Cavenaghi Servizi', 'Nome della ditta sui documenti'],
  ['titolare', '', 'Nome e cognome del titolare'],
  ['partita_iva', '', 'Partita IVA (solo cifre)'],
  ['codice_fiscale', '', 'Codice fiscale del titolare'],
  ['indirizzo', '', 'Via e numero civico'],
  ['cap', '', ''],
  ['citta', '', ''],
  ['provincia', '', 'Sigla, es. UD'],
  ['telefono', '', ''],
  ['email', 'cavenaghiservizi@gmail.com', ''],
  ['pec', '', ''],
  ['iban', '', 'Per il pagamento con bonifico'],
  ['regime_fiscale', 'RF19', 'Regime forfettario'],
  ['rivalsa_inps_percentuale', '4', 'Applicata solo ai clienti azienda'],
  ['bollo_soglia', '77.47', 'Sopra questo importo si applica il bollo'],
  ['bollo_importo', '2', ''],
  ['ultimo_numero_preventivo', '', 'Gestito dal gestionale'],
  ['ultimo_numero_fattura', '', 'Gestito dal gestionale, es. 5/26'],
  ['titolare_nome', '', 'Nome del titolare, per la fattura elettronica'],
  ['titolare_cognome', '', 'Cognome del titolare, per la fattura elettronica'],
  ['banca', '', 'Nome della banca, stampato vicino all\'IBAN'],
  ['tariffa_oraria', '', 'Prezzo di un\'ora di manodopera'],
  ['validita_preventivo_giorni', '30', 'Per quanti giorni vale un preventivo'],
  ['giorni_pagamento', '30', 'Giorni per la scadenza delle fatture'],
  ['note_preventivo', 'Garanzia: 2 anni su installazione, come da legge per materiali\n' +
    'La quotazione della manodopera è stimata sulla base di canalizzazioni e passaggi cavi esistenti completamente liberi e fruibili.\n' +
    'Sono esclusi interventi elettrici sulla rete 230V e opere di ripristino edile.\n' +
    '!Eventuali ostruzioni, modifiche strutturali o opere murarie verranno fatturati a consuntivo da uno esterno, previo accordo con il cliente',
    'Note in fondo a ogni preventivo, una per riga; la riga che comincia con ! è stampata in rosso'],
  ['sito_web', '', 'Stampato nell\'intestazione dei documenti'],
  ['codice_sdi', '', 'Il tuo codice destinatario, stampato nell\'intestazione dei preventivi'],
  ['soglia_iva', '85000', 'Ricavi dell\'anno oltre i quali si deve applicare l\'IVA'],
  ['soglia_redditi', '100000', 'Ricavi dell\'anno oltre i quali si esce dal forfettario'],
  ['coefficiente_redditivita', '', 'Percentuale del codice ATECO (la dice il commercialista)'],
  ['aliquota_imposta', '', 'Imposta sostitutiva: 5 oppure 15']
];

/** Colonne che l'app non può cambiare: le scrive solo il motore (azione "numera"). */
var CAMPI_RISERVATI = { Fatture: ['numero', 'anno'] };

/* ------------------------------------------------------------------ */
/* Menu nel foglio                                                     */
/* ------------------------------------------------------------------ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Gestionale')
    .addItem('Installa o aggiorna', 'installa')
    .addItem('Mostra la chiave dell\'app', 'mostraChiave')
    .addItem('Fai un backup adesso', 'backupManuale')
    .addSeparator()
    .addItem('Cambia la chiave dell\'app', 'rigeneraChiave')
    .addToUi();
}

/* ------------------------------------------------------------------ */
/* Installazione                                                       */
/* ------------------------------------------------------------------ */

/**
 * Da lanciare la prima volta (e ogni volta che si aggiorna il codice).
 * Può essere rilanciata senza rischi: non duplica né cancella nulla.
 */
function installa() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var props = PropertiesService.getScriptProperties();
  var log = [];

  creaBackup_('prima di installa');
  log.push('Copia di sicurezza creata nella cartella "' + CARTELLA_BACKUP + '".');

  Object.keys(SCHEMA).forEach(function (nome) {
    if (preparaTabella_(ss, nome)) log.push('Creata la scheda ' + nome + '.');
  });

  aggiungiImpostazioniMancanti_();
  props.setProperty('SCHEMA_VERSIONE', VERSIONE);

  if (props.getProperty('MIGRAZIONE_FATTA') !== 'si') {
    var esito = importaDatiVecchi_(ss);
    props.setProperty('MIGRAZIONE_FATTA', 'si');
    log.push('Dati importati: ' + esito.join(', ') + '.');
  } else {
    log.push('Importazione già fatta in passato: saltata.');
  }

  if (!props.getProperty('API_TOKEN')) {
    props.setProperty('API_TOKEN', nuovaChiave_());
    log.push('Creata la chiave dell\'app.');
  }

  installaTriggerBackup_();
  log.push('Backup automatico ogni notte attivo.');

  log.push('Chiave dell\'app: ' + props.getProperty('API_TOKEN'));
  avvisa_('Gestionale installato (versione ' + VERSIONE + ')', log.join('\n'));
}

function mostraChiave() {
  var chiave = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
  avvisa_('Chiave dell\'app', chiave ? chiave : 'Nessuna chiave: lancia prima "Installa o aggiorna".');
}

function rigeneraChiave() {
  var chiave = nuovaChiave_();
  PropertiesService.getScriptProperties().setProperty('API_TOKEN', chiave);
  avvisa_('Nuova chiave dell\'app',
    chiave + '\n\nLa vecchia chiave non funziona più: inserisci questa nell\'app su ogni dispositivo.');
}

function backupManuale() {
  var nome = creaBackup_('manuale');
  avvisa_('Backup fatto', 'Creato "' + nome + '" nella cartella "' + CARTELLA_BACKUP + '".');
}

/** Usata dal trigger notturno. */
function backupNotturno() {
  creaBackup_('automatico');
}

function avvisa_(titolo, testo) {
  Logger.log(titolo + '\n' + testo);
  try {
    var ui = SpreadsheetApp.getUi();
    ui.alert(titolo, testo, ui.ButtonSet.OK);
  } catch (e) {
    // Lanciata dall'editor: il messaggio è nel registro di esecuzione.
  }
}

function nuovaChiave_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

/* ------------------------------------------------------------------ */
/* Tabelle                                                             */
/* ------------------------------------------------------------------ */

function campi_(nome) {
  return SCHEMA[nome].concat(CAMPI_COMUNI).map(function (c) {
    var p = c.split(':');
    return { nome: p[0], tipo: p[1] };
  });
}

function formatoColonna_(tipo) {
  switch (tipo) {
    case 'n': return '#,##0.00';
    case 'd': return 'dd/mm/yyyy';
    case 'dt': return 'dd/mm/yyyy hh:mm';
    case 'b': return 'General';
    default: return '@';
  }
}

/** Crea la scheda se manca e aggiunge le colonne mancanti. Ritorna true se l'ha creata. */
function preparaTabella_(ss, nome) {
  var campi = campi_(nome);
  var sh = ss.getSheetByName(nome);
  var creata = false;
  if (!sh) {
    sh = ss.insertSheet(nome, ss.getSheets().length);
    sh.setTabColor('#1a73e8');
    creata = true;
  }
  var ultimaCol = Math.max(sh.getLastColumn(), 1);
  var intestazioni = sh.getRange(1, 1, 1, ultimaCol).getValues()[0].map(String);
  campi.forEach(function (c) {
    if (intestazioni.indexOf(c.nome) === -1) {
      var col = intestazioni[0] === '' && intestazioni.length === 1 ? 1 : intestazioni.length + 1;
      if (col === 1) intestazioni = [];
      sh.getRange(1, col).setValue(c.nome);
      intestazioni.push(c.nome);
      if (sh.getMaxRows() > 1) {
        sh.getRange(2, col, sh.getMaxRows() - 1, 1).setNumberFormat(formatoColonna_(c.tipo));
      }
    }
  });
  var testata = sh.getRange(1, 1, 1, intestazioni.length);
  testata.setFontWeight('bold').setBackground('#e8f0fe');
  sh.setFrozenRows(1);
  if (creata) {
    var p = testata.protect();
    p.setDescription('Intestazioni del gestionale: non modificare');
    p.setWarningOnly(true);
  }
  return creata;
}

function aggiungiImpostazioniMancanti_() {
  var esistenti = leggiTabella_('Impostazioni').map(function (r) { return r.id; });
  var ora = new Date();
  var nuove = IMPOSTAZIONI_INIZIALI.filter(function (r) {
    return esistenti.indexOf(r[0]) === -1;
  }).map(function (r) {
    return { id: r[0], valore: r[1], descrizione: r[2], creato_il: ora, modificato_il: ora, eliminato: false };
  });
  if (nuove.length) aggiungiRighe_('Impostazioni', nuove);
}

/** Legge una tabella come array di oggetti (salta le righe vuote). */
function leggiTabella_(nome) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nome);
  if (!sh || sh.getLastRow() < 2) return [];
  var valori = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  var intest = valori.shift().map(String);
  return valori.filter(function (r) { return r[0] !== ''; }).map(function (r) {
    var o = {};
    intest.forEach(function (h, i) { if (h) o[h] = r[i]; });
    return o;
  });
}

/** Aggiunge righe (oggetti) in fondo alla tabella, in un'unica scrittura. */
function aggiungiRighe_(nome, oggetti) {
  if (!oggetti.length) return;
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nome);
  var intest = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  var righe = oggetti.map(function (o) {
    return intest.map(function (h) { return o[h] === undefined || o[h] === null ? '' : o[h]; });
  });
  sh.getRange(sh.getLastRow() + 1, 1, righe.length, intest.length).setValues(righe);
}

/* ------------------------------------------------------------------ */
/* Backup                                                              */
/* ------------------------------------------------------------------ */

function cartellaBackup_() {
  var it = DriveApp.getFoldersByName(CARTELLA_BACKUP);
  return it.hasNext() ? it.next() : DriveApp.createFolder(CARTELLA_BACKUP);
}

function creaBackup_(motivo) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var cartella = cartellaBackup_();
  var nome = 'Backup Gestionale ' + Utilities.formatDate(new Date(), FUSO, 'yyyy-MM-dd HH-mm') +
    (motivo ? ' (' + motivo + ')' : '');
  DriveApp.getFileById(ss.getId()).makeCopy(nome, cartella);

  // Tiene solo le copie più recenti.
  var files = [];
  var it = cartella.getFiles();
  while (it.hasNext()) files.push(it.next());
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(BACKUP_DA_TENERE).forEach(function (f) { f.setTrashed(true); });
  return nome;
}

function installaTriggerBackup_() {
  var esiste = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'backupNotturno';
  });
  if (!esiste) {
    ScriptApp.newTrigger('backupNotturno').timeBased().everyDays(1).atHour(2).create();
  }
}

/* ------------------------------------------------------------------ */
/* Importazione dalle schede vecchie (una volta sola)                  */
/* ------------------------------------------------------------------ */

function righeVecchie_(ss, nomeScheda, primaIntestazione) {
  var sh = ss.getSheetByName(nomeScheda);
  if (!sh || sh.getLastRow() < 2) return [];
  var v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  var intest = String(v[0][0]).trim().toLowerCase();
  if (intest !== primaIntestazione.toLowerCase()) {
    Logger.log('Scheda ' + nomeScheda + ': intestazione inattesa "' + v[0][0] + '", saltata.');
    return [];
  }
  return v.slice(1);
}

function importaDatiVecchi_(ss) {
  var ora = new Date();
  var esito = [];
  var timbra = function (o) {
    o.creato_il = ora; o.modificato_il = ora; o.eliminato = false;
    return o;
  };

  // Clienti
  var clienti = []
    .concat(righeVecchie_(ss, 'Privati', 'ID Privati').map(mappaPrivato))
    .concat(righeVecchie_(ss, 'Aziendali', 'ID Aziende').map(mappaAzienda))
    .filter(Boolean).map(timbra);
  aggiungiRighe_('Clienti', clienti);
  esito.push(clienti.length + ' clienti');

  // Articoli
  var articoli = righeVecchie_(ss, 'Magazzino', 'Categoria')
    .map(mappaArticolo).filter(Boolean).map(timbra);
  aggiungiRighe_('Articoli', articoli);
  esito.push(articoli.length + ' articoli');

  // Rapporti (dalle schede Lavori e Windows11)
  var trova = indiceClienti(clienti);
  var rapporti = []
    .concat(righeVecchie_(ss, 'Lavori', 'Data').map(function (r) { return mappaLavoro(r, trova); }))
    .concat(righeVecchie_(ss, 'Windows11', 'Data').map(function (r) { return mappaWindows(r, trova); }))
    .filter(Boolean).map(timbra);
  aggiungiRighe_('Rapporti', rapporti);
  esito.push(rapporti.length + ' interventi');

  // Categorie e fornitori (scheda "data")
  var dati = righeVecchie_(ss, 'data', 'Categoria');
  var cat = mappaCategorie(dati).map(timbra);
  aggiungiRighe_('Categorie', cat);
  var forn = mappaFornitori(dati, articoli).map(timbra);
  aggiungiRighe_('Fornitori', forn);
  esito.push(cat.length + ' categorie', forn.length + ' fornitori');

  return esito;
}

/* --- Funzioni di conversione (pure: testabili fuori da Google) --- */

function nuovoId() {
  if (typeof Utilities !== 'undefined' && Utilities.getUuid) return Utilities.getUuid();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    var r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

function testo(v) {
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

/** "€1.169,50" → 1169.5 ; 35 → 35 ; "" → '' */
function numero(v) {
  if (typeof v === 'number') return v;
  var s = testo(v).replace(/[€\s]/g, '');
  if (!s || s === '-') return '';
  if (s.indexOf(',') !== -1) s = s.replace(/\./g, '').replace(',', '.');
  var n = parseFloat(s);
  return isNaN(n) ? '' : n;
}

/** "1h" → 1 ; "1,5h" → 1.5 ; "2 ore" → 2 ; "tante" → '' */
function ore(v) {
  if (typeof v === 'number') return v;
  var m = testo(v).replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*(h|ore|ora)?$/i);
  return m ? parseFloat(m[1]) : '';
}

/** La vecchia colonna "Fatturazione" contiene PEC oppure codice SDI. */
function dividiFatturazione(v) {
  var s = testo(v);
  if (!s) return { pec: '', sdi: '' };
  if (s.indexOf('@') !== -1) return { pec: s, sdi: '' };
  if (/^[A-Z0-9]{6,7}$/i.test(s)) return { pec: '', sdi: s.toUpperCase() };
  return { pec: '', sdi: '' };
}

function pulisciPiva(v) {
  return testo(v).replace(/^IT/i, '').replace(/\s/g, '');
}

function pulisciTelefono(v) {
  return testo(v).replace(/^'/, '');
}

function vuoto(r) {
  return !r || r.every(function (c) { return testo(c) === ''; });
}

// Privati: ID, Nome, Cognome, Telefono, Indirizzo, CAP, Città, Provincia, Nazione, Email, CF, Note
function mappaPrivato(r) {
  if (vuoto(r) || (!testo(r[1]) && !testo(r[2]))) return null;
  return {
    id: nuovoId(), codice: testo(r[0]), tipo: 'privato', intermediario: false,
    nome: testo(r[1]), cognome: testo(r[2]), ragione_sociale: '',
    telefono: pulisciTelefono(r[3]), indirizzo: testo(r[4]), civico: '',
    cap: testo(r[5]), citta: testo(r[6]), provincia: testo(r[7]).toUpperCase(),
    nazione: testo(r[8]) || 'Italia', email: testo(r[9]),
    codice_fiscale: testo(r[10]).toUpperCase(), note: testo(r[11])
  };
}

// Aziendali: ID, Ragione Sociale, P.IVA, CF, Fatturazione, PEC, Email, Telefono, Via, Civico,
// Referente, Tel. referente, Email referente, Note, Città, Provincia, CAP, Nazione, Banca, IBAN
function mappaAzienda(r) {
  if (vuoto(r) || !testo(r[1])) return null;
  var f = dividiFatturazione(r[4]);
  return {
    id: nuovoId(), codice: testo(r[0]), tipo: 'azienda',
    intermediario: false,
    nome: '', cognome: '', ragione_sociale: testo(r[1]),
    partita_iva: pulisciPiva(r[2]), codice_fiscale: testo(r[3]).toUpperCase(),
    codice_sdi: f.sdi, pec: testo(r[5]) || f.pec,
    email: testo(r[6]), telefono: pulisciTelefono(r[7]),
    indirizzo: testo(r[8]), civico: testo(r[9]),
    referente: testo(r[10]), telefono_referente: pulisciTelefono(r[11]), email_referente: testo(r[12]),
    note: testo(r[13]), citta: testo(r[14]), provincia: testo(r[15]).toUpperCase(),
    cap: testo(r[16]), nazione: testo(r[17]) || 'Italia', banca: testo(r[18]), iban: testo(r[19]).replace(/\s/g, '')
  };
}

// Magazzino: Categoria, Sottocategoria, Tipologia, Descrizione, Marca, Modello, Specifiche, Colore,
// Prezzo, Prezzo IVA, Costo, Costo IVA, Note sul costo, Margine, Fornitore, Giacenza, Note, Avoid
// Forfettario: il prezzo di vendita è quello finale (IVA compresa nel prezzo),
// il costo è quello pagato (IVA compresa). La colonna Avoid è obsoleta e non viene importata.
function mappaArticolo(r) {
  if (vuoto(r) || !testo(r[3])) return null;
  var prezzo = numero(r[9]) !== '' ? numero(r[9]) : numero(r[8]);
  var costo = numero(r[11]) !== '' ? numero(r[11]) : numero(r[10]);
  return {
    id: nuovoId(), categoria: testo(r[0]), sottocategoria: testo(r[1]), tipologia: testo(r[2]),
    descrizione: testo(r[3]), marca: testo(r[4]), modello: testo(r[5]),
    specifiche: testo(r[6]), colore: testo(r[7]),
    prezzo_vendita: prezzo, costo_acquisto: costo, note_costo: testo(r[12]),
    fornitore: testo(r[14]), giacenza: numero(r[15]), scorta_minima: '', note: testo(r[16])
  };
}

function nomeCliente(c) {
  return c.tipo === 'azienda' ? c.ragione_sociale : (c.nome + ' ' + c.cognome).trim();
}

/** Ritorna una funzione nome → id cliente (confronto senza maiuscole, anche "inizia con"). */
function indiceClienti(clienti) {
  var voci = clienti.map(function (c) {
    return { nome: nomeCliente(c).toLowerCase().replace(/\s+/g, ' '), id: c.id };
  }).filter(function (v) { return v.nome; });
  return function (nome) {
    var n = testo(nome).toLowerCase().replace(/\s+/g, ' ');
    if (!n) return '';
    for (var i = 0; i < voci.length; i++) if (voci[i].nome === n) return voci[i].id;
    for (var j = 0; j < voci.length; j++) {
      if (voci[j].nome.indexOf(n) === 0 || n.indexOf(voci[j].nome) === 0) return voci[j].id;
    }
    return '';
  };
}

function eData(v) {
  return Object.prototype.toString.call(v) === '[object Date]';
}

function data(v) {
  if (eData(v)) return v;
  return testo(v) ? testo(v) : '';
}

function noteOre(v) {
  var o = ore(v);
  return o === '' && testo(v) ? 'Ore indicate: ' + testo(v) : '';
}

function unisci() {
  return Array.prototype.slice.call(arguments).filter(function (s) { return s; }).join(' · ');
}

// Lavori: Data, Cliente, Richiesto, Svolto, Vendita, Ore, Costo prestazione, Stato, Nota
function mappaLavoro(r, trova) {
  if (vuoto(r) || (!testo(r[1]) && !testo(r[2]))) return null;
  return {
    id: nuovoId(), numero: '', data: data(r[0]),
    cliente_id: trova(r[1]), cliente_nome: testo(r[1]), intermediario_id: '',
    lavoro_richiesto: testo(r[2]), lavoro_svolto: testo(r[3]),
    vendita: testo(r[4]) === '-' ? '' : testo(r[4]),
    ore: ore(r[5]), totale: numero(r[6]), costo: '', stato: testo(r[7]),
    note: unisci(testo(r[8]), noteOre(r[5]), 'Importato da Lavori')
  };
}

// Windows11: Data, Cliente, Richiesto, Svolto, Vendita, Ore, Valore, Costo, Stato, Belarc, TPM, SB,
// CPU, Core, POPCNT, SSE4.2, MHz, Model, RAM, Windows key, Office key, Margine, per ora, Note
function mappaWindows(r, trova) {
  if (vuoto(r) || (!testo(r[1]) && !testo(r[2]))) return null;
  var t = function (v) { return testo(v) === '-' ? '' : testo(v); };
  return {
    id: nuovoId(), numero: '', data: data(r[0]),
    cliente_id: trova(r[1]), cliente_nome: testo(r[1]), intermediario_id: '',
    lavoro_richiesto: testo(r[2]), lavoro_svolto: testo(r[3]), vendita: t(r[4]),
    ore: ore(r[5]), totale: numero(r[6]), costo: numero(r[7]), stato: testo(r[8]),
    pc_belarc: r[9] === true || /^true$/i.test(testo(r[9])),
    pc_tpm: t(r[10]), pc_secure_boot: t(r[11]), pc_cpu: t(r[12]), pc_core: t(r[13]),
    pc_popcnt: t(r[14]), pc_sse42: t(r[15]), pc_mhz: t(r[16]), pc_modello: t(r[17]), pc_ram: t(r[18]),
    windows_product_key: t(r[19]), office_product_key: t(r[20]),
    note: unisci(testo(r[23]), noteOre(r[5]), 'Importato da Windows11')
  };
}

// Scheda "data": colonne A-C categorie del magazzino, colonna E fornitori.
function mappaCategorie(righe) {
  var visti = {};
  var out = [];
  righe.forEach(function (r) {
    var k = [testo(r[0]), testo(r[1]), testo(r[2])];
    if (!k[0]) return;
    var chiave = k.join('|').toLowerCase();
    if (visti[chiave]) return;
    visti[chiave] = true;
    out.push({ id: nuovoId(), ambito: 'magazzino', categoria: k[0], sottocategoria: k[1], tipologia: k[2] });
  });
  return out;
}

function mappaFornitori(righe, articoli) {
  var visti = {};
  var out = [];
  var aggiungi = function (nome) {
    var n = testo(nome);
    if (!n || visti[n.toLowerCase()]) return;
    visti[n.toLowerCase()] = true;
    out.push({ id: nuovoId(), nome: n, note: '' });
  };
  righe.forEach(function (r) { aggiungi(r[4]); });
  (articoli || []).forEach(function (a) { aggiungi(a.fornitore); });
  return out;
}

/* ------------------------------------------------------------------ */
/* API per l'app                                                       */
/* ------------------------------------------------------------------ */

function doGet() {
  return json_({ ok: true, app: 'gestionale-cavenaghi', versione: VERSIONE });
}

/**
 * L'app invia POST con corpo JSON (Content-Type text/plain per evitare il preflight CORS):
 *  { token, azione: 'ping' }
 *  { token, azione: 'leggi', tabelle: ['Clienti', …] }
 *  { token, azione: 'scrivi', operazioni: [{ op: 'salva'|'elimina', tabella, record|id }] }
 *  { token, azione: 'numera', id }   assegna il numero a una fattura già salvata
 */
function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents);
    var chiave = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
    if (!chiave || req.token !== chiave) return json_({ ok: false, errore: 'Chiave non valida' });
    aggiornaSchemaSeServe_();

    switch (req.azione) {
      case 'ping':
        return json_({ ok: true, versione: VERSIONE, ora: new Date().toISOString() });
      case 'leggi':
        return json_({ ok: true, versione: VERSIONE, ora: new Date().toISOString(), tabelle: leggiPerApp_(req.tabelle) });
      case 'scrivi':
        return json_({ ok: true, versione: VERSIONE, ora: new Date().toISOString(), esiti: scrivi_(req.operazioni || []) });
      case 'numera':
        return json_(numeraFattura_(req.id));
      default:
        return json_({ ok: false, errore: 'Azione sconosciuta: ' + req.azione });
    }
  } catch (err) {
    return json_({ ok: false, errore: String(err && err.message || err) });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function tipiTabella_(nome) {
  var t = {};
  campi_(nome).forEach(function (c) { t[c.nome] = c.tipo; });
  return t;
}

/** Converte i valori del foglio in valori JSON per l'app. */
function versoApp_(valore, tipo) {
  if (eData(valore)) {
    return tipo === 'd'
      ? Utilities.formatDate(valore, FUSO, 'yyyy-MM-dd')
      : Utilities.formatDate(valore, FUSO, "yyyy-MM-dd'T'HH:mm:ss");
  }
  if (tipo === 'b') return valore === true || valore === 'TRUE' || valore === 'true';
  if (tipo === 'n') return valore === '' ? null : Number(valore);
  return valore === null || valore === undefined ? '' : String(valore);
}

/** Converte un valore dall'app al formato da scrivere nel foglio. */
function versoFoglio_(valore, tipo) {
  if (valore === null || valore === undefined || valore === '') return '';
  if (tipo === 'n') { var n = Number(valore); return isNaN(n) ? '' : n; }
  if (tipo === 'b') return valore === true || valore === 'true';
  if (tipo === 'd' || tipo === 'dt') {
    var s = String(valore);
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
    return s;
  }
  return String(valore);
}

function leggiPerApp_(tabelle) {
  var out = {};
  (tabelle || Object.keys(SCHEMA)).forEach(function (nome) {
    if (!SCHEMA[nome]) return;
    var tipi = tipiTabella_(nome);
    out[nome] = leggiTabella_(nome)
      .filter(function (r) { return !(r.eliminato === true || r.eliminato === 'TRUE'); })
      .map(function (r) {
        var o = {};
        Object.keys(tipi).forEach(function (k) { if (k in r) o[k] = versoApp_(r[k], tipi[k]); });
        return o;
      });
  });
  return out;
}

/**
 * Applica le operazioni in ordine. Ogni record ha un id creato dall'app,
 * così si possono creare dati anche offline senza conflitti.
 */
function scrivi_(operazioni) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return applica_(operazioni, false);
  } finally {
    lock.releaseLock();
  }
}

/** Scrive le operazioni nel foglio. Va chiamata con il blocco già preso. */
function applica_(operazioni, dalMotore) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var cache = {};
  var foglio = function (nome) {
    if (!cache[nome]) {
      var sh = ss.getSheetByName(nome);
      var intest = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
      var ids = sh.getLastRow() > 1
        ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); })
        : [];
      var riga = {};
      ids.forEach(function (id, i) { if (id) riga[id] = i + 2; });
      cache[nome] = { sh: sh, intest: intest, riga: riga, tipi: tipiTabella_(nome) };
    }
    return cache[nome];
  };

  return operazioni.map(function (op) {
    try {
      if (!SCHEMA[op.tabella]) throw new Error('Tabella sconosciuta: ' + op.tabella);
      var f = foglio(op.tabella);
      var ora = new Date();
      var id = op.op === 'elimina' ? op.id : (op.record && op.record.id);
      if (!id) throw new Error('Manca l\'id');
      var record = op.op === 'elimina' ? { id: id, eliminato: true } : op.record;

      var riservati = dalMotore ? [] : (CAMPI_RISERVATI[op.tabella] || []);
      var n = f.riga[id];
      var valori;
      if (n) {
        valori = f.sh.getRange(n, 1, 1, f.intest.length).getValues()[0];
        if (op.op === 'elimina' && op.tabella === 'Fatture' && testo(valori[f.intest.indexOf('numero')])) {
          throw new Error('Una fattura con il numero non si può eliminare');
        }
      } else {
        if (op.op === 'elimina') return { id: id, ok: true };
        valori = f.intest.map(function () { return ''; });
        valori[f.intest.indexOf('creato_il')] = ora;
        valori[f.intest.indexOf('eliminato')] = false;
      }
      f.intest.forEach(function (h, i) {
        if (h === 'creato_il' || h === 'modificato_il' || riservati.indexOf(h) !== -1) return;
        if (Object.prototype.hasOwnProperty.call(record, h)) valori[i] = versoFoglio_(record[h], f.tipi[h]);
      });
      valori[f.intest.indexOf('modificato_il')] = ora;

      if (n) {
        f.sh.getRange(n, 1, 1, valori.length).setValues([valori]);
      } else {
        n = f.sh.getLastRow() + 1;
        f.sh.getRange(n, 1, 1, valori.length).setValues([valori]);
        f.riga[id] = n;
      }
      return { id: id, ok: true };
    } catch (err) {
      return { id: op.id || (op.record && op.record.id), ok: false, errore: String(err.message || err) };
    }
  });
}

/**
 * Dopo un aggiornamento del codice, alla prima chiamata dell'app aggiunge da solo le schede,
 * le colonne e le impostazioni nuove (le stesse cose di "Installa o aggiorna", senza toccare i dati).
 */
function aggiornaSchemaSeServe_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('SCHEMA_VERSIONE') === VERSIONE) return;
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (props.getProperty('SCHEMA_VERSIONE') === VERSIONE) return;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    Object.keys(SCHEMA).forEach(function (nome) { preparaTabella_(ss, nome); });
    aggiungiImpostazioniMancanti_();
    props.setProperty('SCHEMA_VERSIONE', VERSIONE);
  } finally {
    lock.releaseLock();
  }
}

/* --- Numerazione delle fatture --- */

/** "FPR 12/27" oppure "12/27" → { n: 12, anno: 27 } ; se non è un numero di documento → null */
function leggiNumero(v) {
  var m = testo(v).match(/(\d+)\s*\/\s*(\d{2,4})\s*$/);
  return m ? { n: +m[1], anno: +m[2] % 100 } : null;
}

/**
 * Decide il numero della prossima fattura (pura: si prova in test/).
 *  fatture: [{ numero, data: 'aaaa-mm-gg' }] già presenti; data: quella della fattura nuova;
 *  ultimoFuori: l'ultima fattura fatta fuori dal gestionale, es. "5/27" (impostazione).
 * La numerazione riparte da 1 ogni anno e deve seguire l'ordine delle date.
 */
function prossimaFattura(fatture, data, ultimoFuori) {
  var m = testo(data).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return { ok: false, errore: 'La fattura non ha una data valida' };
  var anno = +m[1] % 100;
  var max = 0;
  var ultima = null;
  (fatture || []).forEach(function (f) {
    var num = leggiNumero(f.numero);
    if (!num || num.anno !== anno) return;
    if (num.n > max) max = num.n;
    if (!ultima || testo(f.data) > testo(ultima.data)) ultima = f;
  });
  if (ultima && testo(data).slice(0, 10) < testo(ultima.data).slice(0, 10)) {
    var g = testo(ultima.data).slice(0, 10).split('-');
    return {
      ok: false,
      errore: 'La data viene prima dell\'ultima fattura già numerata (' + ultima.numero + ' del ' +
        g[2] + '/' + g[1] + '/' + g[0] + '). Cambia la data della fattura.'
    };
  }
  var fuori = leggiNumero(ultimoFuori);
  if (fuori && fuori.anno === anno && fuori.n > max) max = fuori.n;
  var n = max + 1;
  var aa = (anno < 10 ? '0' : '') + anno;
  return { ok: true, n: n, anno: +m[1], numero: 'FPR ' + n + '/' + aa, breve: n + '/' + aa };
}

/** Assegna il numero a una fattura già salvata. Rifarlo sulla stessa fattura non cambia nulla. */
function numeraFattura_(id) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var giorno = function (v) { return eData(v) ? Utilities.formatDate(v, FUSO, 'yyyy-MM-dd') : testo(v); };
    var vive = leggiTabella_('Fatture').filter(function (r) {
      return !(r.eliminato === true || r.eliminato === 'TRUE');
    });
    var fattura = null;
    vive.forEach(function (r) { if (String(r.id) === String(id)) fattura = r; });
    if (!id || !fattura) return { ok: false, errore: 'Fattura non trovata: aggiorna i dati e riprova' };
    if (testo(fattura.numero)) {
      return { ok: true, versione: VERSIONE, id: id, numero: testo(fattura.numero), anno: Number(fattura.anno) || null };
    }
    var ultimoFuori = '';
    leggiTabella_('Impostazioni').forEach(function (r) {
      if (r.id === 'ultimo_numero_fattura') ultimoFuori = r.valore;
    });
    var esito = prossimaFattura(
      vive.map(function (r) { return { numero: testo(r.numero), data: giorno(r.data) }; }),
      giorno(fattura.data), ultimoFuori
    );
    if (!esito.ok) return esito;
    var scritti = applica_([
      { op: 'salva', tabella: 'Fatture', record: { id: id, numero: esito.numero, anno: esito.anno } },
      { op: 'salva', tabella: 'Impostazioni', record: { id: 'ultimo_numero_fattura', valore: esito.breve } }
    ], true);
    if (!scritti[0].ok) return { ok: false, errore: scritti[0].errore };
    return { ok: true, versione: VERSIONE, id: id, numero: esito.numero, anno: esito.anno };
  } finally {
    lock.releaseLock();
  }
}

/* Per i test fuori da Google (Node). Ignorato da Apps Script. */
if (typeof module !== 'undefined') {
  module.exports = {
    numero: numero, ore: ore, dividiFatturazione: dividiFatturazione, pulisciPiva: pulisciPiva,
    mappaPrivato: mappaPrivato, mappaAzienda: mappaAzienda, mappaArticolo: mappaArticolo,
    mappaLavoro: mappaLavoro, mappaWindows: mappaWindows, indiceClienti: indiceClienti,
    mappaCategorie: mappaCategorie, mappaFornitori: mappaFornitori, SCHEMA: SCHEMA,
    leggiNumero: leggiNumero, prossimaFattura: prossimaFattura
  };
}
