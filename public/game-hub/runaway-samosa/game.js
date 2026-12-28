import { shell, loop, onDirection } from '../assets/shell.js';
import { INK, TAU, calm, lerp, clamp, mix, fullCanvas, muteButton, intro, shape, oval, box, eyes, mouth, hat, Fx, text } from '../assets/toons.js';
import { tone, noise, tune } from '../assets/sfx.js';
import { LANE, VIEW, newRun, update, press, score } from './engine.js';

const g = shell({ id: 'samosa', name: 'Runaway Samosa', help: '' });
muteButton();
const v = fullCanvas(g.stage), { ctx } = v, fx = new Fx();
const NEAR = 3.600; // how far the samosa is from the camera
let run = newRun(), state = 'title', t = 0, stride = 0, catUp = 0, lean = 0, squash = 0, endT = 0, bend = 0, flash = 0, flying = [];

// ---- camera: a flat table drawn in perspective, gently bending left and right ----
let F, HY, CAM, CX, foot = .62;
function camera() {
  const { W, H } = v;
  F = Math.min(W * .93, H * .8) * NEAR / (LANE * 3.300); HY = H * .33; CAM = (foot - .33) * H * NEAR / F; CX = W / 2;
}
const sx = (x, z) => CX + (x - run.x * .35) * F / z + bend * (z - NEAR) ** 2 * .0011 * F / z * (z > NEAR ? 1 : 0);
const sy = (y, z) => HY + (CAM - y) * F / z;

// ---- three kitchens: morning, evening and night ----
const ZONES = [
  { wall: ['#7fd6cf', '#d8f3e4'], cloth: ['#e8303f', '#fff4e2'], wood: ['#d98a45', '#cd7c39'], sky: '#fff3b8', sun: '#ffd23e' },
  { wall: ['#7a3f8f', '#ff9a6b'], cloth: ['#2a9d8f', '#ffeccc'], wood: ['#a9563a', '#9c4b32'], sky: '#ffb65c', sun: '#ff6a3d' },
  { wall: ['#141b52', '#4a3f9e'], cloth: ['#7048e8', '#ffe3f1'], wood: ['#5b3358', '#51294f'], sky: '#1d2c74', sun: '#fff6cf' },
];
let pal = {};
function palette() {
  const p = run.dist / 420, i = Math.floor(p) % 3, f = clamp((p % 1 - .85) / .15), a = ZONES[i], b = ZONES[(i + 1) % 3], m = (x, y) => f ? mix(x, y, f) : x;
  pal = { wall: a.wall.map((c, k) => m(c, b.wall[k])), cloth: a.cloth.map((c, k) => m(c, b.cloth[k])), wood: a.wood.map((c, k) => m(c, b.wood[k])), sky: m(a.sky, b.sky), sun: m(a.sun, b.sun), night: i === 2 ? 1 - f : i === 1 ? f : 0 };
}

