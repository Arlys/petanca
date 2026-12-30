// Juega una mano completa con el ratón. Uso: node test/local.mjs <carpeta de capturas>
import { createRequire } from 'module'; const { chromium } = createRequire('/')('playwright');
import { fileURLToPath } from 'url';
const out = process.argv[2], url = new URL('../dist/index.html', import.meta.url).href;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.setDefaultTimeout(60000);
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto(url); await p.waitForFunction('window.__petanca'); await p.click('#local');
const xs = [480, 518, 495, 450, 480, 491, 472];
for (let i = 0; i < 7; i++) {
  await p.waitForFunction('__petanca.myTurn()'); 
  if (i === 2) { await p.waitForTimeout(1500); await p.screenshot({ path: out + '/aim.png' }); }
  await p.mouse.move(xs[i], 260); await p.mouse.down();
  await p.waitForFunction(v => __petanca.aim.power >= v, .36 + (i % 3) * .03, { polling: 'raf' }); await p.mouse.up();
  if (i === 3) { await p.waitForTimeout(2500); await p.screenshot({ path: out + '/fly.png' }); }
  console.log(i, await p.evaluate(() => { const g = __petanca.G; return JSON.stringify([g.phase, g.end, g.turn, g.left, g.score, g.jack && +g.jack.z.toFixed(2), g.note]); }));
}
await p.waitForFunction('__petanca.V.phase==="end"'); await p.waitForTimeout(1200); await p.screenshot({ path: out + '/end.png' });
await p.waitForFunction('__petanca.V.end===2'); console.log('segunda mano OK'); await b.close();
