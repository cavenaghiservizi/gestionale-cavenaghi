// Prova i calcoli dell'app: totali, numeri, fattura elettronica, conti e strumenti per le antenne.
const test = require('node:test');
const assert = require('node:assert');
const C = require('../docs/calcoli.js');

const DITTA = {
  ragione_sociale: 'Ditta Esempio', titolare_nome: 'Mario', titolare_cognome: 'Rossi',
  partita_iva: '01234567890', codice_fiscale: 'RSSMRA80A01L483U',
  indirizzo: 'Via Roma 1', cap: '33100', citta: 'Udine', provincia: 'UD', iban: 'IT60 X054 2811 1010 0000 0123 456'
};
const AZIENDA = {
  tipo: 'azienda', ragione_sociale: 'Studio Bianchi & Figli', partita_iva: '09876543210', codice_sdi: 'abc1234',
  indirizzo: 'Via Dante', civico: '22', cap: '33100', citta: 'Udine', provincia: 'ud'
};
const PRIVATO = {
  tipo: 'privato', nome: 'Anna', cognome: 'Verdi', codice_fiscale: 'VRDNNA85M41L424K',
  indirizzo: 'Via Mazzini 8', cap: '34100', citta: 'Trieste', provincia: 'TS'
};

test('arrotonda e numero', () => {
  assert.strictEqual(C.arrotonda(1.005), 1.01);
  assert.strictEqual(C.arrotonda(2.675), 2.68);
  assert.strictEqual(C.arrotonda(-1.005), -1.01);
  assert.strictEqual(C.arrotonda(0.1 + 0.2), 0.3);
  assert.strictEqual(C.numero('1.234,50'), 1234.5);
  assert.strictEqual(C.numero('12.5'), 12.5);
  assert.strictEqual(C.numero('', 7), 7);
  assert.strictEqual(C.numero('abc', 0), 0);
});

test('prezzo senza IVA e con IVA al 22%', () => {
  assert.strictEqual(C.conIva(10), 12.2);
  assert.strictEqual(C.conIva(100), 122);
  assert.strictEqual(C.conIva('8,50'), 10.37);
  assert.strictEqual(C.senzaIva(12.2), 10);
  assert.strictEqual(C.senzaIva(122), 100);
  assert.strictEqual(C.senzaIva(15), 12.3);
  assert.strictEqual(C.senzaIva('17'), 13.93);
  // Campo vuoto o testo che non è un numero: l'altro campo resta vuoto.
  assert.strictEqual(C.conIva(''), null);
  assert.strictEqual(C.conIva(null), null);
  assert.strictEqual(C.senzaIva(''), null);
  assert.strictEqual(C.senzaIva('abc'), null);
  assert.strictEqual(C.conIva(0), 0);
  // Un'altra aliquota, se un giorno servisse.
  assert.strictEqual(C.conIva(100, 10), 110);
  assert.strictEqual(C.senzaIva(110, 10), 100);
});

test('IVA: il prezzo senza IVA scritto a mano si ritrova riaprendo l\'articolo', () => {
  // Nel foglio resta solo il prezzo con IVA: quello senza IVA si ricalcola ogni volta.
  for (let centesimi = 0; centesimi <= 50000; centesimi++) {
    const senza = centesimi / 100;
    assert.strictEqual(C.senzaIva(C.conIva(senza)), senza);
  }
});

test('date', () => {
  assert.strictEqual(C.dataItaliana('2027-01-05'), '05/01/2027');
  assert.strictEqual(C.dataItaliana('2027-01-05T10:30:00'), '05/01/2027');
  assert.strictEqual(C.dataItaliana(''), '');
  assert.strictEqual(C.aggiungiGiorni('2027-01-15', 30), '2027-02-14');
  assert.strictEqual(C.aggiungiGiorni('2027-12-20', 30), '2028-01-19');
  assert.strictEqual(C.aggiungiGiorni('2027-03-01', 0), '2027-03-01');
});

