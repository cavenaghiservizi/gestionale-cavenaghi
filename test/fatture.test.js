// Prova la numerazione delle fatture e l'aggiornamento automatico delle schede.
const test = require('node:test');
const assert = require('node:assert');
const { creaAmbiente, SCHEDE_ESEMPIO } = require('./finto-google');
const { prossimaFattura, leggiNumero } = require('../apps-script/Codice.gs');

function installato() {
  const a = creaAmbiente(SCHEDE_ESEMPIO());
  a.sandbox.installa();
  a.token = a.props.API_TOKEN;
  a.scrivi = (...operazioni) => a.post({ token: a.token, azione: 'scrivi', operazioni });
  a.leggi = tabella => a.post({ token: a.token, azione: 'leggi', tabelle: [tabella] }).tabelle[tabella];
  a.numera = id => a.post({ token: a.token, azione: 'numera', id });
  a.fattura = (id, data) => a.scrivi({ op: 'salva', tabella: 'Fatture', record: { id, data, totale: 100 } });
  return a;
}

test('leggiNumero: riconosce i numeri dei documenti', () => {
  assert.deepStrictEqual(leggiNumero('FPR 12/27'), { n: 12, anno: 27 });
  assert.deepStrictEqual(leggiNumero('5/26'), { n: 5, anno: 26 });
  assert.deepStrictEqual(leggiNumero('7/2027'), { n: 7, anno: 27 });
  assert.strictEqual(leggiNumero(''), null);
  assert.strictEqual(leggiNumero('bozza'), null);
});

test('prossimaFattura: parte da 1, continua, riparte ogni anno', () => {
  assert.strictEqual(prossimaFattura([], '2027-01-10', '').numero, 'FPR 1/27');
  const fatte = [{ numero: 'FPR 1/27', data: '2027-01-10' }, { numero: 'FPR 2/27', data: '2027-02-03' }, { numero: '', data: '2027-03-01' }];
  const terza = prossimaFattura(fatte, '2027-02-03', '');
  assert.strictEqual(terza.numero, 'FPR 3/27');
  assert.strictEqual(terza.anno, 2027);
  assert.strictEqual(terza.breve, '3/27');
  assert.strictEqual(prossimaFattura(fatte, '2028-01-02', '').numero, 'FPR 1/28');
});

test('prossimaFattura: continua dopo le fatture fatte fuori dal gestionale', () => {
  assert.strictEqual(prossimaFattura([], '2027-03-01', '5/27').numero, 'FPR 6/27');
  // L'ultima fatta fuori è dell'anno prima: non conta.
  assert.strictEqual(prossimaFattura([], '2027-03-01', '40/26').numero, 'FPR 1/27');
  // Nel gestionale si è già andati oltre.
  assert.strictEqual(prossimaFattura([{ numero: 'FPR 8/27', data: '2027-02-01' }], '2027-03-01', '5/27').numero, 'FPR 9/27');
});

test('prossimaFattura: rifiuta una data che viene prima dell\'ultima fattura', () => {
  const esito = prossimaFattura([{ numero: 'FPR 1/27', data: '2027-02-10' }], '2027-02-09', '');
  assert.strictEqual(esito.ok, false);
  assert.match(esito.errore, /FPR 1\/27 del 10\/02\/2027/);
  assert.strictEqual(prossimaFattura([], '', '').ok, false);
});

test('numera: assegna i numeri in ordine e non li cambia più', () => {
  const a = installato();
  a.fattura('f-1', '2027-01-10');
  a.fattura('f-2', '2027-01-12');

  const uno = a.numera('f-1');
  assert.deepStrictEqual([uno.ok, uno.numero, uno.anno], [true, 'FPR 1/27', 2027]);
  assert.strictEqual(a.numera('f-1').numero, 'FPR 1/27', 'ripetere la richiesta non consuma un numero');
  assert.strictEqual(a.numera('f-2').numero, 'FPR 2/27');

  const salvata = a.leggi('Fatture').find(f => f.id === 'f-1');
  assert.strictEqual(salvata.numero, 'FPR 1/27');
  assert.strictEqual(salvata.anno, 2027);
  assert.strictEqual(a.leggi('Impostazioni').find(i => i.id === 'ultimo_numero_fattura').valore, '2/27');
});

test('numera: continua dal numero indicato nelle impostazioni', () => {
  const a = installato();
  a.scrivi({ op: 'salva', tabella: 'Impostazioni', record: { id: 'ultimo_numero_fattura', valore: '5/27' } });
  a.fattura('f-1', '2027-04-01');
  assert.strictEqual(a.numera('f-1').numero, 'FPR 6/27');
});

test('numera: fattura sconosciuta, eliminata o con la data sbagliata', () => {
  const a = installato();
  assert.strictEqual(a.numera('non-esiste').ok, false);
  assert.strictEqual(a.numera().ok, false);

  a.fattura('f-1', '2027-03-10');
  a.numera('f-1');
  a.fattura('f-vecchia', '2027-03-01');
  const esito = a.numera('f-vecchia');
  assert.strictEqual(esito.ok, false);
  assert.match(esito.errore, /viene prima/);
  assert.strictEqual(a.leggi('Fatture').find(f => f.id === 'f-vecchia').numero, '');

  a.fattura('f-buttata', '2027-03-20');
  a.scrivi({ op: 'elimina', tabella: 'Fatture', id: 'f-buttata' });
  assert.strictEqual(a.numera('f-buttata').ok, false);
});

