// Finto ambiente Google (foglio, Drive, proprietà) per provare Codice.gs con Node.
process.env.TZ = 'Europe/Rome'; // come il foglio vero
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

function creaAmbiente(schedeIniziali) {
  const fogli = [];
  const backup = [];
  const props = {};
  const triggers = [];

  function Foglio(nome, righe) {
    this.nome = nome;
    this.celle = (righe || []).map(r => r.slice());
    this.maxRighe = 1000;
  }
  Foglio.prototype = {
    getLastRow() {
      for (let i = this.celle.length - 1; i >= 0; i--) if (this.celle[i].some(c => c !== '' && c !== undefined)) return i + 1;
      return 0;
    },
    getLastColumn() {
      let m = 0;
      this.celle.forEach(r => r.forEach((c, i) => { if (c !== '' && c !== undefined) m = Math.max(m, i + 1); }));
      return m;
    },
    getMaxRows() { return this.maxRighe; },
    setFrozenRows() {}, setTabColor() {},
    getRange(riga, col, nRighe = 1, nCol = 1) {
      const f = this;
      const range = {
        getValues() {
          const out = [];
          for (let r = 0; r < nRighe; r++) {
            const rr = [];
            for (let c = 0; c < nCol; c++) {
              const v = (f.celle[riga - 1 + r] || [])[col - 1 + c];
              rr.push(v === undefined ? '' : v);
            }
            out.push(rr);
          }
          return out;
        },
        setValues(v) {
          if (v.length !== nRighe || v.some(r => r.length !== nCol)) throw new Error('Dimensioni non corrispondenti');
          v.forEach((r, i) => {
            while (f.celle.length < riga + i) f.celle.push([]);
            r.forEach((c, j) => { f.celle[riga - 1 + i][col - 1 + j] = c; });
          });
          return range;
        },
        setValue(v) { return range.setValues([[v]]); },
        setNumberFormat() { return range; }, setFontWeight() { return range; }, setBackground() { return range; },
        protect() { return { setDescription() {}, setWarningOnly() {} }; }
      };
      return range;
    }
  };

  Object.entries(schedeIniziali || {}).forEach(([n, r]) => fogli.push(new Foglio(n, r)));

  const ss = {
    getId: () => 'ID_FOGLIO',
    getSheetByName: n => fogli.find(f => f.nome === n) || null,
    getSheets: () => fogli,
    insertSheet(n) { const f = new Foglio(n, []); fogli.push(f); return f; }
  };

  const cartella = {
    getFiles() { let i = 0; const vivi = backup.filter(b => !b.cestinato); return { hasNext: () => i < vivi.length, next: () => vivi[i++] }; }
  };

  const sandbox = {
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, getUi() { throw new Error('nessuna interfaccia'); } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty(k, v) { props[k] = v; } }) },
    DriveApp: {
      getFoldersByName: () => ({ hasNext: () => true, next: () => cartella }),
      createFolder: () => cartella,
      getFileById: () => ({
        makeCopy(nome) {
          const f = { nome, creato: new Date(Date.now() + backup.length), cestinato: false, getDateCreated() { return this.creato; }, setTrashed(v) { this.cestinato = v; } };
          backup.push(f);
          return f;
        }
      })
    },
    ScriptApp: {
      getProjectTriggers: () => triggers.map(t => ({ getHandlerFunction: () => t })),
      newTrigger(nome) { const b = { timeBased: () => b, everyDays: () => b, atHour: () => b, create() { triggers.push(nome); } }; return b; }
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      formatDate(d, fuso, formato) {
        const p = n => String(n).padStart(2, '0');
        const pezzi = new Intl.DateTimeFormat('en-GB', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
          .formatToParts(d).reduce((o, x) => (o[x.type] = x.value, o), {});
        return formato.replace(/'T'/g, 'T').replace('yyyy', pezzi.year).replace('MM', pezzi.month).replace('dd', pezzi.day)
          .replace('HH', p(pezzi.hour % 24)).replace('mm', pezzi.minute).replace('ss', pezzi.second);
      }
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ testo: t, setMimeType() { return this; } }) },
    Logger: { log() {} }
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Codice.gs'), 'utf8'), sandbox);

  return {
    sandbox, fogli, backup, props, triggers,
    foglio: n => fogli.find(f => f.nome === n),
    /** Chiama doPost come farebbe l'app e ritorna la risposta già letta. */
    post(corpo) { return JSON.parse(sandbox.doPost({ postData: { contents: JSON.stringify(corpo) } }).testo); }
  };
}

