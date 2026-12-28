// Everything that stands still: roads, buildings, trees, lamps, signals and the sky.
import * as T from '../assets/three/three.min.js';
import { canvas, texture, paint, relief, leaves, weather, live, send } from './look.js';
import { P, N, HALF, WALK, EDGE, DIRS, MAP, lane, heading, seeded } from './engine.js';

// Collects coloured quads and boxes into one mesh, so the whole city takes only a few draw calls.
export class Build {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  quad(a, b, c, d, col, uv = [0, 0, 1, 1], shade) { // shade darkens single corners
    const A = new T.Vector3(...a), n = new T.Vector3(...b).sub(A).cross(new T.Vector3(...d).sub(A)).normalize(), k = new T.Color(col), [u0, v0, u1, v1] = uv, U = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], V = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...V[i]); this.n.push(n.x, n.y, n.z); this.u.push(...U[i]); const q = shade ? shade[i] : 1; this.c.push(k.r * q, k.g * q, k.b * q); }
    return this;
  }
  flat(x0, z0, x1, z1, y, col, s) { return this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col, s ? [x0 / s, -z1 / s, x1 / s, -z0 / s] : undefined); }
  // uv(w, h) returns how often the wall picture repeats
  walls(x, z, w, d, y0, y1, col, uv = () => [0, 0, 1, 1], low = 1) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, h = y1 - y0, S = [low, low, 1, 1];
    this.quad([a, y0, e], [b, y0, e], [b, y1, e], [a, y1, e], col, uv(w, h), S); this.quad([b, y0, c], [a, y0, c], [a, y1, c], [b, y1, c], col, uv(w, h), S);
    this.quad([b, y0, e], [b, y0, c], [b, y1, c], [b, y1, e], col, uv(d, h), S); this.quad([a, y0, c], [a, y0, e], [a, y1, e], [a, y1, c], col, uv(d, h), S); return this;
  }
  box(x, y, z, w, h, d, col) { this.walls(x, z, w, d, y, y + h, col); return this.flat(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y + h, col); }
  ledge(f, s0, s1, y0, y1, out, col, from = 0) { // a slab, sill, column or awning base standing out from a wall
    const p = (s, y, o) => [f.o[0] + f.t[0] * s + f.n[0] * o, y, f.o[1] + f.t[1] * s + f.n[1] * o], A = p(s0, y0, out), B = p(s1, y0, out), C = p(s1, y1, out), D = p(s0, y1, out), a = p(s0, y0, from), b = p(s1, y0, from), c = p(s1, y1, from), d = p(s0, y1, from);
    this.quad(A, B, C, D, col); this.quad(D, C, c, d, col); this.quad(a, b, B, A, col, undefined, [.6, .6, .6, .6]); this.quad(B, b, c, C, col, undefined, [.85, .85, .85, .85]); return this.quad(a, A, D, d, col, undefined, [.85, .85, .85, .85]);
  }
  add(g, col, m) { // any three.js shape
    if (m) g.applyMatrix4(m); const q = g.index ? g.toNonIndexed() : g, k = new T.Color(col), n = q.attributes.position.count; this.p.push(...q.attributes.position.array); this.n.push(...q.attributes.normal.array); this.u.push(...(q.attributes.uv?.array || new Float32Array(n * 2))); for (let i = 0; i < n; i++) this.c.push(k.r, k.g, k.b); return this;
  }
  areas() { // cut into nine parts of the city, so the parts out of view are skipped
    const parts = Array.from({ length: 9 }, () => new Build()), cell = v => Math.max(0, Math.min(2, Math.floor(v / EDGE * 3))); for (let i = 0; i < this.p.length; i += 9) { const q = parts[cell((this.p[i + 2] + this.p[i + 5] + this.p[i + 8]) / 3) * 3 + cell((this.p[i] + this.p[i + 3] + this.p[i + 6]) / 3)], u = i / 3 * 2; for (let k = 0; k < 9; k++) { q.p.push(this.p[i + k]); q.n.push(this.n[i + k]); q.c.push(this.c[i + k]); } for (let k = 0; k < 6; k++) q.u.push(this.u[u + k]); }
    return parts.filter(q => q.p.length).map(q => q.geometry());
  }
  geometry() { // shares repeated corners and packs the numbers small, so there is less to send and work through
    const { p, n, u, c } = this, count = p.length / 3, idx = new Uint32Array(count), from = []; // from[k]: which original corner became corner k
    const same = (a, b) => { const x = a * 3, y = b * 3; for (let k = 0; k < 3; k++) if (p[x + k] !== p[y + k] || n[x + k] !== n[y + k] || c[x + k] !== c[y + k]) return false; return u[a * 2] === u[b * 2] && u[a * 2 + 1] === u[b * 2 + 1]; };
    for (let i = 0; i < count; i++) { let k = from.length - 1; const stop = Math.max(0, from.length - 5); while (k >= stop && !same(from[k], i)) k--; if (k < stop) { k = from.length; from.push(i); } idx[i] = k; }
    const m = from.length, P3 = new Float32Array(m * 3), N4 = new Int8Array(m * 4), U2 = new Float32Array(m * 2), C4 = new Uint8Array(m * 4); from.forEach((i, k) => { for (let q = 0; q < 3; q++) { P3[k * 3 + q] = p[i * 3 + q]; N4[k * 4 + q] = Math.round(Math.max(-1, Math.min(1, n[i * 3 + q])) * 127); C4[k * 4 + q] = Math.round(Math.max(0, Math.min(1, c[i * 3 + q])) * 255); } U2[k * 2] = u[i * 2]; U2[k * 2 + 1] = u[i * 2 + 1]; C4[k * 4 + 3] = 255; });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P3, 3)); g.setAttribute('normal', new T.Int8BufferAttribute(N4, 4, true)); g.setAttribute('uv', new T.Float32BufferAttribute(U2, 2)); g.setAttribute('color', new T.Uint8BufferAttribute(C4, 4, true)); g.setIndex(m > 65535 ? new T.Uint32BufferAttribute(idx, 1) : new T.Uint16BufferAttribute(idx, 1)); return g;
  }
}
// the four walls of a box: start corner, direction along the wall, direction outwards, length
export const sides = (x, z, w, d) => [{ o: [x - w / 2, z + d / 2], t: [1, 0], n: [0, 1], L: w }, { o: [x + w / 2, z - d / 2], t: [-1, 0], n: [0, -1], L: w }, { o: [x + w / 2, z + d / 2], t: [0, -1], n: [1, 0], L: d }, { o: [x - w / 2, z - d / 2], t: [0, 1], n: [-1, 0], L: d }];
export const at = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry), new T.Vector3(sx, sy, sz));

