/* Gestionale Cavenaghi Servizi – dati della sezione "Utili".
 * Promemoria per il puntamento: transponder dei satelliti e MUX del digitale terrestre.
 * Sono dati che cambiano nel tempo: quando li aggiorni cambia anche "controllati".
 * (Ricordati poi di cambiare VERSIONE in sw.js.)
 */
var DATI_UTILI = {
  controllati: '12/2026',
  fonti: 'LyngSat, KingOfSat, RTV SLO, liste MUX nazionali',

  /* Tabelle dei satelliti. Colonne: nome, frequenza MHz, polarità, symbol rate, FEC, standard DVB. */
  satelliti: [
    {
      titolo: 'Hotbird 13°E', sotto: 'LNB quattro: un\'uscita alla volta', prima: 'Uscita LNB',
      righe: [
        { nome: 'VL · verticale bassa', uscita: 'VL', freq: 10992, pol: 'V', sr: 27500, fec: '2/3', dvb: 'S', nota: 'Rai' },
        { nome: 'HL · orizzontale bassa', uscita: 'HL', freq: 11137, pol: 'H', sr: 27500, fec: '3/4', dvb: 'S', nota: 'Al Jazeera' },
        { nome: 'VH · verticale alta', uscita: 'VH', freq: 11766, pol: 'V', sr: 29900, fec: '3/4', dvb: 'S2', nota: 'Rai 1 HD' },
        { nome: 'HH · orizzontale alta', uscita: 'HH', freq: 11977, pol: 'H', sr: 29900, fec: '3/4', dvb: 'S2', nota: 'Sky Italia' }
      ]
    },
    {
      titolo: 'Hotbird 13°E · Tivùsat', sotto: 'Cavo singolo', prima: 'Canali',
      righe: [
        { nome: 'Rai 1 · Rai 2 · Rai 3 HD', freq: 11766, pol: 'V', sr: 29900, fec: '3/4', dvb: 'S2' }
      ]
    },
    {
      titolo: 'Astra 19,2°E · Austria e Germania', sotto: 'Cavo singolo', prima: 'Canali',
      righe: [
        { nome: 'ORF 1 HD · ORF 2 HD · ServusTV', freq: 11303, pol: 'H', sr: 22000, fec: '2/3', dvb: 'S2' },
        { nome: 'ATV · ATV 2', freq: 11244, pol: 'H', sr: 22000, fec: '5/6', dvb: 'S' },
        { nome: 'Puls 4 · Pro7 / Sat.1 Austria', freq: 12051, pol: 'V', sr: 27500, fec: '3/4', dvb: 'S' },
        { nome: 'Das Erste HD', freq: 11494, pol: 'H', sr: 22000, fec: '2/3', dvb: 'S2' },
        { nome: 'ZDF HD', freq: 11362, pol: 'H', sr: 22000, fec: '2/3', dvb: 'S2' },
        { nome: 'RTL HD · VOX HD', freq: 10832, pol: 'H', sr: 22000, fec: '2/3', dvb: 'S2' },
        { nome: 'ProSieben HD · Sat.1 HD', freq: 11464, pol: 'H', sr: 22000, fec: '2/3', dvb: 'S2' },
        { nome: 'RTL · VOX (SD)', freq: 12188, pol: 'H', sr: 27500, fec: '3/4', dvb: 'S' }
      ]
    }
  ],

  /* Digitale terrestre: un gruppo per ogni ripetitore. */
  terrestre: [
    {
      titolo: 'Piancavallo', sotto: 'Polarità orizzontale · Col Gajardin / Castaldia',
      mux: [
        { nome: 'Rai MUX R (FVG)', canale: 30, dvb: 'T', canali: 'Rai 1 · Rai 2 · Rai 3 TGR FVG · Rai News 24' },
        { nome: 'Rai MUX A', canale: 26, dvb: 'T', canali: 'Rai 4 · Rai Movie · Rai Storia · Rai 5 · Rai Premium' },
        { nome: 'Rai MUX B', canale: 40, dvb: 'T2', canali: 'Rai Storia · Rai 4 · Rai Movie · Rai 4K' },
        { nome: 'Mediaset 3', canale: 38, dvb: 'T', canali: 'Rete 4 · Canale 5 · Italia 1 · 20 · Mediaset Extra' },
        { nome: 'Mediaset 1', canale: 46, dvb: 'T', canali: 'Iris · La5 · Italia 2 · 27 · TGCOM24' },
        { nome: 'Mediaset 2', canale: 36, dvb: 'T', canali: 'Cine34 · Focus · TOPcrime · Boing · Cartoonito' },
        { nome: 'Locale FVG 1', canale: 32, dvb: 'T', canali: 'Telefriuli (LCN 11) · Telequattro' },
        { nome: 'Slovenia MUX A', canale: 27, dvb: 'T', canali: 'TV SLO 1 · SLO 2 · SLO 3 · Koper (da Nanos, pol. H)' }
      ]
    }
  ],

  promemoria: [
    ['Prima (SAT)', 'Alimentazione LNB accesa · Universal 9750/10600 · 22k automatico'],
    ['Cavo singolo', 'Verticale = 13 V · Orizzontale = 18 V · sopra 11700 MHz tono 22k acceso'],
    ['Obiettivo SAT', 'MER sopra 12 dB (meglio 14 o più)'],
    ['Satelliti vicini', '9° · 13° · 16° · 19,2° · 23,5° est: controlla i canali per non sbagliare satellite'],
    ['Obiettivo DTT', 'Alla presa 45–74 dBµV · MER sopra 26 dB'],
    ['Standard DTT', 'Solo Rai MUX B è DVB-T2, gli altri sono DVB-T']
  ],

  /* Satelliti per il calcolo del puntamento: nome e posizione in gradi est (ovest negativo). */
  orbite: [
    ['Hotbird', 13], ['Astra 19,2°E', 19.2], ['Eutelsat 9°E', 9], ['Eutelsat 16°E', 16],
    ['Astra 23,5°E', 23.5], ['Astra 28,2°E', 28.2], ['Eutelsat 7°E', 7], ['Astra 4,8°E', 4.8],
    ['Eutelsat 5°W', -5], ['Hispasat 30°W', -30], ['Türksat 42°E', 42]
  ]
};
