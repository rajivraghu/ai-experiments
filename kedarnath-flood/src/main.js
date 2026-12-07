import * as THREE from 'three';

/* =====================================================================
   KEDARNATH 2013 — flood vs. temple.  Pure procedural three.js, no assets.
   World: temple at origin, flood flows +Z (towards camera), mountain at -Z.
   Everything is a pure function of time t (0..8 s) so any frame can be
   rendered deterministically:  window.renderAt(t)
   ===================================================================== */

const DURATION = 8;
const params = new URLSearchParams(location.search);

/* ------------------------------ utilities ------------------------------ */
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rnd = mulberry32(20130616);
const R = (a = 0, b = 1) => a + (b - a) * rnd();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

function hash2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash2(ix, iy), hash2(ix + 1, iy), fx), lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), fx), fy);
}
function fbm(x, y, oct = 5) { let a = 0.5, s = 0; for (let i = 0; i < oct; i++) { s += a * vnoise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; } return s; }

/* flood kinematics — mirrored in GLSL below */
const zFront = t => -38 + 7.2 * t + 0.15 * t * t;
const wob = (x, t) => 5 * Math.sin(x * 0.07 + 1.3) + 3 * Math.sin(x * 0.13 + 4.1) + 1.5 * Math.sin(x * 0.29 + 2.2) + 1.2 * Math.sin(x * 0.21 + t * 0.9);
function tFrontAt(x, z) { for (let t = 0; t < 14; t += 0.01) if (zFront(t) + wob(x, t) >= z) return t; return 99; }
function depthLow(x, z, t) {
  const f = zFront(t) + wob(x, t) - z; if (f <= 0) return 0;
  const Hmax = 4.6 + 3.6 * sstep(2.5, 8, t);
  const face = sstep(0, 1.4, f);
  const body = 3.3 * face + (Hmax - 3.3) * sstep(0, 18, f);
  const head = 1.6 * Math.exp(-Math.pow((f - 2.5) / 2.2, 2)) * face;
  return (body + head) * (1 - sstep(52, 74, Math.abs(x)));
}

/* terrain */
const CH = z => 26 - 0.08 * (z + 72);                        // channel centre
function ground(x, z) {
  let y = -0.03 * z;
  const side = Math.max(0, Math.abs(x) - 70);
  y += side * 0.55 + side * side * 0.01;
  const s = Math.max(0, -80 - z);
  y += s * 0.5 + s * s * 0.009;
  const amp = 0.12 + Math.min(1, (side + s) / 25) * 5.5;
  y += (fbm(x * 0.028 + 10, z * 0.028 + 3, 5) - 0.5) * 2 * amp;
  y += (fbm(x * 0.09, z * 0.09, 3) - 0.5) * Math.min(1, (side + s) / 25) * 2.5;
  const mtn = Math.min(1, (side + s) / 30);
  const rg = 1 - Math.abs(2 * fbm(x * 0.05 + 40, z * 0.014 + 5, 4) - 1);
  y += rg * rg * 9 * mtn + (fbm(x * 0.012 + 3, z * 0.012 + 9, 3) - 0.5) * 36 * mtn;
  const w = 5 + s * 0.05, dx = Math.abs(x - CH(z));
  y -= 4.2 * sstep(0, 14, s) * (1 - sstep(w * 0.85, w * 1.5, dx));
  return y;
}

/* ------------------------------ renderer ------------------------------- */
const W = innerWidth, H = innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('stage').appendChild(renderer.domElement);

const FOG = new THREE.Color(0x9ea6a3);
const scene = new THREE.Scene();
scene.background = FOG;
scene.fog = new THREE.Fog(FOG, 80, 520);
const camera = new THREE.PerspectiveCamera(50, W / H, 2, 1400);

const U = { uT: { value: 0 }, uFogC: { value: FOG }, uFogN: { value: 80 }, uFogF: { value: 520 },
  uSun: { value: new THREE.Vector3(-0.45, 0.78, 0.42).normalize() },
  uPx: { value: H * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(25))) } };

/* lights */
scene.add(new THREE.HemisphereLight(0xe3eaec, 0x8c8a82, 1.2));
const sun = new THREE.DirectionalLight(0xfff1dc, 1.9);
sun.position.copy(U.uSun.value).multiplyScalar(120);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -85, right: 85, top: 85, bottom: -85, near: 10, far: 320 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3;
sun.target.position.set(0, 0, 8);
scene.add(sun, sun.target);

