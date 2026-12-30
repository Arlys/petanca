// La plaza: terreno, casas, plátanos, luz y bolas. Todo generado por código.
import * as THREE from 'three';
import { COURT, R } from './rules.js';
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rr = (a, b) => a + rnd() * (b - a);

function tex(w, h, draw, rx = 1, ry = 1, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
const gravel = (base, spread, n) => (c, w, h) => {
  c.fillStyle = `hsl(${base})`; c.fillRect(0, 0, w, h);
  const [H, S, L] = base.split(' ').map(parseFloat);
  for (let i = 0; i < n; i++) { const r = rr(0.6, 3.2) ** 1.0, x = rnd() * w, y = rnd() * h;
    c.fillStyle = `hsla(${H + rr(-6, 6)} ${S + rr(-12, 6)}% ${L + rr(-spread, spread)}% / ${rr(.35, .9)})`;
    c.beginPath(); c.ellipse(x, y, r, r * rr(.6, 1), rr(0, 3), 0, 7); c.fill(); }
};
const bumps = (c, w, h) => { c.fillStyle = '#777'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { const g = rr(60, 220) | 0; c.fillStyle = `rgba(${g},${g},${g},.7)`; c.beginPath(); c.arc(rnd() * w, rnd() * h, rr(.6, 3), 0, 7); c.fill(); } };

function facade(wall, shutter, floors, cols, shop) {
  return tex(1024, 1024, (c, w, h) => {
    c.fillStyle = wall; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${rnd() > .5 ? '255,240,210' : '90,50,20'},${rr(.01, .05)})`; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, rr(20, 130), rr(10, 60), 0, 0, 7); c.fill(); }
    c.fillStyle = '#8d7860'; c.fillRect(0, h - 50, w, 50); c.fillStyle = '#e9dcc0'; c.fillRect(0, 0, w, 26);
    const fh = (h - 80) / floors, cw = w / cols;
    for (let f = 0; f < floors; f++) for (let i = 0; i < cols; i++) {
      const last = f === floors - 1, x = cw * (i + .5), W = cw * .3, H = fh * (last ? .74 : .56), y = 40 + fh * f + (last ? fh - H - 6 : fh * .2);
      if (last && shop) { c.fillStyle = '#23404a'; c.fillRect(x - cw * .42, y, cw * .84, H); c.fillStyle = '#ffdf9a'; c.fillRect(x - cw * .38, y + 14, cw * .36, H - 60); c.fillRect(x + cw * .02, y + 14, cw * .36, H - 28);
        c.fillStyle = 'rgba(70,40,20,.45)'; for (let k = 0; k < 7; k++) c.fillRect(x - cw * .37 + rnd() * cw * .7, y + H * rr(.4, .6), rr(8, 22), H * .4); continue; }
      c.fillStyle = '#efe4cc'; c.fillRect(x - W / 2 - 10, y - 10, W + 20, H + 20);
      const g = c.createLinearGradient(x, y, x + W, y + H); g.addColorStop(0, '#3c5668'); g.addColorStop(.5, '#7f9fae'); g.addColorStop(1, '#25343f');
      c.fillStyle = last ? shutter : g; c.fillRect(x - W / 2, y, W, H);
      c.strokeStyle = '#f5eedd'; c.lineWidth = 6; if (!last) { c.strokeRect(x - W / 2, y, W, H); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + H); c.moveTo(x - W / 2, y + H * .4); c.lineTo(x + W / 2, y + H * .4); c.stroke();
        for (const s of [-1, 1]) { const sx = s < 0 ? x - W / 2 - W * .56 : x + W / 2 + W * .06; c.fillStyle = 'rgba(40,20,10,.3)'; c.fillRect(sx + 6, y + 6, W * .5, H); c.fillStyle = shutter; c.fillRect(sx, y, W * .5, H);
          c.fillStyle = 'rgba(0,0,0,.18)'; for (let k = 8; k < H - 6; k += 11) c.fillRect(sx + 6, y + k, W * .5 - 12, 4); } }
    }
  });
}

export function buildScene(renderer) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#e9d9bd', 30, 110);
  const add = (geo, mat, x, y, z, cast = true, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
  const std = (color, roughness = .85, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  const sky = tex(16, 512, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1f74c4'); g.addColorStop(.4, '#5fb0e6'); g.addColorStop(.47, '#f6dcae'); g.addColorStop(.52, '#e6c795'); g.addColorStop(1, '#a98d66'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(150, 32, 24), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false })));
  scene.add(new THREE.HemisphereLight('#cfe4f5', '#c09a68', 1.7));
  const sun = new THREE.DirectionalLight('#ffd9a0', 3.6);
  sun.position.set(-9, 11, 2); sun.target.position.set(0, 0, -6); scene.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 45 }); sun.shadow.radius = 3; sun.shadow.bias = -.0004; sun.shadow.normalBias = .012;

  // suelo de la plaza y pista
  const bump = tex(1024, 1024, bumps, 3, 9, false);
  add(new THREE.PlaneGeometry(120, 120), std('#fff', 1, { map: tex(1024, 1024, gravel('34 26% 58%', 12, 9000), 30, 30) }), 0, -.006, -10, false).rotation.x = -Math.PI / 2;
  const L = COURT.zNear - COURT.zFar + 2, mid = (COURT.zNear + COURT.zFar) / 2, W = COURT.halfW * 2 + 2;
  add(new THREE.PlaneGeometry(W, L), std('#fff', 1, { map: tex(2048, 2048, gravel('36 38% 66%', 13, 42000), 2, 6), bumpMap: bump, bumpScale: 1.6 }), 0, 0, mid, false).rotation.x = -Math.PI / 2;
  const plank = std('#8a5a34', .8);
  for (const s of [-1, 1]) { add(box(.12, .24, L + .2), plank, s * (W / 2 + .06), .1, mid); add(box(W + .2, .24, .12), plank, 0, .1, mid + s * (L / 2 + .06)); }
  const cord = std('#f7f2e2', .7);
  for (const s of [-1, 1]) add(box(.018, .008, L - 2), cord, s * COURT.halfW, .004, mid, false);
  for (const z of [COURT.zNear, COURT.zFar]) add(box(COURT.halfW * 2, .008, .018), cord, 0, .004, z, false);
  add(new THREE.TorusGeometry(.25, .012, 8, 48), std('#d1432f', .5), 0, .01, 0).rotation.x = Math.PI / 2;

  // casas
  const roof = std('#b5562f', .9), roofT = tex(256, 256, (c, w, h) => { c.fillStyle = '#b9603a'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 16) { c.fillStyle = `hsl(${rr(12, 22)} 52% ${rr(36, 54)}%)`; c.beginPath(); c.arc(x + 8, y + 18, 8, Math.PI, 0); c.rect(x, y + 18, 16, 14); c.fill(); } }, 5, 3); roof.map = roofT; roof.color.set('#fff');
  const house = (x, z, w, h, ry, wall, sh, floors, cols, shop) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const side = std(wall, .95), front = std('#fff', .95, { map: facade(wall, sh, floors, cols, shop) });
    add(box(w, h, 7), [side, side, side, side, front, side], 0, h / 2, -3.5, true, g);
    const r = add(new THREE.CylinderGeometry(.01, 4.6, 1.7, 4, 1), roof, 0, h + .8, -3.5, true, g); r.rotation.y = Math.PI / 4; r.scale.set(w / 6.1, 1, 1.25); r.rotation.order = 'YXZ';
    r.geometry = new THREE.BufferGeometry(); const a = w / 2 + .35, b = 3.95, k = 1.7;
    r.scale.set(1, 1, 1); r.rotation.set(0, 0, 0); r.position.y = h;
    r.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-a, 0, b, a, 0, b, a, k, 0, -a, 0, b, a, k, 0, -a, k, 0, a, 0, -b, -a, 0, -b, -a, k, 0, a, 0, -b, -a, k, 0, a, k, 0, a, 0, b, a, 0, -b, a, k, 0, -a, 0, -b, -a, 0, b, -a, k, 0], 3));
    r.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, .5, 1, 0, 0, 1, 0, .5, 1], 2)); r.geometry.computeVertexNormals();
    return g;
  };
  const cafe = house(0, -25, 11, 7.6, 0, '#e8b45c', '#2f7f86', 3, 4, true);
  house(-10.4, -25.6, 9.6, 9, 0, '#e39a76', '#5d7f4e', 3, 3); house(10.2, -25.3, 9.2, 8.4, 0, '#f0dcae', '#3f6ea3', 3, 3);
  house(-19.8, -24.5, 9, 7.2, .25, '#f2cf8d', '#8c3f33', 3, 3); house(19.6, -24, 9.4, 9.4, -.25, '#d98663', '#e9e0c8', 3, 3);
  house(-19, -9, 12, 8, 1.5, '#edd3a0', '#3f6ea3', 3, 4); house(19, -9, 12, 8.6, -1.5, '#e6a988', '#2f7f86', 3, 4);
  house(-7, 16, 12, 8, Math.PI, '#e8b45c', '#5d7f4e', 3, 4); house(7, 16, 12, 9, Math.PI, '#f0dcae', '#8c3f33', 3, 4);
  // toldo, mesas y sombrillas del café
  const stripes = tex(256, 32, (c, w, h) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#fff6e0' : '#d1432f'; c.fillRect(i * 16, 0, 16, h); } });
  const aw = add(box(10.4, .06, 1.9), std('#fff', .8, { map: stripes }), 0, 2.75, .85, true, cafe); aw.rotation.x = .32;
  const sign = tex(1024, 128, (c, w, h) => { c.fillStyle = '#1d4e89'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffcf33'; c.font = '76px Bowlby, Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('CAFÉ DE LA PLAZA', w / 2, h / 2 + 4); });
  add(box(6, .7, .1), std('#fff', .7, { map: sign }), 0, 3.5, .06, true, cafe);
  const metal = std('#2c4a52', .5, { metalness: .4 }), cloth = [std('#ffcf33', .9), std('#1d4e89', .9)];
  [[-4, -20], [4.2, -20.4], [-7, -18.6], [7.4, -18.4]].forEach(([x, z], i) => {
    add(new THREE.CylinderGeometry(.4, .4, .04, 24), metal, x, .74, z); add(new THREE.CylinderGeometry(.03, .03, 2.3, 8), metal, x, 1.15, z);
    const p = add(new THREE.ConeGeometry(1.35, .5, 8), cloth[i % 2], x, 2.35, z); p.rotation.y = .3;
    for (const a of [.6, 2.6, 4.6]) { const cx = x + Math.cos(a) * .8, cz = z + Math.sin(a) * .8; add(box(.38, .05, .38), metal, cx, .45, cz); const b = add(box(.38, .45, .04), metal, cx + Math.cos(a) * .18, .7, cz + Math.sin(a) * .18); b.rotation.y = Math.PI / 2 - a; add(box(.05, .45, .05), metal, cx, .22, cz); }
  });
  const wood = std('#5d7f4e', .7);
  for (const [x, z] of [[-4.4, -4], [-4.4, -10], [4.4, -7], [4.4, -1]]) { const s = Math.sign(x); add(box(.45, .06, 1.8), wood, x, .46, z); add(box(.06, .4, 1.8), wood, x + s * .24, .74, z); for (const d of [-.7, .7]) add(box(.4, .44, .07), metal, x, .22, z + d); }

  // plátanos: troncos moteados y hojas instanciadas que filtran el sol
  const bark = std('#fff', .95, { map: tex(256, 512, (c, w, h) => { c.fillStyle = '#b7a888'; c.fillRect(0, 0, w, h); for (let i = 0; i < 240; i++) { c.fillStyle = ['#8e8266', '#d9cda9', '#9aa07a', '#756a53'][i % 4]; c.globalAlpha = .7; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, rr(5, 22), rr(8, 34), 0, 0, 7); c.fill(); } }, 2, 2) });
  const trees = [[-5.6, -1.5], [-5.6, -7.5], [-5.6, -13.5], [5.6, -4.2], [5.6, -10.5], [5.8, -16], [-6, 5], [6, 3]];
  const per = 3000, leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, -.16, 0, .13, 0, .03, 0, .17, 0, 0, -.16, 0, 0, .17, 0, -.13, 0, .03], 3)); leaf.computeVertexNormals();
  const leaves = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ roughness: .7, side: THREE.DoubleSide }), per * trees.length);
  leaves.castShadow = true; leaves.receiveShadow = true; leaves.frustumCulled = false;
  const o = new THREE.Object3D(), col = new THREE.Color(); let n = 0;
  for (const [x, z] of trees) {
    add(new THREE.CylinderGeometry(.17, .27, 3.4, 12), bark, x, 1.7, z);
    const blobs = [];
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + rnd(), d = rr(.9, 1.7), top = new THREE.Vector3(x + Math.cos(a) * d, rr(4.5, 5.6), z + Math.sin(a) * d), bot = new THREE.Vector3(x, 3.1, z);
      const b = add(new THREE.CylinderGeometry(.04, .11, top.distanceTo(bot), 7), bark, 0, 0, 0); b.position.copy(top).add(bot).multiplyScalar(.5); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(bot).normalize()); blobs.push(top); }
    blobs.push(new THREE.Vector3(x, 6, z));
    for (let i = 0; i < per; i++) { const b = blobs[i % 7], u = rr(-1, 1), a = rr(0, 6.283), s = Math.sqrt(1 - u * u), r = 1.35 * Math.cbrt(rr(.2, 1));
      o.position.set(b.x + Math.cos(a) * s * r, b.y + u * r * .75, b.z + Math.sin(a) * s * r); o.rotation.set(rr(0, 6), rr(0, 6), rr(0, 6)); o.scale.setScalar(rr(.45, .9)); o.updateMatrix(); leaves.setMatrixAt(n, o.matrix);
      leaves.setColorAt(n++, col.setHSL(rr(.19, .28), rr(.4, .62), rr(.26, .46))); }
  }
  scene.add(leaves);
  // guirnalda de bombillas
  const bulbG = new THREE.SphereGeometry(.055, 10, 8), bulbM = new THREE.MeshBasicMaterial({ color: '#ffe9ad' });
  for (const [a, b] of [[[-5.6, -7.5], [5.6, -10.5]], [[-5.6, -13.5], [5.6, -10.5]], [[-5.6, -13.5], [5.8, -16]]]) {
    const pts = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return new THREE.Vector3(a[0] + (b[0] - a[0]) * t, 4 - Math.sin(t * Math.PI) * .7, a[1] + (b[1] - a[1]) * t); });
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#3a3128' })));
    pts.forEach((p, i) => { if (i % 2) add(bulbG, bulbM, p.x, p.y - .07, p.z, false); });
  }

  // reflejos de la propia plaza en el acero
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(scene, 0, .1, 200, { position: new THREE.Vector3(0, .6, -7) }).texture;

  const groove = tex(512, 256, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#000'; for (const y of [.36, .5, .64]) c.fillRect(0, h * y - 2, w, 4); for (const x of [.25, .75]) for (const d of [-.03, 0, .03]) c.fillRect(w * (x + d) - 2, 0, 4, h); }, 1, 1, false);
  const team = ['#e0553d', '#3f7fd0'].map(c => new THREE.MeshStandardMaterial({ color: c, metalness: .85, roughness: .27, envMap: env, envMapIntensity: 1.5, bumpMap: groove, bumpScale: 2.5 }));
  const jackMat = new THREE.MeshStandardMaterial({ color: '#ffd21f', roughness: .45, envMap: env, envMapIntensity: .5 });
  const gBoule = new THREE.SphereGeometry(R.boule, 40, 28), gJack = new THREE.SphereGeometry(R.jack, 24, 18);
  const makeBall = id => { const m = new THREE.Mesh(id === 'jack' ? gJack : gBoule, id === 'jack' ? jackMat : team[+id[0]]); m.castShadow = m.receiveShadow = true; m.rotation.set(rnd() * 6, rnd() * 6, 0); scene.add(m); return m; };
  return { scene, makeBall };
}
