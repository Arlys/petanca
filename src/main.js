import './style.css';
import * as THREE from 'three';
import { buildScene } from './scene.js';
import { initPhysics, simulate, RELEASE, FPS } from './physics.js';
import { newGame, nextEnd, applyThrow, standing, ballId, BOULES, JACK_MIN, JACK_MAX, R } from './rules.js';
import { Net } from './net.js';
import { play, unlock, sound } from './audio.js';

const $ = s => document.querySelector(s), RAD = Math.PI / 180;
const stage = $('#stage'), canvas = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85; renderer.autoClear = false;
await Promise.all([initPhysics(), document.fonts.load('20px Bowlby').catch(() => {})]);
const { scene, makeBall } = buildScene(renderer);
const cam = new THREE.PerspectiveCamera(34, 16 / 9, .05, 300), top = new THREE.OrthographicCamera(-1, 1, 1, -1, .05, 3);
top.up.set(0, 0, -1);
// Calidad automática: baja la resolución si el PC no llega a unos 35 fps.
const QUALITY = [2, 1, .7, .5]; let quality = 0, slow = 0, frames = 0;
const resize = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, QUALITY[quality])); renderer.setSize(stage.clientWidth, stage.clientHeight, false); };
new ResizeObserver(resize).observe(stage);
function watchFps(real) {
  if (real > .5) return; // pestaña en segundo plano
  slow += real; if (++frames < 45) return;
  if (slow / frames > .029 && quality < QUALITY.length - 1) { quality++; resize(); }
  slow = frames = 0;
}
renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; let wasMoving = false;

// ---- ayudas dibujadas en el suelo ----
const flat = (geo, color, opacity) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m; };
const arrowShape = new THREE.Shape([[-.018, .45], [-.03, 3.4], [-.11, 3.4], [0, 3.75], [.11, 3.4], [.03, 3.4], [.018, .45]].map(p => new THREE.Vector2(...p)));
const arrow = flat(new THREE.ShapeGeometry(arrowShape), '#fff', .85); arrow.position.y = .012;
const limits = [JACK_MIN, JACK_MAX].map(r => { const m = flat(new THREE.RingGeometry(r - .02, r + .02, 48, 1, Math.PI / 2 - .16 * 9 / r, .32 * 9 / r), '#fff', .7); m.position.y = .01; return m; });
const ring = flat(new THREE.RingGeometry(.985, 1, 96), '#fff', .9); ring.position.y = .008;
const COLORS = ['#d1432f', '#1d4e89'];

// ---- estado ----
// G: estado lógico (siempre al día). V: lo que se ve; se pone al día al acabar cada animación.
let G = null, V = null, mode = null, net = null, me = 0, paused = false;
let queue = [], anim = null, hold = 0, clock = 0;
const aim = { yaw: 0, loft: 45, t: 0, charging: false, power: 0 }, remote = { yaw: 0, loft: 45, power: 0 };
let peek = false, lastSent = 0;
const meshes = new Map();
const myTurn = () => V && !anim && !queue.length && hold <= 0 && !paused && (V.phase === 'jack' || V.phase === 'boule') && (mode === 'local' || V.turn === me);
const currentId = g => (g.phase === 'jack' ? 'jack' : ballId(g));

function syncMeshes() {
  const want = new Map();
  if (V?.jack) want.set('jack', V.jack);
  for (const b of V?.balls ?? []) want.set(b.id, b);
  if (V && (V.phase === 'jack' || V.phase === 'boule')) want.set(currentId(V), RELEASE);
  for (const [id, m] of meshes) if (!want.has(id)) { scene.remove(m); meshes.delete(id); }
  for (const [id, p] of want) { if (!meshes.has(id)) meshes.set(id, makeBall(id)); meshes.get(id).position.set(p.x, p.y, p.z); }
  renderer.shadowMap.needsUpdate = true;
}