/* ------------------------- procedural textures ------------------------- */
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function speckle(g, w, h, n, a) {
  for (let i = 0; i < n; i++) { const v = rnd() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${rnd() * a})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
}
function stoneTexture(base, rows = 16, mortar = '#3f3a33') {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = mortar; g.fillRect(0, 0, w, h);
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const n = 4 + Math.floor(rnd() * 3); const ws = Array.from({ length: n }, () => 0.6 + rnd()); const sum = ws.reduce((a, b) => a + b);
      let x = rnd() * 40;
      for (let i = 0; i < n; i++) {
        const bw = ws[i] / sum * w; const v = (rnd() - 0.5) * 34;
        const col = `rgb(${base[0] + v | 0},${base[1] + v * 0.95 | 0},${base[2] + v * 0.85 | 0})`;
        for (const ox of [-w, 0, w]) {
          g.fillStyle = col; g.fillRect(x + ox + 2, r * rh + 2, bw - 4, rh - 4);
          g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + ox + 2, r * rh + 2, bw - 4, 2);
          g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x + ox + 2, r * rh + rh - 4, bw - 4, 2);
        }
        x += bw;
      }
    }
    speckle(g, w, h, 9000, 0.10);
    for (let i = 0; i < 40; i++) { const gr = g.createLinearGradient(0, 0, 0, 120); const x = rnd() * w, y = rnd() * h;
      g.fillStyle = `rgba(30,35,25,${rnd() * 0.09})`; g.fillRect(x, y, 2 + rnd() * 5, 30 + rnd() * 100); }
  });
}
const texStone = stoneTexture([132, 120, 104]);
const texStoneLight = stoneTexture([150, 143, 130], 12, '#5d574d');
const texPlaza = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#8a857a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = 142 + (rnd() - 0.5) * 18; g.fillStyle = `rgb(${v},${v - 3},${v - 9})`; g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); }
  speckle(g, w, h, 6000, 0.12);
});
const texFacade = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#a3a39c'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 5000, 0.12);
  for (const [x, y] of [[34, 22], [162, 22], [34, 150], [162, 150]]) {
    g.fillStyle = 'rgba(60,60,55,0.35)'; g.fillRect(x - 3, y - 3, 56, 70);
    g.fillStyle = '#1d2226'; g.fillRect(x, y, 50, 62);
    g.fillStyle = 'rgba(120,140,155,0.25)'; g.fillRect(x + 3, y + 3, 20, 56);
    g.fillStyle = '#c9c9c1'; g.fillRect(x - 4, y + 62, 58, 5);
    g.fillStyle = 'rgba(40,40,30,0.12)'; g.fillRect(x + 8, y + 67, 30, 40 + rnd() * 20);
  }
  g.fillStyle = 'rgba(50,50,45,0.25)'; g.fillRect(0, h - 6, w, 6); g.fillRect(0, 126, w, 4);
});
const texConcrete = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8f9291'; g.fillRect(0, 0, w, h); speckle(g, w, h, 9000, 0.18);
  for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(50,45,35,${rnd() * 0.12})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 30, 5 + rnd() * 14, rnd() * 3, 0, 7); g.fill(); }
});
const texCorr = canvasTex(256, 256, (g, w, h) => {
  for (let x = 0; x < w; x++) { const s = Math.sin(x / w * Math.PI * 2 * 12); const v = 200 + s * 45; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, h); }
  for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(35,25,20,${0.15 + rnd() * 0.35})`; const x = rnd() * w; const y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6 + rnd() * 16, y - 4 - rnd() * 8); g.lineTo(x + 14 + rnd() * 18, y + 10 + rnd() * 14); g.fill(); }
  speckle(g, w, h, 3000, 0.1);
});
const texSlate = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#4f5a74'; g.fillRect(0, 0, w, h);
  for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) { const v = (rnd() - 0.5) * 28; g.fillStyle = `rgb(${72 + v | 0},${84 + v | 0},${112 + v | 0})`; g.fillRect(c * 16 + (r % 2) * 8 + 1, r * 16 + 1, 14, 14); }
  speckle(g, w, h, 3000, 0.12);
});
function pv(ix, iy, P) { ix = ((ix % P) + P) % P; iy = ((iy % P) + P) % P; return hash2(ix + 3.1, iy + 7.7); }
function pfbm(u, v) { let a = 0.5, sum = 0, P = 4; for (let o = 0; o < 5; o++) { const x = u * P, y = v * P, ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  sum += a * lerp(lerp(pv(ix, iy, P), pv(ix + 1, iy, P), fx), lerp(pv(ix, iy + 1, P), pv(ix + 1, iy + 1, P), fx), fy); P *= 2; a *= 0.5; } return sum; }
const texDetail = canvasTex(256, 256, (g, w, h) => {
  const im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = 150 + (pfbm(x / w, y / h) - 0.5) * 110 + (rnd() - 0.5) * 22; const i = (y * w + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
});
const cloudTexes = [0, 1, 2].map(k => canvasTex(256, 256, (g, w, h) => {
  const im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x / w - 0.5) * 2, dy = (y / h - 0.5) * 2, d = Math.hypot(dx, dy);
    const n = fbm(x * 0.022 + k * 40, y * 0.022 + k * 11, 5);
    const a = clamp(1 - d, 0, 1); const v = Math.pow(a, 1.1) * clamp((n - 0.2) * 2.3, 0, 1);
    const i = (y * w + x) * 4; im.data[i] = 245; im.data[i + 1] = 244; im.data[i + 2] = 240; im.data[i + 3] = clamp(v * 255, 0, 255);
  }
  g.putImageData(im, 0, 0);
}, false));

/* box UV helper: world-sized tiling on a BoxGeometry */
function boxUV(geo, w, h, d, tile) {
  const uv = geo.attributes.uv; const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile); }
  return geo;
}
const mat = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.95, metalness: 0 }, o));
function mesh(geo, m, x = 0, y = 0, z = 0, cast = true) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; return o; }

/* ------------------------------- terrain ------------------------------- */
{
  const SX = 420, SZ = 440, NX = 330, NZ = 420, CZ = -120;
  const geo = new THREE.PlaneGeometry(SX, SZ, NX, NZ); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, CZ);
  const p = geo.attributes.position; const col = new Float32Array(p.count * 3); const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); const y = ground(x, z); p.setY(i, y);
    const e = 1.2, sl = Math.hypot(ground(x + e, z) - ground(x - e, z), ground(x, z + e) - ground(x, z - e)) / (2 * e);
    const n = fbm(x * 0.05, z * 0.05, 4), n2 = fbm(x * 0.4, z * 0.4, 3);
    const mt = sstep(2, 30, Math.max(0, -80 - z) + Math.max(0, Math.abs(x) - 70));
    // plain: wet mud ; mountain: pale grey-green scree
    const mud = [0.36 + n2 * 0.06, 0.32 + n2 * 0.05, 0.28 + n2 * 0.04];
    const rock = [0.56 + n * 0.14, 0.59 + n * 0.14, 0.56 + n * 0.12];
    const rr = sstep(0.55, 1.1, sl); const dark = [0.42, 0.44, 0.42];
    c.setRGB(lerp(mud[0], lerp(rock[0], dark[0], rr), mt), lerp(mud[1], lerp(rock[1], dark[1], rr), mt), lerp(mud[2], lerp(rock[2], dark[2], rr), mt));
    // scoured channel on the slope
    const s = Math.max(0, -80 - z), dx = Math.abs(x - CH(z)), w = 5 + s * 0.05;
    const ch = (1 - sstep(w * 0.9, w * 1.7, dx)) * sstep(0, 10, s) * 0.8;
    c.r = lerp(c.r, 0.62, ch * 0.5); c.g = lerp(c.g, 0.53, ch * 0.5); c.b = lerp(c.b, 0.42, ch * 0.5);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 40, uv.getY(i) * 40);
  const m = mat({ vertexColors: true, map: texDetail, roughness: 1 });
  const t = new THREE.Mesh(geo, m); t.receiveShadow = true; scene.add(t);
}

/* -------------------------------- temple ------------------------------- */
const temple = new THREE.Group(); scene.add(temple);
{
  const stone = (w, h, d, t = texStone, tile = 5) => [mat({ map: t }), boxUV(new THREE.BoxGeometry(w, h, d), w, h, d, tile)];
  const add = (w, h, d, x, y, z, t, tile) => { const [m, g] = stone(w, h, d, t, tile); const o = mesh(g, m, x, y, z); temple.add(o); return o; };
  // plaza + plinth
  const plaza = mesh(boxUV(new THREE.BoxGeometry(40, 0.5, 38), 40, 0.5, 38, 8), mat({ map: texPlaza }), 0, -0.05, 2, false);
  { const g = plaza.geometry; const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.9, uv.getY(i) * 0.9); } temple.add(plaza);
  add(19.4, 1.2, 20.6, 0, 0.2, 0.5, texStoneLight, 6);
  add(18.2, 0.5, 19.4, 0, 1.05, 0.5, texStone, 6);
  add(17.0, 0.4, 18.2, 0, 1.5, 0.5, texStoneLight, 6);
  for (let i = 0; i < 5; i++) add(6.2 + (4 - i) * 0.25, 0.34, 0.9, 0, 0.17 + i * 0.34 - 0.0, 11.4 + (4 - i) * 0.9 - 2.6, texStoneLight, 4);
  const Y0 = 1.7;
  // mandapa (hall)
  const HW = 10, HD = 10.5, HH = 6.6, HZ = 3.6;
  add(HW, HH, HD, 0, Y0 + HH / 2, HZ, texStone, 4.5);
  add(HW + 0.5, 0.45, HD + 0.5, 0, Y0 + HH - 0.1, HZ, texStoneLight, 4);   // cornice
  add(HW + 0.4, 0.5, HD + 0.4, 0, Y0 + 0.25, HZ, texStoneLight, 4);       // base moulding
  // gable triangle fill
  const gabH = 3.0;
  for (const sz of [1, -1]) {
    const sh = new THREE.Shape(); sh.moveTo(-HW / 2, 0); sh.lineTo(HW / 2, 0); sh.lineTo(0, gabH); sh.closePath();
    const g = new THREE.ShapeGeometry(sh); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4.5, uv.getY(i) / 4.5);
    const o = mesh(g, mat({ map: texStone, side: THREE.DoubleSide }), 0, Y0 + HH + 0.12, HZ + sz * (HD / 2 + 0.01)); temple.add(o);
  }
  // slate roof
  const ang = Math.atan2(gabH + 0.35, HW / 2 + 0.7), sl = Math.hypot(HW / 2 + 0.7, gabH + 0.35);
  const roofMat = mat({ map: texSlate, roughness: 0.75, metalness: 0.1 });
  for (const s of [1, -1]) {
    const g = new THREE.BoxGeometry(sl + 0.1, 0.32, HD + 1.6); boxUV(g, (sl) / 1.6, 0.4, (HD + 1.6) / 1.6, 4);
    const r = mesh(g, roofMat, s * (HW / 4 + 0.35), Y0 + HH + (gabH + 0.35) / 2 + 0.05, HZ); r.rotation.z = -s * ang; temple.add(r);
  }
  add(0.5, 0.35, HD + 1.7, 0, Y0 + HH + gabH + 0.38, HZ, texStoneLight, 3); // ridge
  // doorway + windows + rosette (front, +z)
  const dark = mat({ color: 0x1a130e, roughness: 1 });
  const fz = HZ + HD / 2;
  temple.add(mesh(new THREE.BoxGeometry(2.8, 4.4, 0.5), mat({ map: texStoneLight }), 0, Y0 + 2.2, fz + 0.05));
  temple.add(mesh(new THREE.BoxGeometry(2.0, 3.7, 0.6), dark, 0, Y0 + 1.85, fz + 0.12, false));
  const door = mesh(new THREE.BoxGeometry(1.7, 3.4, 0.2), mat({ color: 0x4a2f1e }), 0, Y0 + 1.75, fz + 0.4, false); temple.add(door);
  for (const sx of [-1, 1]) {
    temple.add(mesh(new THREE.BoxGeometry(1.35, 1.9, 0.3), mat({ map: texStoneLight }), sx * 3.5, Y0 + 3.6, fz + 0.05, false));
    temple.add(mesh(new THREE.BoxGeometry(0.95, 1.5, 0.35), dark, sx * 3.5, Y0 + 3.6, fz + 0.1, false));
    for (const sz of [-1, 1]) temple.add(mesh(new THREE.BoxGeometry(0.3, 1.2, 0.9), dark, sx * HW / 2, Y0 + 3.6, HZ + sz * 2.6, false));
  }
  const ring = mesh(new THREE.TorusGeometry(0.85, 0.12, 8, 24), mat({ map: texStoneLight }), 0, Y0 + HH + 1.1, fz + 0.1, false); temple.add(ring);
  temple.add(mesh(new THREE.CircleGeometry(0.74, 24), dark, 0, Y0 + HH + 1.1, fz + 0.06, false));
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI; const b = mesh(new THREE.BoxGeometry(1.4, 0.07, 0.07), mat({ map: texStoneLight }), 0, Y0 + HH + 1.1, fz + 0.2, false); b.rotation.z = a; temple.add(b); }
  // sanctum tower (shikhara): square-section lathe with ledges
  const TZ = -3.6, TB = 5.1;
  const prof = []; const N = 26;
  for (let i = 0; i <= N; i++) { const u = i / N; const r = lerp(TB, 3.05, Math.pow(u, 0.82)) + Math.sin(u * 3.1) * 0.12; const y = Y0 + u * 14.2;
    prof.push(new THREE.Vector2(r + 0.28, y)); prof.push(new THREE.Vector2(r - 0.02, y + 14.2 / N * 0.45)); }
  const tg = new THREE.LatheGeometry(prof, 4); tg.rotateY(Math.PI / 4);
  { const uv = tg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 6); }
  const tower = mesh(tg, mat({ map: texStone, side: THREE.DoubleSide }), 0, 0, TZ); temple.add(tower);
  const topY = Y0 + 14.2;
  const neck = mesh(boxUV(new THREE.BoxGeometry(4.3, 1.5, 4.3), 4.3, 1.5, 4.3, 2.2), mat({ map: texStoneLight }), 0, topY + 0.7, TZ); temple.add(neck);
  for (const a of [0, 1, 2, 3]) { const o = mesh(new THREE.BoxGeometry(2.6, 0.75, 0.2), mat({ color: 0x5a3b26 }), 0, topY + 0.8, TZ, false); o.rotation.y = a * Math.PI / 2; o.translateZ(2.18); temple.add(o);
    for (let k = -2; k <= 2; k++) { const p = mesh(new THREE.BoxGeometry(0.08, 0.75, 0.1), mat({ color: 0xc9b99a }), 0, topY + 0.8, TZ, false); p.rotation.y = a * Math.PI / 2; p.translateX(k * 0.5); p.translateZ(2.3); temple.add(p); } }
  temple.add(mesh(new THREE.BoxGeometry(5.4, 0.28, 5.4), mat({ map: texStoneLight }), 0, topY + 1.55, TZ));
  const canopy = mesh(new THREE.ConeGeometry(4.6, 2.6, 4), roofMat, 0, topY + 1.7 + 1.3, TZ); canopy.rotation.y = Math.PI / 4; temple.add(canopy);
  temple.add(mesh(new THREE.CylinderGeometry(0.25, 0.32, 0.8, 12), mat({ color: 0xcaa84a, metalness: 0.6, roughness: 0.4 }), 0, topY + 4.4, TZ, false));
  temple.add(mesh(new THREE.SphereGeometry(0.34, 14, 10), mat({ color: 0xd9b445, metalness: 0.7, roughness: 0.35 }), 0, topY + 4.95, TZ, false));
  temple.add(mesh(new THREE.ConeGeometry(0.14, 0.7, 8), mat({ color: 0xd9b445, metalness: 0.7, roughness: 0.35 }), 0, topY + 5.5, TZ, false));
}

/* ------------------------------- town ---------------------------------- */
const buildings = [];
{
  const roofCols = [0x3b64b5, 0x3b64b5, 0x3f9e5c, 0xb24d3d, 0x9aa1a3, 0x2f55a0];
  function makeBuilding(w, h, d) {
    const g = new THREE.Group();
    const tint = 0.82 + rnd() * 0.25;
    const facade = mat({ map: texFacade, color: new THREE.Color(tint, tint, tint * 0.98) });
    const top = mat({ map: texConcrete });
    const geo = boxUV(new THREE.BoxGeometry(w, h, d), w, h, d, 6);
    const body = new THREE.Mesh(geo, [facade, facade, top, top, facade, facade]); body.position.y = h / 2; body.castShadow = body.receiveShadow = true; g.add(body);
    if (rnd() < 0.5) { // flat roof with parapet
      const pm = mat({ map: texConcrete, color: 0xcfd2d0 });
      for (const [bw, bd, px, pz] of [[w, 0.4, 0, d / 2 - 0.2], [w, 0.4, 0, -d / 2 + 0.2], [0.4, d, w / 2 - 0.2, 0], [0.4, d, -w / 2 + 0.2, 0]]) g.add(mesh(new THREE.BoxGeometry(bw, 0.8, bd), pm, px, h + 0.4, pz));
      if (rnd() < 0.5) g.add(mesh(new THREE.BoxGeometry(2, 1.6, 2), mat({ map: texConcrete }), (rnd() - 0.5) * (w - 4), h + 0.8, (rnd() - 0.5) * (d - 4)));
    } else { // corrugated gable roof
      const rc = roofCols[Math.floor(rnd() * roofCols.length)]; const m = mat({ map: texCorr, color: rc, roughness: 0.6, metalness: 0.25 });
      const alongX = w > d; const span = alongX ? d : w, len = alongX ? w : d; const rise = span * 0.18, sl = Math.hypot(span / 2 + 0.5, rise), a = Math.atan2(rise, span / 2 + 0.5);
      for (const s of [1, -1]) {
        const gg = new THREE.BoxGeometry(sl, 0.18, len + 0.8); boxUV(gg, sl / 2, 0.2, (len + 0.8) / 2, 2);
        const r = mesh(gg, m, 0, 0, 0); const grp = new THREE.Group(); grp.add(r); r.position.set(s * (span / 4 + 0.15), h + rise / 2 + 0.05, 0); r.rotation.z = -s * a;
        if (!alongX) grp.rotation.y = 0; else grp.rotation.y = Math.PI / 2;
        g.add(grp);
      }
    }
    return g;
  }
  function row(z0, xs, depthRange) {
    let x = -66;
    while (x < 66) {
      const w = R(8, 14), d = R(depthRange[0], depthRange[1]), h = R(6.5, 13.5);
      const cx = x + w / 2, cz = z0 + R(-1.5, 1.5);
      const nearTemple = Math.abs(cx) - w / 2 < 22 && cz < 17 && cz > -20;
      if (!nearTemple) {
        const b = makeBuilding(w, h, d); b.position.set(cx, ground(cx, cz), cz); b.rotation.y = R(-0.04, 0.04); scene.add(b);
        const tHit = tFrontAt(cx, cz - d / 2);
        buildings.push({ g: b, tHit, x: cx, z: cz, h, d, w, sx: R(-1, 1), ry: R(-0.6, 0.6), base: b.position.y });
      }
      x += w + R(3, 6);
    }
  }
  row(-3, 0, [8, 11]); row(13, 0, [9, 12]); row(29, 0, [9, 12]);
}

/* debris: shattered roofs, slabs, logs — lie on the ground until flood arrives */
const debris = [];
{
  const cols = [0x3b64b5, 0x3f9e5c, 0xb24d3d, 0xb9bfc1, 0x8d8780, 0x7a5a3e, 0xa5a9a6];
  const gbox = new THREE.BoxGeometry(1, 1, 1);
  const mats = cols.map((c, i) => mat({ map: i < 4 ? texCorr : texConcrete, color: c, roughness: 0.7 }));
  for (let i = 0; i < 150; i++) {
    const k = Math.floor(rnd() * cols.length); const big = rnd() < 0.18;
    const sx = big ? R(3.5, 6.5) : R(1.3, 4), sy = k >= 4 ? R(0.4, 1.2) : R(0.12, 0.28), sz = big ? R(3, 5.5) : R(1.1, 3.4);
    const x = R(-62, 62), z = R(-34, 30);
    if (Math.abs(x) < 11 && z > -12 && z < 12) continue;
    const o = new THREE.Mesh(gbox, mats[k]); o.scale.set(sx, sy, sz); o.castShadow = o.receiveShadow = true; scene.add(o);
    const rest = new THREE.Euler(R(-0.35, 0.35), R(0, 6.28), R(-0.35, 0.35));
    debris.push({ o, x, z, tp: tFrontAt(x, z), k: R(0.72, 0.97), rest, spin: new THREE.Vector3(R(-1.5, 1.5), R(-1, 1), R(-1.5, 1.5)), sy });
  }
}

/* ------------------------------- water --------------------------------- */
const WATER_COMMON = /* glsl */`
uniform float uT;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.7); a*=.5;} return s; }
float fbm3(vec2 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.7); a*=.5;} return s; }
float zFront(float t){ return -38.+7.2*t+0.15*t*t; }
float wob(float x,float t){ return 5.*sin(x*.07+1.3)+3.*sin(x*.13+4.1)+1.5*sin(x*.29+2.2)+1.2*sin(x*.21+t*.9); }
float CH(float z){ return 26.-0.08*(z+72.); }
// returns water depth; f = distance behind the front; chan = channel mask
float waterDepth(vec2 p, out float f, out float chan, out float tf){
  float x=p.x, z=p.y;
  float scal = 1.1*sin(x*.9+uT*1.3)*sin(x*.37-uT*.7);
  f = zFront(uT)+wob(x,uT)+scal - z;
  float valley = 1.-smoothstep(52.,74.,abs(x));
  float zmask = smoothstep(-80.,-62.,z);
  float Hmax = 4.6+3.6*smoothstep(2.5,8.,uT);
  float face = smoothstep(0.,1.4,f);
  float body = 3.3*face + (Hmax-3.3)*smoothstep(0.,18.,f);
  float head = 1.6*exp(-pow((f-2.5)/2.2,2.))*face;
  float turb = (fbm3(vec2(x*.3, z*.3-uT*3.))-.5)*1.5*smoothstep(0.,10.,f);
  float d = (body+head+turb)*valley*zmask;
  tf = 0.;
  // temple: calm lee, bow wave upstream, flow squeezed at the flanks
  float lee = exp(-pow(x/(8.+.2*max(z,0.)),2.))*smoothstep(8.,11.,z)*(1.-smoothstep(11.,30.,z));
  d *= 1. - .5*lee*smoothstep(0.,8.,f);
  float bow = exp(-pow(x/10.,2.))*smoothstep(-18.,-9.5,z)*(1.-smoothstep(-9.5,-6.,z));
  d += 2.6*bow*smoothstep(1.,7.,f)*(0.8+0.4*sin(uT*5.+x*.7));
  float flank = exp(-pow((abs(x)-11.5)/2.5,2.))*(1.-smoothstep(-8.,9.,abs(z+0.5)*1.0))*smoothstep(0.,6.,f);
  d += 0.9*flank;
  // stream down the gorge
  float s = max(0.,-80.-z); float w = 5.+s*.05; float dx = abs(x-CH(z));
  chan = (1.-smoothstep(w*.32,w*.6,dx))*smoothstep(0.,6.,s);
  float stream = (0.9+0.3*sin(z*.4-uT*5.))*chan;
  return max(d, stream);
}`;
const waterMat = new THREE.ShaderMaterial({
  uniforms: U,
  vertexShader: WATER_COMMON + /* glsl */`
  attribute float gy;
  varying float vD; varying float vF; varying float vChan; varying vec3 vW; varying float vFog;
  void main(){
    float f, chan, tf; vec2 p = vec2(position.x, position.z);
    float d = waterDepth(p,f,chan,tf);
    vec3 pos = vec3(position.x, gy + d + 0.05, position.z);
    // bore turbulence: choppy lumps near the front
    float chop = (fbm3(vec2(p.x*.5+uT*.5, p.y*.5-uT*4.))-.5)*1.7*exp(-max(f,0.)/9.)*step(0.05,d);
    pos.y += chop;
    vD=d; vF=f; vChan=chan; vW=pos;
    vec4 mv = modelViewMatrix*vec4(pos,1.); vFog=-mv.z;
    gl_Position = projectionMatrix*mv;
  }`,
  fragmentShader: WATER_COMMON + /* glsl */`
  uniform vec3 uFogC; uniform float uFogN, uFogF; uniform vec3 uSun;
  varying float vD; varying float vF; varying float vChan; varying vec3 vW; varying float vFog;
  float rectDist(vec2 p, vec2 h){ vec2 q=abs(p)-h; return length(max(q,0.))+min(max(q.x,q.y),0.); }
  void main(){
    if (vD < 0.06) discard;
    vec2 p = vW.xz;
    float sp = 9.0;
    // elongated streaks along the flow + ripple field
    float streak = fbm(vec2(p.x*.55, (p.y-uT*sp)*.11));
    float streak2 = fbm(vec2(p.x*1.3+7., (p.y-uT*sp*1.1)*.25));
    float rip = fbm(vec2(p.x*1.1, (p.y-uT*sp)*1.1+uT*.5));
    float e=.07;
    float rx = fbm(vec2((p.x+e)*1.1,(p.y-uT*sp)*1.1+uT*.5)) - rip;
    float rz = fbm(vec2(p.x*1.1,(p.y+e-uT*sp)*1.1+uT*.5)) - rip;
    vec3 N = normalize(vec3(-rx/e*0.45, 1., -rz/e*0.45));
    // large swell normals
    float sw = fbm3(vec2(p.x*.12,(p.y-uT*sp*.8)*.06));
    N = normalize(N + vec3((sw-.5)*.5, 0., (fbm3(vec2(p.x*.12+9.,(p.y-uT*sp*.8)*.06))-.5)*.5));
    vec3 V = normalize(cameraPosition - vW);
    vec3 L = uSun;
    // palette: grey-brown silt
    vec3 deep = vec3(.10,.078,.058), shallow = vec3(.30,.25,.20);
    vec3 col = mix(deep, shallow, smoothstep(.25,.85,streak*.7+streak2*.45));
    col *= .82 + .36*smoothstep(.3,.7,rip);
    col = mix(col, vec3(.52,.43,.33)*(.7+.6*streak), vChan*.8);
    float diff = max(dot(N,L),0.)*.4+.42;
    col *= diff;
    // sky reflection + sun glints (the sparkly highlights on the flood)
    float fres = pow(1.-max(dot(N,V),0.),3.);
    col = mix(col, vec3(.55,.58,.58), fres*.25);
    vec3 H = normalize(L+V);
    float spec = pow(max(dot(N,H),0.), 90.);
    float gl1 = vn(p*vec2(3.,1.2)+vec2(0.,-uT*sp*1.6)) * vn(p*vec2(4.7,2.1)+vec2(3.,-uT*sp*2.3));
    float glint = pow(smoothstep(.34,.62,gl1),3.) * (.25 + spec*4.);
    col += vec3(1.,.97,.9)*(spec*.5 + glint*.55);
    // foam: leading edge, turbulence ropes, temple impact
    float front = exp(-max(vF,0.)/4.2);
    float foamN = fbm(vec2(p.x*.9, p.y*.9 - uT*3.));
    float foam = front*smoothstep(.22,.62,foamN+front*.5) ;
    float rope = vn(vec2(p.x*1.5, 3.+floor(uT*.0))) ; float rope2 = vn(vec2(p.x*.7+9., (p.y-uT*sp)*.05));
    foam += pow(rope,2.5)*exp(-max(vF,0.)/6.)*smoothstep(.4,.7,rope2)*.8*smoothstep(0.,1.,vF);
    foam += smoothstep(.66,.86,streak*.55+rip*.55)*.08*smoothstep(0.,8.,vF);
    float td = rectDist(p-vec2(0.,.5), vec2(9.7,10.3));
    foam += exp(-pow((td-.6)/1.4,2.))*step(0.,td)*smoothstep(.45,.75,foamN+.1)*smoothstep(0.,2.,vF)*.6;
    float rb = rectDist(p-vec2(0.,-3.6), vec2(5.4,5.4));
    foam += exp(-pow((rb-.5)/1.3,2.))*step(0.,rb)*smoothstep(.45,.75,foamN+.1)*smoothstep(0.,2.,vF)*.5;
    foam *= (1.-vChan*.5);
    foam = clamp(foam,0.,1.);
    col = mix(col, vec3(.88,.88,.85), foam*.85);
    // edge of the water on the ground: dark wet rim
    col *= mix(.55,1., smoothstep(.06,.5,vD));
    float fg = smoothstep(uFogN,uFogF,vFog);
    col = mix(col, uFogC, fg);
    gl_FragColor = vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
});
function waterMesh(x0, x1, z0, z1, res) {
  const nx = Math.round((x1 - x0) / res), nz = Math.round((z1 - z0) / res);
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = g.attributes.position; const gy = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) gy[i] = ground(p.getX(i), p.getZ(i));
  g.setAttribute('gy', new THREE.BufferAttribute(gy, 1));
  const m = new THREE.Mesh(g, waterMat); m.frustumCulled = false; scene.add(m);
}
waterMesh(-84, 84, -100, 80, 0.4);
waterMesh(0, 96, -300, -100, 0.9);

