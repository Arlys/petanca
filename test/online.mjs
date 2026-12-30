// Dos navegadores jugando entre sí con servidores locales. Uso:
//   node test/online.mjs directa    WebRTC permitido, sin servidor de mensajería
//   node test/online.mjs servidor   WebRTC bloqueado: se encuentran pero no conectan
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
import { createServer } from 'http'; import { PeerServer } from 'peer'; import { Aedes } from 'aedes'; import { WebSocketServer, createWebSocketStream } from 'ws';
const mode = process.argv[2] ?? 'servidor', relay = mode === 'servidor', PP = relay ? 9123 : 9124, RP = relay ? 9125 : 9126;
const T0 = Date.now(), log = (...a) => console.log(mode, ((Date.now() - T0) / 1000).toFixed(0) + 's', ...a);
PeerServer({ port: PP, host: '127.0.0.1', path: '/' });
let wss; if (relay) { const broker = await Aedes.createBroker(), http = createServer(); wss = new WebSocketServer({ server: http });
  wss.on('connection', (ws, req) => { const s = createWebSocketStream(ws); s.on('error', () => {}); broker.handle(s, req); }); http.listen(RP, '127.0.0.1'); }
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const enter = async (p, n) => { await p.goto(new URL('../dist/index.html', import.meta.url).href); await p.waitForFunction('window.__petanca'); await p.fill('#name', n); };
const mk = async n => { const c = await b.newContext({ viewport: { width: 320, height: 180 } }), p = await c.newPage(); p.setDefaultTimeout(30000);
  p.on('pageerror', e => /__petanca/.test(e.message) || log(n, 'ERR', e.message));
  await p.addInitScript(([PP, RP, relay]) => { window.PEER_OPTIONS = { host: '127.0.0.1', port: PP, path: '/', secure: false, config: { iceServers: [], iceTransportPolicy: relay ? 'relay' : 'all' } }; window.RELAY_SERVERS = [`ws://127.0.0.1:${RP}`]; }, [PP, RP, relay]);
  await enter(p, n); return p; };
const [A, B] = await Promise.all([mk('Ana'), mk('Leo')]); log('cargados');
const G = p => p.evaluate(() => JSON.stringify(__petanca.G));
const same = async () => { const end = Date.now() + 25000; let x, y; do { [x, y] = await Promise.all([G(A), G(B)]); if (x === y && x !== 'null') return JSON.parse(x); await new Promise(r => setTimeout(r, 200)); } while (Date.now() < end); throw Error('DESINCRONIZADO\n' + x + '\n' + y); };
const turn = async cut => { const g0 = await same(), p = g0.turn ? B : A; await p.waitForFunction('__petanca.myTurn()');
  if (await (p === A ? B : A).evaluate('__petanca.myTurn()')) throw Error('los dos tienen turno');
  await p.mouse.move(160, 80); await p.mouse.down(); await p.waitForFunction('__petanca.aim.power >= .38', null, { polling: 'raf' });
  if (cut) for (const c of wss.clients) c.terminate();
  await p.mouse.up(); await p.waitForFunction(n => __petanca.G.seq > n, g0.seq); const g = await same(); log(g0.names[g0.turn], cut ? 'lanza durante un corte ->' : 'lanza ->', g.phase, g.left.join('/')); };
const joinB = async code => { await B.fill('#code', code.toLowerCase()); await B.click('#joinForm button'); await B.waitForFunction('__petanca.G'); };
await A.click('#create'); await A.waitForFunction(() => document.querySelector('#codeOut').textContent.length === 5); const code = await A.textContent('#codeOut');
const t = Date.now(); await joinB(code); await same(); log(`unidos en ${Date.now() - t} ms`);
await turn(); await turn(relay);
const path = await Promise.all([A, B].map(p => p.textContent('#path'))); log('camino:', path.join(' | '));
if (path.some(x => !x.includes(mode))) throw Error('camino inesperado');
const before = await same(); await B.reload(); await B.waitForFunction('window.__petanca'); await A.waitForFunction(() => /desconectado/.test(document.querySelector('#toast').textContent)); await joinB(code);
if (JSON.stringify((await same()).balls) !== JSON.stringify(before.balls)) throw Error('se perdió la partida'); log('Leo recarga y la partida sigue'); await turn();
await A.click('#quit'); await B.waitForFunction(() => document.querySelector('#err').textContent); log('Leo ve:', await B.textContent('#err'));
if (relay) { await B.fill('#code', 'ZZZZZ'); await B.click('#joinForm button'); await B.waitForFunction(() => /ninguna/.test(document.querySelector('#err').textContent)); log('código malo:', await B.textContent('#err')); }
log('OK'); await b.close(); process.exit(0);