function backdrop() {
  const { W, H } = v, base = HY + 3, u = Math.min(W, H) / 400, drift = -bend * 26 * u;
  const wall = ctx.createLinearGradient(0, 0, 0, base); wall.addColorStop(0, pal.wall[0]); wall.addColorStop(1, pal.wall[1]);
  ctx.fillStyle = wall; ctx.fillRect(0, 0, W, base);
  ctx.strokeStyle = '#ffffff30'; ctx.lineWidth = 2; ctx.beginPath(); // tiles
  const T = 46 * u; for (let y = base; y > 0; y -= T) { ctx.moveTo(0, y); ctx.lineTo(W, y); } for (let x = ((CX + drift) % T) - T; x < W + T; x += T) { ctx.moveTo(x, 0); ctx.lineTo(x, base); } ctx.stroke();
  // window with the sun or the moon
  const ww = 150 * u, wh = Math.min(150 * u, base * .62), wx = CX + drift - ww / 2, wy = base - wh - 26 * u;
  box(ctx, wx, wy, ww, wh, 10 * u, pal.sky, 0);
  ctx.save(); ctx.beginPath(); ctx.roundRect(wx, wy, ww, wh, 10 * u); ctx.clip();
  const sunY = wy + wh * .42; oval(ctx, CX + drift, sunY, 27 * u, 27 * u, pal.sun);
  if (!pal.night) { ctx.strokeStyle = pal.sun; ctx.lineWidth = 5 * u; for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + t * .3; ctx.beginPath(); ctx.moveTo(CX + drift + Math.cos(a) * 34 * u, sunY + Math.sin(a) * 34 * u); ctx.lineTo(CX + drift + Math.cos(a) * 44 * u, sunY + Math.sin(a) * 44 * u); ctx.stroke(); } }
  else oval(ctx, CX + drift + 11 * u, sunY - 7 * u, 23 * u, 23 * u, pal.sky);
  for (const [i, s] of [[0, 1], [1, .7]]) { const x = wx + ((t * 7 * s * u + i * 90 * u) % (ww + 80 * u)) - 40 * u, y = wy + wh * (.7 + i * .12); for (const [a, b, r] of [[0, 0, 15], [15, 3, 12], [-15, 4, 11]]) oval(ctx, x + a * u, y + b * u, r * u, r * .7 * u, '#ffffffd0'); }
  ctx.restore();
  shape(ctx, null, 7 * u, c => { c.roundRect(wx, wy, ww, wh, 10 * u); c.moveTo(CX + drift, wy); c.lineTo(CX + drift, wy + wh); }, INK);
  shape(ctx, null, 3.500 * u, c => { c.roundRect(wx, wy, ww, wh, 10 * u); c.moveTo(CX + drift, wy); c.lineTo(CX + drift, wy + wh); }, '#fff');
  // shelves with jars, repeated so wide screens stay full
  const cols = ['#ff3d5a', '#ffc52e', '#2fbf71', '#246bfe', '#ff8a2b'];
  for (const s of [-1, 1]) for (let k = 0; k < Math.ceil(W / (190 * u) / 2); k++) {
    const x0 = CX + drift * 1.200 + s * (165 + k * 175) * u, y0 = base - 62 * u;
    for (let i = 0; i < 4; i++) { const x = x0 + (i - 1.500) * 34 * u, h = (30 + (i * 7 + k * 5) % 16) * u; box(ctx, x - 12 * u, y0 - h, 24 * u, h, 5 * u, cols[(i + k + (s > 0 ? 2 : 0)) % 5], 2.500 * u); box(ctx, x - 13 * u, y0 - h - 7 * u, 26 * u, 9 * u, 3 * u, '#fff4e2', 2.500 * u); }
    box(ctx, x0 - 76 * u, y0, 152 * u, 9 * u, 4 * u, '#a5592a', 2.500 * u);
  }
  if (pal.night) { ctx.globalAlpha = pal.night; for (let i = 0; i <= 12; i++) { const x = W * i / 12, y = 16 * u + Math.sin(i * 1.050) ** 2 * 26 * u; oval(ctx, x, y, 5 * u, 7 * u, cols[(i + (t * 3 | 0)) % 5]); } ctx.globalAlpha = 1; }
}

function table() {
  const { W, H } = v, zMin = CAM * F / (H - HY) * .98;
  ctx.fillStyle = pal.wood[0]; ctx.fillRect(0, HY, W, H - HY);
  const len = 1.600, start = Math.ceil((run.dist + VIEW) / len), end = Math.floor((run.dist + zMin) / len);
  const quad = (x1, x2, z1, z2, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(sx(x1, z1), sy(0, z1)); ctx.lineTo(sx(x2, z1), sy(0, z1)); ctx.lineTo(sx(x2, z2), sy(0, z2) + .6); ctx.lineTo(sx(x1, z2), sy(0, z2) + .6); ctx.fill(); };
  const half = LANE * 1.720;
  for (let i = start; i >= end; i--) {
    const far = (i + 1) * len - run.dist, near = Math.max(zMin, i * len - run.dist);
    if (i % 4 < 2) { ctx.fillStyle = pal.wood[1]; const a = sy(0, far); ctx.fillRect(0, a, W, sy(0, near) - a + .6); }
    quad(-half - .2, half + .2, far, near, '#fffaf0');
    quad(-half, half, far, near, pal.cloth[1]);
    for (let c = 0; c < 6; c++) if ((c + i) % 2 === 0) quad(-half + c * half / 3, -half + (c + 1) * half / 3, far, near, pal.cloth[0]);
  }
  const haze = ctx.createLinearGradient(0, HY, 0, HY + (H - HY) * .28); haze.addColorStop(0, pal.wall[1]); haze.addColorStop(1, pal.wall[1].startsWith('#') ? pal.wall[1] + '00' : pal.wall[1].replace('rgb', 'rgba').replace(')', ',0)'));
  ctx.fillStyle = haze; ctx.fillRect(0, HY, W, (H - HY) * .28);
}