/* ---------------------------- mist / dust ------------------------------ */
const mist = [];
{
  for (let i = 0; i < 200; i++) {
    const big = i < 70;
    const m = new THREE.SpriteMaterial({ map: cloudTexes[i % 3], transparent: true, depthWrite: false, opacity: 0.2, color: new THREE.Color().setHSL(0.1, 0.06, R(0.78, 0.93)), fog: false, rotation: R(0, 6.28) });
    const s = new THREE.Sprite(m); scene.add(s);
    mist.push({ s, ox: R(-80, 80), oz: R(-34, 12), oy: R(2, big ? 14 : 22), size: big ? R(36, 70) : R(16, 34), ph: R(0, 6.28), op: R(0.03, 0.09) * (big ? 1 : 0.9), vx: R(-0.6, 0.6), rise: R(0.5, 2.2) });
  }
  for (let i = 0; i < 40; i++) { // dust pall hanging over the slope base
    const m = new THREE.SpriteMaterial({ map: cloudTexes[i % 3], transparent: true, depthWrite: false, opacity: 0.2, color: 0xdedbd2, fog: false, rotation: R(0, 6.28) });
    const s = new THREE.Sprite(m); scene.add(s);
    mist.push({ s, static: true, ox: R(-30, 90), oz: R(-110, -60), oy: R(8, 40), size: R(40, 90), ph: R(0, 6.28), op: R(0.05, 0.1), vx: R(-0.5, 0.5), rise: 0 });
  }
}

