// Conexión directa entre los dos jugadores (WebRTC). El servidor público de
// PeerJS solo se usa para que se encuentren con el código.
import { Peer } from 'peerjs';
const PREFIX = 'petanca-v1-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MSG = { 'peer-unavailable': 'No hay ninguna partida con ese código.', network: 'No se puede conectar con el servidor de emparejamiento.',
  'server-error': 'El servidor de emparejamiento no responde.', 'browser-incompatible': 'Este navegador no permite la conexión directa.' };
const opts = () => window.PEER_OPTIONS ?? {};

export class Net {
  constructor(on) { this.on = on; this.conn = null; }
  host() {
    this.isHost = true;
    this.code = Array.from(crypto.getRandomValues(new Uint8Array(5)), n => ABC[n % ABC.length]).join('');
    this.peer = new Peer(PREFIX + this.code, opts());
    this.peer.on('open', () => this.on.ready(this.code));
    this.peer.on('connection', c => { if (this.conn?.open) c.on('open', () => { c.send({ k: 'full' }); setTimeout(() => c.close(), 500); }); else this.use(c); });
    this.common();
  }
  join(code) {
    this.isHost = false; this.code = code;
    this.peer = new Peer(opts());
    this.peer.on('open', () => this.use(this.peer.connect(PREFIX + code, { reliable: true })));
    this.common();
    this.timer = setTimeout(() => { if (!this.conn?.open) this.fail('No se ha podido conectar. Puede que una de las dos redes bloquee la conexión directa.'); }, 20000);
  }
  common() {
    this.peer.on('disconnected', () => { if (!this.dead) setTimeout(() => { if (!this.dead && !this.peer.destroyed) this.peer.reconnect(); }, 2000); });
    this.peer.on('error', e => { if (!this.conn?.open && MSG[e.type]) this.fail(MSG[e.type]); });
  }
  use(c) {
    this.conn = c;
    c.on('open', () => { clearTimeout(this.timer); this.seen = Date.now(); this.on.open(); });
    c.on('data', m => { if (this.conn !== c) return; this.seen = Date.now(); if (m && typeof m === 'object' && m.k !== 'ping') this.on.data(m); });
    const lost = () => { if (this.conn === c && !this.dead) { this.conn = null; this.on.lost(); } };
    c.on('close', lost);
    clearInterval(this.beat);
    this.beat = setInterval(() => { this.send({ k: 'ping' }); if (this.conn === c && c.open && Date.now() - this.seen > 90000) { c.close(); lost(); } }, 3000);
  }
  get up() { return !!this.conn?.open; }
  send(m) { if (this.up) this.conn.send(m); }
  fail(t) { if (this.dead) return; this.close(); this.on.fail(t); }
  close() { this.dead = true; clearTimeout(this.timer); clearInterval(this.beat); this.peer?.destroy(); }
}