const SCHEDE_ESEMPIO = () => ({
  Privati: [
    ['ID Privati', 'Nome', 'Cognome', 'Numero di Telefono', 'Indirizzo Completo', 'CAP', 'Città', 'Provincia', 'Nazione', 'Indirizzo Email', 'Codice Fiscale', 'Note'],
    [10001, 'Mario', 'Rossi', 3401112233, 'Via Garibaldi 5', 33100, 'Udine', 'UD', 'Italia', '', '', ''],
    [10002, 'Anna', 'Verdi', 3334445566, 'Via Mazzini 8', 34100, 'Trieste', 'TS', 'Italia', '', '', '']
  ],
  Aziendali: [
    ['ID Aziende', 'Ragione Sociale', 'Partita IVA', 'Codice Fiscale', 'Fatturazione', 'PEC', 'Email', 'Telefono', 'Via', 'Civico', 'Persona di Riferimento', 'Tel Rif', 'Email Rif', 'Note', 'Città', 'Provincia', 'CAP', 'Nazione', 'Banca', 'IBAN'],
    [20001, 'Studio Bianchi', 'IT01234567890', 'BNCLCU80A01L483X', 'ABC1234', '', '', '', 'Via Dante', 22, 'Luca', '+393331112222', '', '', 'Udine', 'UD', 33100, 'Italia', '', '']
  ],
  Magazzino: [
    ['Categoria', 'Sottocategoria', 'Tipologia Articolo', 'Descrizione Prodotto', 'Marca', 'Modello', 'Specifiche', 'Colore', 'Prezzo', 'Prezzo IVA', 'Costo', 'Costo IVA', 'Note sul Costo', 'Margine', 'Fornitore', 'Giacenza', 'Note', 'Avoid'],
    ['Audio e Hi-Fi', 'Speaker', 'Cassa Attiva', 'Soundbar', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['Computer', 'Cavi e Fili', 'Cavo Video', 'Cavo HDMI a DVI', 'AB', '', '', '', '', 15, 0, 0, '', 15, 'Amazon', 3, '', '']
  ],
  Lavori: [
    ['Data', 'Cliente', 'Lavoro richiesto', 'Lavoro svolto', 'Vendita effetuata', 'Ore lavorate', 'Costo prestazione', 'Stato', 'Nota'],
    ['', '', '', '', '', '', '', '', ''],
    [new Date(2025, 2, 28, 12, 13), 'Mario Rossi', 'Passaggio cavo', 'Quanto richiesto', '-', '1h', 35, 'Concluso', '']
  ],
  Windows11: [
    ['Data', 'Cliente', 'Lavoro richiesto', 'Lavoro svolto', 'Vendita effetuata', 'Ore lavorate', 'Valore', 'Costo', 'Stato', 'Belarc', 'TPM', 'SB', 'CPU', 'Core', 'POPCNT', 'SSE4.2', 'MHz', 'Model', 'RAM', 'Windows Product Key', 'Office Product Key', 'Margine', 'per ora', 'Note'],
    ['', '', '', '', '', '', '', '', '', false, '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    [new Date(2026, 1, 19), 'Studio Bianchi', 'Office', 'OK', 'Office 2021', '1,0h', 60, 0, 'Concluso', false, '-', '-', '-', '-', '-', '-', '-', '-', '-', '', 'AAAAA-BBBBB', 60, 60, '']
  ],
  data: [
    ['Categoria', 'Sottocategoria', 'Tipologia Articolo', '', 'Fornitori', '', 'Clienti', '', 'Privati'],
    ['Audio e Hi-Fi', 'Amplificatori', 'Amplificatore', '', 'Amazon', '', 'Mario Rossi', '', 'Mario Rossi'],
    ['Computer', 'Cavi e Fili', 'Cavo Video', '', 'Ferramenta Esempio', '', '', '', '']
  ]
});

module.exports = { creaAmbiente, SCHEDE_ESEMPIO };
