// Sonidos sintetizados: no hay archivos de audio.
let ctx, noise; export const sound = { on: true };
export function unlock() {
  if (!ctx) { ctx = new AudioContext(); noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  ctx.resume();
}
function out(vol, dur) { const g = ctx.createGain(), t = ctx.currentTime;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); g.connect(ctx.destination); return g; }
function tone(f, vol, dur, type = 'sine') { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(out(vol, dur)); o.start(); o.stop(ctx.currentTime + dur); }
function hiss(f, q, vol, dur) { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(out(vol, dur)); s.start(0, Math.random() * 0.5, dur); }
export function play(k, s) {
  if (!ctx || !sound.on) return;
  const v = Math.min(1, s / 5);
  if (k === 'clack') { for (const [f, a] of [[2350, .3], [3720, .2], [5480, .12], [7900, .06]]) tone(f * (0.98 + Math.random() * 0.04), a * (0.15 + v), 0.09 + v * 0.18); hiss(4000, 1, 0.3 * v, 0.03); }
  else if (k === 'wood') tone(1150, 0.25 * (0.2 + v), 0.07, 'triangle');
  else if (k === 'thud') { tone(95, 0.5 * v, 0.12); hiss(900, 0.7, 0.55 * v, 0.14); }
  else if (k === 'board') { tone(180, 0.5 * v, 0.15, 'triangle'); hiss(500, 1, 0.4 * v, 0.08); }
  else if (k === 'win') [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.18, 0.5, 'triangle'), i * 130));
}