// ---- painted walls ----
const GREY = v => `rgb(${v},${v},${v})`;
function facade(kind) { // 4 windows by 4 floors: colour, bumps, shine, and the windows lit for the night
  const r = seeded(kind.length * 91), Q = 128, cells = Array.from({ length: 16 }, () => r()), each = (c, f) => { for (let i = 0; i < 16; i++) { c.save(); c.translate((i % 4) * Q, (i >> 2) * Q); f(cells[i], i); c.restore(); } };
  const brick = (c, f) => { for (let y = 0; y < 64; y++) for (let x = 0; x < 26; x++) { f(x * 20 - (y % 2) * 10, y * 8, r()); } };
  const pane = kind === 'glass' ? [[3, 4, 57, 100], [67, 4, 58, 100]] : kind === 'modern' ? [[0, 26, 41, 66], [43, 26, 41, 66], [86, 26, 42, 66]] : [[32, 26, 30, 62], [66, 26, 30, 62]];
  const map = paint(1024, 1024, c => { c.scale(2, 2);
    c.fillStyle = { glass: '#5d6b77', brick: '#b9a894', modern: '#cfcac0' }[kind] || '#ddd5c6'; c.fillRect(0, 0, 512, 512);
    if (kind === 'brick') brick(c, (x, y, v) => { c.fillStyle = `hsl(${12 + v * 8} ${38 + v * 14}% ${32 + v * 13}%)`; c.fillRect(x + .8, y + .8, 18.400, 6.400); });
    else for (let i = 0; i < 900; i++) { c.fillStyle = r() < .5 ? '#0000000b' : '#ffffff0d'; c.fillRect(r() * 512, r() * 512, 4 + r() * 40, 1 + r() * 12); }
    if (kind === 'modern') for (let i = 0; i < 4; i++) { c.fillStyle = '#8d8a84'; c.fillRect(0, i * Q + 20, 512, 78); c.fillStyle = '#00000030'; c.fillRect(0, i * Q + 20, 512, 7); for (let x = 0; x < 512; x += 64) c.fillRect(x, i * Q + 98, 1, 50); }
    each(c, (v, i) => {
      if (kind !== 'glass' && kind !== 'modern') { c.fillStyle = kind === 'brick' ? '#d8cbb4' : '#f1ebdf'; c.fillRect(25, 18, 78, 76); c.fillStyle = '#00000038'; c.fillRect(30, 24, 68, 5); c.fillStyle = kind === 'brick' ? '#cfc2ab' : '#cbc2b2'; c.fillRect(21, 92, 86, 7); const g = c.createLinearGradient(0, 99, 0, 128); g.addColorStop(0, '#2b211836'); g.addColorStop(1, '#2b211800'); c.fillStyle = g; c.fillRect(24, 99, 80, 29); for (let s = 0; s < 5; s++) { c.fillStyle = '#2b21181c'; c.fillRect(26 + r() * 74, 99, 1 + r() * 3, 10 + r() * 24); } }
      pane.forEach(([x, y, w, h], k) => { const g = c.createLinearGradient(x, y, x + w * .4, y + h); g.addColorStop(0, '#3d5666'); g.addColorStop(.5, '#1d2c38'); g.addColorStop(1, '#101a22'); c.fillStyle = g; c.fillRect(x, y, w, h);
        if (v > .45 && kind !== 'glass') { c.fillStyle = ['#b9604f', '#c9ab62', '#6f927f', '#d9d2c2', '#8a93a8'][(i + k) % 5]; c.globalAlpha = .62; const cw = kind === 'modern' ? w : w * .42; c.fillRect(k % 2 ? x + w - cw : x, y, cw, kind === 'modern' ? h * (.2 + v * .4) : h); c.fillStyle = '#0003'; for (let q = 0; q < 4; q++) c.fillRect((k % 2 ? x + w - cw : x) + q * cw / 4, y, 1, kind === 'modern' ? h * (.2 + v * .4) : h); c.globalAlpha = 1; }
        c.strokeStyle = kind === 'glass' ? '#aebac3' : kind === 'modern' ? '#474b4f' : '#f7f3ea'; c.lineWidth = kind === 'glass' ? 1.200 : 2.500; c.strokeRect(x, y, w, h); if (kind === 'flat' || kind === 'brick') { c.beginPath(); c.moveTo(x, y + h * .32); c.lineTo(x + w, y + h * .32); c.stroke(); } });
      if (kind === 'glass') { c.fillStyle = '#27333d'; c.fillRect(0, 106, Q, 20); c.fillStyle = '#c4cdd4'; c.fillRect(0, 104, Q, 2.500); }
      if (kind === 'flat' && v < .4) { c.fillStyle = '#eceae4'; c.fillRect(46, 101, 36, 20); c.fillStyle = '#777d80'; c.beginPath(); c.arc(63, 111, 7.500, 0, 7); c.fill(); c.strokeStyle = '#c9cccd'; for (let q = 2; q < 8; q += 2.500) { c.beginPath(); c.arc(63, 111, q, 0, 7); c.stroke(); } }
    }); });
  const bump = relief(canvas(512, 512, c => { c.fillStyle = GREY(150); c.fillRect(0, 0, 512, 512); if (kind === 'brick') { c.fillStyle = GREY(110); c.fillRect(0, 0, 512, 512); brick(c, (x, y, v) => { c.fillStyle = GREY(140 + v * 25); c.fillRect(x + 1, y + 1, 18, 6); }); } else for (let i = 0; i < 2500; i++) { c.fillStyle = GREY(140 + r() * 20); c.fillRect(r() * 512, r() * 512, 2 + r() * 5, 2 + r() * 3); }
    if (kind === 'modern') for (let i = 0; i < 4; i++) { c.fillStyle = GREY(60); c.fillRect(0, i * Q + 20, 512, 78); }
    each(c, () => { if (kind === 'flat' || kind === 'brick') { c.fillStyle = GREY(215); c.fillRect(25, 18, 78, 76); c.fillStyle = GREY(250); c.fillRect(21, 92, 86, 7); } pane.forEach(([x, y, w, h]) => { c.fillStyle = GREY(kind === 'glass' ? 235 : 170); c.fillRect(x - 2, y - 2, w + 4, h + 4); c.fillStyle = GREY(60); c.fillRect(x + 1, y + 1, w - 2, h - 2); }); }); }), 2.600);
  const shine = paint(256, 256, c => { c.scale(.5, .5); c.fillStyle = 'rgb(0,225,0)'; c.fillRect(0, 0, 512, 512); each(c, v => pane.forEach(([x, y, w, h], k) => { c.fillStyle = `rgb(0,${14 + ((v * 97 + k * 31) % 1) * 26},${kind === 'glass' ? 215 : 165})`; c.fillRect(x, y, w, h); })); }, { srgb: false });
  const glow = paint(512, 512, c => { c.fillStyle = '#000'; c.fillRect(0, 0, 512, 512); each(c, (v, i) => { if (v < .45) return; pane.forEach(([x, y, w, h], k) => { if (((v * 53 + k * .37) % 1) < .22) return; const g = c.createLinearGradient(0, y, 0, y + h), col = v > .88 ? ['#dbe9ff', '#8fb2e0'] : [['#ffe2ab', '#d58d3f'], ['#ffd08a', '#b8702c'], ['#fff0cf', '#e0a55c']][i % 3]; g.addColorStop(0, col[0]); g.addColorStop(1, col[1]); c.fillStyle = g; c.globalAlpha = .45 + v * .5; c.fillRect(x + 1, y + 1, w - 2, h - 2); c.globalAlpha = .35; c.fillStyle = '#2a1a0c'; if (kind !== 'glass') c.fillRect(x + w * .55, y + h * .55, w * .3, h * .45); c.globalAlpha = 1; }); }); });
  return { map, normalMap: bump, roughnessMap: shine, metalnessMap: shine, emissiveMap: glow };
}
const SHOPS = [['CHAI ADDA', '#c0392b', '#ffe8c2'], ['BOOKS', '#1f5d8c', '#fff'], ['SWEETS', '#d9861a', '#fff6dc'], ['MOBILES', '#5b3aa8', '#fff'], ['BAKERY', '#a5593b', '#ffeccc'], ['FLOWERS', '#1d8a5b', '#fff'], ['TAILOR', '#33424e', '#ffd873'], ['GROCERY', '#2c7a3d', '#fff']];
function shopfront() {
  const draw = night => (c, W, H) => { const r = seeded(8);
    c.fillStyle = night ? '#000' : '#6e655c'; c.fillRect(0, 0, W, H); const w = W / 8;
    SHOPS.forEach(([name, col, ink], i) => { c.save(); c.translate(i * w, 0); c.fillStyle = col; c.globalAlpha = night ? .8 : 1; c.fillRect(6, 6, w - 12, 62); c.globalAlpha = 1; c.fillStyle = ink; c.font = '800 38px Manrope,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, w / 2, 39, w - 34);
      if (!night) { for (let s = 0; s < 8; s++) { c.fillStyle = s % 2 ? '#f7f1e6' : col; c.beginPath(); c.moveTo(6 + s * (w - 12) / 8, 70); c.lineTo(6 + (s + 1) * (w - 12) / 8, 70); c.lineTo(6 + (s + 1) * (w - 12) / 8, 100); c.arc(6 + (s + .5) * (w - 12) / 8, 100, (w - 12) / 16, 0, Math.PI); c.fill(); } }
      const g = c.createLinearGradient(0, 110, 0, H); g.addColorStop(0, night ? '#ffe3b0' : '#6b5b48'); g.addColorStop(1, night ? '#a86a2c' : '#2a231d'); c.fillStyle = g; c.fillRect(14, 116, w - 28, H - 128);
      for (let row = 0; row < 3; row++) { const y = 148 + row * 30; c.fillStyle = night ? '#6b4420' : '#1d1712'; c.fillRect(18, y, w - 36, 3); for (let x = 22; x < w - 26;) { const iw = 5 + r() * 11, ih = 9 + r() * 15; c.fillStyle = `hsl(${(i * 47 + r() * 90) % 360} ${35 + r() * 30}% ${night ? 30 + r() * 24 : 26 + r() * 26}%)`; c.fillRect(x, y - ih, iw, ih); x += iw + 1.500 + r() * 4; } }
      if (!night) { c.fillStyle = '#ffffff16'; c.beginPath(); c.moveTo(30, 116); c.lineTo(80, 116); c.lineTo(34, H - 12); c.lineTo(14, H - 12); c.lineTo(14, 170); c.fill(); c.strokeStyle = '#1b1815'; c.lineWidth = 5; c.strokeRect(14, 116, w - 28, H - 128); c.fillStyle = '#1b1815'; c.fillRect(w * .66, 116, 5, H - 128); c.fillRect(0, H - 12, w, 12); c.fillStyle = '#cfd4d6'; c.fillRect(w * .66 + 10, 180, 3, 26); }
      c.restore(); });
  };
  return { map: paint(2048, 256, draw(false)), glow: paint(2048, 256, draw(true)) };
}
const mix3 = (r, list) => list[r() * list.length | 0];
const asphalt = () => canvas(512, 512, c => { const r = seeded(5); c.fillStyle = '#56585b'; c.fillRect(0, 0, 512, 512); for (let i = 0; i < 26000; i++) { c.globalAlpha = .2 + r() * .6; c.fillStyle = mix3(r, ['#45474a', '#4c4e51', '#5f6265', '#6a6c6f', '#74726e', '#3d3f42']); const s = 1 + r() * 1.500; c.fillRect(r() * 512, r() * 512, s, s); } });
const lawn = () => canvas(512, 512, c => { const r = seeded(6); c.fillStyle = '#4c6b2c'; c.fillRect(0, 0, 512, 512); c.lineWidth = 1.300; for (let i = 0; i < 15000; i++) { const x = r() * 512, y = r() * 512; c.strokeStyle = `hsl(${74 + r() * 34} ${34 + r() * 22}% ${18 + r() * 25}%)`; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - .5) * 8, y - 3 - r() * 9); c.stroke(); } });
const slabs = tone => canvas(512, 512, c => { const r = seeded(7); c.fillStyle = tone ? GREY(60) : '#6f6a62'; c.fillRect(0, 0, 512, 512); for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { const v = r(), X = x * 128 + (y % 2) * 64; c.fillStyle = tone ? GREY(170 + v * 40) : `hsl(${34 + v * 8} ${6 + v * 8}% ${58 + v * 12}%)`; c.fillRect(X + 2, y * 64 + 2, 124, 60); if (X < 0) c.fillRect(X + 514, y * 64 + 2, 124, 60); } if (!tone) for (let i = 0; i < 9000; i++) { c.fillStyle = r() < .5 ? '#00000012' : '#ffffff12'; c.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3); } });
// cracks, a repair patch, a manhole cover and an oil stain, side by side
const wear = () => paint(1024, 256, c => { const r = seeded(21); for (const w of [3, 1.500]) { c.strokeStyle = '#14151799'; c.lineWidth = w; for (let k = 0; k < 4; k++) { let x = 30 + r() * 190, y = 10; c.beginPath(); c.moveTo(x, y); while (y < 245) { x = Math.max(8, Math.min(248, x + (r() - .5) * 34)); y += 6 + r() * 14; c.lineTo(x, y); } c.stroke(); } }
  c.save(); c.translate(256, 0); c.fillStyle = '#2c2e31e0'; c.beginPath(); c.roundRect(20, 34, 214, 188, 6); c.fill(); c.strokeStyle = '#191a1c'; c.lineWidth = 6; c.stroke(); for (let i = 0; i < 1800; i++) { c.fillStyle = r() < .5 ? '#00000040' : '#ffffff18'; c.fillRect(26 + r() * 200, 40 + r() * 174, 2, 2); } c.restore();
  c.save(); c.translate(640, 128); c.fillStyle = '#1c1d1f'; c.beginPath(); c.arc(0, 0, 112, 0, 7); c.fill(); c.fillStyle = '#4d4a46'; c.beginPath(); c.arc(0, 0, 100, 0, 7); c.fill(); c.save(); c.clip(); c.fillStyle = '#35332f'; for (let y = -96; y < 100; y += 22) for (let x = -96; x < 100; x += 22) c.fillRect(x + ((y / 22 | 0) % 2 ? 6 : 0), y, 12, 12); c.restore(); c.restore();
  const g = c.createRadialGradient(896, 128, 8, 896, 128, 120); g.addColorStop(0, '#0b0b0ca0'); g.addColorStop(.5, '#0b0b0c55'); g.addColorStop(1, '#0b0b0c00'); c.fillStyle = g; c.fillRect(768, 0, 256, 256); }, { repeat: false });