/* ------------------------------- spray --------------------------------- */
function sprayPoints(n, mode) {
  const g = new THREE.BufferGeometry();
  const a = new Float32Array(n * 4), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 4] = rnd(); a[i * 4 + 1] = rnd(); a[i * 4 + 2] = rnd(); a[i * 4 + 3] = rnd(); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.BufferAttribute(a, 4));
  const m = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uMode: { value: mode }, uHit: { value: tFrontAt(0, -10.3) } }, U),
    transparent: true, depthWrite: false,
    vertexShader: WATER_COMMON + /* glsl */`
    attribute vec4 aR; uniform float uMode, uHit, uPx; varying float vA; varying float vFog;
    void main(){
      float life = 1.0+1.7*aR.x; float ph = aR.y*life;
      float k = floor((uT+ph)/life); float ts = k*life-ph; float age = uT-ts;
      vec3 p0, v; float live = 1.;
      if (uMode < .5) {                       // bore spray
        float x0 = (aR.z-.5)*120.; float tt=max(ts,0.);
        p0 = vec3(x0, 3.2+aR.w*1.5, zFront(tt)+wob(x0,tt)+(aR.x*7.-3.));
        v = vec3((aR.w-.5)*5., 4.+9.*fract(aR.z*17.3+aR.y*3.1)*fract(aR.w*13.7), 6.+6.*aR.w*aR.x);
        if (ts < 0.) live = 0.;
        float vm = 1.-smoothstep(52.,72.,abs(x0)); live *= vm;
      } else {                                // temple impact splash
        float sel = aR.z;
        if (sel < .55) { p0 = vec3((aR.w-.5)*17., 2.4, -10.6 + aR.x*.8); v = vec3((aR.w-.5)*5., 7.+11.*aR.x*aR.y, 1.5+3.*aR.y); }
        else { float sd = sel<.775 ? -1. : 1.; p0 = vec3(sd*10.2, 2.4, (aR.w-.5)*17.); v = vec3(sd*(2.+5.*aR.x), 5.+8.*aR.y*aR.x, 4.+4.*aR.y); }
        if (ts < uHit) live = 0.;
      }
      vec3 pos = p0 + v*age + vec3(0.,-6.5*age*age*.5,0.);
      float gone = step(pos.y, 2.4);
      live *= 1.-gone;
      vA = live*smoothstep(0.,.15,age)*(1.-smoothstep(.55,1.,age/life));
      vec4 mv = modelViewMatrix*vec4(pos,1.);
      vFog = -mv.z;
      float sz = (uMode<.5? .2 : .34) * (.5+aR.w) * (1.+age*1.4);
      gl_PointSize = max(sz*uPx/(-mv.z), 1.);
      gl_Position = projectionMatrix*mv;
    }`,
    fragmentShader: `
    varying float vA; varying float vFog; uniform vec3 uFogC; uniform float uFogN,uFogF;
    void main(){ vec2 c=gl_PointCoord-.5; float d=length(c); float a=smoothstep(.5,.1,d)*vA*.3; if(a<.01) discard;
      vec3 col = mix(vec3(.95,.95,.93), uFogC, smoothstep(uFogN,uFogF,vFog)); gl_FragColor=vec4(col,a); }`,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; scene.add(p); return p;
}
sprayPoints(4000, 0);
sprayPoints(2600, 1);

