import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, nextEnd, applyThrow, standing, ballId, R } from '../src/rules.js';
import { initPhysics, simulate } from '../src/physics.js';
await initPhysics();
const at = (id, x, z, out = false) => ({ id, x, y: id === 'jack' ? R.jack : R.boule, z, out });
const start = () => applyThrow(newGame(['A', 'B']), [at('jack', 0, -8)]);
const play = (g, x, z, extra = []) => applyThrow(g, [at(ballId(g), x, z), ...extra]);

test('boliche válido y no válido', () => {
  assert.equal(applyThrow(newGame(['A', 'B']), [at('jack', 1, -7)]).jack.x, 1);
  const g = applyThrow(newGame(['A', 'B']), [at('jack', 0, -4)]);
  assert.equal(g.jack.z, -8); assert.ok(g.note);
});
test('tira quien no tiene el punto', () => {
  let g = start(); assert.equal(g.turn, 0);
  g = play(g, 0.5, -8); assert.equal(g.turn, 1);
  g = play(g, 1, -8); assert.equal(g.turn, 1);
  g = play(g, 0.2, -8); assert.equal(g.turn, 0); assert.equal(standing(g).team, 1);
});
test('puntuación de la mano y saque del ganador', () => {
  let g = start();
  g = play(g, 1, -8);                                  // A a 1 m
  for (const x of [0.2, 0.3, 0.4]) { g.turn = 1; g = play(g, x, -8); }
  g = play(g, 1.2, -8); g = play(g, 1.3, -8);
  assert.equal(g.phase, 'end'); assert.deepEqual(g.score, [0, 3]);
  assert.equal(nextEnd(g).turn, 1);
});
test('boliche fuera: nula si ambos tienen bolas, puntos si solo uno', () => {
  let g = play(start(), 0.5, -8, [at('jack', 3, -8, true)]);
  assert.deepEqual(g.score, [0, 0]); assert.equal(g.phase, 'end');
  g = { ...start(), left: [1, 2], turn: 0 };
  g = play(g, 0.5, -8, [at('jack', 3, -8, true)]);
  assert.deepEqual(g.score, [0, 2]);
});
test('la partida acaba a 13', () => {
  let g = { ...start(), score: [12, 4], left: [1, 0] };
  g = play(g, 0.1, -8); assert.equal(g.phase, 'over'); assert.equal(g.score[0], 13);
});
test('física: alcances útiles y choque', () => {
  const g = start();
  for (const [n, loft] of [['bajo', 25], ['medio', 45], ['alto', 65]]) {
    const row = [0.2, 0.4, 0.6, 0.8, 1].map(power => {
      const t0 = performance.now(), s = simulate({ ...g, jack: null }, '0-0', { yaw: 0.05, loft: loft * Math.PI / 180, power }, 1);
      return `${s.final[0].z.toFixed(1)}${s.final[0].out ? '!' : ''} (${(s.n / 60).toFixed(1)}s, ${Math.round(performance.now() - t0)}ms)`;
    });
    console.log(n, row.join('  '));
  }
  const a = simulate(g, '0-0', { yaw: 0, loft: 0.8, power: 0.5 }, 7), b = simulate(g, '0-0', { yaw: 0, loft: 0.8, power: 0.5 }, 7);
  assert.deepEqual(a.final, b.final);
  let hit = 0;
  const h = { ...g, jack: { x: 1.4, y: R.jack, z: -8 }, balls: [{ id: '1-0', t: 1, x: 0, y: R.boule, z: -7 }] };
  for (let p = 0.4; p < 0.9; p += 0.02) if (simulate(h, '0-0', { yaw: 0, loft: 0.45, power: p }, 3).ids.includes('1-0')) hit++;
  console.log('tiradas que golpean', hit); assert.ok(hit > 3);
});