// ---- things on the table. Each is drawn standing at (0,0) with 1 unit = 1 unit of table ----
const shade = (w = .5) => oval(ctx, 0, 0, w, w * .28, '#3b1d1238');
const L = .05;
const DRAW = {
  jar() { shade(.55); box(ctx, -.42, -1.350, .84, 1.350, .16, '#ffb02e', L); box(ctx, -.42, -.72, .84, .36, 0, '#fff4e2', L); for (const [x, y] of [[-.2, -.98], [.12, -1.080], [.2, -.2], [-.14, -.18]]) oval(ctx, x, y, .11, .08, '#c8451b', 0, x * 3); eyes(ctx, 0, -.62, .1, .16, 0, .3, 1, .03); box(ctx, -.48, -1.560, .96, .26, .08, '#e8303f', L); shape(ctx, null, .06, c => { c.moveTo(-.28, -1.180); c.lineTo(-.28, -.85); }, '#ffffffb0'); },
  cooker(o) {
    const hop = Math.abs(Math.sin(t * 9 + o.d)) * .07; shade(.6); ctx.translate(0, -hop); ctx.rotate(Math.sin(t * 18 + o.d) * .02);
    box(ctx, .4, -.72, .5, .17, .06, '#33272b', L); box(ctx, -.54, -.95, 1.080, .95, .2, '#c3ced9', L); box(ctx, -.44, -.85, .13, .7, .06, '#eef4f9'); shape(ctx, '#aab8c6', L, c => { c.moveTo(-.58, -.94); c.quadraticCurveTo(0, -1.420, .58, -.94); c.closePath(); }); box(ctx, -.09, -1.400, .18, .24, .05, '#33272b', L);
    eyes(ctx, 0, -.62, .13, .19, 0, .4, 1, .035); for (const s of [-1, 1]) shape(ctx, null, .06, c => { c.moveTo(s * .36, -.86); c.lineTo(s * .09, -.76); }); mouth(ctx, 0, -.4, .16, 'angry', .035);
    for (let i = 0; i < 3; i++) { const k = (t * 1.600 + i / 3) % 1; ctx.globalAlpha = (1 - k) * .85; oval(ctx, Math.sin(k * 6 + i) * .1, -1.500 - k * .75, .09 + k * .15, .08 + k * .13, '#fff'); } ctx.globalAlpha = 1;
  },
  fork(o) {
    const k = Math.abs(Math.sin(t * 4 + o.d)) * .14; shade(.4); ctx.translate(0, -k); // a fork standing on its points, stomping
    shape(ctx, '#d5dde6', L, c => { c.roundRect(-.36, -.95, .72, .34, .14); for (const x of [-.36, -.09, .18]) c.roundRect(x, -.75, .18, .75, .05); }); box(ctx, -.36, -.95, .72, .3, .12, '#d5dde6');
    box(ctx, -.11, -1.950, .22, 1.060, .1, '#d5dde6', L); box(ctx, -.06, -1.850, .05, .9, .02, '#fff'); eyes(ctx, 0, -.86, .13, .16, 0, .4, 1, .035); for (const s of [-1, 1]) shape(ctx, null, .05, c => { c.moveTo(s * .3, -1.070); c.lineTo(s * .07, -.98); });
  },
  pin(o) {
    const w = o.lane === null ? LANE * 1.500 : .52, a = t * 5; oval(ctx, 0, 0, w + .1, .13, '#3b1d1238');
    for (const s of [-1, 1]) box(ctx, s > 0 ? w - .05 : -w - .28, -.33, .33, .16, .08, '#e8303f', L);
    box(ctx, -w, -.5, w * 2, .5, .2, '#e9b672', L); ctx.save(); ctx.beginPath(); ctx.roundRect(-w, -.5, w * 2, .5, .2); ctx.clip();
    for (let i = 0; i < 4; i++) { const k = ((a / TAU * 2 + i / 4) % 1); shape(ctx, null, .035, c => { c.moveTo(-w, -.5 + k * .5); c.lineTo(w, -.5 + k * .5); }, '#b9803f80'); } ctx.restore();
    box(ctx, -w + .1, -.44, w * 2 - .2, .07, .03, '#ffe3b5');
  },
  bar() { // lemons and chillies on a string: slide under
    const w = LANE * 1.800, h = 1.750; for (const s of [-1, 1]) { ctx.save(); ctx.translate(s * w, 0); shade(.22); box(ctx, -.08, -h - .12, .16, h + .12, .06, '#a5592a', L); oval(ctx, 0, -h - .16, .14, .14, '#ffc52e', L); ctx.restore(); }
    shape(ctx, null, .06, c => { c.moveTo(-w, -h); c.quadraticCurveTo(0, -h + .3, w, -h); });
    for (let i = 0; i < 9; i++) { const x = -w + w * 2 * (i + 1) / 10, sag = .15 * (1 - (x / w) ** 2) + .02, y = -h + sag; ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 4 + i) * .16); if (i % 2) oval(ctx, 0, .3, .19, .24, '#ffd92e', L); else shape(ctx, i % 4 ? '#e8303f' : '#2fbf71', L, c => { c.moveTo(-.09, .04); c.quadraticCurveTo(-.17, .55, .1, .86); c.quadraticCurveTo(.2, .4, .09, .04); c.closePath(); }); ctx.restore(); }
  },
  jalebi(o) { const s = Math.cos(t * 4 + o.d); oval(ctx, 0, 0, .2, .05, '#3b1d1230'); ctx.translate(0, -.42 - o.y - Math.sin(t * 5 + o.d) * .05); ctx.scale(.35 + .65 * Math.abs(s), 1); for (const [c, w] of [[INK, .17], ['#ff9416', .1], ['#ffd873', .03]]) shape(ctx, null, w, p => { for (let a = 0; a < 15; a += .4) { const r = .05 + a * .0145; p.lineTo(Math.cos(a) * r, Math.sin(a) * r); } }, c); },
  chilli() { shade(.3); ctx.translate(0, -.72 + Math.sin(t * 5) * .08); glow('#ff3d3d'); ctx.rotate(-.5); shape(ctx, '#ff2e3f', L, c => { c.moveTo(-.2, -.4); c.bezierCurveTo(-.36, .15, -.05, .5, .34, .6); c.bezierCurveTo(.18, .3, .26, -.1, .2, -.4); c.closePath(); }); shape(ctx, '#2fbf71', L, c => { c.moveTo(-.24, -.36); c.quadraticCurveTo(0, -.62, .24, -.36); c.quadraticCurveTo(0, -.26, -.24, -.36); }); shape(ctx, null, .08, c => { c.moveTo(0, -.5); c.quadraticCurveTo(.02, -.7, .16, -.74); }, '#1d8a4e'); eyes(ctx, 0, -.1, .08, .1, 0, 0, 1, .03); },
  lid() { shade(.3); ctx.translate(0, -.55 + Math.sin(t * 5) * .08); glow('#5cc8ff'); shape(ctx, '#d5e3ee', L, c => { c.moveTo(-.5, .15); c.quadraticCurveTo(-.4, -.38, 0, -.38); c.quadraticCurveTo(.4, -.38, .5, .15); c.closePath(); }); box(ctx, -.56, .1, 1.120, .14, .07, '#9fb4c6', L); oval(ctx, 0, -.45, .11, .1, '#e8303f', L); },
};
function glow(c) { ctx.save(); ctx.rotate(t); ctx.globalAlpha = .55; for (let i = 0; i < 8; i++) { ctx.rotate(TAU / 8); shape(ctx, i % 2 ? c : '#fff6cf', 0, p => { p.moveTo(0, 0); p.lineTo(-.14, -.8); p.lineTo(.14, -.8); }); } ctx.restore(); }