// ---- marcador ----
const cm = d => (d < 1 ? `${Math.max(1, Math.round(d * 100))} cm` : `${d.toFixed(2).replace('.', ',')} m`);
function hud() {
  if (!V) return;
  const active = V.phase === 'jack' || V.phase === 'boule';
  [0, 1].forEach(t => {
    const el = $('#p' + t); el.classList.toggle('on', active && V.turn === t);
    el.querySelector('.name').textContent = V.names[t]; el.querySelector('strong').textContent = V.score[t];
    el.querySelector('.left').replaceChildren(...Array.from({ length: BOULES }, (_, i) => { const u = document.createElement('u'); if (i >= V.left[t]) u.className = 'used'; return u; }));
  });
  const s = standing(V);
  $('#point').textContent = V.phase === 'jack' ? `Mano ${V.end}: ${V.names[V.turn]} lanza el boliche` :
    s.team === null ? (V.balls.length ? 'Empate a distancia' : `Mano ${V.end}: aún no hay bolas`) :
    `Punto de ${V.names[s.team]}, a ${cm(s.best)}${s.points > 1 ? ` (${s.points} puntos)` : ''}`;
  $('#throw').classList.toggle('off', !myTurn());
  $('#pip').hidden = !V.jack;
  ring.visible = !!V.jack && s.team !== null && s.best > .01;
  if (ring.visible) { ring.position.x = V.jack.x; ring.position.z = V.jack.z; ring.scale.setScalar(s.best + R.boule + R.jack); ring.material.color.set(COLORS[s.team]); }
  limits.forEach(l => (l.visible = V.phase === 'jack'));
}
let toastT;
function toast(text, secs = 2.6) { const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastT); if (secs) toastT = setTimeout(() => t.classList.remove('on'), secs * 1000); }
const hideToast = () => { clearTimeout(toastT); $('#toast').classList.remove('on'); };
function announce() {
  if (V.phase === 'jack') toast(mode !== 'local' && V.turn === me ? 'Te toca lanzar el boliche' : `${V.names[V.turn]} lanza el boliche`);
  else if (V.note) toast(V.note);
  else if (mode !== 'local' && V.turn === me) toast('Te toca', 1.4);
  else if (mode === 'local') toast(`Turno de ${V.names[V.turn]}`, 1.4);
}
function loftUI() {
  const a = aim.loft * RAD; $('#arc').setAttribute('d', `M10 90L${10 + 74 * Math.cos(a)} ${90 - 74 * Math.sin(a)}`); $('#deg').textContent = Math.round(aim.loft) + '°';
  document.querySelectorAll('#lofts button').forEach(b => b.classList.toggle('on', +b.dataset.l === Math.round(aim.loft)));
}

// ---- tiradas ----
let lastThrow = null, behind = 0;
function shoot() {
  const id = currentId(G), shot = { yaw: aim.yaw, loft: aim.loft * RAD, power: aim.power };
  $('#mark').style.bottom = `${aim.power * 100}%`;
  const s = simulate(G, id, shot);
  lastThrow = { k: 'throw', seq: G.seq, ...s, data: s.data.buffer };
  net?.send(lastThrow);
  commit(s);
}
function commit(s) {
  G = applyThrow(G, s.final);
  queue.push({ s, after: G });
  if (G.phase === 'end') G = nextEnd(G), queue.push({ after: G });
  hud();
}
const toI16 = d => { const u = d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength); return new Int16Array(u.slice().buffer); };
function receiveThrow(m) {
  if (!G || G.turn === me || m.seq !== G.seq || m.id !== currentId(G)) return;
  const known = new Set([m.id, 'jack', ...G.balls.map(b => b.id)]);
  const data = toI16(m.data);
  if (!Array.isArray(m.final) || !m.final.every(f => known.has(f.id) && [f.x, f.y, f.z].every(Number.isFinite)) || !m.final.some(f => f.id === m.id)) return;
  if (!m.ids.every(i => known.has(i)) || data.length !== m.n * m.ids.length * 3) return;
  commit({ id: m.id, ids: m.ids, n: m.n, data, events: m.events, final: m.final });
}