test('importo di una riga, con e senza sconto', () => {
  assert.strictEqual(C.importoRiga({ quantita: 2, prezzo_unitario: 35 }), 70);
  assert.strictEqual(C.importoRiga({ quantita: 12, prezzo_unitario: 1.2, sconto: 10 }), 12.96);
  assert.strictEqual(C.importoRiga({ quantita: '1,5', prezzo_unitario: '35' }), 52.5);
  assert.strictEqual(C.importoRiga({}), 0);
});

test('totali: il bollo scatta solo sopra 77,47 €', () => {
  const sotto = C.totali([{ quantita: 1, prezzo_unitario: 77.47 }], {});
  assert.deepStrictEqual([sotto.bollo, sotto.totale], [0, 77.47]);
  const sopra = C.totali([{ quantita: 1, prezzo_unitario: 77.48 }], {});
  assert.deepStrictEqual([sopra.bollo, sopra.totale], [2, 79.48]);
});

test('totali: rivalsa INPS solo quando richiesta, e conta per la soglia del bollo', () => {
  const righe = [{ quantita: 1, prezzo_unitario: 75 }];
  const senza = C.totali(righe, { rivalsaPercento: 4, applicaRivalsa: false });
  assert.deepStrictEqual([senza.rivalsa, senza.bollo, senza.totale], [0, 0, 75]);
  const con = C.totali(righe, { rivalsaPercento: 4, applicaRivalsa: true });
  assert.deepStrictEqual([con.imponibile, con.rivalsa, con.bollo, con.totale], [75, 3, 2, 80]);
});

test('totali: il bollo si può togliere o mettere a mano', () => {
  const righe = [{ quantita: 1, prezzo_unitario: 200 }];
  assert.strictEqual(C.totali(righe, { applicaBollo: false }).totale, 200);
  assert.strictEqual(C.totali(righe, { applicaBollo: false }).bolloDovuto, true);
  assert.strictEqual(C.totali([{ quantita: 1, prezzo_unitario: 10 }], { applicaBollo: true }).totale, 12);
  assert.strictEqual(C.totali(righe, { bolloSoglia: '77.47', bolloImporto: '2' }).bollo, 2);
});

test('numero dei preventivi', () => {
  assert.strictEqual(C.prossimoPreventivo([], '2027-01-10', ''), '1/27');
  const fatti = [{ numero: '1/27' }, { numero: '4/27' }, { numero: '9/26' }, { numero: '' }];
  assert.strictEqual(C.prossimoPreventivo(fatti, '2027-05-01', ''), '5/27');
  assert.strictEqual(C.prossimoPreventivo(fatti, '2027-05-01', '11/27'), '12/27');
  assert.strictEqual(C.prossimoPreventivo(fatti, '2028-01-02', '11/27'), '1/28');
  assert.ok(C.pesoNumero('FPR 2/27') > C.pesoNumero('FPR 12/26'));
  assert.ok(C.pesoNumero('10/27') > C.pesoNumero('9/27'));
});

test('fattura elettronica: controlli prima di crearla', () => {
  const fattura = { numero: 'FPR 1/27', data: '2027-01-15', totale: 50, metodo_pagamento: 'bonifico' };
  const righe = [{ descrizione: 'Lavoro', quantita: 1, prezzo_unitario: 50 }];
  assert.deepStrictEqual(C.controllaFattura(fattura, righe, AZIENDA, DITTA), { errori: [], avvisi: [] });
  assert.deepStrictEqual(C.controllaFattura(fattura, righe, PRIVATO, DITTA).errori, []);

  const senzaDati = C.controllaFattura(fattura, righe, { tipo: 'privato', nome: 'Anna' }, {});
  assert.ok(senzaDati.errori.some(e => /tua partita IVA/.test(e)));
  assert.ok(senzaDati.errori.some(e => /codice fiscale del cliente/.test(e)));
  assert.ok(senzaDati.errori.some(e => /CAP del cliente/.test(e)));

  const senzaRecapito = C.controllaFattura(fattura, righe, Object.assign({}, AZIENDA, { codice_sdi: '' }), Object.assign({}, DITTA, { iban: '' }));
  assert.deepStrictEqual(senzaRecapito.errori, []);
  assert.strictEqual(senzaRecapito.avvisi.length, 2);

  assert.ok(C.controllaFattura({ data: '2027-01-15', totale: 0 }, [], null, DITTA).errori.length >= 3);
});