const PROPS = [
  () => { shade(.8); box(ctx, -.6, -1.300, 1.200, 1.300, .22, '#39b6c8', L); shape(ctx, null, .2, c => c.arc(.62, -.7, .3, -1.400, 1.400)); shape(ctx, null, .1, c => c.arc(.62, -.7, .3, -1.400, 1.400), '#39b6c8'); oval(ctx, 0, -1.280, .6, .18, '#8a4a22', L); oval(ctx, 0, -.65, .25, .25, '#fff4e2'); for (let i = 0; i < 2; i++) { const k = (t * .6 + i / 2) % 1; ctx.globalAlpha = (1 - k) * .7; shape(ctx, null, .09, c => { c.moveTo((i - .5) * .5, -1.500 - k * .6); c.quadraticCurveTo((i - .5) * .5 + .2, -1.750 - k * .6, (i - .5) * .5, -2 - k * .6); }, '#fff'); } ctx.globalAlpha = 1; },
  () => { for (const [x, y, r] of [[-.5, 0, .5], [.5, 0, .46], [0, .1, .52]]) { oval(ctx, x, y, r, .14, '#3b1d1230'); oval(ctx, x, y - r * .85, r, r * .85, '#c2447c', L); shape(ctx, null, .03, c => { for (const s of [-1, 0, 1]) { c.moveTo(x, y - r * 1.650); c.quadraticCurveTo(x + s * r * .8, y - r * .85, x + s * .06, y - .04); } }, '#8f2a58'); shape(ctx, null, .08, c => { c.moveTo(x, y - r * 1.650); c.lineTo(x + .08, y - r * 1.650 - .24); }, '#9c6a2c'); } },
  () => { shade(.6); for (let i = 0; i < 6; i++) oval(ctx, Math.sin(i * 2) * .05, -.12 - i * .17, .78, .2, i % 2 ? '#fff' : '#cfe6ff', L); },
  () => { shade(.6); shape(ctx, '#2fbf71', L, c => { c.moveTo(-.35, 0); c.lineTo(-.35, -1.150); c.quadraticCurveTo(-.35, -1.400, -.14, -1.550); c.lineTo(-.14, -1.900); c.lineTo(.14, -1.900); c.lineTo(.14, -1.550); c.quadraticCurveTo(.35, -1.400, .35, -1.150); c.lineTo(.35, 0); c.closePath(); }); box(ctx, -.35, -.95, .7, .5, 0, '#fff4e2', L); box(ctx, -.17, -2.080, .34, .22, .06, '#e8303f', L); eyes(ctx, 0, -.7, .1, .14, 0, 0, 1, .03); },
];

