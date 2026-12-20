// Test delle funzioni di conversione dei dati vecchi. Avvio: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const g = require('../apps-script/Codice.gs');

test('numero: formati italiani', () => {
  assert.strictEqual(g.numero('€169,00'), 169);
  assert.strictEqual(g.numero('€1.169,50'), 1169.5);
  assert.strictEqual(g.numero('€35'), 35);
  assert.strictEqual(g.numero(11.39), 11.39);
  assert.strictEqual(g.numero(''), '');
  assert.strictEqual(g.numero('-'), '');
});

test('ore: testo libero', () => {
  assert.strictEqual(g.ore('1h'), 1);
  assert.strictEqual(g.ore('1,0h'), 1);
  assert.strictEqual(g.ore('2,5 ore'), 2.5);
  assert.strictEqual(g.ore('tante'), '');
  assert.strictEqual(g.ore(''), '');
});

test('fatturazione: separa PEC e codice SDI', () => {
  assert.deepStrictEqual(g.dividiFatturazione('ditta@legalmail.it'), { pec: 'ditta@legalmail.it', sdi: '' });
  assert.deepStrictEqual(g.dividiFatturazione('abc1234'), { pec: '', sdi: 'ABC1234' });
  assert.deepStrictEqual(g.dividiFatturazione(''), { pec: '', sdi: '' });
});

test('privato', () => {
  const c = g.mappaPrivato([10001, 'Mario', 'Rossi', 3401234567, 'Via Garibaldi 5', ' 33100', 'Udine', 'ud', '', '', '', '']);
  assert.strictEqual(c.tipo, 'privato');
  assert.strictEqual(c.codice, '10001');
  assert.strictEqual(c.telefono, '3401234567');
  assert.strictEqual(c.cap, '33100');
  assert.strictEqual(c.provincia, 'UD');
  assert.strictEqual(c.nazione, 'Italia');
  assert.strictEqual(g.mappaPrivato(['', '', '', '', '', '', '', '', '', '', '', '']), null);
});

test('azienda: P.IVA senza IT, SDI dalla colonna Fatturazione', () => {
  const r = [20002, 'Studio Bianchi', 'IT01234567890', 'BNCXXX', 'ABC1234', '', '', '', 'Via Dante', 22,
    'Anna', '+393331112222', '', '', 'Udine', 'UD', 33100, 'Italia', '', ''];
  const c = g.mappaAzienda(r);
  assert.strictEqual(c.partita_iva, '01234567890');
  assert.strictEqual(c.codice_sdi, 'ABC1234');
  assert.strictEqual(c.pec, '');
  assert.strictEqual(c.civico, '22');
  assert.strictEqual(c.intermediario, false);
});

test('articolo: prezzo e costo finali, senza colonna Avoid', () => {
  const r = ['Computer', 'Cavi e Fili', 'Cavo Video', 'Cavo DP', 'AB', '', '', '', '', '€17,00', '€9,34', '€11,39', '', '€5,61', 'Amazon', '', '', 'x'];
  const a = g.mappaArticolo(r);
  assert.strictEqual(a.prezzo_vendita, 17);
  assert.strictEqual(a.costo_acquisto, 11.39);
  assert.strictEqual(a.giacenza, '');
  assert.ok(!('avoid' in a));
  assert.strictEqual(g.mappaArticolo(['Computer', '', '', '']), null);
});

test('lavoro: collega il cliente e conserva le ore non numeriche nelle note', () => {
  const clienti = [g.mappaPrivato([1, 'Mario', 'Rossi']), g.mappaAzienda([2, 'Impianti Verdi srl'])];
  const trova = g.indiceClienti(clienti);
  const l = g.mappaLavoro([new Date(2025, 2, 28), 'mario  rossi', 'Cavo', 'Quanto richiesto', '-', 'tante', '€35', 'Concluso', ''], trova);
  assert.strictEqual(l.cliente_id, clienti[0].id);
  assert.strictEqual(l.ore, '');
  assert.strictEqual(l.totale, 35);
  assert.strictEqual(l.vendita, '');
  assert.match(l.note, /Ore indicate: tante/);
  assert.strictEqual(trova('Impianti Verdi'), clienti[1].id);
  assert.strictEqual(trova('Sconosciuto'), '');
  assert.strictEqual(g.mappaLavoro(['', '', '', '', '', '', '', '', ''], trova), null);
});

test('windows11: scheda tecnica e product key', () => {
  const r = [new Date(), 'Mario Rossi', 'Office', 'OK', 'Office 2021', '1,0h', '€60', '€0', 'Concluso', false,
    '-', '-', 'i5', '4', '-', '-', '-', 'HP', '8GB', '', 'AAAAA-BBBBB', '€60', '€60', 'nota'];
  const w = g.mappaWindows(r, () => '');
  assert.strictEqual(w.ore, 1);
  assert.strictEqual(w.costo, 0);
  assert.strictEqual(w.pc_tpm, '');
  assert.strictEqual(w.pc_cpu, 'i5');
  assert.strictEqual(w.office_product_key, 'AAAAA-BBBBB');
  assert.strictEqual(w.pc_belarc, false);
});

test('categorie e fornitori senza doppioni', () => {
  const righe = [['Audio', 'Cavi', 'Cavo', '', 'Amazon'], ['Audio', 'Cavi', 'Cavo', '', 'amazon'], ['', '', '', '', 'Ferramenta Uno']];
  assert.strictEqual(g.mappaCategorie(righe).length, 1);
  const f = g.mappaFornitori(righe, [{ fornitore: 'Negozio Due' }, { fornitore: 'Amazon' }]);
  assert.deepStrictEqual(f.map(x => x.nome), ['Amazon', 'Ferramenta Uno', 'Negozio Due']);
});

test('ogni tabella ha la colonna id per prima', () => {
  for (const [nome, campi] of Object.entries(g.SCHEMA)) assert.strictEqual(campi[0], 'id:t', nome);
});
