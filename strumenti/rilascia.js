// Carica il motore nel foglio Google e aggiorna l'app web (l'indirizzo /exec resta lo stesso).
// Uso: npm run gas:rilascia
// Serve il file .deployment-id (una riga con l'ID del deployment), vedi guida/SVILUPPO.md.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const radice = path.join(__dirname, '..');

function esegui(comando) {
  console.log('\n> ' + comando);
  const r = spawnSync(comando, { cwd: radice, stdio: 'inherit', shell: true });
  if (r.status !== 0) {
    console.error('\nComando non riuscito. Mi fermo qui: nulla è stato pubblicato dopo questo punto.');
    process.exit(r.status || 1);
  }
}

if (!fs.existsSync(path.join(radice, '.clasp.json'))) {
  console.error('Manca .clasp.json: copia .clasp.json.example e inserisci l\'ID dello script (guida/SVILUPPO.md).');
  process.exit(1);
}

const fileId = path.join(radice, '.deployment-id');
const id = fs.existsSync(fileId) ? fs.readFileSync(fileId, 'utf8').trim() : '';
if (!/^[A-Za-z0-9_-]{20,}$/.test(id)) {
  console.error('Manca .deployment-id (o non è valido). Crealo con l\'ID mostrato da "npx clasp list-deployments".');
  process.exit(1);
}

const codice = fs.readFileSync(path.join(radice, 'apps-script/Codice.gs'), 'utf8');
const versione = (codice.match(/var VERSIONE = '([^']+)'/) || [])[1] || 'senza versione';

esegui('npm test');
esegui('npx clasp push -f');
esegui('npx clasp update-deployment ' + id + ' -d "Gestionale ' + versione + '"');
console.log('\nFatto: motore ' + versione + ' pubblicato.');
console.log('Se sono cambiate le schede del foglio, lancia dal foglio: Gestionale → Installa o aggiorna.');