test('scrivi: l\'app non può cambiare né cancellare una fattura numerata', () => {
  const a = installato();
  a.fattura('f-1', '2027-01-10');
  a.numera('f-1');

  // Un telefono con i dati vecchi salva di nuovo la fattura senza numero: il numero resta.
  a.scrivi({ op: 'salva', tabella: 'Fatture', record: { id: 'f-1', numero: '', anno: null, note: 'corretta' } });
  let f = a.leggi('Fatture').find(x => x.id === 'f-1');
  assert.strictEqual(f.numero, 'FPR 1/27');
  assert.strictEqual(f.anno, 2027);
  assert.strictEqual(f.note, 'corretta');

  // Nemmeno inventarne uno su una bozza.
  a.scrivi({ op: 'salva', tabella: 'Fatture', record: { id: 'f-2', data: '2027-01-11', numero: 'FPR 99/27' } });
  assert.strictEqual(a.leggi('Fatture').find(x => x.id === 'f-2').numero, '');

  const esito = a.scrivi({ op: 'elimina', tabella: 'Fatture', id: 'f-1' }, { op: 'elimina', tabella: 'Fatture', id: 'f-2' });
  assert.strictEqual(esito.esiti[0].ok, false);
  assert.strictEqual(esito.esiti[1].ok, true);
  assert.deepStrictEqual(a.leggi('Fatture').map(x => x.id), ['f-1']);
});

test('dopo un aggiornamento del codice le colonne e le impostazioni nuove arrivano da sole', () => {
  const a = installato();
  // Riporta il foglio a com'era con la versione precedente del motore.
  const fatture = a.foglio('Fatture');
  const colonna = fatture.celle[0].indexOf('scadenza');
  fatture.celle[0][colonna] = '';
  const impostazioni = a.foglio('Impostazioni');
  impostazioni.celle = impostazioni.celle.filter(r => r[0] !== 'tariffa_oraria');
  a.props.SCHEMA_VERSIONE = '0.1.1';
  const clienti = a.leggi('Clienti').length; // la prima chiamata aggiorna le schede

  assert.ok(fatture.celle[0].includes('scadenza'));
  assert.ok(a.leggi('Impostazioni').some(i => i.id === 'tariffa_oraria'));
  assert.strictEqual(a.props.SCHEMA_VERSIONE, a.sandbox.VERSIONE);
  assert.strictEqual(a.leggi('Clienti').length, clienti, 'i dati non cambiano');

  a.scrivi({ op: 'salva', tabella: 'Fatture', record: { id: 'f-1', data: '2027-01-10', scadenza: '2027-02-09', data_incasso: '2027-01-20', applica_bollo: true } });
  const f = a.leggi('Fatture').find(x => x.id === 'f-1');
  assert.deepStrictEqual([f.scadenza, f.data_incasso, f.applica_bollo, f.applica_rivalsa], ['2027-02-09', '2027-01-20', true, false]);
});

test('le risposte dicono la versione del motore', () => {
  const a = installato();
  const r = a.post({ token: a.token, azione: 'leggi', tabelle: ['Impostazioni'] });
  assert.match(r.versione, /^\d+\.\d+\.\d+$/);
  assert.ok(r.tabelle.Impostazioni.some(i => i.id === 'soglia_iva' && i.valore === '85000'));
});

test('lo sconto sul totale si salva in preventivi e fatture', () => {
  const a = installato();
  a.scrivi({ op: 'salva', tabella: 'Preventivi', record: { id: 'p-1', data: '2027-01-10', sconto_percento: 20, sconto_importo: 38, imponibile: 152, totale: 160.08 } });
  a.scrivi({ op: 'salva', tabella: 'Fatture', record: { id: 'f-1', data: '2027-01-11', sconto_percento: 12.5, sconto_importo: 10, imponibile: 70, totale: 70 } });
  const p = a.leggi('Preventivi').find(x => x.id === 'p-1');
  const f = a.leggi('Fatture').find(x => x.id === 'f-1');
  assert.deepStrictEqual([p.sconto_percento, p.sconto_importo, p.imponibile], [20, 38, 152]);
  assert.deepStrictEqual([f.sconto_percento, f.sconto_importo], [12.5, 10]);
});

test('impostazioni per la stampa dei documenti: sito, codice SDI e note del preventivo', () => {
  const a = installato();
  // Un foglio aggiornato dalla versione 0.2.0 riceve le impostazioni nuove senza perdere quelle compilate.
  const impostazioni = a.foglio('Impostazioni');
  impostazioni.celle = impostazioni.celle.filter(r => r[0] !== 'sito_web' && r[0] !== 'codice_sdi');
  a.scrivi({ op: 'salva', tabella: 'Impostazioni', record: { id: 'note_preventivo', valore: 'Nota scritta a mano' } });
  a.props.SCHEMA_VERSIONE = '0.2.0';
  const voci = a.leggi('Impostazioni');
  assert.ok(voci.some(i => i.id === 'sito_web'));
  assert.ok(voci.some(i => i.id === 'codice_sdi'));
  assert.strictEqual(voci.find(i => i.id === 'note_preventivo').valore, 'Nota scritta a mano');

  // Su un foglio nuovo le note partono con il testo standard: una per riga, l'ultima in evidenza.
  const note = installato().leggi('Impostazioni').find(i => i.id === 'note_preventivo').valore.split('\n');
  assert.strictEqual(note.length, 4);
  assert.match(note[0], /^Garanzia/);
  assert.match(note[3], /^!/);
});