test('fattura elettronica: azienda con rivalsa, sconto e bollo', () => {
  const righe = [
    { descrizione: 'Installazione antenna – tetto', quantita: 1.5, prezzo_unitario: 35 },
    { descrizione: 'Cavo coassiale (m)', quantita: 12, prezzo_unitario: 1.2, sconto: 10 },
    { descrizione: 'Centralino', quantita: 1, prezzo_unitario: 60 },
    { descrizione: '   ', quantita: 1, prezzo_unitario: 999 }
  ];
  const t = C.totali(righe.slice(0, 3), { rivalsaPercento: 4, applicaRivalsa: true });
  assert.deepStrictEqual([t.imponibile, t.rivalsa, t.bollo, t.totale], [125.46, 5.02, 2, 132.48]);
  const xml = C.fatturaXml({
    numero: 'FPR 3/27', data: '2027-01-15', rivalsa_inps: t.rivalsa, bollo: t.bollo, totale: t.totale,
    metodo_pagamento: 'bonifico', scadenza: '2027-02-14', oggetto: 'Impianto TV', rivalsa_percento: 4
  }, righe, AZIENDA, DITTA);

  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<p:FatturaElettronica versione="FPR12"/);
  assert.match(xml, /<RegimeFiscale>RF19<\/RegimeFiscale>/);
  assert.match(xml, /<Anagrafica><Nome>Mario<\/Nome><Cognome>Rossi<\/Cognome><\/Anagrafica>/);
  assert.match(xml, /<CodiceDestinatario>ABC1234<\/CodiceDestinatario>/);
  assert.match(xml, /<Denominazione>Studio Bianchi &amp; Figli<\/Denominazione>/);
  assert.match(xml, /<Indirizzo>Via Dante<\/Indirizzo><NumeroCivico>22<\/NumeroCivico><CAP>33100<\/CAP><Comune>Udine<\/Comune><Provincia>UD<\/Provincia>/);
  assert.match(xml, /<TipoDocumento>TD01<\/TipoDocumento><Divisa>EUR<\/Divisa><Data>2027-01-15<\/Data><Numero>FPR 3\/27<\/Numero>/);
  assert.match(xml, /<DatiBollo><BolloVirtuale>SI<\/BolloVirtuale><ImportoBollo>2.00<\/ImportoBollo><\/DatiBollo>/);
  assert.match(xml, /<TipoCassa>TC22<\/TipoCassa><AlCassa>4.00<\/AlCassa><ImportoContributoCassa>5.02<\/ImportoContributoCassa><ImponibileCassa>125.46<\/ImponibileCassa>/);
  assert.match(xml, /<ImportoTotaleDocumento>132.48<\/ImportoTotaleDocumento>/);
  // Il trattino lungo diventa un trattino normale; la riga senza descrizione non entra.
  assert.match(xml, /<Descrizione>Installazione antenna - tetto<\/Descrizione><Quantita>1.50<\/Quantita><PrezzoUnitario>35.00<\/PrezzoUnitario><PrezzoTotale>52.50<\/PrezzoTotale>/);
  assert.match(xml, /<ScontoMaggiorazione><Tipo>SC<\/Tipo><Percentuale>10.00<\/Percentuale><\/ScontoMaggiorazione><PrezzoTotale>12.96<\/PrezzoTotale>/);
  assert.strictEqual((xml.match(/<DettaglioLinee>/g) || []).length, 4, 'tre voci più il bollo');
  assert.match(xml, /<NumeroLinea>4<\/NumeroLinea><Descrizione>Marca da bollo<\/Descrizione><Quantita>1.00<\/Quantita><PrezzoUnitario>2.00<\/PrezzoUnitario><PrezzoTotale>2.00<\/PrezzoTotale><AliquotaIVA>0.00<\/AliquotaIVA><Natura>N2.2<\/Natura>/);
  assert.match(xml, /<DatiRiepilogo><AliquotaIVA>0.00<\/AliquotaIVA><Natura>N2.2<\/Natura><ImponibileImporto>132.48<\/ImponibileImporto><Imposta>0.00<\/Imposta>/);
  assert.match(xml, /<ModalitaPagamento>MP05<\/ModalitaPagamento><DataScadenzaPagamento>2027-02-14<\/DataScadenzaPagamento><ImportoPagamento>132.48<\/ImportoPagamento><IBAN>IT60X0542811101000000123456<\/IBAN>/);
  // Ogni causale sta nei 200 caratteri ammessi.
  const causali = [...xml.matchAll(/<Causale>(.*?)<\/Causale>/g)].map(m => m[1].replace(/&apos;/g, '\''));
  assert.ok(causali.length >= 2 && causali.every(c => c.length <= 200));
  assert.match(causali.join(' '), /^Impianto TV - Operazione effettuata .*comma 67, della Legge n\. 190\/2014\.$/);
});