// ---- the star ----
function samosa(mood) {
  const air = run.y > 0, sl = run.slide > 0, wide = sl ? 1.250 : 1 + squash * .25, tall = sl ? .56 : 1 - squash * .22, bob = air || sl ? 0 : Math.abs(Math.sin(stride)) * .07;
  ctx.save(); ctx.globalAlpha *= .8; oval(ctx, 0, 0, .46 / (1 + run.y * .5), .12 / (1 + run.y * .5), '#3b1d1255'); ctx.restore();
  ctx.translate(0, -run.y - bob); ctx.rotate(lean);
  if (air && run.vy < 5 && !calm) ctx.rotate(Math.sin(clamp((5 - run.vy) / 13) * Math.PI) * .22 * (run.lane || 1));
  for (const s of [-1, 1]) { // legs and shoes
    const a = air ? s * .5 : Math.sin(stride + (s > 0 ? Math.PI : 0)), fxp = s * .2 + (air ? s * .12 : 0), fy = air ? -.1 : -Math.max(0, a) * .24;
    if (sl) { shape(ctx, null, .11, c => { c.moveTo(s * .2, -.15); c.lineTo(s * .3, -.02); }); oval(ctx, s * .34, -.05, .17, .1, '#246bfe', L); continue; }
    shape(ctx, null, .1, c => { c.moveTo(s * .19, -.36); c.quadraticCurveTo(s * .26, -.2, fxp, fy - .06); });
    box(ctx, fxp - .14, fy - .15, .28, .17, .07, '#246bfe', L); box(ctx, fxp - .15, fy - .02, .3, .06, .03, '#fff', .03);
  }
  ctx.translate(0, sl ? -.05 : -.3); ctx.scale(wide, tall);
  for (const s of [-1, 1]) { const a = mood === 'turbo' ? -1.900 : -.7 + Math.sin(stride * 1.500 + (s > 0 ? 2 : 0)) * .8, x = s * .4, ex = x + s * Math.cos(a) * .4, ey = -.32 + Math.sin(a) * .42; shape(ctx, null, .09, c => { c.moveTo(x, -.32); c.quadraticCurveTo(x + s * .24, -.3, ex, ey); }); oval(ctx, ex, ey, .1, .1, '#fff', L * .8); }
  const body = c => { c.moveTo(-.12, -.98); c.quadraticCurveTo(0, -1.160, .12, -.98); c.quadraticCurveTo(.42, -.62, .6, -.14); c.quadraticCurveTo(.64, .04, .46, .06); c.quadraticCurveTo(0, .14, -.46, .06); c.quadraticCurveTo(-.64, .04, -.6, -.14); c.quadraticCurveTo(-.42, -.62, -.12, -.98); };
  const f = ctx.createLinearGradient(-.4, -1, .4, .1); f.addColorStop(0, mood === 'turbo' ? '#ffd873' : '#ffd277'); f.addColorStop(.55, mood === 'turbo' ? '#ff9a2b' : '#eda036'); f.addColorStop(1, mood === 'turbo' ? '#ff5a1f' : '#c9731f'); shape(ctx, f, L * 1.200, body);
  shape(ctx, null, .035, c => { c.moveTo(.04, -.98); c.quadraticCurveTo(.3, -.5, .36, -.02); }, '#a8591899'); for (const [x, y] of [[-.4, -.12], [.45, -.2], [-.24, -.78], [.24, -.72], [.02, -.02]]) oval(ctx, x, y, .03, .022, '#a85918');
  for (let i = -4; i <= 4; i++) oval(ctx, i * .118, .06 - Math.abs(i) * .008, .075, .06, '#f2b04c', L * .7); // the pinched edge
  oval(ctx, -.3, -.3, .08, .05, '#ff7d5a80'); oval(ctx, .3, -.3, .08, .05, '#ff7d5a80');
  const scared = mood !== 'turbo' && (run.danger > 0 || state === 'caught');
  eyes(ctx, 0, -.5, .165, .175, clamp(-run.x * .3, -1, 1) + Math.sin(t * 3) * .2, scared ? .7 : .25, scared ? 1.250 : 1, .04);
  if (mood === 'turbo') { box(ctx, -.4, -.64, .34, .22, .07, '#1d120c', .03); box(ctx, .06, -.64, .34, .22, .07, '#1d120c', .03); shape(ctx, null, .05, c => { c.moveTo(-.08, -.58); c.lineTo(.08, -.58); }); shape(ctx, null, .035, c => { c.moveTo(-.32, -.5); c.lineTo(-.24, -.59); c.moveTo(.14, -.5); c.lineTo(.22, -.59); }, '#fff'); mouth(ctx, 0, -.28, .17, 'grin', .04); }
  else { for (const s of [-1, 1]) shape(ctx, null, .045, c => { c.moveTo(s * .3, -.73 + (scared ? .04 : 0)); c.lineTo(s * .1, -.76 - (scared ? .05 : 0)); }); mouth(ctx, 0, -.27, .13, scared || air ? 'scream' : 'worry', .04); }
  if (scared) for (const s of [-1, 1]) { const k = (t * 2.500 + (s > 0 ? .5 : 0)) % 1; oval(ctx, s * (.42 + k * .3), -.85 - Math.sin(k * 3) * .2, .05, .075, '#6fd3ff', .025, s * .6); }
}