/* ------------------------------ camera --------------------------------- */
function placeCamera(t) {
  const u = sstep(0, 8, t) * 0.85 + 0.15 * (t / 8);
  const D = lerp(122, 62, u), pitch = THREE.MathUtils.degToRad(lerp(34, 29, u));
  const tx = lerp(1.5, 0.5, u), ty = lerp(2, 7, u), tz = lerp(-24, -3, u);
  const hit = sstep(3.8, 4.4, t) * (1 - sstep(4.4, 6.2, t));
  const sh = hit * 0.18 + 0.05;
  camera.position.set(tx + lerp(-4, 3, u) + Math.sin(t * 7.1) * 0.06 * sh * 4, ty + D * Math.sin(pitch) + Math.sin(t * 9.3) * 0.12 * sh * 4, tz + D * Math.cos(pitch));
  camera.lookAt(tx, ty, tz);
}

/* ----------------------------- animation ------------------------------- */
const tmpE = new THREE.Euler();
function update(t) {
  U.uT.value = t;
  const zf = zFront(t);
  // buildings: stand until the bore reaches them, then tilt, shear off and are drowned
  for (const b of buildings) {
    const tau = t - b.tHit;
    if (tau <= 0) { b.g.visible = true; b.g.position.set(b.x, b.base, b.z); b.g.rotation.set(0, b.g.rotation.y, 0); b.g.rotation.x = 0; b.g.rotation.z = 0; if (tau > -0.5) { const s = (0.5 + tau) * 0.02; b.g.rotation.x = Math.sin(t * 40) * s; } continue; }
    const k = 1 - Math.exp(-tau * 1.4);
    b.g.visible = tau < 3.2;
    b.g.position.set(b.x + b.sx * 3 * k, b.base - 7 * (1 - Math.exp(-tau * 0.9)) - tau * 1.2, b.z + 9 * k + tau * 1.4);
    b.g.rotation.x = Math.min(1.35, tau * 1.1) * 0.9; b.g.rotation.z = b.ry * k;
  }
  // debris
  for (const d of debris) {
    const o = d.o; const tau = t - d.tp;
    if (tau <= 0) { o.position.set(d.x, ground(d.x, d.z) + d.sy * 0.5 + 0.05, d.z); o.rotation.copy(d.rest); continue; }
    const zz = d.z + d.k * (zf + wob(d.x, t) - d.z);
    const xx = d.x + Math.sin(t * 1.3 + d.x) * 0.8 * Math.min(1, tau);
    const dep = depthLow(xx, zz, t);
    o.position.set(xx, ground(xx, zz) + Math.max(dep, 0) - 0.15 + Math.sin(t * 3 + d.x * 0.7) * 0.18, zz);
    tmpE.set(d.rest.x + d.spin.x * tau * 0.6, d.rest.y + d.spin.y * tau * 0.5, d.rest.z + d.spin.z * tau * 0.6); o.rotation.copy(tmpE);
  }
  // mist rides the bore
  for (const m of mist) {
    const s = m.s;
    if (params.has('nomist')) { s.visible = false; continue; }
    if (m.static) { s.position.set(m.ox + Math.sin(t * 0.3 + m.ph) * 4 + m.vx * t, m.oy + Math.sin(t * 0.4 + m.ph) * 1.5, m.oz); s.scale.setScalar(m.size * (1 + 0.05 * Math.sin(t + m.ph))); s.material.opacity = m.op; continue; }
    const z = zf + m.oz + Math.sin(t * 0.8 + m.ph) * 2, x = m.ox + m.vx * t + Math.sin(t * 0.5 + m.ph) * 3;
    const behind = clamp(-m.oz / 34, 0, 1);
    s.position.set(x, m.oy + m.rise * t * 0.6 * 0.5 + Math.sin(t * 0.9 + m.ph) * 1.6 + 2.5 * behind, z);
    s.scale.setScalar(m.size * (0.9 + 0.1 * Math.sin(t * 0.7 + m.ph)) * (1 + 0.04 * t));
    s.material.opacity = m.op * (1 - sstep(60, 76, Math.abs(x)) ) * (0.75 + 0.25 * Math.sin(t * 1.1 + m.ph));
  }
  placeCamera(t);
  // HUD captions
  const cap = document.getElementById('cap');
  const txt = t < 2.7 ? 'दो हज़ार तेरह' : t < 5.2 ? 'आधी से ज़्यादा इमारतें' : 'सैलाब में मिट गई';
  if (cap.textContent !== txt) cap.textContent = txt;
}

function renderAt(t) { update(t); renderer.render(scene, camera); }
window.renderAt = renderAt;
window.__ready = true;

if (params.has('t')) { renderAt(parseFloat(params.get('t'))); }
else {
  let t0 = performance.now(); let paused = false, tcur = 0;
  addEventListener('keydown', e => { if (e.code === 'Space') paused = !paused; if (e.code === 'ArrowRight') tcur = Math.min(8, tcur + 0.25); if (e.code === 'ArrowLeft') tcur = Math.max(0, tcur - 0.25); });
  (function loop(now) {
    if (!paused) { tcur += (now - t0) / 1000; if (tcur > DURATION) tcur = 0; }
    t0 = now; renderAt(tcur); requestAnimationFrame(loop);
  })(performance.now());
}