test('fattura elettronica: privato senza rivalsa né bollo, pagata in contanti', () => {
  const righe = [{ descrizione: 'Riparazione PC', quantita: 1, prezzo_unitario: 50 }];
  const xml = C.fatturaXml({ numero: 'FPR 4/27', data: '2027-01-16', rivalsa_inps: 0, bollo: 0, totale: 50, metodo_pagamento: 'contanti' },
    righe, Object.assign({}, PRIVATO, { pec: 'anna@pec.example.it' }), Object.assign({}, DITTA, { titolare_nome: '', titolare_cognome: '' }));
  assert.match(xml, /<Anagrafica><Denominazione>Ditta Esempio<\/Denominazione><\/Anagrafica>/);
  assert.match(xml, /<CodiceDestinatario>0000000<\/CodiceDestinatario><PECDestinatario>anna@pec.example.it<\/PECDestinatario>/);
  assert.match(xml, /<CessionarioCommittente><DatiAnagrafici><CodiceFiscale>VRDNNA85M41L424K<\/CodiceFiscale><Anagrafica><Nome>Anna<\/Nome><Cognome>Verdi<\/Cognome>/);
  assert.doesNotMatch(xml, /DatiBollo|DatiCassaPrevidenziale|IBAN|DataScadenzaPagamento|IdFiscaleIVA><IdPaese>IT<\/IdPaese><IdCodice>VRD/);
  assert.match(xml, /<ModalitaPagamento>MP01<\/ModalitaPagamento><ImportoPagamento>50.00<\/ImportoPagamento>/);
});

test('fattura elettronica: bollo dovuto ma non addebitato al cliente', () => {
  const righe = [{ descrizione: 'Impianto', quantita: 1, prezzo_unitario: 200 }];
  const xml = C.fatturaXml({ numero: 'FPR 5/27', data: '2027-01-17', rivalsa_inps: 0, bollo: 0, totale: 200, metodo_pagamento: 'contanti' }, righe, PRIVATO, DITTA);
  // Il bollo è dichiarato (lo paga la ditta) ma non compare tra le voci né nel totale.
  assert.match(xml, /<DatiBollo><BolloVirtuale>SI<\/BolloVirtuale><ImportoBollo>2.00<\/ImportoBollo><\/DatiBollo>/);
  assert.strictEqual((xml.match(/<DettaglioLinee>/g) || []).length, 1);
  assert.match(xml, /<ImportoTotaleDocumento>200.00<\/ImportoTotaleDocumento>/);
  assert.match(xml, /<ImponibileImporto>200.00<\/ImponibileImporto>/);
});