function catBehind() { // only his back: he is chasing too
  if (catUp < .02) return;
  const { W, H } = v, r = Math.min(W * .27, H * .2), up = Math.min(catUp, 1), x = lerp(CX, sx(run.x, NEAR), .55) + Math.sin(t * 7) * r * .06, y = H + r * 1.500 - up * r * 1.550 - Math.abs(Math.sin(t * 8)) * r * .1, Lw = r * .06;
  for (const s of [-1, 1]) { const k = state === 'caught' ? 1 : Math.max(0, Math.sin(t * 6 + (s > 0 ? Math.PI : 0))), px = x + s * r * (1.200 - k * .35), py = y - r * (.1 + k * .95) * up; shape(ctx, null, r * .42, c => { c.moveTo(x + s * r * .9, H + r * .5); c.lineTo(px, py); }); shape(ctx, null, r * .34, c => { c.moveTo(x + s * r * .9, H + r * .5); c.lineTo(px, py); }, '#f7932b'); oval(ctx, px, py, r * .27, r * .24, '#fff3dc', Lw); shape(ctx, null, Lw * .8, c => { for (const i of [-1, 0, 1]) { c.moveTo(px + i * r * .12, py - r * .2); c.lineTo(px + i * r * .14, py - r * .34); } }); }
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 7) * .05);
  for (const s of [-1, 1]) shape(ctx, '#f7932b', Lw, c => { c.moveTo(s * r * .95, -r * .05); c.lineTo(s * r * 1, -r * .98); c.lineTo(s * r * .3, -r * .75); });
  oval(ctx, 0, r * .1, r * 1.080, r * .95, '#f7932b', Lw); for (const i of [-1, 0, 1]) shape(ctx, '#c9621a', 0, c => { c.moveTo(i * r * .3 - r * .1, -r * .74); c.lineTo(i * r * .3 + r * .1, -r * .74); c.lineTo(i * r * .28, -r * .05); });
  hat(ctx, r, Lw, t); ctx.restore();
}

// ---- playing ----
const SAY = { jar: ['OUCH!', 'PICKLED!'], cooker: ['TSSSS!', 'HOT HOT!'], fork: ['POKED!', 'YIKES!'], pin: ['TRIPPED!', 'OOPS!'], bar: ['BONK!', 'SOUR!'] };
const ENDS = ['Billu says you needed more chutney.', 'Crispy outside, delicious inside.', 'That was one very happy cat.', 'So close to freedom. So close to lunch.', 'Best snack Billu ever chased.'];
const pick = a => a[Math.random() * a.length | 0], at = (x, y, z = NEAR) => [sx(x, z), sy(y, z)];
function start() { run = newRun(); state = 'run'; stride = 0; flying = []; fx.p = []; fx.w = []; g.setScore(0); tune([392, 523, 659, 784], .08); fx.word('RUN!', v.W / 2, v.H * .45, Math.min(v.W, v.H) * .2); }
const title = intro('Runaway', 'Samosa', 'Swipe left or right to dodge, up to jump and down to slide. Eat a chilli to go turbo!', start);
g.onRestart(() => { title.hidden = true; start(); });
onDirection(g.stage, d => {
  if (state !== 'run' || g.isOver) return;
  const e = press(run, d);
  if (e === 'swish') noise(.13, 700, 1800, { vol: .1 }); else if (e === 'jump') { tone(280, 720, .22, { type: 'square', vol: .05 }); squash = -.6; } else if (e === 'slide') noise(.3, 1600, 300, { vol: .12 });
}, true);
addEventListener('keydown', e => { if (e.code === 'Space' && state === 'run' && !g.isOver && !e.target.closest('button,a')) { e.preventDefault(); if (press(run, 'up')) tone(280, 720, .22, { type: 'square', vol: .05 }); } });