const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), axis = new THREE.Vector3();
function stepAnim(dt) {
  if (anim) {
    const { s } = anim; anim.t += dt;
    const f = Math.min(anim.t * FPS, s.n - 1), i = Math.min(Math.floor(f), s.n - 2), u = f - i, W = s.ids.length * 3;
    s.ids.forEach((id, k) => {
      const m = meshes.get(id); if (!m) return;
      p0.fromArray(s.data, i * W + k * 3); p1.fromArray(s.data, (i + 1) * W + k * 3); p0.lerp(p1, u).multiplyScalar(.001);
      const dx = p0.x - m.position.x, dz = p0.z - m.position.z, d = Math.hypot(dx, dz), r = id === 'jack' ? R.jack : R.boule;
      if (d > 1e-5) { axis.set(dz / d, 0, -dx / d); m.rotateOnWorldAxis(axis, p0.y < r + .02 ? d / r : -dt * 9); }
      m.position.copy(p0);
    });
    while (anim.e < s.events.length && s.events[anim.e].t <= anim.t) { const e = s.events[anim.e++]; play(e.k, e.s); }
    if (anim.t * FPS >= s.n - 1) { V = anim.after; hold = 1.5; anim = null; syncMeshes(); hud();
      if (V.phase === 'end' || V.phase === 'over') { const { winner, points } = V.result; hold = V.phase === 'over' ? 2 : 4.5; if (winner !== null) play('win', 1);
        toast((V.note ? V.note + '. ' : '') + (winner === null ? 'Nadie puntúa' : `${V.names[winner]} suma ${points}`), hold); }
      else if (V.note) toast(V.note); }
  } else if (hold > 0) {
    hold -= dt;
    if (hold <= 0) { if (V.phase === 'over') over(); else if (!queue.length) { hud(); announce(); } }
  } else if (queue.length) {
    const q = queue.shift();
    if (q.s) { anim = { ...q, t: 0, e: 0 }; hideToast(); hud(); }
    else { V = q.after; syncMeshes(); hud(); if (!queue.length) announce(); }
  }
}
function over() { const w = V.result.winner; $('#over h2').textContent = `Gana ${V.names[w]}`; $('#over p').textContent = `${V.score[0]} a ${V.score[1]} en ${V.end} manos`; $('#over').hidden = false; }

// ---- cámara ----
const cp = new THREE.Vector3(0, 2, 5), ct = new THREE.Vector3(0, .5, -6), wp = new THREE.Vector3(), wt = new THREE.Vector3();
function camera(dt) {
  let k = 3.5; const j = V?.jack;
  if (!V) { const a = Math.sin(clock * .07) * .5; wp.set(-1.2 + Math.sin(a) * 2.6, 1.25, -1.5 + Math.cos(a) * 1.5); wt.set(-2.3, 1.35, -14); }
  else if (anim) {
    const b = meshes.get(anim.s.id).position, near = j && Math.hypot(b.x - j.x, b.z - j.z) < 3.5;
    wp.set(b.x * .5, 1.35, Math.min(1.9, Math.max(b.z + 2.7, j ? j.z + 1.9 : -9))); wt.copy(b); if (near) wt.lerp(j, .5); wt.y = Math.min(wt.y, 1.2); k = 4;
  } else if (j && (hold > 0 || peek)) { wp.set(j.x + .25, 1.35, j.z + 1.7); wt.set(j.x, 0, j.z); }
  else { wp.set(0, 1.75, 1.95); wt.set(0, .1, -7); }
  const f = 1 - Math.exp(-dt * k); cp.lerp(wp, f); ct.lerp(wt, f); cam.position.copy(cp); cam.lookAt(ct);
}

// ---- bucle ----
let prev = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const real = (now - prev) / 1000, dt = Math.min(.05, real); prev = now; clock += dt; watchFps(real);
  if (V && !paused) stepAnim(Math.min(.25, real));
  const mine = myTurn(), idle = V && !anim && !queue.length && hold <= 0 && (V.phase === 'jack' || V.phase === 'boule');
  if (!mine) aim.charging = false;
  if (aim.charging) { aim.t += dt; const x = (aim.t / 1.7) % 2; aim.power = x < 1 ? x : 2 - x; }
  $('#fill').style.clipPath = `inset(${100 - (aim.charging ? aim.power : 0) * 100}% 0 0 0)`;
  if (mine) {
    if (keys.a) aim.yaw -= dt * .06; if (keys.d) aim.yaw += dt * .06;
    if (keys.w) setLoft(aim.loft + dt * 25); if (keys.s) setLoft(aim.loft - dt * 25);
    aim.yaw = THREE.MathUtils.clamp(aim.yaw, -.3, .3);
    if (net && now - lastSent > (net.path === 'directa' ? 80 : 250)) { lastSent = now; net.send({ k: 'aim', yaw: aim.yaw, p: aim.charging ? aim.power : 0 }, true); }
  }
  arrow.visible = !!idle && !peek; arrow.rotation.z = -(mine ? aim.yaw : remote.yaw);
  if (idle) { arrow.material.color.set(COLORS[V.turn]); const p = mine ? (aim.charging ? aim.power : 0) : remote.power, m = meshes.get(currentId(V)); m?.position.set(RELEASE.x, RELEASE.y - Math.sin(p * 1.5) * .06, RELEASE.z + p * .16); }
  const moving = !!anim || aim.charging || remote.power > 0;
  if (moving || wasMoving) renderer.shadowMap.needsUpdate = true; wasMoving = moving;
  camera(dt);
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); renderer.clear(); renderer.render(scene, cam);
  if (V?.jack) {
    const el = $('#pip'), x = el.offsetLeft + el.clientLeft, y = h - el.offsetTop - el.clientTop - el.clientHeight, s = el.clientWidth;
    const jm = meshes.get('jack')?.position ?? V.jack, st = standing(V), z = THREE.MathUtils.clamp((st.best ?? 1.2) * 1.35, .6, 3);
    top.left = top.bottom = -z; top.right = top.top = z; top.position.set(jm.x, 2.4, jm.z); top.lookAt(jm.x, 0, jm.z); top.updateProjectionMatrix();
    const av = arrow.visible; arrow.visible = false;
    renderer.setScissorTest(true); renderer.setScissor(x, y, s, s); renderer.setViewport(x, y, s, s); renderer.clear(); renderer.render(scene, top);
    arrow.visible = av;
  }
}