test('totali: sconto sul totale, poi rivalsa e bollo su quello che resta', () => {
  const righe = [{ quantita: 2, prezzo_unitario: 50 }, { quantita: 1, prezzo_unitario: 100, sconto: 10 }];
  const regole = { rivalsaPercento: 4, applicaRivalsa: true, bolloSoglia: 77.47, bolloImporto: 2 };
  const t = C.totali(righe, Object.assign({ scontoPercento: 20 }, regole));
  assert.deepStrictEqual([t.lordo, t.sconto, t.imponibile, t.rivalsa, t.bollo, t.totale], [190, 38, 152, 6.08, 2, 160.08]);
  // Senza sconto non cambia niente rispetto a prima.
  const s = C.totali(righe, regole);
  assert.deepStrictEqual([s.lordo, s.sconto, s.imponibile, s.totale], [190, 0, 190, 199.6]);
  // Lo sconto può portare il documento sotto la soglia del bollo.
  const basso = C.totali([{ quantita: 1, prezzo_unitario: 90 }], { scontoPercento: 20, bolloSoglia: 77.47, bolloImporto: 2 });
  assert.deepStrictEqual([basso.imponibile, basso.bolloDovuto, basso.bollo, basso.totale], [72, false, 0, 72]);
  // Valori strani: mai sotto zero né sopra il 100%.
  assert.strictEqual(C.totali(righe, { scontoPercento: -5 }).sconto, 0);
  assert.strictEqual(C.totali(righe, { scontoPercento: 150 }).imponibile, 0);
  assert.strictEqual(C.vociSconto(20), 'Sconto 20%');
  assert.strictEqual(C.vociSconto(12.5), 'Sconto 12,5%');
});

test('fattura elettronica: lo sconto sul totale è una riga negativa e le somme tornano', () => {
  const righe = [{ descrizione: 'Manodopera', quantita: 2, prezzo_unitario: 50 }, { descrizione: 'Antenna', quantita: 1, prezzo_unitario: 100, sconto: 10 }];
  const xml = C.fatturaXml({ numero: 'FPR 6/27', data: '2027-01-18', sconto_percento: 20, sconto_importo: 38, rivalsa_inps: 6.08, rivalsa_percento: 4,
    bollo: 2, totale: 160.08, metodo_pagamento: 'bonifico', scadenza: '2027-02-17' }, righe, AZIENDA, DITTA);
  assert.match(xml, /<NumeroLinea>3<\/NumeroLinea><TipoCessionePrestazione>SC<\/TipoCessionePrestazione><Descrizione>Sconto 20%<\/Descrizione><Quantita>1.00<\/Quantita><PrezzoUnitario>-38.00<\/PrezzoUnitario><PrezzoTotale>-38.00<\/PrezzoTotale>/);
  assert.match(xml, /<NumeroLinea>4<\/NumeroLinea><Descrizione>Marca da bollo<\/Descrizione>/);
  assert.match(xml, /<ImponibileCassa>152.00<\/ImponibileCassa>/);
  assert.match(xml, /<ImportoTotaleDocumento>160.08<\/ImportoTotaleDocumento>/);
  assert.match(xml, /<ImponibileImporto>160.08<\/ImponibileImporto>/);
  assert.match(xml, /<ImportoPagamento>160.08<\/ImportoPagamento>/);
});

