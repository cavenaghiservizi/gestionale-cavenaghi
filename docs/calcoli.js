/* Gestionale Cavenaghi Servizi – calcoli.
 * Qui ci sono solo funzioni "pure": ricevono dei dati e ritornano un risultato, senza toccare
 * lo schermo né il foglio. Così si provano da sole con `npm test` (test/calcoli.test.js).
 * L'app le usa come `Calcoli.nome(...)`.
 */
(function (radice, fabbrica) {
  if (typeof module !== 'undefined' && module.exports) module.exports = fabbrica();
  else radice.Calcoli = fabbrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------- Numeri e date ---------------- */

  /** Arrotonda ai centesimi (1.005 → 1.01, senza gli errori dei numeri con la virgola). */
  function arrotonda(n) {
    var v = Number(n) || 0;
    var segno = v < 0 ? -1 : 1;
    return segno * Math.round((Math.abs(v) + 1e-9) * 100) / 100;
  }

  /** "12,50" o "12.50" o 12.5 → 12.5 ; vuoto o non numero → il valore predefinito. */
  function numero(v, predefinito) {
    if (typeof v === 'number') return isNaN(v) ? predefinito : v;
    var s = String(v === null || v === undefined ? '' : v).trim().replace(/\s/g, '');
    if (!s) return predefinito;
    if (s.indexOf(',') !== -1) s = s.replace(/\./g, '').replace(',', '.');
    var n = parseFloat(s);
    return isNaN(n) ? predefinito : n;
  }

  /** "2027-01-05" → "05/01/2027" (accetta anche data e ora). */
  function dataItaliana(v) {
    var m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }

  /** Aggiunge giorni a una data "aaaa-mm-gg". */
  function aggiungiGiorni(data, giorni) {
    var m = String(data || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + (Number(giorni) || 0)));
    return d.toISOString().slice(0, 10);
  }

  /* ---------------- Totali dei documenti ---------------- */

  /** Importo di una riga: quantità × prezzo, meno lo sconto in percentuale. */
  function importoRiga(r) {
    var q = numero(r.quantita, 0);
    var p = numero(r.prezzo_unitario, 0);
    var s = numero(r.sconto, 0);
    return arrotonda(q * p * (1 - s / 100));
  }

  /** Il bollo è dovuto quando il documento (senza il bollo) supera la soglia. */
  function bolloDovuto(importo, soglia) {
    return arrotonda(importo) > numero(soglia, 77.47);
  }

  /**
   * Totali di preventivo o fattura nel regime forfettario (niente IVA).
   * opz: rivalsaPercento (es. 4), applicaRivalsa, bolloSoglia, bolloImporto,
   *      applicaBollo (true / false; se manca decide la soglia),
   *      scontoPercento (sconto su tutto il documento, es. 20).
   * Lo sconto sul totale si toglie dalla somma delle voci: rivalsa e bollo si calcolano su quello che resta.
   */
  function totali(righe, opz) {
    opz = opz || {};
    var lordo = arrotonda((righe || []).reduce(function (t, r) { return t + importoRiga(r); }, 0));
    var scontoPercento = Math.min(100, Math.max(0, numero(opz.scontoPercento, 0)));
    var sconto = arrotonda(lordo * scontoPercento / 100);
    var imponibile = arrotonda(lordo - sconto);
    var percento = opz.applicaRivalsa ? numero(opz.rivalsaPercento, 0) : 0;
    var rivalsa = arrotonda(imponibile * percento / 100);
    var dovuto = bolloDovuto(imponibile + rivalsa, opz.bolloSoglia);
    var conBollo = opz.applicaBollo === undefined || opz.applicaBollo === null ? dovuto : !!opz.applicaBollo;
    var bollo = conBollo ? arrotonda(numero(opz.bolloImporto, 2)) : 0;
    return {
      lordo: lordo, scontoPercento: scontoPercento, sconto: sconto,
      imponibile: imponibile, rivalsa: rivalsa, bollo: bollo, bolloDovuto: dovuto,
      totale: arrotonda(imponibile + rivalsa + bollo)
    };
  }

  /* ---------------- IVA sui prezzi degli articoli ---------------- */

  /** Aliquota usata quando non se ne indica un'altra. */
  var ALIQUOTA_IVA = 22;

  /** Prezzo senza IVA → prezzo con l'IVA compresa (10 → 12,20). Vuoto o non numero → null. */
  function conIva(senza, aliquota) {
    var n = numero(senza, null);
    if (n === null) return null;
    return arrotonda(n * (1 + numero(aliquota, ALIQUOTA_IVA) / 100));
  }

  /** Prezzo con l'IVA compresa → prezzo senza IVA (12,20 → 10). Vuoto o non numero → null. */
  function senzaIva(con, aliquota) {
    var n = numero(con, null);
    if (n === null) return null;
    return arrotonda(n / (1 + numero(aliquota, ALIQUOTA_IVA) / 100));
  }

  /* ---------------- Numerazione ---------------- */

  /** "FPR 12/27" oppure "12/27" → { n: 12, anno: 27 } */
  function leggiNumero(v) {
    var m = String(v || '').trim().match(/(\d+)\s*\/\s*(\d{2,4})\s*$/);
    return m ? { n: +m[1], anno: +m[2] % 100 } : null;
  }

  /** Numero del prossimo preventivo dell'anno della data: "n/aa". */
  function prossimoPreventivo(preventivi, data, ultimoFuori) {
    var anno = (+String(data || '').slice(0, 4) || new Date().getFullYear()) % 100;
    var max = 0;
    (preventivi || []).forEach(function (p) {
      var num = leggiNumero(p.numero);
      if (num && num.anno === anno && num.n > max) max = num.n;
    });
    var fuori = leggiNumero(ultimoFuori);
    if (fuori && fuori.anno === anno && fuori.n > max) max = fuori.n;
    return (max + 1) + '/' + (anno < 10 ? '0' : '') + anno;
  }

  /** Per mettere in ordine i documenti: "FPR 12/27" → 2700012 ; senza numero → 0. */
  function pesoNumero(v) {
    var num = leggiNumero(v);
    return num ? num.anno * 100000 + num.n : 0;
  }

  /* ---------------- Fattura elettronica (XML) ---------------- */

  var REGIME = 'RF19';   // regime forfettario
  var NATURA = 'N2.2';   // operazione non soggetta a IVA
  var RIFERIMENTO = 'Non soggetta ad IVA ai sensi dell\'art. 1, commi 54-89, L. 190/2014';
  var DICITURA_FORFETTARIO = 'Operazione effettuata ai sensi dell\'art. 1, commi da 54 a 89, della Legge n. 190/2014 - ' +
    'Regime forfettario. Compenso non soggetto a ritenuta d\'acconto ai sensi dell\'art. 1, comma 67, della Legge n. 190/2014.';
  var DICITURA_BOLLO = 'Imposta di bollo assolta in modo virtuale ai sensi dell\'art. 6 del D.M. 17 giugno 2014.';
  /** Il testo "Regime fiscale" stampato su preventivi e fatture. */
  var TESTO_REGIME = 'RF19 - Operazione senza applicazione dell\'IVA ai sensi dell\'art. 1 co. 54-89 della legge n. 190/2014, ' +
    'così come modificato dalla legge n. 208/2015 e dalla legge n. 145/2018.';

  /** Il nome della riga di sconto sul totale: "Sconto 20%". */
  function vociSconto(percento) {
    var p = numero(percento, 0);
    return 'Sconto' + (p > 0 ? ' ' + String(arrotonda(p)).replace('.', ',') + '%' : '');
  }

  /** La causale della fattura: la stessa nel file XML e sulla copia stampata. */
  function causaleFattura(oggetto) {
    return pulisciTesto([oggetto, DICITURA_FORFETTARIO].filter(Boolean).join(' - '));
  }

  /**
   * Il bollo da dichiarare in fattura: quello addebitato al cliente oppure, se è dovuto ma non
   * lo fai pagare, quello che resta a carico tuo. 0 quando il bollo non è dovuto.
   */
  function bolloDaDichiarare(imponibile, rivalsa, bolloAddebitato, soglia, importo) {
    var bollo = arrotonda(bolloAddebitato);
    if (bollo > 0) return bollo;
    return bolloDovuto(arrotonda(imponibile) + arrotonda(rivalsa), soglia) ? arrotonda(numero(importo, 2)) : 0;
  }

  /**
   * Le note in fondo al preventivo: una per riga. Il trattino iniziale si può omettere;
   * una riga che comincia con "!" va messa in evidenza (rosso) sulla stampa.
   */
  function righeNote(testo) {
    return String(testo == null ? '' : testo).split(/\r?\n/).map(function (r) {
      var t = r.trim();
      var evidenza = t.charAt(0) === '!';
      if (evidenza) t = t.slice(1).trim();
      t = t.replace(/^[-–•]\s*/, '').trim();
      return { testo: t, evidenza: evidenza };
    }).filter(function (r) { return r.testo; });
  }

  var PAGAMENTI = [
    ['bonifico', 'Bonifico', 'MP05'],
    ['contanti', 'Contanti', 'MP01'],
    ['carta', 'Carta o POS', 'MP08'],
    ['assegno', 'Assegno', 'MP02']
  ];

  function nomePagamento(codice) {
    for (var i = 0; i < PAGAMENTI.length; i++) if (PAGAMENTI[i][0] === codice) return PAGAMENTI[i][1];
    return codice || '';
  }

  /** La fattura elettronica accetta solo i caratteri "latini": sostituisce o toglie gli altri. */
  function pulisciTesto(v, soloBase) {
    var s = String(v === null || v === undefined ? '' : v)
      .replace(/[\u2018\u2019\u201a\u2032]/g, '\'').replace(/[\u201c\u201d\u201e\u2033]/g, '"')
      .replace(/[\u2013\u2014\u2212]/g, '-').replace(/\u2026/g, '...').replace(/\u20ac/g, 'EUR')
      .replace(/[\u00a0\u2009\u202f]/g, ' ').replace(/\u2022/g, '-')
      .replace(/[\r\n\t]+/g, ' ');
    if (soloBase) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    var limite = soloBase ? 0x7e : 0xff;
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0x20 && c <= limite && !(c >= 0x7f && c <= 0x9f)) out += s.charAt(i);
      else if (c > limite) out += '?';
    }
    return out.replace(/ {2,}/g, ' ').trim();
  }

  function xmlTesto(v, max, soloBase) {
    var s = pulisciTesto(v, soloBase);
    if (max && s.length > max) s = s.slice(0, max).trim();
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function tag(nome, valore, max, soloBase) {
    var t = xmlTesto(valore, max, soloBase);
    return t === '' ? '' : '<' + nome + '>' + t + '</' + nome + '>';
  }

  function due(n) { return arrotonda(n).toFixed(2); }

  /** Quantità e prezzi unitari: almeno 2 decimali, fino a 8 se servono (es. 0.125). */
  function decimali(n) {
    var s = (Number(n) || 0).toFixed(8).replace(/0+$/, '');
    var dopo = s.length - s.indexOf('.') - 1;
    return dopo < 2 ? s + '00'.slice(dopo) : s;
  }

  function soloCifre(v) { return String(v || '').replace(/^IT/i, '').replace(/\s/g, ''); }

  function nomeClienteFattura(c) {
    if (!c) return '';
    if (c.tipo === 'azienda') return c.ragione_sociale || '';
    return ((c.nome || '') + ' ' + (c.cognome || '')).trim();
  }

  function nomeDitta(d) {
    return d.titolare_nome && d.titolare_cognome
      ? d.titolare_nome + ' ' + d.titolare_cognome
      : (d.ragione_sociale || '');
  }

  /** Numero breve e unico per il nome del file: "FPR 12/27" → "27012". */
  function progressivoInvio(numeroFattura) {
    var num = leggiNumero(numeroFattura);
    if (!num) return '00000';
    var aa = (num.anno < 10 ? '0' : '') + num.anno;
    if (num.n <= 999) return aa + ('00' + num.n).slice(-3);
    return (aa + num.n.toString(36).toUpperCase()).slice(0, 5);
  }

  /** Nome che il file deve avere per essere accettato: IT + codice fiscale + _ + progressivo. */
  function nomeFileXml(ditta, fattura) {
    var codice = soloCifre(ditta.codice_fiscale || ditta.partita_iva).toUpperCase();
    return 'IT' + codice + '_' + progressivoInvio(fattura.numero) + '.xml';
  }

  /**
   * Controlla che ci sia tutto quello che serve per la fattura elettronica.
   * Ritorna { errori: [...], avvisi: [...] } con frasi già pronte da mostrare.
   */
  function controllaFattura(fattura, righe, cliente, ditta) {
    var errori = [];
    var avvisi = [];
    ditta = ditta || {};

    if (!/^\d{11}$/.test(soloCifre(ditta.partita_iva))) errori.push('la tua partita IVA (11 cifre), in Altro → Dati della ditta');
    var cf = soloCifre(ditta.codice_fiscale).toUpperCase();
    if (!/^([A-Z0-9]{16}|\d{11})$/.test(cf)) errori.push('il tuo codice fiscale, in Altro → Dati della ditta');
    if (!nomeDitta(ditta)) errori.push('il nome della ditta, in Altro → Dati della ditta');
    if (!ditta.indirizzo || !/^\d{5}$/.test(String(ditta.cap || '')) || !ditta.citta) {
      errori.push('l\'indirizzo completo della ditta (via, CAP, città), in Altro → Dati della ditta');
    }

    if (!cliente) {
      errori.push('il cliente');
    } else {
      if (!nomeClienteFattura(cliente)) errori.push('il nome del cliente');
      var piva = soloCifre(cliente.partita_iva);
      var cfCliente = soloCifre(cliente.codice_fiscale).toUpperCase();
      if (cliente.tipo === 'azienda') {
        if (!/^\d{11}$/.test(piva) && !/^([A-Z0-9]{16}|\d{11})$/.test(cfCliente)) errori.push('la partita IVA del cliente (11 cifre)');
        if (!cliente.codice_sdi && !cliente.pec) {
          avvisi.push('Il cliente non ha né codice SDI né PEC: la fattura parte lo stesso e lui la trova nel suo cassetto fiscale.');
        }
      } else if (!/^[A-Z0-9]{16}$/.test(cfCliente)) {
        errori.push('il codice fiscale del cliente (16 caratteri)');
      }
      if (!cliente.indirizzo) errori.push('la via del cliente');
      if (!/^\d{5}$/.test(String(cliente.cap || ''))) errori.push('il CAP del cliente (5 cifre)');
      if (!cliente.citta) errori.push('la città del cliente');
      if (cliente.provincia && !/^[A-Za-z]{2}$/.test(cliente.provincia)) errori.push('la provincia del cliente (2 lettere)');
      if (cliente.codice_sdi && !/^[A-Za-z0-9]{6,7}$/.test(cliente.codice_sdi)) errori.push('il codice SDI del cliente (7 caratteri)');
    }

    if (!/^\d{4}-\d{2}-\d{2}/.test(String(fattura.data || ''))) errori.push('la data della fattura');
    var buone = (righe || []).filter(function (r) { return String(r.descrizione || '').trim(); });
    if (!buone.length) errori.push('almeno una voce con la descrizione');
    if (!(Number(fattura.totale) > 0)) errori.push('un totale maggiore di zero');
    if (fattura.metodo_pagamento === 'bonifico' && !ditta.iban) {
      avvisi.push('Manca il tuo IBAN in Altro → Dati della ditta: sulla fattura non comparirà.');
    }
    return { errori: errori, avvisi: avvisi };
  }

  function anagrafica(nome, cognome, denominazione) {
    if (nome && cognome) return '<Anagrafica>' + tag('Nome', nome, 60) + tag('Cognome', cognome, 60) + '</Anagrafica>';
    return '<Anagrafica>' + tag('Denominazione', denominazione, 80) + '</Anagrafica>';
  }

  function sede(indirizzo, civico, cap, comune, provincia) {
    var numeroCivico = String(civico || '').trim();
    var via = String(indirizzo || '').trim();
    if (numeroCivico.length > 8) { via += ' ' + numeroCivico; numeroCivico = ''; }
    return '<Sede>' + tag('Indirizzo', via, 60) + tag('NumeroCivico', numeroCivico, 8, true) +
      tag('CAP', cap) + tag('Comune', comune, 60) +
      (provincia ? tag('Provincia', String(provincia).toUpperCase().slice(0, 2)) : '') +
      '<Nazione>IT</Nazione></Sede>';
  }

  /**
   * Crea il file XML della fattura elettronica (formato FPR12, tra privati) per il regime forfettario.
   *  fattura: { numero, data, rivalsa_inps, bollo, totale, metodo_pagamento, scadenza, oggetto,
   *             rivalsa_percento, bollo_soglia, bollo_importo, sconto_percento, sconto_importo }
   *  Lo sconto sul totale diventa una riga con importo negativo (tipo "SC"), così le somme tornano.
   *  righe:   [{ descrizione, quantita, prezzo_unitario, sconto }]
   * Prima conviene chiamare controllaFattura.
   */
  function fatturaXml(fattura, righe, cliente, ditta) {
    var linee = (righe || []).filter(function (r) { return String(r.descrizione || '').trim(); }).map(function (r) {
      return {
        descrizione: r.descrizione, quantita: numero(r.quantita, 0), prezzo: numero(r.prezzo_unitario, 0),
        sconto: numero(r.sconto, 0), importo: importoRiga(r)
      };
    });
    var scontoTotale = arrotonda(fattura.sconto_importo);
    if (scontoTotale > 0) {
      linee.push({ tipo: 'SC', descrizione: vociSconto(fattura.sconto_percento), quantita: 1, prezzo: -scontoTotale, sconto: 0, importo: -scontoTotale });
    }
    var imponibile = arrotonda(linee.reduce(function (t, l) { return t + l.importo; }, 0));
    var rivalsa = arrotonda(fattura.rivalsa_inps);
    var bollo = arrotonda(fattura.bollo);
    if (bollo > 0) linee.push({ descrizione: 'Marca da bollo', quantita: 1, prezzo: bollo, sconto: 0, importo: bollo });
    // Se il bollo è dovuto ma non lo fai pagare al cliente, va dichiarato lo stesso (lo paghi tu).
    var bolloDichiarato = bolloDaDichiarare(imponibile, rivalsa, bollo, fattura.bollo_soglia, fattura.bollo_importo);
    var totaleLinee = arrotonda(imponibile + bollo);
    var totale = arrotonda(totaleLinee + rivalsa);

    var sdi = String(cliente.codice_sdi || '').trim().toUpperCase();
    var piva = soloCifre(cliente.partita_iva);
    var cfCliente = soloCifre(cliente.codice_fiscale).toUpperCase();
    var azienda = cliente.tipo === 'azienda';
    var pagamento = 'MP05';
    PAGAMENTI.forEach(function (p) { if (p[0] === fattura.metodo_pagamento) pagamento = p[2]; });

    var causali = [];
    var testoCausale = causaleFattura(fattura.oggetto);
    while (testoCausale.length) {
      var taglio = testoCausale.length <= 200 ? testoCausale.length : testoCausale.lastIndexOf(' ', 200);
      if (taglio <= 0) taglio = 200;
      causali.push(testoCausale.slice(0, taglio).trim());
      testoCausale = testoCausale.slice(taglio).trim();
    }

    var x = [];
    x.push('<?xml version="1.0" encoding="UTF-8"?>');
    x.push('<p:FatturaElettronica versione="FPR12" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" ' +
      'xmlns:p="http://ivaservizi.agenziaentrate.gov.it/docs/xsd/fatture/v1.2" ' +
      'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ' +
      'xsi:schemaLocation="http://ivaservizi.agenziaentrate.gov.it/docs/xsd/fatture/v1.2 ' +
      'http://www.fatturapa.gov.it/export/fatturazione/sdi/fatturapa/v1.2/Schema_del_file_xml_FatturaPA_versione_1.2.xsd">');
    x.push('<FatturaElettronicaHeader>');
    x.push('<DatiTrasmissione>' +
      '<IdTrasmittente><IdPaese>IT</IdPaese>' + tag('IdCodice', soloCifre(ditta.codice_fiscale || ditta.partita_iva).toUpperCase()) + '</IdTrasmittente>' +
      tag('ProgressivoInvio', progressivoInvio(fattura.numero)) +
      '<FormatoTrasmissione>FPR12</FormatoTrasmissione>' +
      tag('CodiceDestinatario', sdi || '0000000') +
      (!sdi && cliente.pec ? tag('PECDestinatario', String(cliente.pec).trim(), 256, true) : '') +
      '</DatiTrasmissione>');
    x.push('<CedentePrestatore><DatiAnagrafici>' +
      '<IdFiscaleIVA><IdPaese>IT</IdPaese>' + tag('IdCodice', soloCifre(ditta.partita_iva)) + '</IdFiscaleIVA>' +
      tag('CodiceFiscale', soloCifre(ditta.codice_fiscale).toUpperCase()) +
      anagrafica(ditta.titolare_nome, ditta.titolare_cognome, ditta.ragione_sociale) +
      '<RegimeFiscale>' + (ditta.regime_fiscale || REGIME) + '</RegimeFiscale></DatiAnagrafici>' +
      sede(ditta.indirizzo, '', ditta.cap, ditta.citta, ditta.provincia) +
      '</CedentePrestatore>');
    x.push('<CessionarioCommittente><DatiAnagrafici>' +
      (/^\d{11}$/.test(piva) ? '<IdFiscaleIVA><IdPaese>IT</IdPaese>' + tag('IdCodice', piva) + '</IdFiscaleIVA>' : '') +
      (cfCliente ? tag('CodiceFiscale', cfCliente) : '') +
      (azienda ? anagrafica('', '', cliente.ragione_sociale) : anagrafica(cliente.nome, cliente.cognome, nomeClienteFattura(cliente))) +
      '</DatiAnagrafici>' +
      sede(cliente.indirizzo, cliente.civico, cliente.cap, cliente.citta, cliente.provincia) +
      '</CessionarioCommittente>');
    x.push('</FatturaElettronicaHeader>');
    x.push('<FatturaElettronicaBody>');
    x.push('<DatiGenerali><DatiGeneraliDocumento>' +
      '<TipoDocumento>TD01</TipoDocumento><Divisa>EUR</Divisa>' +
      tag('Data', String(fattura.data).slice(0, 10)) + tag('Numero', fattura.numero, 20, true) +
      (bolloDichiarato > 0 ? '<DatiBollo><BolloVirtuale>SI</BolloVirtuale><ImportoBollo>' + due(bolloDichiarato) + '</ImportoBollo></DatiBollo>' : '') +
      (rivalsa > 0
        ? '<DatiCassaPrevidenziale><TipoCassa>TC22</TipoCassa><AlCassa>' + due(numero(fattura.rivalsa_percento, 4)) + '</AlCassa>' +
          '<ImportoContributoCassa>' + due(rivalsa) + '</ImportoContributoCassa><ImponibileCassa>' + due(imponibile) + '</ImponibileCassa>' +
          '<AliquotaIVA>0.00</AliquotaIVA><Natura>' + NATURA + '</Natura></DatiCassaPrevidenziale>'
        : '') +
      '<ImportoTotaleDocumento>' + due(totale) + '</ImportoTotaleDocumento>' +
      causali.map(function (c) { return tag('Causale', c, 200); }).join('') +
      '</DatiGeneraliDocumento></DatiGenerali>');
    x.push('<DatiBeniServizi>');
    linee.forEach(function (l, i) {
      x.push('<DettaglioLinee><NumeroLinea>' + (i + 1) + '</NumeroLinea>' +
        (l.tipo ? '<TipoCessionePrestazione>' + l.tipo + '</TipoCessionePrestazione>' : '') +
        tag('Descrizione', l.descrizione, 1000) +
        '<Quantita>' + decimali(l.quantita) + '</Quantita><PrezzoUnitario>' + decimali(l.prezzo) + '</PrezzoUnitario>' +
        (l.sconto ? '<ScontoMaggiorazione><Tipo>SC</Tipo><Percentuale>' + due(l.sconto) + '</Percentuale></ScontoMaggiorazione>' : '') +
        '<PrezzoTotale>' + due(l.importo) + '</PrezzoTotale><AliquotaIVA>0.00</AliquotaIVA><Natura>' + NATURA + '</Natura></DettaglioLinee>');
    });
    x.push('<DatiRiepilogo><AliquotaIVA>0.00</AliquotaIVA><Natura>' + NATURA + '</Natura>' +
      '<ImponibileImporto>' + due(totale) + '</ImponibileImporto><Imposta>0.00</Imposta>' +
      tag('RiferimentoNormativo', RIFERIMENTO, 100) + '</DatiRiepilogo>');
    x.push('</DatiBeniServizi>');
    x.push('<DatiPagamento><CondizioniPagamento>TP02</CondizioniPagamento><DettaglioPagamento>' +
      '<ModalitaPagamento>' + pagamento + '</ModalitaPagamento>' +
      (/^\d{4}-\d{2}-\d{2}/.test(String(fattura.scadenza || '')) ? tag('DataScadenzaPagamento', String(fattura.scadenza).slice(0, 10)) : '') +
      '<ImportoPagamento>' + due(totale) + '</ImportoPagamento>' +
      (pagamento === 'MP05' && ditta.iban ? tag('IBAN', String(ditta.iban).replace(/\s/g, '').toUpperCase(), 34, true) : '') +
      '</DettaglioPagamento></DatiPagamento>');
    x.push('</FatturaElettronicaBody>');
    x.push('</p:FatturaElettronica>');
    return x.join('\n') + '\n';
  }

  /* ---------------- Conti ---------------- */

  /**
   * Riassunto di un anno della prima nota.
   *  movimenti: [{ data: 'aaaa-mm-gg', tipo: 'entrata'|'uscita', importo, non_ricavo }]
   * "ricavi" sono le entrate che contano per il limite del forfettario (conta quando incassi).
   */
  function riepilogoAnno(movimenti, anno) {
    var mesi = [];
    for (var i = 0; i < 12; i++) mesi.push({ entrate: 0, uscite: 0 });
    var out = { anno: anno, entrate: 0, uscite: 0, ricavi: 0, mesi: mesi, quanti: 0 };
    (movimenti || []).forEach(function (m) {
      var g = String(m.data || '').match(/^(\d{4})-(\d{2})/);
      if (!g || +g[1] !== +anno) return;
      var importo = Math.abs(numero(m.importo, 0));
      var mese = mesi[+g[2] - 1];
      if (!mese) return;
      out.quanti++;
      if (m.tipo === 'uscita') {
        out.uscite += importo; mese.uscite += importo;
      } else {
        out.entrate += importo; mese.entrate += importo;
        if (!m.non_ricavo) out.ricavi += importo;
      }
    });
    out.entrate = arrotonda(out.entrate); out.uscite = arrotonda(out.uscite); out.ricavi = arrotonda(out.ricavi);
    out.saldo = arrotonda(out.entrate - out.uscite);
    mesi.forEach(function (m) { m.entrate = arrotonda(m.entrate); m.uscite = arrotonda(m.uscite); });
    return out;
  }

  /** Stima dell'imposta sostitutiva: ricavi × coefficiente × aliquota. I contributi INPS sono a parte. */
  function stimaImposta(ricavi, coefficiente, aliquota) {
    var c = numero(coefficiente, 0);
    var a = numero(aliquota, 0);
    if (!(c > 0) || !(a > 0)) return null;
    var reddito = arrotonda(numero(ricavi, 0) * c / 100);
    return { reddito: reddito, imposta: arrotonda(reddito * a / 100) };
  }

  /** Testo CSV che Excel italiano apre bene (punto e virgola, virgola per i decimali). */
  function csv(righe, colonne) {
    var cella = function (v) {
      if (v === null || v === undefined) return '';
      if (typeof v === 'number') return String(v).replace('.', ',');
      if (typeof v === 'boolean') return v ? 'sì' : 'no';
      var s = String(v);
      return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    var out = [colonne.map(function (c) { return cella(c[1]); }).join(';')];
    (righe || []).forEach(function (r) {
      out.push(colonne.map(function (c) { return cella(r[c[0]]); }).join(';'));
    });
    return '\ufeff' + out.join('\r\n') + '\r\n';
  }

  /* ---------------- Antenne: parabola, LNB, canali TV ---------------- */

  var RAD = Math.PI / 180;

  /**
   * Dove puntare la parabola. Latitudine e longitudine del posto in gradi (est positivo),
   * longitudine del satellite in gradi est (ovest negativo).
   * Ritorna azimut dal nord vero, elevazione e rotazione dell'LNB (gradi con un decimale).
   */
  function puntamento(lat, lon, satellite) {
    var fi = lat * RAD;
    var delta = (satellite - lon) * RAD;
    var azimut = Math.atan2(Math.sin(delta), -Math.sin(fi) * Math.cos(delta)) / RAD;
    if (azimut < 0) azimut += 360;
    var k = Math.cos(fi) * Math.cos(delta);
    var elevazione = Math.atan((k - 0.1513) / Math.sqrt(1 - k * k)) / RAD;
    var rotazione = Math.atan(Math.sin(delta) / Math.tan(fi)) / RAD;
    var uno = function (v) { return Math.round(v * 10) / 10; };
    return {
      azimut: uno(azimut), elevazione: uno(elevazione),
      // Guardando la parabola dal davanti: positivo = senso orario (satellite a est del tuo sud).
      rotazione: uno(rotazione), visibile: elevazione > 0
    };
  }

  /**
   * LNB universale: per una frequenza (MHz) e una polarità (V o H) dice banda, tensione,
   * tono a 22 kHz e la frequenza che arriva sul cavo (quella che legge lo strumento).
   */
  function lnb(frequenza, polarita) {
    var f = numero(frequenza, 0);
    if (!(f >= 10700 && f <= 12750)) return null;
    var alta = f >= 11700;
    var verticale = String(polarita || '').toUpperCase().charAt(0) === 'V';
    return {
      banda: alta ? 'alta' : 'bassa', oscillatore: alta ? 10600 : 9750,
      tensione: verticale ? 13 : 18, tono: alta,
      uscita: (verticale ? 'V' : 'H') + (alta ? 'H' : 'L'),
      cavo: f - (alta ? 10600 : 9750)
    };
  }

  /** Frequenza centrale (MHz) di un canale TV: UHF 21–69 (8 MHz) e VHF 5–12 (7 MHz). */
  function frequenzaCanale(canale) {
    var c = Number(canale);
    if (c >= 21 && c <= 69 && c === Math.floor(c)) return 474 + 8 * (c - 21);
    if (c >= 5 && c <= 12 && c === Math.floor(c)) return 177.5 + 7 * (c - 5);
    return null;
  }

  /** Il canale TV che contiene una frequenza (MHz), oppure null. */
  function canaleDaFrequenza(mhz) {
    var f = numero(mhz, 0);
    if (f >= 470 && f < 862) return Math.floor((f - 470) / 8) + 21;
    if (f >= 174 && f < 230) return Math.floor((f - 174) / 7) + 5;
    return null;
  }

  /** A cosa serve oggi un canale UHF/VHF in Italia. */
  function usoCanale(canale) {
    var c = Number(canale);
    if (c >= 5 && c <= 12) return 'VHF: TV e radio DAB';
    if (c >= 21 && c <= 48) return 'TV digitale terrestre';
    if (c >= 49 && c <= 60) return 'Telefonia 5G (banda 700): serve il filtro';
    if (c >= 61 && c <= 69) return 'Telefonia 4G (banda 800): serve il filtro';
    return '';
  }

  return {
    arrotonda: arrotonda, numero: numero, dataItaliana: dataItaliana, aggiungiGiorni: aggiungiGiorni,
    importoRiga: importoRiga, bolloDovuto: bolloDovuto, totali: totali,
    ALIQUOTA_IVA: ALIQUOTA_IVA, conIva: conIva, senzaIva: senzaIva,
    leggiNumero: leggiNumero, prossimoPreventivo: prossimoPreventivo, pesoNumero: pesoNumero,
    PAGAMENTI: PAGAMENTI, nomePagamento: nomePagamento,
    DICITURA_FORFETTARIO: DICITURA_FORFETTARIO, DICITURA_BOLLO: DICITURA_BOLLO, TESTO_REGIME: TESTO_REGIME,
    causaleFattura: causaleFattura, bolloDaDichiarare: bolloDaDichiarare, righeNote: righeNote, vociSconto: vociSconto,
    pulisciTesto: pulisciTesto, progressivoInvio: progressivoInvio, nomeFileXml: nomeFileXml,
    controllaFattura: controllaFattura, fatturaXml: fatturaXml, nomeDitta: nomeDitta,
    riepilogoAnno: riepilogoAnno, stimaImposta: stimaImposta, csv: csv,
    puntamento: puntamento, lnb: lnb, frequenzaCanale: frequenzaCanale,
    canaleDaFrequenza: canaleDaFrequenza, usoCanale: usoCanale
  };
});
