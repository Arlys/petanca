// Conexión entre los dos jugadores por dos caminos a la vez:
//  - directa (WebRTC), con el servidor público de PeerJS para encontrarse;
//  - a través de un servidor de mensajería (relay.js), que funciona en
//    cualquier red. Se envía por la directa si está abierta; si no, por esta.
import { Peer } from 'peerjs';
import { Relay } from './relay.js';
const PREFIX = 'petanca-v2-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const JOIN_LIMIT = 30000, SILENCE = 15000, SILENCE_HIDDEN = 90000; // una pestaña oculta late una vez por minuto

const pack = b => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const unpack = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;

export class Net {
  // on: { ready(code), data(msg), ping(seq), lost(), path(), fail(text) }; seq(): jugadas que llevo
  constructor(on, seq) {
    Object.assign(this, { on, seq, conn: null, other: null, linked: false, seen: 0, count: 0, got: new Set(), born: Date.now() });
    this.sid = crypto.randomUUID().slice(0, 12);
    this.bye = () => this.send({ k: 'bye' });
    this.vis = () => this.ping();
    addEventListener('pagehide', this.bye); document.addEventListener('visibilitychange', this.vis);
  }
  host() {
    this.isHost = true;
    this.start(Array.from(crypto.getRandomValues(new Uint8Array(5)), n => ABC[n % ABC.length]).join(''));
    this.peer.on('open', () => this.ready());
    this.peer.on('connection', c => this.wire(c));
  }
  join(code) {
    this.isHost = false; this.start(code);
    this.peer.on('open', () => this.dial());
    this.peer.on('error', e => { if (e.type === 'peer-unavailable') this.missing = true; });
    this.hello();
  }
  start(code) {
    this.code = code; this.topic = `${PREFIX}${code}`;
    this.peer = new Peer(...(this.isHost ? [this.topic] : []), window.PEER_OPTIONS ?? {});
    this.peer.on('disconnected', () => setTimeout(() => { if (!this.dead && !this.peer.destroyed) this.peer.reconnect(); }, 3000));
    this.peer.on('error', () => {}); // el otro camino sigue en marcha
    this.relay = new Relay(this.isHost ? `${this.topic}/host` : `${this.topic}/${this.sid}`, e => { if (typeof e?.m?.data === 'string') e.m.data = unpack(e.m.data); this.receive(e); },
      () => { this.relayAt ??= Date.now(); if (this.isHost) this.ready(); this.on.path(); });
    this.timer = setInterval(() => this.tick(), 1500);
  }
  ready() { if (!this.shown && !this.dead) { this.shown = true; this.on.ready(this.code); } }
  dial() { this.dials = (this.dials ?? 0) + 1; this.dialAt = Date.now(); const c = this.peer.connect(this.topic, { reliable: true }); if (c) this.wire(c); }
  wire(c) {
    const gone = () => { if (this.conn === c) { this.conn = null; this.on.path(); } };
    c.on('open', () => { if (!this.isHost) { this.conn = c; this.on.path(); if (this.linked) this.ping(); else this.hello(); } });
    c.on('data', e => { this.receive(e, c); });
    c.on('close', gone); c.on('error', gone);
  }
  receive(e, c) {
    if (this.dead || !e || typeof e.s !== 'string' || !e.m || typeof e.m !== 'object' || e.s === this.sid) return;
    const id = `${e.s}:${e.i}`; if (this.got.has(id)) return;
    this.got.add(id); if (this.got.size > 400) this.got.delete(this.got.values().next().value);
    const m = e.m;
    if (this.isHost) {
      if (m.k === 'hello' && e.s !== this.other) {
        if (this.linked) { const full = this.wrap({ k: 'full' }); if (c) c.send(full); else this.relay.send(`${this.topic}/${e.s}`, full, 1); return; }
        this.other = e.s; this.conn = null;
      }
      if (e.s !== this.other) return;
      if (c && this.conn !== c && c.open) { this.conn = c; this.on.path(); }
      if (m.k === 'hello') this.linked = true;
    } else {
      if (m.k === 'full') { this.full = true; return; }
      if (this.other && e.s !== this.other) return;
      this.other = e.s;
      if (m.k === 'state') this.linked = true;
    }
    this.seen = Date.now();
    if (m.k === 'bye') { if (this.isHost) this.drop(); else this.fail('Tu amigo ha cerrado la partida.'); return; }
    if (m.k === 'ping') { this.hidden = !!m.h; if (this.linked) this.on.ping(m.n | 0); return; }
    this.on.data(m);
  }
  tick() {
    const now = Date.now();
    if (this.linked) {
      if (now - (this.pinged ?? 0) > 2900) this.ping();
      if (now - this.seen > (this.hidden ? SILENCE_HIDDEN : SILENCE)) this.drop();
    } else if (this.isHost) {
      if (!this.shown && now - this.born > 20000) this.fail('No se puede conectar con los servidores de la partida. Revisa tu conexión a internet.');
    } else {
      this.hello();
      if (!this.joined) {
        if (this.missing && this.relayAt && now - this.relayAt > 7000 && !this.full) this.fail('No hay ninguna partida con ese código. Tu amigo tiene que dejar abierta la página donde sale el código.');
        else if (now - this.born > JOIN_LIMIT) this.fail(this.full ? 'Esa partida ya está completa.' : this.relayAt ? 'Tu amigo no responde. Pídele que recargue la página y cree otra partida.' : 'No se puede conectar con los servidores de la partida. Revisa tu conexión a internet.');
      }
    }
    if (!this.isHost && this.linked) this.joined = true;
    // reintenta la conexión directa unas pocas veces sin interrumpir la partida
    if (!this.isHost && !this.conn && this.peer.open && this.dials < 4 && now - this.dialAt > 25000) this.dial();
  }
  drop() { if (!this.linked) return; this.linked = false; this.hidden = false; if (this.isHost) { this.other = null; this.conn = null; } this.on.lost(); }
  hello() { this.send({ k: 'hello', name: this.name }); }
  ping() { if (!this.linked) return; this.pinged = Date.now(); this.send({ k: 'ping', n: this.seq(), h: document.hidden }); }
  get path() { return this.conn?.open ? 'directa' : this.relay?.up ? 'servidor' : null; }
  wrap(m) { return { s: this.sid, i: this.count++, m }; }
  send(m, light = false) {
    if (this.dead || (this.isHost && !this.other)) return;
    const e = this.wrap(m);
    if (this.conn?.open) this.conn.send(e);
    else if (this.relay?.up) this.relay.send(this.isHost ? `${this.topic}/${this.other}` : `${this.topic}/host`, m.data ? { ...e, m: { ...m, data: pack(m.data) } } : e, light ? 0 : 1);
  }
  fail(t) { if (this.dead) return; this.close(); this.on.fail(t); }
  close() {
    if (this.dead) return; this.bye(); this.dead = true; clearInterval(this.timer);
    removeEventListener('pagehide', this.bye); document.removeEventListener('visibilitychange', this.vis);
    this.relay?.close(); const p = this.peer; setTimeout(() => p?.destroy(), 300); // deja salir la despedida
  }
}
