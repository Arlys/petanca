// Comprueba los servidores reales: un mensaje del tamaño de una tirada debe llegar entre dos clientes.
import mqtt from 'mqtt'; import { SERVERS } from '../src/relay.js';
const body = 'x'.repeat(40000);
const check = url => new Promise(done => {
  const topic = 'petanca-test/' + crypto.randomUUID(), opts = { connectTimeout: 10000, reconnectPeriod: 0 }, a = mqtt.connect(url, opts), b = mqtt.connect(url, opts); let t;
  const end = r => { clearTimeout(limit); a.end(true); b.end(true); console.log(url, r); done(typeof r === 'number'); };
  const limit = setTimeout(() => end('sin respuesta'), 20000);
  for (const c of [a, b]) c.on('error', e => end('error: ' + e.message));
  b.on('connect', () => b.subscribe(topic, { qos: 1 }, e => { if (e) return end('error: ' + e.message); const go = () => { t = Date.now(); a.publish(topic, body, { qos: 1 }); }; a.connected ? go() : a.on('connect', go); }));
  b.on('message', (_, m) => end(m.length === body.length ? Date.now() - t : 'mensaje incompleto'));
});
const ok = await Promise.all(SERVERS.map(check));
const peer = await fetch('https://0.peerjs.com/peerjs/id').then(r => r.status, e => e.message); console.log('PeerJS', peer);
process.exit(ok.every(Boolean) ? 0 : 1);