function react({ e, o }) {
  const u = Math.min(v.W, v.H) / 400, [x, y] = at(o?.lane == null ? run.x : o.lane * LANE, .6 + (o?.y || 0));
  const fling = () => flying.push({ o, x, y, vx: (Math.random() - .5) * 700 * u + (x - CX) * 2, vy: -620 * u, rot: 0, s: F / NEAR });
  if (e === 'jalebi') { fx.burst(x, y, 6, ['#ffd873', '#ff9416', '#fff'], { speed: 190 * u, size: 5 * u, life: .4 }); tone(880 + (run.jalebi % 6) * 90, 1320 + (run.jalebi % 6) * 90, .1, { type: 'triangle', vol: .1 }); if (run.jalebi % 25 === 0) fx.word(pick(['YUM!', 'SWEET!', 'JALEBI JOY!']), v.W / 2, v.H * .42, 44 * u); }
  else if (e === 'land') { squash = 1; for (const s of [-1, 1]) fx.puff(at(run.x, 0)[0] + s * 20 * u, at(run.x, 0)[1], 9 * u, s * 90 * u, -20); }
  else if (e === 'hit') { fling(); fx.shake = 1; flash = 1; squash = 1; fx.word(pick(SAY[o.k]), v.W / 2, v.H * .45, 50 * u, '#fff'); fx.burst(x, y, 16, ['#fff', '#ffc52e', '#ff3d5a'], { speed: 380 * u, size: 8 * u }); noise(.25, 900, 150, { vol: .35 }); tone(520, 130, .35, { type: 'sawtooth', vol: .08 }); tone(700, 900, .35, { type: 'triangle', vol: .08, delay: .3 }); }
  else if (e === 'lid-lost') { fling(); fx.shake = .6; fx.word('CLANG!', v.W / 2, v.H * .45, 50 * u, '#bfe9ff'); fx.burst(x, y, 14, ['#d5e3ee', '#5cc8ff', '#fff'], { speed: 360 * u, size: 8 * u }); tone(1500, 1200, .5, { type: 'triangle', vol: .15 }); tone(2210, 2000, .4, { vol: .08 }); }
  else if (e === 'smash') { fling(); fx.shake = .5; fx.burst(x, y, 14, ['#ff9416', '#ffd23e', '#ff3d5a'], { speed: 420 * u, size: 9 * u }); if (Math.random() < .5) fx.word(pick(['SMASH!', 'WHAM!', 'SPICY!']), x, y, 38 * u, '#ff9a2b'); noise(.2, 500, 120, { vol: .3 }); }
  else if (e === 'chilli') { fx.word('TURBO MIRCHI!', v.W / 2, v.H * .42, 46 * u, '#ff7a3d'); fx.shake = .5; tune([523, 659, 784, 1047, 1319], .06, { type: 'square', vol: .06 }); noise(.7, 200, 2400, { vol: .2 }); }
  else if (e === 'lid') { fx.word('LID SHIELD!', v.W / 2, v.H * .42, 46 * u, '#bfe9ff'); tune([659, 988], .1); }
  else if (e === 'dead') { state = 'caught'; endT = 0; fx.shake = 1.400; flash = 1; fx.word('NOM NOM!', v.W / 2, v.H * .42, 62 * u); fx.burst(x, y, 26, ['#eda036', '#ffd277', '#2fbf71', '#fff4e2'], { speed: 420 * u, size: 9 * u, life: 1 }); noise(.3, 700, 100, { vol: .4 }); for (const i of [0, 1, 2]) noise(.12, 1400, 500, { vol: .25, delay: .35 + i * .2, q: 3 }); tune([523, 494, 466, 440], .17, { delay: 0, type: 'sawtooth', vol: .05 }); }
}

function put(x, y, z, draw) { const s = F / z; ctx.save(); ctx.translate(sx(x, z), sy(y, z)); ctx.scale(s, s); draw(); ctx.restore(); }

