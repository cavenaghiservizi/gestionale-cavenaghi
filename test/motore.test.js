// Prova l'installazione e le chiamate dell'app su un finto foglio Google.
const test = require('node:test');
const assert = require('node:assert');
const { creaAmbiente, SCHEDE_ESEMPIO } = require('./finto-google');

function installato() {
  const a = creaAmbiente(SCHEDE_ESEMPIO());
  a.sandbox.installa();
  return a;
}

test('installa: crea le tabelle, importa i dati e lascia intatte le schede vecchie', () => {
  const vecchie = JSON.stringify(SCHEDE_ESEMPIO().Privati);
  const a = installato();
  for (const n of ['Clienti', 'Articoli', 'Rapporti', 'Fatture', 'PrimaNota', 'Impostazioni']) assert.ok(a.foglio(n), n);
  assert.strictEqual(JSON.stringify(a.foglio('Privati').celle), vecchie);
  assert.strictEqual(a.backup.length, 1);
  assert.deepStrictEqual(a.triggers, ['backupNotturno']);
  assert.match(a.props.API_TOKEN, /^[0-9a-f]{64}$/);

  const r = a.post({ token: a.props.API_TOKEN, azione: 'leggi' });
  assert.ok(r.ok);
  assert.strictEqual(r.tabelle.Clienti.length, 3);
  assert.strictEqual(r.tabelle.Articoli.length, 2);
  assert.strictEqual(r.tabelle.Rapporti.length, 2);
  assert.strictEqual(r.tabelle.Fornitori.length, 2);

  const studio = r.tabelle.Clienti.find(c => c.tipo === 'azienda');
  assert.strictEqual(studio.partita_iva, '01234567890');
  assert.strictEqual(studio.codice_sdi, 'ABC1234');
  assert.strictEqual(studio.cap, '33100');
  const lavoro = r.tabelle.Rapporti.find(x => x.lavoro_richiesto === 'Passaggio cavo');
  assert.strictEqual(lavoro.cliente_id, r.tabelle.Clienti.find(c => c.cognome === 'Rossi').id);
  assert.strictEqual(lavoro.ore, 1);
  assert.strictEqual(lavoro.data, '2025-03-28T12:13:00');
  const hdmi = r.tabelle.Articoli.find(x => x.descrizione === 'Cavo HDMI a DVI');
  assert.strictEqual(hdmi.prezzo_vendita, 15);
  assert.strictEqual(hdmi.giacenza, 3);
  assert.strictEqual(r.tabelle.Articoli.find(x => x.descrizione === 'Soundbar').prezzo_vendita, null);
});

test('installa due volte: non duplica i dati né la chiave', () => {
  const a = installato();
  const chiave = a.props.API_TOKEN;
  a.sandbox.installa();
  assert.strictEqual(a.props.API_TOKEN, chiave);
  assert.strictEqual(a.post({ token: chiave, azione: 'leggi', tabelle: ['Clienti'] }).tabelle.Clienti.length, 3);
  assert.deepStrictEqual(a.triggers, ['backupNotturno']);
});

test('chiave sbagliata o mancante: rifiutata', () => {
  const a = installato();
  assert.strictEqual(a.post({ token: 'sbagliata', azione: 'leggi' }).ok, false);
  assert.strictEqual(a.post({ azione: 'ping' }).ok, false);
  const vuoto = creaAmbiente({});
  assert.strictEqual(vuoto.post({ token: null, azione: 'ping' }).ok, false);
});

test('scrivi: crea, modifica, elimina', () => {
  const a = installato();
  const token = a.props.API_TOKEN;
  const leggi = () => a.post({ token, azione: 'leggi', tabelle: ['Clienti'] }).tabelle.Clienti;

  let r = a.post({ token, azione: 'scrivi', operazioni: [
    { op: 'salva', tabella: 'Clienti', record: { id: 'nuovo-1', tipo: 'privato', nome: 'Gino', cognome: 'Neri', cap: '00123', telefono: '+39333' } }
  ] });
  assert.deepStrictEqual(r.esiti, [{ id: 'nuovo-1', ok: true }]);
  let gino = leggi().find(c => c.id === 'nuovo-1');
  assert.strictEqual(gino.cap, '00123');
  assert.strictEqual(gino.telefono, '+39333');
  assert.ok(gino.creato_il);

  // Modifica parziale: gli altri campi restano.
  a.post({ token, azione: 'scrivi', operazioni: [{ op: 'salva', tabella: 'Clienti', record: { id: 'nuovo-1', citta: 'Udine' } }] });
  gino = leggi().find(c => c.id === 'nuovo-1');
  assert.strictEqual(gino.citta, 'Udine');
  assert.strictEqual(gino.nome, 'Gino');

  // Stessa operazione inviata due volte (rete instabile): nessun doppione.
  a.post({ token, azione: 'scrivi', operazioni: [{ op: 'salva', tabella: 'Clienti', record: { id: 'nuovo-1', citta: 'Udine' } }] });
  assert.strictEqual(leggi().filter(c => c.id === 'nuovo-1').length, 1);

  a.post({ token, azione: 'scrivi', operazioni: [{ op: 'elimina', tabella: 'Clienti', id: 'nuovo-1' }] });
  assert.strictEqual(leggi().find(c => c.id === 'nuovo-1'), undefined);
  // La riga resta nel foglio, segnata come eliminata.
  assert.ok(a.foglio('Clienti').celle.some(riga => riga[0] === 'nuovo-1'));
});

test('scrivi: un errore non blocca le altre operazioni', () => {
  const a = installato();
  const r = a.post({ token: a.props.API_TOKEN, azione: 'scrivi', operazioni: [
    { op: 'salva', tabella: 'Inesistente', record: { id: 'x' } },
    { op: 'salva', tabella: 'Articoli', record: { id: 'art-1', descrizione: 'Cavo', prezzo_vendita: 9.5, giacenza: null } }
  ] });
  assert.strictEqual(r.esiti[0].ok, false);
  assert.strictEqual(r.esiti[1].ok, true);
  const art = a.post({ token: a.props.API_TOKEN, azione: 'leggi', tabelle: ['Articoli'] }).tabelle.Articoli.find(x => x.id === 'art-1');
  assert.strictEqual(art.prezzo_vendita, 9.5);
  assert.strictEqual(art.giacenza, null);
});

test('backup: tiene solo i più recenti', () => {
  const a = installato();
  for (let i = 0; i < 35; i++) a.sandbox.backupNotturno();
  assert.strictEqual(a.backup.filter(b => !b.cestinato).length, 30);
});