// ---- controles ----
const keys = {};
const setLoft = v => { aim.loft = THREE.MathUtils.clamp(v, 10, 75); loftUI(); };
stage.addEventListener('pointermove', e => {
  if (aim.charging || !myTurn()) return;
  const r = stage.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 2 - 1;
  aim.yaw = THREE.MathUtils.clamp(Math.atan(x * Math.tan(17 * RAD) * 16 / 9) * .75, -.3, .3);
});
canvas.addEventListener('pointerdown', e => { unlock(); if (e.button === 0 && myTurn()) { aim.charging = true; aim.t = 0; aim.power = 0; canvas.setPointerCapture(e.pointerId); } else if (e.button === 2) aim.charging = false; });
canvas.addEventListener('pointerup', e => { if (e.button === 0 && aim.charging) { aim.charging = false; if (aim.power > .04 && myTurn()) shoot(); } });
canvas.addEventListener('pointercancel', () => (aim.charging = false));
stage.addEventListener('contextmenu', e => e.preventDefault());
stage.addEventListener('wheel', e => { e.preventDefault(); if (myTurn()) setLoft(aim.loft - Math.sign(e.deltaY) * 2); }, { passive: false });
const MAP = { ArrowLeft: 'a', ArrowRight: 'd', ArrowUp: 'w', ArrowDown: 's' };
addEventListener('keydown', e => {
  if (e.target.matches('input') || !V) return;
  if (e.key === ' ') { peek = true; e.preventDefault(); } if (e.key === 'Escape') aim.charging = false;
  const l = { 1: 22, 2: 45, 3: 64 }[e.key]; if (l && myTurn()) setLoft(l);
  keys[MAP[e.key] ?? e.key.toLowerCase()] = true;
});
addEventListener('keyup', e => { if (e.key === ' ') { peek = false; } keys[MAP[e.key] ?? e.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; peek = false; aim.charging = false; });
document.querySelectorAll('#lofts button').forEach(b => (b.onclick = () => { setLoft(+b.dataset.l); b.blur(); }));

// ---- partida y menú ----
function load(g) {
  G = V = g; queue = []; anim = null; hold = 0; paused = false; aim.charging = false; $('#mark').style.bottom = '-1cqw';
  showPath(); $('#menu').hidden = true; $('#hud').hidden = false; $('#over').hidden = true; syncMeshes(); hud(); announce();
  if (V.phase === 'over') over();
}
function menu(err = '') {
  net?.close(); net = null; G = V = null; queue = []; anim = null; hold = 0; mode = null; paused = false; showPath();
  for (const m of meshes.values()) scene.remove(m); meshes.clear(); hideToast();
  arrow.visible = ring.visible = false; limits.forEach(l => (l.visible = false));
  $('#menu').hidden = $('#home').hidden = false; $('#hud').hidden = $('#over').hidden = $('#wait').hidden = true; $('#err').textContent = err;
}
const myName = () => $('#name').value.trim() || 'Jugador';
const clean = n => String(n ?? '').slice(0, 14) || 'Rival';
function waiting(text, code = '') { $('#menu').hidden = $('#wait').hidden = false; $('#home').hidden = true; $('#waitText').textContent = text; $('#codeOut').textContent = code; $('#copy').hidden = !code; $('#copy').textContent = shareable() ? 'Copiar enlace' : 'Copiar código'; }
const shareable = () => location.protocol.startsWith('http');

function online(host, code) {
  net?.close(); mode = host ? 'host' : 'guest'; me = host ? 0 : 1; behind = 0; lastThrow = null;
  net = new Net({
    ready: c => { if (!G) waiting('Pásale este código a tu amigo y deja esta página abierta. La partida empieza en cuanto se una.', c); },
    data: m => {
      if (m.k === 'hello' && host) {
        if (!G || paused) { const names = [myName(), clean(m.name)]; if (names[0] === names[1]) names[1] += ' 2';
          load(G ? { ...G, names } : newGame(names, Math.random() < .5 ? 0 : 1)); }
        net.send({ k: 'state', g: G });
      } else if (m.k === 'state' && !host) { if (!G || paused || m.g.seq !== G.seq) load(m.g); }
      else if (m.k === 'aim') { remote.yaw = +m.yaw || 0; remote.power = +m.p || 0; }
      else if (m.k === 'throw') { remote.power = 0; receiveThrow(m); }
      else if (m.k === 'again' && host && G?.phase === 'over') again();
    },
    // Si al otro le falta una jugada en dos avisos seguidos, se perdió por el camino: se repite.
    ping: n => {
      if (!G || n >= G.seq) { behind = 0; return; }
      if (++behind < 2) return; behind = 0;
      if (host) net.send({ k: 'state', g: G }); else if (lastThrow) net.send(lastThrow);
    },
    lost: () => { if (!G) return; paused = true; hud(); toast(host ? `${G.names[1]} se ha desconectado. Puede volver con el código ${net.code}` : 'Conexión perdida. Reconectando…', 0); },
    path: () => showPath(),
    fail: t => menu(t),
  }, () => G?.seq ?? 0);
  net.name = myName();
  waiting(host ? 'Creando la partida…' : 'Conectando…');
  if (host) net.host(); else net.join(code);
}
function showPath() { const p = net?.path; $('#path').textContent = !net ? '' : p === 'directa' ? 'Conexión directa' : p ? 'Conexión por servidor' : 'Sin conexión'; }
function again() { const g = newGame(G.names, G.result?.winner ?? 0, G.seq + 1); load(g); net?.send({ k: 'state', g }); }

$('#name').value = (() => { try { return localStorage.petancaName ?? ''; } catch { return ''; } })();
$('#name').onchange = () => { try { localStorage.petancaName = $('#name').value; } catch {} };
$('#create').onclick = () => { unlock(); online(true); };
$('#joinForm').onsubmit = e => { e.preventDefault(); unlock(); const c = $('#code').value.trim().toUpperCase(); if (c.length !== 5) { $('#err').textContent = 'El código tiene 5 caracteres.'; return; } online(false, c); };
$('#local').onclick = () => { unlock(); mode = 'local'; load(newGame([myName(), 'Rival'], 0)); };
$('#cancel').onclick = $('#toMenu').onclick = $('#quit').onclick = () => menu();
$('#copy').onclick = async () => { const c = $('#codeOut').textContent; try { await navigator.clipboard.writeText(shareable() ? `${location.href.split('#')[0]}#${c}` : c); $('#copy').textContent = 'Copiado'; } catch { $('#waitText').textContent = 'No se ha podido copiar. Selecciona el código a mano.'; } };
$('#again').onclick = () => { if (mode === 'guest') { net.send({ k: 'again' }); $('#over p').textContent = 'Pidiendo la revancha…'; } else again(); };
$('#mute').onclick = e => { sound.on = !sound.on; e.target.textContent = `Sonido: ${sound.on ? 'sí' : 'no'}`; e.target.blur(); };
const hash = location.hash.slice(1).toUpperCase(); if (/^[A-Z0-9]{5}$/.test(hash)) $('#code').value = hash;
loftUI(); requestAnimationFrame(frame);
window.__petanca = { get G() { return G; }, get V() { return V; }, get path() { return net?.path; }, get busy() { return !!anim || queue.length > 0 || hold > 0; }, myTurn, aim, meshes };