loop(dt => {
  t += dt; foot += ((state === 'title' ? .62 : .82) - foot) * Math.min(1, dt * 5); camera(); palette();
  if (state === 'run') { for (const e of update(run, dt)) react(e); g.setScore(score(run)); }
  else if (state === 'title') { run.dist += 6 * dt; run.speed = 6; }
  else if (state === 'caught') { endT += dt; if (endT > 1.500) { state = 'over'; g.over('Gobbled up!', `You ran ${Math.floor(run.dist)} metres and ate ${run.jalebi} jalebi. ${pick(ENDS)}`); } }
  if (state === 'run' || state === 'title') stride += dt * (6 + run.speed * .75);
  bend = calm ? 0 : Math.sin(run.dist * .009) * 3 + Math.sin(run.dist * .021) * 1.400;
  lean += ((run.lane * LANE - run.x) * .42 - lean) * Math.min(1, dt * 14); squash += (0 - squash) * Math.min(1, dt * 9); flash = Math.max(0, flash - dt * 3);
  const want = state === 'caught' || state === 'over' ? 1.500 : state === 'title' ? 0 : run.t < 2 ? 1 : run.danger > 0 ? .55 + run.danger * .06 : 0;
  catUp += (want - catUp) * Math.min(1, dt * 4); fx.update(dt);
  const u = Math.min(v.W, v.H) / 400, feet = at(run.x, 0);
  if (state === 'run' && run.y === 0 && Math.random() < dt * (run.turbo ? 40 : 14)) fx.puff(feet[0] + (Math.random() - .5) * 30 * u, feet[1], (run.turbo ? 11 : 6) * u, (Math.random() - .5) * 60, run.turbo ? 60 : 10, run.turbo ? pick(['#ff9416', '#ff3d3d', '#ffd23e']) : '#fff8ea');

  ctx.save(); fx.jolt(ctx, 22 * u);
  backdrop(); table();
  // everything standing on the table, far to near
  const list = run.objs.filter(o => o.d - run.dist < VIEW && o.d - run.dist + NEAR > 1.700).map(o => ({ z: o.d - run.dist + NEAR, x: (o.lane || 0) * LANE, f: () => DRAW[o.k](o) }));
  for (let i = Math.floor(run.dist / 6); i < (run.dist + VIEW) / 6; i++) { const z = i * 6 + 5 - run.dist + NEAR; if (z > 1.900) for (const s of [-1, 1]) { const k = (i * 7 + (s > 0 ? 3 : 0)) % 4; list.push({ z: z + (s > 0 ? 2.500 : 0), x: s * (LANE * 1.720 + 1.500 + (i % 3) * .5), f: PROPS[k] }); } }
  if (state !== 'over' && !(state === 'caught' && endT > .35)) list.push({ z: NEAR, x: run.x, me: true, f: () => { if (run.safe > 0 && !run.turbo && Math.sin(t * 40) > .3) ctx.globalAlpha = .45; if (run.turbo) { ctx.save(); ctx.translate(0, -.55 - run.y); ctx.scale(1.300, 1.300); glow('#ff7a1f'); ctx.restore(); } samosa(run.turbo > 0 ? 'turbo' : 'run'); if (run.lid) { ctx.globalAlpha = .85; ctx.save(); ctx.translate(0, -1.050); ctx.rotate(Math.sin(t * 6) * .06); shape(ctx, '#d5e3ee', L, c => { c.moveTo(-.5, 0); c.quadraticCurveTo(-.4, -.42, 0, -.42); c.quadraticCurveTo(.4, -.42, .5, 0); c.closePath(); }); oval(ctx, 0, -.48, .1, .09, '#e8303f', L); ctx.restore(); } } });
  list.sort((a, b) => b.z - a.z);
  for (const o of list) { ctx.globalAlpha = clamp((VIEW + NEAR - o.z) / 7); put(o.x, 0, o.z, o.f); }
  ctx.globalAlpha = 1;
  if (run.turbo > 0 && !calm) { ctx.strokeStyle = '#ffffff90'; ctx.lineWidth = 3 * u; for (let i = 0; i < 16; i++) { const a = i * TAU / 16 + (i % 3) * .1, k = (t * 2.500 + i * .37) % 1, r = lerp(.35, 1.100, k) * Math.max(v.W, v.H) * .6; ctx.beginPath(); ctx.moveTo(CX + Math.cos(a) * r, HY + Math.sin(a) * r); ctx.lineTo(CX + Math.cos(a) * r * 1.160, HY + Math.sin(a) * r * 1.160); ctx.stroke(); } }
  for (const f of flying) { f.vy += 1500 * u * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += dt * 11; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.scale(f.s * .8, f.s * .8); ctx.translate(0, .5); DRAW[f.o.k === 'bar' ? 'pin' : f.o.k](f.o.lane === null ? { ...f.o, lane: 0 } : f.o); ctx.restore(); }
  flying = flying.filter(f => f.y < v.H + 200 * u);
  catBehind(); fx.draw(ctx);
  if (run.turbo > 0 && state === 'run') { const w = Math.min(v.W * .5, 260); box(ctx, CX - w / 2, 72, w, 16, 8, '#3b1d12cc', 0); box(ctx, CX - w / 2 + 3, 75, Math.max(10, (w - 6) * run.turbo / 4.500), 10, 5, '#ff7a1f', 0); }
  ctx.restore();
  if (flash > 0 && !calm) { ctx.fillStyle = `rgba(255,255,255,${flash * .5})`; ctx.fillRect(0, 0, v.W, v.H); }
});