export function makeCity(scene, city) {
  const night = [], time = { value: 0 }, r = seeded(12), mats = {}, B = {};
  const lit = (name, o) => { mats[name] = new T.MeshStandardMaterial({ vertexColors: true, roughness: .85, ...o }); B[name] = new Build(); return B[name]; };
  const shiny = [];
  for (const k of ['glass', 'flat', 'brick', 'modern']) { lit(k, { ...facade(k), emissive: '#fff', emissiveIntensity: 0, roughness: 1, metalness: 1, normalScale: new T.Vector2(.9, .9) }); if (k !== 'glass') weather(mats[k], .11, .16); night.push([mats[k], 1.500]); shiny.push(mats[k]); }
  const sf = shopfront(); lit('shops', { map: sf.map, emissiveMap: sf.glow, emissive: '#fff', emissiveIntensity: 0, roughness: .45 }); night.push([mats.shops, 1.700]);
  const rough = asphalt(), stone = slabs(true);
  const plain = lit('plain', {}), trim = lit('trim', {}), rail = lit('rail', { map: paint(32, 128, c => { c.fillStyle = '#2b2c2e'; c.fillRect(0, 0, 32, 10); c.fillRect(0, 118, 32, 10); c.fillRect(12, 0, 7, 128); }), alphaTest: .4, side: T.DoubleSide, roughness: .5 }), road = weatherLit('road', { map: texture(rough), normalMap: relief(rough, 1.300), roughness: .92 }, .061, .3, .42), pave = weatherLit('pave', { map: texture(slabs(false)), normalMap: relief(stone, 1.600), roughness: .88 }, .13, .24, .12), grass = weatherLit('grass', { map: texture(lawn()), roughness: 1 }, .09, .34, 0);
  const mark = weatherLit('mark', { map: paint(256, 256, c => { const q = seeded(4); c.fillStyle = '#efece2'; c.fillRect(0, 0, 256, 256); for (let k = 0; k < 2600; k++) { c.fillStyle = q() < .35 ? '#55565a' : '#c9c6bd'; const z = 1 + q() * 2.500; c.fillRect(q() * 256, q() * 256, z, z); } }), roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, .3, .2, 0), kerb = lit('kerb', { map: paint(128, 32, c => { const q = seeded(3); c.fillStyle = '#c9a545'; c.fillRect(0, 0, 64, 32); c.fillStyle = '#26272a'; c.fillRect(64, 0, 64, 32); for (let k = 0; k < 160; k++) { c.fillStyle = q() < .5 ? '#6b675e88' : '#00000030'; c.fillRect(q() * 128, q() * 32, 1 + q() * 7, 1 + q() * 3); } }), roughness: .8 });
  const fadeTex = paint(64, 4, c => { const g = c.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, '#000'); g.addColorStop(.35, '#0008'); g.addColorStop(1, '#0000'); c.fillStyle = g; c.fillRect(0, 0, 64, 4); }, { repeat: false }), decal = (name, o, f) => { mats[name] = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f, ...o }); B[name] = new Build(); return B[name]; };
  const corner = decal('corner', { map: fadeTex, opacity: .6 }, -3); mats.wear = new T.MeshStandardMaterial({ map: wear(), transparent: true, depthWrite: false, roughness: .8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); const worn = B.wear = new Build();
  function weatherLit(name, o, scale, amount, shine) { const b = lit(name, o); weather(mats[name], scale, amount, shine); return b; }
  // a soft dark line where a wall meets the ground
  const hug = (x, z, w, d, y, reach = 1.900) => { for (const f of sides(x, z, w, d)) { const p = (q, o) => [f.o[0] + f.t[0] * q + f.n[0] * o, y, f.o[1] + f.t[1] * q + f.n[1] * o]; corner.quad(p(0, reach), p(f.L, reach), p(f.L, 0), p(0, 0), '#fff', undefined); const u = corner.u, n = u.length; [1, 1, 0, 1, 0, 0].forEach((v, k) => { u[n - 12 + k * 2] = v; u[n - 11 + k * 2] = .5; }); } };

  // roads and paint
  road.flat(-12, -12, EDGE + 12, EDGE + 12, 0, '#fff', 7);
  const strip = (x, z, along, len, w, col = '#ffffff', y = .015) => along ? mark.flat(x - w / 2, z - len / 2, x + w / 2, z + len / 2, y, col, 5) : mark.flat(x - len / 2, z - w / 2, x + len / 2, z + w / 2, y, col, 5);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (const v of [1, 0]) {
    const X = i * P, Z = j * P;
    if (v ? j < N - 1 : i < N - 1) { for (let s = 14; s < P - 14; s += 6) v ? strip(X, Z + s + 1.500, 1, 3, .16) : strip(X + s + 1.500, Z, 0, 3, .16); for (const e of [-1, 1]) v ? strip(X + e * 5.600, Z + P / 2, 1, P - 20, .13) : strip(X + P / 2, Z + e * 5.600, 0, P - 20, .13); }
  }
  // cracks, patches, manholes and oil stains
  for (let k = 0; k < 330; k++) { const v = r() < .5, line = (r() * N | 0) * P, along = r() * EDGE, off = (r() - .5) * 9.500, x = v ? line + off : along, z = v ? along : line + off, kind = mix3(r, [0, 0, 0, 1, 1, 2, 3, 3]), h = kind === 2 ? .5 : kind === 1 ? .8 + r() * 1.200 : 1 + r() * 1.800, a = kind === 1 ? (v ? 0 : Math.PI / 2) : r() * 6.280, c = Math.cos(a) * h, q = Math.sin(a) * h, u = [kind / 4 + .004, 0, kind / 4 + .246, 1]; worn.quad([x - c - q, .008, z + c - q], [x + c - q, .008, z + c + q], [x + c + q, .008, z - c + q], [x - c + q, .008, z - c - q], '#fff', u); }
  const poles = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let d = 0; d < 4; d++) { // each way into a junction
    const [dx, dz] = DIRS[d]; if (i - dx < 0 || j - dz < 0 || i - dx >= N || j - dz >= N) continue; const v = dz !== 0, [lx, lz] = lane(d, 1), px = i * P, pz = j * P;
    for (let k = -5; k <= 5; k++) strip(px - dx * 8.200 + (v ? k : 0), pz - dz * 8.200 + (v ? 0 : k), v, 2.600, .52); strip(px - dx * 10.300 + lx * 2.900, pz - dz * 10.300 + lz * 2.900, !v, 5.400, .4);
    poles.push({ i, j, d, x: px - dx * 9.600 + lx * 6.700, z: pz - dz * 9.600 + lz * 6.700 });
  }
  // blocks
  const LOT = { T: '#cfcac2', S: '#c9c2b6', L: '#e0cfb4' };
  for (let bz = 0; bz < 5; bz++) for (let bx = 0; bx < 5; bx++) {
    const k = MAP[bz][bx], a = bx * P + HALF, b = bz * P + HALF, e = P - 2 * HALF, w = WALK; pave.flat(a, b, a + e, b + e, .18, '#fff', 3.200); kerb.walls(a + e / 2, b + e / 2, e, e, 0, .18, '#fff', L => [0, 0, L / 3, 1]);
    for (const f of sides(a + e / 2, b + e / 2, e, e)) { const p = (q, o, y) => [f.o[0] + f.t[0] * q + f.n[0] * o, y, f.o[1] + f.t[1] * q + f.n[1] * o]; kerb.quad(p(0, 0, .186), p(e, 0, .186), p(e, -.24, .186), p(0, -.24, .186), '#fff', [0, 0, e / 3, 1]); corner.quad(p(0, .75, .012), p(e, .75, .012), p(e, 0, .012), p(0, 0, .012), '#fff'); const u = corner.u, n = u.length; [1, 1, 0, 1, 0, 0].forEach((v, q) => { u[n - 12 + q * 2] = v; u[n - 11 + q * 2] = .5; }); }
    if (LOT[k]) pave.flat(a + w, b + w, a + e - w, b + e - w, .2, LOT[k], 5); else (k === 'C' ? road : grass).flat(a + w, b + w, a + e - w, b + e - w, .2, '#fff', k === 'C' ? 7 : 5);
    if (k === 'P' || k === 'H') for (const f of sides(a + e / 2, b + e / 2, e - 2 * w, e - 2 * w)) plain.ledge(f, 0, f.L, .18, .32, .09, '#a8a196', -.09);
    if (k === 'P') { const cx = a + e / 2, cz = b + e / 2; for (const v of [0, 1]) pave.flat(v ? cx - 2 : a + w, v ? b + w : cz - 2, v ? cx + 2 : a + e - w, v ? b + e - w : cz + 2, .22 + v * .004, '#efdcb8', 3.200); plain.add(new T.CylinderGeometry(7, 7.300, .9, 40), '#cfc6b4', at(cx, .6, cz)); plain.add(new T.TorusGeometry(7, .22, 8, 40).rotateX(Math.PI / 2), '#e4dccb', at(cx, 1.050, cz)); plain.add(new T.CylinderGeometry(1.300, 2, 2.600, 16), '#d9d0bd', at(cx, 1.900, cz)); plain.add(new T.CylinderGeometry(2.300, .9, .5, 24), '#e4dccb', at(cx, 3.050, cz)); }
  }
  for (const b of city.bays) for (const s of [-1, 1]) strip(b.x + s * 1.950, b.z, 1, 6, .12, '#f7f5e8', .215);
  // edge of the city: grass, hedge and a barrier
  const far = 1500; grass.flat(-far, -far, far, -12, -.02, '#fff', 9); grass.flat(-far, EDGE + 12, far, far, -.02, '#fff', 14); grass.flat(-far, -12, -12, EDGE + 12, -.02, '#fff', 14); grass.flat(EDGE + 12, -12, far, EDGE + 12, -.02, '#fff', 14);
  for (let s = -10; s < EDGE + 10; s += 5) for (const [x, z, w, d] of [[s + 2.500, -10.500, 4.700, .5], [s + 2.500, EDGE + 10.500, 4.700, .5], [-10.500, s + 2.500, .5, 4.700], [EDGE + 10.500, s + 2.500, .5, 4.700]]) plain.box(x, 0, z, w, .85, d, (s / 5 | 0) % 2 ? '#f3efe6' : '#e25241');

  // buildings
  const tile = (w, h) => [0, 0, Math.max(1, Math.round(w / 3)) / 4, Math.max(1, Math.round(h / 3.500)) / 4], STONE = ['#fff', '#f0dcc0', '#dbe4e6', '#f0cdb8', '#dcdfc4', '#f3e2b4'], SIGN = SHOPS.map(q => q[1]);
  const roof = (b, y) => { const { x, z, w, d } = b; pave.flat(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y, '#b7b0a4', 6); for (const f of sides(x, z, w, d)) { plain.ledge(f, -.35, f.L + .35, y - .55, y - .15, .35, '#e2dbcd'); plain.ledge(f, -.15, f.L + .15, y - .15, y + .95, .15, '#d3ccbf', -.2); } for (let i = 0; i < 2; i++) { const tx = x + (r() - .5) * w * .6, tz = z + (r() - .5) * d * .6; plain.add(new T.CylinderGeometry(1.050, 1.100, 1.900, 16), '#1d2125', at(tx, y + 1.900, tz)); plain.add(new T.CylinderGeometry(.4, 1.050, .3, 16), '#1d2125', at(tx, y + 3, tz)); plain.box(tx, y, tz, 1.800, 1, 1.800, '#8d857a'); } plain.box(x + w * .22, y, z - d * .2, 4, 2.800, 4.500, '#cfc7b8'); for (let i = 0; i < 3; i++) plain.box(x - w * .3 + i * 1.700, y, z + d * .28, 1.200, .9, .8, '#c9cdcf'); };
  const shopLevel = (x, z, w, d, tint) => { // sign boards and striped cloth shades above every shop
    const first = tint * 8 | 0; B.shops.walls(x, z, w, d, .2, 4.200, '#fff', a => [first / 8, 0, first / 8 + Math.round(a / 6) / 8, 1], .5); hug(x, z, w, d, .215);
    for (const f of sides(x, z, w, d)) { const n = Math.round(f.L / 6), sw = f.L / n, p = (q, o, y) => [f.o[0] + f.t[0] * q + f.n[0] * o, y, f.o[1] + f.t[1] * q + f.n[1] * o]; plain.ledge(f, -.1, f.L + .1, 4.150, 4.500, .4, '#b9b1a4');
      for (let i = 0; i < n; i++) { const col = SIGN[(first + i) % 8], s0 = i * sw + .25, bw = (sw - .5) / 8, out = 1.350; plain.ledge(f, i * sw - .16, i * sw + .16, .2, 4.150, .22, '#a59c8f'); if ((first + i * 3) % 4 === 3) continue; for (let k = 0; k < 8; k++) { const c = k % 2 ? '#f3ecdd' : col, a = s0 + k * bw, e = a + bw; plain.quad(p(a, out, 2.450), p(e, out, 2.450), p(e, .05, 3.120), p(a, .05, 3.120), c); plain.quad(p(a, out, 2.200), p(e, out, 2.200), p(e, out, 2.450), p(a, out, 2.450), c, undefined, [.8, .8, 1, 1]); } const s1 = (i + 1) * sw - .25; plain.quad(p(s0, .05, 3.100), p(s1, .05, 3.100), p(s1, out, 2.430), p(s0, out, 2.430), col, undefined, [.35, .35, .5, .5]); } } };
  const dress = (b, y0, y1, k) => { // floor lines, corner columns and balconies you can see the depth of
    const { x, z, w, d, tint } = b, floors = Math.max(1, Math.round((y1 - y0) / 3.500)), fh = (y1 - y0) / floors; for (const f of sides(x, z, w, d)) { const n = Math.max(1, Math.round(f.L / 3)), sw = f.L / n;
      if (k === 'flat' || k === 'modern') for (let i = 1; i < floors; i++) trim.ledge(f, 0, f.L, y0 + i * fh - .1, y0 + i * fh + .1, k === 'modern' ? .32 : .12, k === 'modern' ? '#d6d1c7' : '#d8cfbf'); if (k === 'brick' || k === 'flat') for (const q of [0, f.L]) trim.ledge(f, q - .3, q + .3, y0, y1 - .5, .16, k === 'brick' ? '#cdbfa8' : '#e6decf');
      if (k === 'glass') for (let i = 0; i <= n; i += 2) trim.ledge(f, i * sw - .06, i * sw + .06, y0, y1 - .5, .22, '#8d9aa4');
      if (k === 'flat') for (let i = 0; i < Math.min(floors, 5); i++) for (let q = 1; q < n - 1; q++) { if ((q * 3 + i + (tint * 7 | 0)) % 3) continue; const c = (q + .5) * sw, y = y0 + i * fh + .62; plain.ledge(f, c - 1.250, c + 1.250, y, y + .16, 1.050, '#cdc4b4'); const R = (q, o, h) => [f.o[0] + f.t[0] * q + f.n[0] * o, h, f.o[1] + f.t[1] * q + f.n[1] * o], lo = y + .16, hi = y + 1.120; for (const [a, ao, e, eo, n] of [[c - 1.220, 1.020, c + 1.220, 1.020, 11], [c - 1.220, .02, c - 1.220, 1.020, 5], [c + 1.220, 1.020, c + 1.220, .02, 5]]) rail.quad(R(a, ao, lo), R(e, eo, lo), R(e, eo, hi), R(a, ao, hi), '#fff', [0, 0, n, 1]); if ((q + i) % 4 === 0) for (const g of [-.8, 0, .7]) shrub.push({ x: f.o[0] + f.t[0] * (c + g) + f.n[0] * .8, y: y + .1, z: f.o[1] + f.t[1] * (c + g) + f.n[1] * .8, s: .32, a: r() * 6 }); }
    } }, shrub = [], boards = [], roofs = plain;
  for (const b of city.buildings) {
    const { x, z, w, d, h, tint } = b, col = STONE[tint * 6 | 0], y = .2;
    if (b.kind === 'tower') { const k = tint < .4 ? 'glass' : tint < .7 ? 'modern' : 'brick'; shopLevel(x, z, w + .5, d + .5, tint); plain.flat(x - w / 2 - .25, z - d / 2 - .25, x + w / 2 + .25, z + d / 2 + .25, 4.300, '#8c8478'); B[k].walls(x, z, w, d, 4.200, h, k === 'glass' ? ['#fff', '#cfe6f5', '#d9efe4'][tint * 9 % 3 | 0] : col, tile); dress(b, 4.200, h, k); if (h > 48) { const q = { ...b, w: w * .66, d: d * .66 }; B[k].walls(x, z, q.w, q.d, h, h + 12, col, tile, .7); dress(q, h, h + 12, k); roof(b, h); roof(q, h + 12); plain.add(new T.CylinderGeometry(.12, .3, 12, 6), '#d9dde0', at(x, h + 18, z)); } else roof(b, h); }
    if (b.kind === 'shop') { const k = tint < .4 ? 'flat' : tint < .65 ? 'modern' : 'brick'; shopLevel(x, z, w, d, tint); B[k].walls(x, z, w, d, 4.200, h, col, tile, .8); dress(b, 4.200, h, k); roof(b, h); if (h > 11 && boards.length < 14) boards.push(b); }
    if (b.kind === 'home') { const c = ['#f3cf9c', '#eba58b', '#a9cfc8', '#f1dfae', '#b7cae8', '#e3b2c1'][tint * 6 | 0]; B.flat.walls(x, z, w, d, y, h, c, tile, .55); dress(b, y, h, 'home'); hug(x, z, w, d, .215, 1.500); for (const f of sides(x, z, w, d)) { plain.ledge(f, 0, f.L, y, .7, .1, '#8f877b'); if (h > 7) plain.ledge(f, 0, f.L, 3.300, 3.500, .14, '#f1ebdf'); }
      const t = h + 3.400, o = .8, X0 = x - w / 2 - o, X1 = x + w / 2 + o, Z0 = z - d / 2 - o, Z1 = z + d / 2 + o, R = ['#a5482f', '#8c3f2e', '#5a6671'][tint * 11 % 3 | 0], row = 9; for (const [za, xa, xb] of [[Z1, X0, X1], [Z0, X1, X0]]) for (let i = 0; i < row; i++) { const u = i / row, v = (i + 1) / row, A = za + (z - za) * u, C = za + (z - za) * v, ya = h - .3 + (t - h + .3) * u + .09, yb = h - .3 + (t - h + .3) * v; roofs.quad([xa, ya, A], [xb, ya, A], [xb, yb + .03, C], [xa, yb + .03, C], R, [0, 0, 28, 1], [1, 1, .72, .72]); roofs.quad([xa, ya - .1, A], [xb, ya - .1, A], [xb, ya, A], [xa, ya, A], R, undefined, [.5, .5, .7, .7]); } plain.box(x, t - .08, z, w + 2 * o, .2, .36, '#7d3a28');
      for (const [X, q] of [[x + w / 2, 1], [x - w / 2, -1]]) plain.quad([X, h, z + q * d / 2], [X, h, z - q * d / 2], [X, t - .2, z], [X, t - .2, z], c); plain.box(x + w * .28, h, z + 1.500, 1, 4, 1, '#a0705a'); const f = sides(x, z, w, d)[0], m = f.L / 2; plain.ledge(f, m - .85, m + .85, y, 2.900, .1, '#efe7d8'); plain.ledge(f, m - .6, m + .6, y, 2.650, .14, '#5f3626'); plain.ledge(f, m - 1.500, m + 1.500, 2.950, 3.120, 1.500, '#e6decf'); for (const q of [-1.350, 1.350]) plain.ledge(f, m + q - .09, m + q + .09, y, 2.950, 1.450, '#efe7d8', 1.270); plain.ledge(f, m - 1.300, m + 1.300, y, y + .16, 1.500, '#b9b1a4'); for (let i = -4; i <= 4; i++) if (Math.abs(i) > 1) shrub.push({ x: x + i * 1.450, y: .2, z: z + d / 2 + .75, s: .75 + r() * .3, a: r() * 6 }); }
    if (b.kind === 'clock') { B.brick.walls(x, z, w, d, y, 26, '#ffe6cf', tile, .6); dress(b, y, 26.500, 'brick'); hug(x, z, w, d, .215); plain.box(x, 26, z, w + 1.600, 1, d + 1.600, '#f1e4cd'); plain.box(x, 27, z, w, 9, d, '#ead9bb'); plain.box(x, 36, z, w + 1.200, .8, d + 1.200, '#f1e4cd'); plain.add(new T.ConeGeometry(7, 9, 4, 1), '#3f7a68', at(x, 41.300, z, Math.PI / 4)); const face = paint(256, 256, c => { c.fillStyle = '#fffbea'; c.beginPath(); c.arc(128, 128, 124, 0, 7); c.fill(); c.lineWidth = 9; c.strokeStyle = '#33291f'; c.stroke(); c.translate(128, 128); for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.fillStyle = '#33291f'; c.fillRect(-4, -112, 8, 22); } c.lineCap = 'round'; for (const [a, l, q] of [[-1, 62, 13], [.35, 92, 8]]) { c.save(); c.rotate(a); c.lineWidth = q; c.beginPath(); c.moveTo(0, 10); c.lineTo(0, -l); c.stroke(); c.restore(); } }, { repeat: false }); const m = new T.MeshStandardMaterial({ map: face, emissiveMap: face, emissive: '#fff', emissiveIntensity: 0, transparent: true }); night.push([m, .9]); for (let k = 0; k < 4; k++) { const q = new T.Mesh(new T.PlaneGeometry(7, 7), m); q.position.set(x + Math.sin(k * Math.PI / 2) * (w / 2 + .06), 31.500, z + Math.cos(k * Math.PI / 2) * (d / 2 + .06)); q.rotation.y = k * Math.PI / 2; scene.add(q); } }
  }
  for (const l of city.props) { const [px, pz, h] = [l.x, l.z, [Math.PI, -Math.PI / 2, 0, Math.PI / 2][l.d]], c = Math.cos(h), q = Math.sin(h), part = (dx, y, dz, w, hh, d, col) => plain.add(new T.BoxGeometry(w, hh, d), col, at(px + dx * c + dz * q, y, pz - dx * q + dz * c, h)); if (l.bin) { plain.add(new T.CylinderGeometry(.27, .23, .85, 12), '#2f6b46', at(px, .62, pz)); plain.add(new T.CylinderGeometry(.29, .29, .07, 12), '#1f2a24', at(px, 1.070, pz)); } else { for (let k = 0; k < 4; k++) part(0, .66, -.2 + k * .14, 1.700, .05, .11, '#8a5a34'); for (let k = 0; k < 3; k++) part(0, .85 + k * .15, .3 + k * .03, 1.700, .11, .04, '#8a5a34'); for (const k of [-.7, .7]) { part(k, .42, .05, .07, .48, .5, '#2b2e31'); part(k, .9, .33, .06, .6, .05, '#2b2e31'); } } }
  for (const k in B) for (const geo of B[k].areas()) { /*COUNT*/ const m = new T.Mesh(geo, mats[k]); m.receiveShadow = true; if (['road', 'pave', 'grass', 'kerb', 'mark'].includes(k)) m.renderOrder = k === 'mark' ? 3 : 2; /* ground last: buildings already hide much of it */ m.castShadow = !['road', 'grass', 'mark', 'pave', 'corner', 'wear', 'kerb', 'trim', 'rail'].includes(k); scene.add(m); }
  // roof-top adverts
  const ads = paint(1024, 512, c => { [['QBIXAL', 'Game Hub', '#0d1626', '#ffd23e'], ['CHAI ADDA', 'Hot since 6 am', '#b5341f', '#fff1d0'], ['RUNAWAY SAMOSA', 'Catch it if you can', '#e98a1f', '#3b1d12'], ['VEGGIE PANIC', 'Fresh and frightened', '#2c7a3d', '#fff']].forEach(([a, b, bg, ink], i) => { c.save(); c.translate(i % 2 * 512, (i >> 1) * 256); c.fillStyle = bg; c.fillRect(0, 0, 512, 256); c.fillStyle = '#ffffff14'; c.beginPath(); c.arc(430, 40, 170, 0, 7); c.fill(); c.fillStyle = ink; c.textAlign = 'center'; c.font = '800 78px Manrope,sans-serif'; c.fillText(a, 256, 138, 470); c.font = '700 34px Manrope,sans-serif'; c.fillText(b, 256, 196, 460); c.restore(); }); }, { repeat: false }), adMat = new T.MeshStandardMaterial({ map: ads, emissiveMap: ads, emissive: '#fff', emissiveIntensity: 0, roughness: .5 }), adB = new Build(), frame = new Build(); night.push([adMat, 1.100]);
  boards.forEach((b, i) => { const f = sides(b.x, b.z, b.w, b.d)[b.z % P < P / 2 ? 1 : 0], m = f.L / 2, p = (q, o, y) => [f.o[0] + f.t[0] * q + f.n[0] * o, y, f.o[1] + f.t[1] * q + f.n[1] * o], y = b.h + 2.200, u = [i % 2 / 2, i % 4 < 2 ? .5 : 0, i % 2 / 2 + .5, i % 4 < 2 ? 1 : .5]; adB.quad(p(m - 5, -.6, y), p(m + 5, -.6, y), p(m + 5, -.6, y + 5), p(m - 5, -.6, y + 5), '#fff', u); frame.ledge(f, m - 5.200, m + 5.200, y - .2, y + 5.200, -.64, '#3a3f44', -.9); for (const q of [-4, 0, 4]) frame.ledge(f, m + q - .1, m + q + .1, b.h, y + 4, -.9, '#3a3f44', -1.100); });
  for (const [g, m] of [[adB, adMat], [frame, mats.plain]]) { const q = new T.Mesh(g.geometry(), m); q.castShadow = true; scene.add(q); }

  // trees built from sprays of leaves; they sway a little
  const sway = (m, from, k) => { m.onBeforeCompile = q => { q.uniforms.uT = time; q.vertexShader = 'uniform float uT;\n' + q.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat sw=max(0.,position.y-${from.toFixed(2)})*${k.toFixed(3)};transformed.x+=sin(uT*1.600+instanceMatrix[3][0]+position.y)*sw;transformed.z+=cos(uT*1.300+instanceMatrix[3][2]+position.x)*sw;`); }; m.customProgramCacheKey = () => `sway${from}|${k}`; return m; };
  const card = (b, x, y, z, s, ry, rx, n, col) => { const g = new T.PlaneGeometry(s, s), m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, 0, 'YXZ')).setPosition(x, y, z); g.applyMatrix4(m); const q = g.toNonIndexed(), back = q.clone(); for (const [name, size] of [['position', 3], ['uv', 2]]) { const a = back.attributes[name].array; for (let i = 0; i < 6; i += 3) for (let k = 0; k < size; k++) { const t = a[(i + 1) * size + k]; a[(i + 1) * size + k] = a[(i + 2) * size + k]; a[(i + 2) * size + k] = t; } } for (const f of [q, back]) { for (let i = 0; i < 6; i++) f.attributes.normal.setXYZ(i, ...n); b.add(f, col); } };
  const crown = (b, blobs, cards, size) => { for (const [bx, by, bz, R] of blobs) for (let i = 0; i < cards; i++) { const u = 1 - 2 * (i + .5) / cards, a = i * 2.400 + bx, q = Math.sqrt(1 - u * u), n = [q * Math.cos(a), u, q * Math.sin(a)], k = .62 + .2 * r(), l = .5 + .5 * Math.min(1, Math.max(0, (u + .7) / 1.500)); card(b, bx + n[0] * R * k, by + n[1] * R * k * .85, bz + n[2] * R * k, size * (.85 + r() * .4), a + r(), (r() - .5) * 1.600, new T.Vector3(n[0], n[1] + .35, n[2]).normalize().toArray(), new T.Color(l, l, l * .92)); } };
  const leafy = new Build(), wood = new Build(), limb = (a, b, r0, r1) => { const A = new T.Vector3(...a), D = new T.Vector3(...b).sub(A), L = D.length(); wood.add(new T.CylinderGeometry(r1, r0, L, 7).translate(0, L / 2, 0), '#6b5340', new T.Matrix4().compose(A, new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), D.normalize()), new T.Vector3(1, 1, 1))); };
  limb([0, 0, 0], [.05, 2.300, 0], .2, .14); limb([.05, 2.200, 0], [.8, 3.300, .3], .11, .05); limb([.05, 2.200, 0], [-.75, 3.300, -.35], .11, .05); limb([.05, 2.200, 0], [.1, 4, -.2], .12, .05); crown(leafy, [[0, 3.900, 0, 1.450], [.95, 3.300, .35, 1.050], [-.9, 3.400, -.4, 1.100], [.05, 4.850, -.2, 1.050], [.1, 3.300, -1, .9]], 11, 1.550);
  const leafMat = sway(new T.MeshStandardMaterial({ vertexColors: true, map: leaves('leaf'), alphaTest: .42, roughness: .8 }), 2, .022), bark = new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 });
  const tufts = [], outer = []; for (let i = 0; i < 150; i++) { const a = r() * 6.280, R = 345 + r() * 170; outer.push({ x: EDGE / 2 + Math.cos(a) * R, z: EDGE / 2 + Math.sin(a) * R, s: 1.400 + r() * 1.500, a }); }
  const kol = new T.Color(), group = (geo, mat, list, shadow, place, tint) => { if (!list.length) return; const m = new T.InstancedMesh(geo, mat, list.length); list.forEach((t, i) => { m.setMatrixAt(i, place(t)); if (tint) m.setColorAt(i, tint(i)); }); m.castShadow = shadow; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); };
  const treeGeo = leafy.geometry(), woodGeo = wood.geometry(), hue = i => kol.setHSL(.17 + (i * 7 % 11) * .011, .16, .66 + (i * 5 % 7) * .035), plant = (list, shadow) => { const p = t => at(t.x, .15, t.z, t.a, t.s, t.s * (1 + (t.a * 10 % 3) * .09)); group(treeGeo, leafMat, list, shadow, p, hue); group(woodGeo, bark, list, shadow, p); };
  for (let k = 0; k < 25; k++) plant(city.trees.filter(t => Math.floor(t.z / P) * 5 + Math.floor(t.x / P) === k), true); // by block, so blocks behind you are skipped
  for (let k = 0; k < 6; k++) plant(outer.filter(t => (t.a / 1.047 | 0) === k), false);
  // bushes by the homes and on balconies, and tufts of grass in the parks
  const bushB = new Build(); crown(bushB, [[0, .5, 0, .62]], 9, .95); const bushGeo = bushB.geometry(), blockOf = t => Math.floor(t.z / P) * 5 + Math.floor(t.x / P); for (let k = 0; k < 25; k++) group(bushGeo, leafMat, shrub.filter(t => blockOf(t) === k), false, t => at(t.x, t.y, t.z, t.a, t.s), hue);
  const tuftB = new Build(); for (let i = 0; i < 3; i++) card(tuftB, 0, .2, 0, .5, i * 1.050, 0, [0, 1, 0], '#fff'); const tuftGeo = tuftB.geometry(), tuftMat = sway(new T.MeshStandardMaterial({ vertexColors: true, map: leaves('grass'), alphaTest: .4, roughness: 1 }), .1, .1);
  for (let k = 0; k < 25; k++) { const bx = k % 5, bz = k / 5 | 0, kind = MAP[bz][bx]; if (kind !== 'P' && kind !== 'H') continue; const list = []; for (let q = 0; q < 1100; q++) { const o = HALF + WALK + .4, S = P - 2 * o, x = bx * P + o + r() * S, z = bz * P + o + r() * S, cx = (bx + .5) * P, cz = (bz + .5) * P; if (kind === 'P' ? Math.abs(x - cx) < 2.300 || Math.abs(z - cz) < 2.300 || Math.hypot(x - cx, z - cz) < 7.600 : city.buildings.some(b => Math.abs(x - b.x) < b.w / 2 + .2 && Math.abs(z - b.z) < b.d / 2 + .2)) continue; list.push({ x, z, a: r() * 6, s: .6 + r() * .8 }); } const near = new T.InstancedMesh(tuftGeo, tuftMat, list.length); list.forEach((t, i) => { near.setMatrixAt(i, at(t.x, .19, t.z, t.a, t.s)); near.setColorAt(i, hue(i)); }); near.receiveShadow = true; near.computeBoundingSphere(); near.userData.c = [(bx + .5) * P, (bz + .5) * P]; tufts.push(near); scene.add(near); }

  // street lamps, with a pool of light under each at night
  const lp = new Build(); lp.add(new T.CylinderGeometry(.07, .12, 6.400, 8), '#3d464d', at(0, 3.200, 0)); lp.box(0, 6.250, -1.100, .12, .12, 2.300, '#3d464d'); lp.box(0, 6.150, -2.200, .34, .14, .8, '#59636b');
  const lampM = new T.InstancedMesh(lp.geometry(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .4 }), city.lamps.length), bulbMat = new T.MeshStandardMaterial({ color: '#fff4dc', emissive: '#ffcf87', emissiveIntensity: 0 }), bulbs = new T.InstancedMesh(new T.BoxGeometry(.28, .07, .7), bulbMat, city.lamps.length);
  const soft = paint(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(.35, '#ffffff88'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }, { repeat: false });
  const poolMat = new T.MeshBasicMaterial({ map: soft, color: '#ffbf6e', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), pools = new T.InstancedMesh(new T.PlaneGeometry(15, 15).rotateX(-Math.PI / 2), poolMat, city.lamps.length);
  city.lamps.forEach((l, i) => { const h = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][l.d], m = at(l.x, .18, l.z, h), [ox, oz] = [-Math.sin(h) * 2.200, -Math.cos(h) * 2.200]; lampM.setMatrixAt(i, m); bulbs.setMatrixAt(i, at(l.x + ox, 6.280, l.z + oz, h)); pools.setMatrixAt(i, at(l.x + ox * 1.500, .24, l.z + oz * 1.500)); });
  lampM.castShadow = true; for (const m of [lampM, bulbs, pools]) { m.frustumCulled = false; scene.add(m); } night.push([bulbMat, 3.500], [poolMat, .5, 'opacity']);

  // cables sagging between the lamp posts
  const wire = []; city.lamps.forEach((a, i) => city.lamps.forEach((b, j) => { if (j <= i || a.d !== b.d) return; const l = Math.hypot(a.x - b.x, a.z - b.z); if (l > 32) return; for (const [h, q] of [[6.300, .5], [6, .62]]) for (let k = 0; k < 12; k++) for (const u of [k / 12, (k + 1) / 12]) wire.push(a.x + (b.x - a.x) * u, h - Math.sin(u * Math.PI) * q, a.z + (b.z - a.z) * u); })); const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wire, 3)); scene.add(new T.LineSegments(wg, new T.LineBasicMaterial({ color: '#17191b', transparent: true, opacity: .8 })));

  // signals
  const sg = new Build(); sg.add(new T.CylinderGeometry(.08, .1, 3.900, 8), '#2e353b', at(0, 1.950, 0)); sg.box(0, 2.900, 0, .46, 1.350, .34, '#1b2024'); for (let k = 0; k < 3; k++) sg.box(0, 3.360 + k * .42 - .42 + .37, .24, .34, .05, .22, '#1b2024');
  const sigM = new T.InstancedMesh(sg.geometry(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .5 }), poles.length), lights = new T.InstancedMesh(new T.SphereGeometry(.15, 12, 8), new T.MeshBasicMaterial({ toneMapped: false }), poles.length * 3), COL = { red: [new T.Color('#ff3326'), new T.Color('#3a0f0c')], yellow: [new T.Color('#ffc21a'), new T.Color('#3a2c0a')], green: [new T.Color('#2bff77'), new T.Color('#0b331b')] };
  poles.forEach((p, i) => { const h = heading(p.d); sigM.setMatrixAt(i, at(p.x, .18, p.z, h)); for (let k = 0; k < 3; k++) lights.setMatrixAt(i * 3 + k, at(p.x + Math.sin(h) * .17, .18 + 3.150 + k * .42, p.z + Math.cos(h) * .17)); }); sigM.castShadow = true; for (const m of [sigM, lights]) { m.frustumCulled = false; scene.add(m); }

  // fountain jets
  const drops = new T.InstancedMesh(new T.SphereGeometry(.13, 6, 5), new T.MeshStandardMaterial({ color: '#dff4ff', emissive: '#8fd0f0', emissiveIntensity: .35, roughness: .1 }), city.fountain.length * 70); drops.frustumCulled = false; live(drops); scene.add(drops);
  for (const [x, z] of city.fountain) { const w = new T.Mesh(new T.CircleGeometry(6.700, 36).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#3f93b5', roughness: .08, metalness: .3 })); w.position.set(x, .95, z); scene.add(w); }

  // hills far away
  const hp = [], seg = 90; for (let i = 0; i < seg; i++) for (let k = 0; k < 2; k++) { const f = q => { const a = (q % seg) / seg * Math.PI * 2, R = 780 + k * 260; return [EDGE / 2 + Math.cos(a) * R, 40 + k * 70 + Math.sin(a * 5 + k) * 26 + Math.sin(a * 13) * 16 + Math.sin(a * 29 + k * 2) * 8, EDGE / 2 + Math.sin(a) * R]; }, a = f(i), b = f(i + 1); hp.push(...a, a[0], -5, a[2], ...b, ...b, a[0], -5, a[2], b[0], -5, b[2]); }
  const hg = new T.BufferGeometry(); hg.setAttribute('position', new T.Float32BufferAttribute(hp, 3)); hg.computeVertexNormals(); const hills = new T.Mesh(hg, new T.MeshLambertMaterial({ color: '#7f9a86', side: T.DoubleSide })); hills.frustumCulled = false; scene.add(hills);

  let last = '';
  return {
    update(t, dark, signal, sees) {
      time.value = t; for (const [m, v, k = 'emissiveIntensity'] of night) m[k] = v * dark; pools.visible = dark > .02; for (const m of tufts) m.visible = sees(m.userData.c[0], m.userData.c[1], 105);
      const now = poles.map(p => signal(p.i, p.j, p.d)), key = now.map(s => s[0]).join(''); if (key !== last) { last = key; now.forEach((s, i) => ['green', 'yellow', 'red'].forEach((c, k) => lights.setColorAt(i * 3 + k, COL[c][s === c ? 0 : 1]))); lights.instanceColor.needsUpdate = true; }
      let n = 0; for (const [x, z] of city.fountain) if (sees(x, z, 150)) for (let i = 0; i < 70; i++) { const u = (t * .75 + i * .618) % 1, a = i * 2.400, R = u * (1.800 + (i % 3) * 1.300); drops.setMatrixAt(n++, at(x + Math.cos(a) * R, 3.200 + u * 7 - u * u * 9.200, z + Math.sin(a) * R, 0, .6 + u * .7)); } send(drops, n);
    },
    soft, shiny,
  };
}

// ---- sky and time of day ----
export const HOURS = [
  { top: '#2f74c8', low: '#b9d6ea', sun: '#ffe3b8', power: 4.300, sky: .5, fog: '#bcd2e0', dark: 0, dir: [.62, .5, .45] },
  { top: '#2468bd', low: '#c4dcec', sun: '#fff3df', power: 4.600, sky: .55, fog: '#c6d9e4', dark: 0, dir: [-.42, .72, .4] },
  { top: '#34407f', low: '#ff9550', sun: '#ff8a3d', power: 4, sky: .42, fog: '#dc9672', dark: .5, dir: [-.86, .24, .34] },
  { top: '#050a20', low: '#222f5e', sun: '#8fa8ff', power: 1, sky: .55, fog: '#141c3a', dark: 1, dir: [.4, .6, -.5] },
];
export function makeSky() {
  const u = { top: { value: new T.Color() }, low: { value: new T.Color() }, sun: { value: new T.Color() }, dir: { value: new T.Vector3(0, 1, 0) }, dark: { value: 0 }, t: { value: 0 } };
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: u, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform vec3 top,low,sun,dir;uniform float dark,t;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(low,top,pow(smoothstep(-.02,.75,y),.65));float s=max(dot(v,normalize(dir)),0.);
c+=sun*(pow(s,900.)*4.+pow(s,60.)*.35+pow(s,6.)*.12)*(1.-dark*.45);
if(v.y>.02){vec2 p=v.xz/(v.y+.12)*1.500+t*.012;float f=n(p)*.5+n(p*2.1)*.27+n(p*4.300)*.15+n(p*8.700)*.08;float k=smoothstep(.5,.78,f)*smoothstep(.02,.2,v.y);c=mix(c,mix(vec3(1.),sun,.35)*(1.-dark*.82)+low*.12,k*.8);
vec2 g=floor(v.xz/(v.y+.3)*150.);c+=step(.9965,h(g))*dark*dark*(.5+.5*sin(t*2.+h(g+3.)*30.))*(1.-k);}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const mesh = new T.Mesh(new T.SphereGeometry(10, 32, 20), m); mesh.frustumCulled = false; mesh.renderOrder = 5; return { mesh, u };
}
