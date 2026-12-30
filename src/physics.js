// Simula una tirada completa de golpe y devuelve la grabación.
// En online solo simula quien lanza; el otro reproduce la misma grabación.
import RAPIER from '@dimforge/rapier3d-compat';
import { COURT, R, isOut } from './rules.js';

export const FPS = 60;
const HZ = 240, G = 9.81, MAX_T = 14;
const ROLL = { boule: 0.16, jack: 0.17 };   // resistencia de la grava
export const RELEASE = { x: 0, y: 0.95, z: -0.35 };
export const initPhysics = () => RAPIER.init();
export const speedOf = p => 2.6 + p * 6.6;

export function launchVelocity({ yaw, loft, power }) {
  const v = speedOf(power), h = v * Math.cos(loft);
  return { x: h * Math.sin(yaw), y: v * Math.sin(loft), z: -h * Math.cos(yaw) };
}

const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function simulate(g, id, shot, seed = (Math.random() * 2 ** 31) | 0) {
  const rnd = rng(seed);
  const world = new RAPIER.World({ x: 0, y: -G, z: 0 });
  world.timestep = 1 / HZ;
  world.lengthUnit = 0.1;
  const queue = new RAPIER.EventQueue(true);
  const fixed = (hx, hy, hz, x, y, z, rest) => world.createCollider(
    RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.7).setRestitution(rest));
  const ground = fixed(20, 1, 30, 0, -1, -6, 0).handle;
  const cz = (COURT.zNear + COURT.zFar) / 2, hz = (COURT.zNear - COURT.zFar) / 2 + 1;
  // tablones a 1 m de la cuerda (altos: nada se escapa de la plaza)
  for (const s of [-1, 1]) {
    fixed(0.1, 6, hz + 1, s * (COURT.halfW + 1.1), 6, cz, 0);
    fixed(COURT.halfW + 1.5, 6, 0.1, 0, 6, cz + s * (hz + 0.1), 0);
  }
  const list = [], byHandle = new Map();
  const add = (bid, p, vel) => {
    const kind = bid === 'jack' ? 'jack' : 'boule', r = R[kind];
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setCcdEnabled(true).setCanSleep(false));
    const col = world.createCollider(RAPIER.ColliderDesc.ball(r).setMass(kind === 'jack' ? 0.018 : 0.72)
      .setFriction(0.5).setRestitution(kind === 'jack' ? 0.6 : 0.62).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), body);
    const o = { id: bid, kind, r, body, out: false, start: { ...p }, moved: false, v: vel ?? { x: 0, y: 0, z: 0 } };
    if (vel) {
      body.setLinvel(vel, true);
      const s = Math.hypot(vel.x, vel.z) || 1, back = kind === 'boule' ? 14 : 0; // retroceso natural de la mano
      body.setAngvel({ x: (-vel.z / s) * back, y: 0, z: (vel.x / s) * back }, true);
    }
    byHandle.set(col.handle, o); list.push(o);
  };
  if (g.jack) add('jack', g.jack);
  for (const b of g.balls) add(b.id, b);
  add(id, RELEASE, launchVelocity(shot));

  const rec = [], events = [];
  const snap = () => rec.push(list.map(o => { const p = o.body.translation(); return [p.x, p.y, p.z]; }));
  snap();
  let still = 0, step = 0;
  while (step < MAX_T * HZ && still < HZ * 0.25) {
    for (const o of list) o.v = o.body.linvel();
    world.step(queue); step++;
    queue.drainCollisionEvents((a, b, on) => {
      if (!on) return;
      const A = byHandle.get(a), B = byHandle.get(b), t = step / HZ;
      if (A && B) {
        const s = Math.hypot(A.v.x - B.v.x, A.v.y - B.v.y, A.v.z - B.v.z);
        if (s > 0.08) events.push({ t, k: A.kind === 'jack' || B.kind === 'jack' ? 'wood' : 'clack', s });
      } else {
        const o = A ?? B, floor = a === ground || b === ground;
        const s = floor ? -o.v.y : Math.hypot(o.v.x, o.v.z);
        if (s > 0.5) events.push({ t, k: floor ? 'thud' : 'board', s, id: o.id });
      }
    });
    let moving = false;
    for (const o of list) {
      const p = o.body.translation(), v = o.body.linvel();
      if (isOut(p.x, p.z, o.r)) o.out = true;
      const h = Math.hypot(v.x, v.z), grounded = p.y < o.r + 0.004;
      if (grounded && h > 0) {
        const dv = ROLL[o.kind] * G / HZ;
        if (h <= dv) { o.body.setLinvel({ x: 0, y: v.y, z: 0 }, true); o.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
        else {
          const k = 1 - dv / h, n = (rnd() - 0.5) * 0.02 * Math.min(1, h); // piedrecitas
          o.body.setLinvel({ x: v.x * k - (v.z / h) * n, y: v.y, z: v.z * k + (v.x / h) * n }, true);
          const w = o.body.angvel(); o.body.setAngvel({ x: w.x * k, y: w.y * 0.98, z: w.z * k }, true);
        }
      }
      if (h > 0.02 || Math.abs(v.y) > 0.05 || p.y > o.r + 0.05) moving = true;
      if (Math.hypot(p.x - o.start.x, p.z - o.start.z) > 0.002) o.moved = true;
    }
    still = moving ? 0 : still + 1;
    if (step % (HZ / FPS) === 0) snap();
  }
  const keep = list.map((o, i) => i).filter(i => list[i].moved || list[i].id === id);
  const ids = keep.map(i => list[i].id), data = new Int16Array(rec.length * ids.length * 3);
  let k = 0;
  for (const f of rec) for (const i of keep) for (const c of f[i]) data[k++] = Math.round(c * 1000);
  const final = keep.map(i => { const o = list[i], p = o.body.translation(); return { id: o.id, x: p.x, y: p.y, z: p.z, out: o.out }; });
  queue.free(); world.free();
  return { id, ids, n: rec.length, data, events, final };
}
