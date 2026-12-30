// Reglas de la petanca 1 contra 1. Funciones puras: los dos ordenadores
// aplican la misma tirada al mismo estado y llegan al mismo resultado.
// Ejes: se lanza desde (0,0) hacia -z; x positiva es la derecha.
export const COURT = { halfW: 2, zNear: 1.5, zFar: -13.5 };
export const R = { boule: 0.045, jack: 0.022 };
export const BOULES = 3, TARGET = 13, JACK_MIN = 6, JACK_MAX = 10;

export const isOut = (x, z, r = 0) =>
  Math.abs(x) > COURT.halfW + r || z < COURT.zFar - r || z > COURT.zNear + r;

// seq cuenta las jugadas: sirve para detectar si a un jugador le falta alguna.
export function newGame(names, starter = 0, seq = 0) {
  return { seq, names, score: [0, 0], end: 1, starter, phase: 'jack', turn: starter, last: starter,
    left: [BOULES, BOULES], jack: null, balls: [], note: '', result: null };
}

export function nextEnd(g) {
  const s = g.result.winner ?? g.starter;
  return { ...g, end: g.end + 1, starter: s, phase: 'jack', turn: s, last: s,
    left: [BOULES, BOULES], jack: null, balls: [], note: '', result: null };
}

export const dist = (g, b) =>
  Math.max(0, Math.hypot(b.x - g.jack.x, b.y - g.jack.y, b.z - g.jack.z) - R.boule - R.jack);

// Quién tiene el punto: { team, best, points } (team null si nadie o empate)
export function standing(g) {
  if (!g.jack || !g.balls.length) return { team: null, best: null, points: 0 };
  const d = [0, 1].map(t => g.balls.filter(b => b.t === t).map(b => dist(g, b)).sort((a, b) => a - b));
  const m = d.map(a => a[0] ?? Infinity);
  if (Math.abs(m[0] - m[1]) < 0.0005) return { team: null, best: m[0], points: 0 };
  const team = m[0] < m[1] ? 0 : 1;
  return { team, best: m[team], points: d[team].filter(x => x < m[1 - team]).length };
}

function nextTurn(g) {
  const s = standing(g);
  const t = s.team === null ? 1 - g.last : 1 - s.team;
  return g.left[t] > 0 ? t : 1 - t;
}

function finish(g, winner, points, note) {
  const score = [...g.score];
  if (winner !== null) score[winner] = Math.min(TARGET, score[winner] + points);
  const over = winner !== null && score[winner] >= TARGET;
  return { ...g, score, phase: over ? 'over' : 'end', result: { winner, points }, note };
}

// final: [{ id, x, y, z, out }] con el boliche como id 'jack'
export function applyThrow(g0, final) {
  const g = { ...g0, seq: g0.seq + 1, left: [...g0.left], balls: g0.balls.map(b => ({ ...b })), note: '' };
  const by = Object.fromEntries(final.map(f => [f.id, f]));
  if (g.phase === 'jack') {
    const j = by.jack, len = Math.hypot(j.x, j.z);
    const ok = !j.out && !isOut(j.x, j.z) && len >= JACK_MIN && len <= JACK_MAX &&
      Math.abs(j.x) <= COURT.halfW - 0.5 && j.z >= COURT.zFar + 0.5;
    g.jack = ok ? { x: j.x, y: j.y, z: j.z } : { x: 0, y: R.jack, z: -8 };
    if (!ok) g.note = 'Boliche no válido: se coloca a 8 metros';
    g.phase = 'boule';
    return g;
  }
  const t = g.turn;
  g.left[t]--; g.last = t;
  g.balls.push({ id: ballId(g0), t, x: 0, y: 0, z: 0 });
  for (const b of g.balls) if (by[b.id]) Object.assign(b, { x: by[b.id].x, y: by[b.id].y, z: by[b.id].z, out: by[b.id].out });
  if (g.balls.at(-1).out) g.note = 'Bola fuera';
  g.balls = g.balls.filter(b => !b.out).map(({ out, ...b }) => b);
  if (by.jack) g.jack = { x: by.jack.x, y: by.jack.y, z: by.jack.z };
  if (by.jack?.out) { // boliche nulo
    const [a, b] = g.left;
    if ((a > 0) !== (b > 0)) { const w = a > 0 ? 0 : 1; return finish(g, w, g.left[w], 'Boliche fuera: puntúan las bolas sin jugar'); }
    return finish(g, null, 0, 'Boliche fuera: mano nula');
  }
  if (!g.left[0] && !g.left[1]) {
    const s = standing(g);
    return finish(g, s.team, s.points, s.team === null ? 'Mano nula' : '');
  }
  g.turn = nextTurn(g);
  return g;
}

export const ballId = g => `${g.turn}-${BOULES - g.left[g.turn]}`;
