// Server di prova: serve l'app (docs/) e un finto foglio Google su /exec.
// Avvio: node test/server-prova.js  → http://localhost:8765  (chiave stampata a terminale)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { creaAmbiente, SCHEDE_ESEMPIO } = require('./finto-google');

const amb = creaAmbiente(SCHEDE_ESEMPIO());
amb.sandbox.installa();
const TIPI = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const radice = path.join(__dirname, '../docs');

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/exec')) {
    let corpo = '';
    req.on('data', c => { corpo += c; });
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify(amb.post(JSON.parse(corpo || '{}'))));
    });
    return;
  }
  const file = path.join(radice, path.normalize(req.url.split('?')[0] === '/' ? '/index.html' : req.url.split('?')[0]));
  if (!file.startsWith(radice) || !fs.existsSync(file)) { res.writeHead(404); res.end('Non trovato'); return; }
  res.writeHead(200, { 'Content-Type': TIPI[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const porta = process.env.PORT || 8765;
server.listen(porta, () => {
  console.log('App: http://localhost:' + porta);
  console.log('Indirizzo da inserire: http://localhost:' + porta + '/exec');
  console.log('Chiave: ' + amb.props.API_TOKEN);
});
module.exports = { server, amb };