test('stampa: note del preventivo, causale e bollo da dichiarare', () => {
  assert.deepStrictEqual(C.righeNote('- Garanzia: 2 anni\n\n  Sono esclusi i lavori elettrici \n!- Le opere murarie sono a parte'), [
    { testo: 'Garanzia: 2 anni', evidenza: false },
    { testo: 'Sono esclusi i lavori elettrici', evidenza: false },
    { testo: 'Le opere murarie sono a parte', evidenza: true }
  ]);
  assert.deepStrictEqual(C.righeNote(''), []);
  assert.deepStrictEqual(C.righeNote(null), []);
  assert.strictEqual(C.causaleFattura('Impianto TV'), 'Impianto TV - ' + C.DICITURA_FORFETTARIO);
  assert.strictEqual(C.causaleFattura(''), C.DICITURA_FORFETTARIO);
  assert.strictEqual(C.bolloDaDichiarare(200, 0, 2, 77.47, 2), 2);   // addebitato al cliente
  assert.strictEqual(C.bolloDaDichiarare(200, 0, 0, 77.47, 2), 2);   // dovuto, a carico della ditta
  assert.strictEqual(C.bolloDaDichiarare(75, 3, 0, 77.47, 2), 2);    // la rivalsa conta per la soglia
  assert.strictEqual(C.bolloDaDichiarare(50, 0, 0, 77.47, 2), 0);    // sotto la soglia
});

test('fattura elettronica: caratteri strani e nome del file', () => {
  assert.strictEqual(C.pulisciTesto('Caffè “buono” a 5 € – ok…'), 'Caffè "buono" a 5 EUR - ok...');
  assert.strictEqual(C.pulisciTesto('riga uno\nriga due\t fine'), 'riga uno riga due fine');
  assert.strictEqual(C.pulisciTesto('Però', true), 'Pero');
  assert.strictEqual(C.pulisciTesto('ok \u{1F600} fine'), 'ok ?? fine');
  assert.strictEqual(C.progressivoInvio('FPR 3/27'), '27003');
  assert.strictEqual(C.progressivoInvio('FPR 999/27'), '27999');
  assert.match(C.progressivoInvio('FPR 1000/27'), /^[0-9A-Z]{1,5}$/);
  assert.strictEqual(C.nomeFileXml(DITTA, { numero: 'FPR 12/27' }), 'ITRSSMRA80A01L483U_27012.xml');
  const xml = C.fatturaXml({ numero: 'FPR 1/27', data: '2027-01-02', totale: 0.38 },
    [{ descrizione: 'Cavo <speciale> & "raro"', quantita: 0.125, prezzo_unitario: 3 }], PRIVATO, DITTA);
  assert.match(xml, /<Descrizione>Cavo &lt;speciale&gt; &amp; &quot;raro&quot;<\/Descrizione><Quantita>0.125<\/Quantita><PrezzoUnitario>3.00<\/PrezzoUnitario><PrezzoTotale>0.38<\/PrezzoTotale>/);
});

test('conti: riepilogo dell\'anno e stima dell\'imposta', () => {
  const movimenti = [
    { data: '2027-01-10', tipo: 'entrata', importo: 100 },
    { data: '2027-01-20', tipo: 'uscita', importo: 30.5 },
    { data: '2027-03-05', tipo: 'entrata', importo: 250.25 },
    { data: '2027-03-06', tipo: 'entrata', importo: 40, non_ricavo: true },
    { data: '2026-12-31', tipo: 'entrata', importo: 999 },
    { data: '', tipo: 'entrata', importo: 5 }
  ];
  const r = C.riepilogoAnno(movimenti, 2027);
  assert.deepStrictEqual([r.entrate, r.uscite, r.saldo, r.ricavi, r.quanti], [390.25, 30.5, 359.75, 350.25, 4]);
  assert.deepStrictEqual(r.mesi[0], { entrate: 100, uscite: 30.5 });
  assert.deepStrictEqual(r.mesi[2], { entrate: 290.25, uscite: 0 });
  assert.deepStrictEqual(r.mesi[11], { entrate: 0, uscite: 0 });

  assert.deepStrictEqual(C.stimaImposta(10000, 86, 5), { reddito: 8600, imposta: 430 });
  assert.deepStrictEqual(C.stimaImposta(10000, '67', '15'), { reddito: 6700, imposta: 1005 });
  assert.strictEqual(C.stimaImposta(10000, '', 5), null);
});

