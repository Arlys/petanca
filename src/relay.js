// Camino alternativo cuando la conexión directa no es posible: servidores
// públicos de mensajería MQTT sobre WebSocket seguro. Se usan varios a la vez
// para que la partida siga aunque uno se caiga.
import mqtt from 'mqtt';
export const SERVERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

export class Relay {
  constructor(inbox, onMessage, onUp) {
    this.clients = (window.RELAY_SERVERS ?? SERVERS).map(url => {
      const c = mqtt.connect(url, { clientId: 'petanca_' + crypto.randomUUID().slice(0, 13), keepalive: 30, reconnectPeriod: 3000, connectTimeout: 8000 });
      c.on('connect', () => c.subscribe(inbox, { qos: 1 }, err => { if (!err) onUp(); }));
      c.on('message', (_, body) => { let m; try { m = JSON.parse(body.toString()); } catch { return; } onMessage(m); });
      c.on('error', () => {}); // reintenta solo
      return c;
    });
  }
  get up() { return this.clients.some(c => c.connected); }
  send(topic, msg, qos) { const s = JSON.stringify(msg); for (const c of this.clients) if (c.connected) c.publish(topic, s, { qos }); }
  close() { for (const c of this.clients) c.end(!c.connected); }
}