test('conti: esportazione per Excel', () => {
  const testo = C.csv([{ data: '2027-01-10', importo: 12.5, nota: 'cavo; "rosso"', ok: true }],
    [['data', 'Data'], ['importo', 'Importo'], ['nota', 'Nota'], ['ok', 'Fatto'], ['manca', 'Altro']]);
  assert.strictEqual(testo, '\ufeffData;Importo;Nota;Fatto;Altro\r\n2027-01-10;12,5;"cavo; ""rosso""";sì;\r\n');
});

test('parabola: azimut, elevazione e rotazione dell\'LNB', () => {
  // Satellite proprio a sud: azimut 180, LNB dritto.
  const sud = C.puntamento(45, 13, 13);
  assert.deepStrictEqual([sud.azimut, sud.rotazione, sud.visibile], [180, 0, true]);
  assert.ok(Math.abs(sud.elevazione - 38.2) < 0.3);
  // Satellite a est del sud: azimut sotto 180, LNB ruotato in senso orario (positivo).
  const est = C.puntamento(46, 13, 19.2);
  assert.ok(est.azimut < 180 && est.azimut > 165 && est.rotazione > 0);
  // A ovest: il contrario.
  const ovest = C.puntamento(46, 13, 5);
  assert.ok(ovest.azimut > 180 && ovest.rotazione < 0);
  // Caso noto: da Londra verso Astra 28,2°E circa 146° di azimut e 25° di elevazione.
  const londra = C.puntamento(51.5, -0.13, 28.2);
  assert.ok(Math.abs(londra.azimut - 145.5) < 1 && Math.abs(londra.elevazione - 25) < 1);
  // Dall'altra parte del mondo non si vede.
  assert.strictEqual(C.puntamento(45, 13, -170).visibile, false);
});

test('LNB universale: banda, tensione, tono e frequenza sul cavo', () => {
  assert.deepStrictEqual(C.lnb(10992, 'V'), { banda: 'bassa', oscillatore: 9750, tensione: 13, tono: false, uscita: 'VL', cavo: 1242 });
  assert.deepStrictEqual(C.lnb(11137, 'H'), { banda: 'bassa', oscillatore: 9750, tensione: 18, tono: false, uscita: 'HL', cavo: 1387 });
  assert.deepStrictEqual(C.lnb(11766, 'V'), { banda: 'alta', oscillatore: 10600, tensione: 13, tono: true, uscita: 'VH', cavo: 1166 });
  assert.deepStrictEqual(C.lnb('11977', 'h'), { banda: 'alta', oscillatore: 10600, tensione: 18, tono: true, uscita: 'HH', cavo: 1377 });
  assert.strictEqual(C.lnb(9000, 'V'), null);
});

test('canali TV e frequenze', () => {
  assert.strictEqual(C.frequenzaCanale(21), 474);
  assert.strictEqual(C.frequenzaCanale(30), 546);
  assert.strictEqual(C.frequenzaCanale(48), 690);
  assert.strictEqual(C.frequenzaCanale(5), 177.5);
  assert.strictEqual(C.frequenzaCanale(12), 226.5);
  assert.strictEqual(C.frequenzaCanale(20), null);
  assert.strictEqual(C.canaleDaFrequenza(546), 30);
  assert.strictEqual(C.canaleDaFrequenza(549.9), 30);
  assert.strictEqual(C.canaleDaFrequenza(550), 31);
  assert.strictEqual(C.canaleDaFrequenza(205.5), 9);
  assert.strictEqual(C.canaleDaFrequenza(300), null);
  assert.match(C.usoCanale(40), /digitale terrestre/);
  assert.match(C.usoCanale(55), /5G/);
  assert.match(C.usoCanale(65), /4G/);
});
