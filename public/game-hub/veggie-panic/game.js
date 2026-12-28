import { shell, loop } from '../assets/shell.js';
import { INK, TAU, calm, lerp, clamp, fullCanvas, muteButton, intro, shape, oval, box, eyes, mouth, cat, Fx, text } from '../assets/toons.js';
import { tone, noise, tune } from '../assets/sfx.js';
import { VEG, newPanic, update, cut } from './engine.js';

const g = shell({ id: 'veggies', name: 'Veggie Panic', help: '' });
muteButton();
let U = 1; // pixels per world unit
const v = fullCanvas(g.stage, s => { U = s.H / 100; if (game) game.w = s.W / U; }), { ctx } = v, fx = new Fx();
var game; // read by the size callback above before the first round exists
game = newPanic(v.W / U);
let state = 'title', t = 0, halves = [], splats = [], potHop = 0, mood = 'happy', moodT = 0, flash = 0, endT = 0, heartPop = 0, titleWait = .2, orderPop = 0, swipe = { n: 0, t: 0 };
const blades = new Map();
const X = x => x * U, Y = y => v.H - y * U, unit = () => Math.min(v.W, v.H) / 400;
const pick = a => a[Math.random() * a.length | 0], feel = (m, s = 1.200) => { mood = m; moodT = s; };

// ---- vegetables: body shapes with radius 1 ----
const L = .085;
const KINDS = {
  tomato: { c: '#ff3b30', d: '#d3201c', flesh: '#ff8f78', juice: ['#ff3b30', '#ff8f78'], face: .12, body: c => c.ellipse(0, .06, 1, .9, 0, 0, TAU), extra() { shape(ctx, '#2fbf71', L * .8, c => { for (let i = 0; i < 10; i++) { const a = i * TAU / 10 - TAU / 4, r = i % 2 ? .16 : .5; c.lineTo(Math.cos(a) * r, -.78 + Math.sin(a) * r * .5); } c.closePath(); }); shape(ctx, null, .1, c => { c.moveTo(0, -.8); c.quadraticCurveTo(.03, -1, .14, -1.080); }, '#1d8a4e'); } },
  onion: { c: '#c94a86', d: '#96305f', flesh: '#ffe0ee', juice: ['#f3b6d3', '#ffffff'], face: .16, body: c => { c.moveTo(0, -1.150); c.bezierCurveTo(.14, -.75, 1, -.6, 1, .12); c.bezierCurveTo(1, .75, .5, .95, 0, .95); c.bezierCurveTo(-.5, .95, -1, .75, -1, .12); c.bezierCurveTo(-1, -.6, -.14, -.75, 0, -1.150); }, extra() { shape(ctx, null, .045, c => { for (const s of [-.8, -.42, .42, .8]) { c.moveTo(s * .12, -.95); c.quadraticCurveTo(s * 1.150, 0, s * .4, .9); } }, '#96305f'); shape(ctx, null, .06, c => { for (const s of [-1, 0, 1]) { c.moveTo(s * .06, .95); c.lineTo(s * .16, 1.120); } }, '#8a5a2b'); } },
  brinjal: { c: '#6a35b8', d: '#472183', flesh: '#f4ecc9', juice: ['#8a55d8', '#f4ecc9'], face: .32, body: c => { c.moveTo(-.4, -.75); c.bezierCurveTo(-.55, -.2, -.98, .1, -.86, .6); c.bezierCurveTo(-.7, 1.130, .7, 1.130, .86, .6); c.bezierCurveTo(.98, .1, .55, -.2, .4, -.75); c.quadraticCurveTo(0, -1, -.4, -.75); }, extra() { shape(ctx, '#2fbf71', L * .8, c => { c.moveTo(-.52, -.52); c.lineTo(-.4, -.9); c.quadraticCurveTo(0, -1.080, .4, -.9); c.lineTo(.52, -.52); c.lineTo(.24, -.66); c.lineTo(0, -.42); c.lineTo(-.24, -.66); c.closePath(); }); box(ctx, -.09, -1.250, .18, .3, .07, '#1d8a4e', L * .7); } },
  carrot: { c: '#ff8a1f', d: '#d9660c', flesh: '#ffc27a', juice: ['#ff8a1f', '#ffc27a'], face: -.16, body: c => { c.moveTo(-.6, -.62); c.quadraticCurveTo(0, -.95, .6, -.62); c.quadraticCurveTo(.62, .25, .1, 1.180); c.quadraticCurveTo(0, 1.300, -.1, 1.180); c.quadraticCurveTo(-.62, .25, -.6, -.62); }, extra() { for (const a of [-.45, 0, .45]) { ctx.save(); ctx.translate(0, -.72); ctx.rotate(a); oval(ctx, 0, -.36, .14, .4, '#2fbf71', L * .7); ctx.restore(); } shape(ctx, null, .05, c => { for (const [x, y, w] of [[-.42, .3, .22], [.2, .5, .2], [-.24, .75, .17]]) { c.moveTo(x, y); c.lineTo(x + w, y + .03); } }, '#d9660c'); } },
  lemon: { c: '#ffd92e', d: '#e0ac10', flesh: '#fff6bd', juice: ['#ffe95e', '#fffbd6'], face: .04, body: c => { c.moveTo(-1.180, 0); c.quadraticCurveTo(-.95, -.18, -.84, -.38); c.bezierCurveTo(-.45, -.98, .45, -.98, .84, -.38); c.quadraticCurveTo(.95, -.18, 1.180, 0); c.quadraticCurveTo(.95, .18, .84, .38); c.bezierCurveTo(.45, .98, -.45, .98, -.84, .38); c.quadraticCurveTo(-.95, .18, -1.180, 0); }, extra() { for (const [x, y] of [[-.7, .3], [.72, .22], [-.5, -.52], [.45, -.6], [.3, .66]]) oval(ctx, x, y, .035, .035, '#e0ac10'); } },
  pepper: { c: '#35b24a', d: '#1f8234', flesh: '#c6f0a6', juice: ['#35b24a', '#c6f0a6'], face: .1, body: c => { c.moveTo(0, -.72); c.bezierCurveTo(.3, -.98, .98, -.85, .95, -.2); c.bezierCurveTo(.95, .4, .75, .98, .42, .96); c.quadraticCurveTo(.2, .94, 0, .84); c.quadraticCurveTo(-.2, .94, -.42, .96); c.bezierCurveTo(-.75, .98, -.95, .4, -.95, -.2); c.bezierCurveTo(-.98, -.85, -.3, -.98, 0, -.72); }, extra() { shape(ctx, null, .05, c => { for (const s of [-1, 1]) { c.moveTo(s * .24, -.76); c.quadraticCurveTo(s * .6, 0, s * .28, .86); } }, '#1f8234'); shape(ctx, null, .2, c => { c.moveTo(0, -.74); c.quadraticCurveTo(0, -1, .2, -1.100); }); shape(ctx, null, .1, c => { c.moveTo(0, -.74); c.quadraticCurveTo(0, -1, .2, -1.100); }, '#8ed35a'); } },
  melon: { c: '#46b83d', d: '#1f7a2b', flesh: '#ff5468', juice: ['#ff5468', '#ff8f9c', '#1d120c'], face: .08, body: c => c.arc(0, 0, 1, 0, TAU), extra() { for (const s of [-.78, -.4, 0, .4, .78]) shape(ctx, null, .1, c => { c.moveTo(s * .2, -.95); for (let i = 1; i <= 6; i++) c.lineTo(s * Math.sin(i / 7 * Math.PI) * 1.050 + (i % 2 ? .05 : -.05), -.95 + i * .3); }, '#1f7a2b'); } },
  gold: { c: '#ffcf2e', d: '#e39a00', flesh: '#fff3b0', juice: ['#ffcf2e', '#fff3b0', '#ff7a3d'], face: .06, body: c => { for (let i = 0; i < 16; i++) { const a = i * TAU / 16 - TAU / 4, r = i % 2 ? .82 : 1.120; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); }, extra() {} },
};
function veg(k, look) {
  const d = KINDS[k], f = d.face;
  shape(ctx, d.c, 0, d.body);
  ctx.save(); ctx.beginPath(); d.body(ctx); ctx.clip(); ctx.globalAlpha *= .6; shape(ctx, d.d, 0, c => { c.rect(-2, -2, 4, 4); c.ellipse(-.22, -.24, 1.080, 1.080, 0, 0, TAU, true); }); ctx.globalAlpha /= .6; ctx.restore();
  d.extra(); shape(ctx, null, L, d.body);
  oval(ctx, -.48, -.44 + f * .5, .17, .09, '#ffffffb0', 0, -.7);
  const { m = 'calm', x = 0, y = 0 } = look || {};
  if (k === 'gold') { box(ctx, -.62, -.28, .54, .36, .1, '#1d120c', .05); box(ctx, .08, -.28, .54, .36, .1, '#1d120c', .05); shape(ctx, null, .07, c => { c.moveTo(-.1, -.16); c.lineTo(.1, -.16); }); shape(ctx, null, .05, c => { c.moveTo(-.5, -.06); c.lineTo(-.36, -.2); c.moveTo(.2, -.06); c.lineTo(.34, -.2); }, '#fff'); mouth(ctx, 0, .26, .3, 'grin', .06); return; }
  const sc = m !== 'calm', gap = k === 'carrot' ? .22 : .29, r = k === 'carrot' ? .2 : .245;
  oval(ctx, -.56 * (gap / .29), f + .26, .12, .07, '#ffffff55'); oval(ctx, .56 * (gap / .29), f + .26, .12, .07, '#ffffff55');
  eyes(ctx, 0, f - .06, r, gap, x, y, m === 'cut' ? 1.350 : sc ? 1.300 : 1, .05);
  if (sc) for (const s of [-1, 1]) shape(ctx, null, .055, c => { c.moveTo(s * (gap + .2), f - .44); c.lineTo(s * (gap - .12), f - .52); });
  mouth(ctx, 0, f + .32, sc ? .17 : .16, sc ? 'scream' : 'smile', .055);
}
function cooker(look) {
  ctx.rotate(Math.sin(t * 30) * .03);
  box(ctx, .8, -.18, .75, .26, .1, '#33272b', L); box(ctx, -.95, -.42, 1.900, 1.300, .3, '#b9c5d1', L); box(ctx, -.78, -.28, .18, .95, .08, '#eaf1f7');
  shape(ctx, '#9fafbe', L, c => { c.moveTo(-1.020, -.4); c.quadraticCurveTo(0, -1.180, 1.020, -.4); c.closePath(); }); box(ctx, -.13, -1.180, .26, .34, .08, '#ff3d3d', L);
  eyes(ctx, 0, .06, .2, .3, look.x, look.y, 1, .055); for (const s of [-1, 1]) shape(ctx, null, .1, c => { c.moveTo(s * .58, -.32); c.lineTo(s * .13, -.12); }); mouth(ctx, 0, .38, .26, 'angry', .055);
  for (let i = 0; i < 3; i++) { const k = (t * 1.800 + i / 3) % 1; ctx.globalAlpha = (1 - k) * .9; oval(ctx, Math.sin(k * 7 + i) * .16, -1.300 - k * .8, .13 + k * .22, .12 + k * .2, '#fff'); } ctx.globalAlpha = 1;
}
function half(h) { // one side of a sliced vegetable, with the juicy inside showing along the cut
  const d = KINDS[h.k]; ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.rot); ctx.scale(h.r, h.r);
  ctx.save(); ctx.rotate(h.a); ctx.beginPath(); ctx.rect(-3, h.side > 0 ? 0 : -3, 6, 3); ctx.clip(); ctx.rotate(-h.a); veg(h.k, { m: 'cut', x: Math.cos(t * 14), y: Math.sin(t * 14) }); ctx.restore();
  ctx.rotate(h.a); const w = h.k === 'carrot' ? lerp(1, .52, Math.abs(Math.cos(h.a))) : .93;
  oval(ctx, 0, 0, w, .24, d.flesh, L); oval(ctx, 0, 0, w * .72, .14, '#ffffff66');
  if (h.k === 'tomato' || h.k === 'melon' || h.k === 'lemon' || h.k === 'brinjal') for (const x of [-.5, -.18, .16, .48]) oval(ctx, x * w, (x > 0 ? .04 : -.04), .05, .03, h.k === 'melon' ? '#1d120c' : d.d);
  if (h.k === 'onion') { oval(ctx, 0, 0, .6, .14, null, .04); oval(ctx, 0, 0, .3, .07, null, .04); }
  ctx.restore();
}

// ---- the kitchen ----
function kitchen() {
  const { W, H } = v, u = unit(), hot = game.frenzy > 0 && state === 'play', counter = H * .86;
  const w = ctx.createLinearGradient(0, 0, 0, counter); w.addColorStop(0, hot ? '#ff4f7b' : '#ff9a3d'); w.addColorStop(1, hot ? '#ffb52e' : '#ffd98a'); ctx.fillStyle = w; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2, counter); if (!calm) ctx.rotate(t * (hot ? .35 : .04)); ctx.fillStyle = hot ? '#ffffff38' : '#ffffff22'; // sunburst
  for (let i = 0; i < 16; i++) { ctx.rotate(TAU / 16); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-H * .24, -H * 1.900); ctx.lineTo(H * .24, -H * 1.900); ctx.fill(); } ctx.restore();
  // pans and spoons swaying on a rail
  const ry = H * .2; ctx.globalAlpha = .28; shape(ctx, null, 7 * u, c => { c.moveTo(-9, ry); c.lineTo(W + 9, ry); }, '#a5411a');
  for (let i = 0; i * 74 * u < W + 40; i++) { ctx.save(); ctx.translate(20 * u + i * 74 * u, ry); ctx.rotate(Math.sin(t * 1.600 + i) * .07); shape(ctx, null, 8 * u, c => { c.moveTo(0, 0); c.lineTo(0, 62 * u); }, '#a5411a'); if (i % 3 === 0) oval(ctx, 0, 84 * u, 26 * u, 26 * u, '#a5411a'); else if (i % 3 === 1) oval(ctx, 0, 76 * u, 13 * u, 19 * u, '#a5411a'); else box(ctx, -13 * u, 56 * u, 26 * u, 40 * u, 5 * u, '#a5411a'); ctx.restore(); } ctx.globalAlpha = 1;
  for (const s of splats) { ctx.globalAlpha = clamp(s.life / 2) * .5; for (const b of s.b) oval(ctx, s.x + b.x, s.y + b.y, b.r, b.r, s.c); } ctx.globalAlpha = 1;
  ctx.fillStyle = '#a5592a'; ctx.fillRect(0, counter, W, H); ctx.fillStyle = '#c4713a'; ctx.fillRect(0, counter, W, 14 * u); shape(ctx, null, 4 * u, c => { c.moveTo(-9, counter); c.lineTo(W + 9, counter); });
}
function pot() {
  const { W, H } = v, s = Math.min(W * .27, H * .17), y = H + s * .1, hop = Math.sin(potHop * 18) * potHop * .1, x = W / 2;
  ctx.save(); ctx.translate(x, y); ctx.scale(1 + hop, 1 - hop);
  for (const k of [-1, 1]) shape(ctx, null, s * .15, c => c.arc(k * s * 1.040, -s * .55, s * .17, 0, TAU)), shape(ctx, null, s * .07, c => c.arc(k * s * 1.040, -s * .55, s * .17, 0, TAU), '#246bfe');
  shape(ctx, '#246bfe', s * .06, c => { c.moveTo(-s, -s * .85); c.lineTo(-s * .92, s * .3); c.lineTo(s * .92, s * .3); c.lineTo(s, -s * .85); c.closePath(); }); box(ctx, -s * .8, -s * .66, s * .13, s * .7, s * .06, '#7fb0ff');
  oval(ctx, 0, -s * .87, s * 1.050, s * .2, '#5c93ff', s * .06); oval(ctx, 0, -s * .87, s * .88, s * .13, '#ff9a3d');
  for (let i = 0; i < 6; i++) { const k = (t * 1.300 + i * .37) % 1; oval(ctx, Math.sin(i * 2.400) * s * .65, -s * .87, s * .1 * Math.sin(k * Math.PI), s * .07 * Math.sin(k * Math.PI), '#ffd98a'); }
  eyes(ctx, 0, -s * .38, s * .13, s * .2, Math.sin(t), -.8, potHop > .4 ? 1.300 : 1, s * .035); mouth(ctx, 0, -s * .16, s * .11, potHop > .4 ? 'scream' : 'smile', s * .035);
  ctx.restore();
}
function hud() {
  const { W, H } = v, u = Math.min(unit(), 1.350), top = Math.max(66, 58 * u);
  for (let i = 0; i < 3; i++) { const on = i < game.hearts, s = 11 * u * (on && i === game.hearts - 1 ? 1 + heartPop * .5 : 1), x = 24 * u + i * 30 * u, y = top + 14 * u; ctx.save(); ctx.translate(x, y); ctx.scale(s, s); shape(ctx, on ? '#ff2e4d' : '#3b1d1266', .3, c => { c.moveTo(0, .95); c.bezierCurveTo(-1.600, -.1, -1, -1.250, 0, -.5); c.bezierCurveTo(1, -1.250, 1.600, -.1, 0, .95); }); if (on) oval(ctx, -.5, -.35, .2, .14, '#ffffffc0', 0, -.6); ctx.restore(); }
  // Chef Billu and his order
  const r = 27 * u, cx = W - 46 * u, cy = top + 46 * u, b = blades.values().next().value; let lx = -.5, ly = .6; if (b?.length) { const p = b.at(-1), a = Math.atan2(p.y - cy, p.x - cx); lx = Math.cos(a); ly = Math.sin(a); }
  cat(ctx, cx, cy + (mood === 'happy' ? 0 : -Math.abs(Math.sin(t * 10)) * 5 * u), r, { mood, t, lx, ly });
  const o = game.order; if (o) {
    const k = 1 + orderPop * .18, bw = 112 * u, bh = 52 * u; ctx.save(); ctx.translate(cx - r * 1.350, cy - 2 * u); ctx.scale(k, k);
    shape(ctx, '#fff', 3.500 * u, c => { c.roundRect(-bw, -bh / 2, bw, bh, 15 * u); }); shape(ctx, '#fff', 0, c => { c.moveTo(-3 * u, -8 * u); c.lineTo(11 * u, 3 * u); c.lineTo(-3 * u, 9 * u); }); shape(ctx, null, 3.500 * u, c => { c.moveTo(0, -8 * u); c.lineTo(11 * u, 3 * u); c.lineTo(0, 9 * u); });
    ctx.save(); ctx.translate(-bw + 27 * u, -3 * u); ctx.scale(14.500 * u, 14.500 * u); veg(o.k); ctx.restore(); text(ctx, `${o.got}/${o.need}`, -bw + 77 * u, -3 * u, 25 * u, '#ffc52e');
    box(ctx, -bw + 10 * u, bh / 2 - 11 * u, bw - 20 * u, 5 * u, 2.500 * u, '#ecdcc8'); box(ctx, -bw + 10 * u, bh / 2 - 11 * u, Math.max(5 * u, (bw - 20 * u) * o.left / o.total), 5 * u, 2.500 * u, o.left < 5 ? '#ff2e4d' : '#2fbf71'); ctx.restore();
  }
  if (game.frenzy > 0) { const w = Math.min(W * .5, 260); box(ctx, W / 2 - w / 2, H * .3, w, 16, 8, '#3b1d12cc'); box(ctx, W / 2 - w / 2 + 3, H * .3 + 3, Math.max(10, (w - 6) * game.frenzy / 5.500), 10, 5, '#ffcf2e'); }
}

// ---- playing ----
const ENDS = ['The vegetables are writing a complaint letter.', 'Billu is ordering pizza instead.', 'The onions made everybody cry.', 'Somewhere, a carrot is telling its children about you.', 'Salad has never been this dramatic.'];
function start() { game = newPanic(v.W / U); state = 'play'; halves = []; splats = []; fx.p = []; fx.w = []; blades.clear(); feel('happy'); g.setScore(0); tune([523, 659, 784, 1047], .08); fx.word('CHOP CHOP!', v.W / 2, v.H * .45, 54 * unit()); }
const title = intro('Veggie', 'Panic', "Swipe to slice. Fill Billu's orders for a bonus, and never touch the angry cooker!", start);
g.onRestart(() => { title.hidden = true; start(); });

function sliced(o, a, wanted) {
  const x = X(o.x), y = Y(o.y), r = o.r * U, d = KINDS[o.k], u = unit(), nx = -Math.sin(a), ny = Math.cos(a);
  for (const side of [-1, 1]) halves.push({ k: o.k, x, y, r, rot: o.rot, a: a - o.rot, side, vx: X(o.vx) + nx * side * 170 * u, vy: -o.vy * U * .5 + ny * side * 130 * u - 130 * u, vr: side * (2 + Math.random() * 3) });
  fx.burst(x, y, 13, d.juice, { speed: 400 * u, size: 8 * u, life: .75, g: 900 * u });
  splats.push({ x, y, c: d.c, life: 4, b: Array.from({ length: 7 }, (_, i) => { const q = Math.random() * TAU, l = i ? r * (.5 + Math.random() * .9) : 0; return { x: Math.cos(q) * l, y: Math.sin(q) * l, r: r * (i ? .1 + Math.random() * .2 : .62) }; }) }); if (splats.length > 14) splats.shift();
  noise(.1, 2600, 900, { vol: .16 }); noise(.16, 500, 200, { vol: .28, delay: .03 }); tone(620 + Math.random() * 500, 1500, .1, { type: 'triangle', vol: .07 });
  if (wanted) { fx.word('+3', x, y - r, 34 * u, '#7dff9a'); orderPop = 1; feel('happy', .8); }
}
function react(list) {
  const u = unit();
  for (const { e, o, angle, wanted, heart, k } of list) {
    if (e === 'pop') { potHop = 1; fx.puff(v.W / 2, v.H * .86, 16 * u, 0, -70); tone(k === 'cooker' ? 150 : 260, k === 'cooker' ? 90 : 620, .14, { vol: .1 }); if (k === 'cooker') tone(1700, 2100, .5, { vol: .03 }); }
    else if (e === 'cut') { sliced(o, angle, wanted); if (t - swipe.t > .32) swipe = { n: 0, t }; swipe.n++; swipe.t = t; swipe.x = X(o.x); swipe.y = Y(o.y); }
    else if (e === 'chop') { const x = X(o.x), y = Y(o.y); fx.burst(x, y, 7, KINDS.melon.juice, { speed: 420 * u, size: 8 * u }); fx.shake = Math.max(fx.shake, .35); fx.word(String(o.cuts), x + (Math.random() - .5) * 90 * u, y - 50 * u, 36 * u); noise(.09, 1500 + o.cuts * 90, 400, { vol: .25 }); feel('yum', .6); }
    else if (e === 'melon-burst') { sliced(o, .6); fx.burst(X(o.x), Y(o.y), 40, KINDS.melon.juice, { speed: 700 * u, size: 11 * u, life: 1 }); fx.shake = .9; fx.word(o.cuts > 11 ? 'MELON MANIA!' : 'SPLAT!', v.W / 2, v.H * .4, 52 * u, '#ff8f9c'); noise(.4, 700, 90, { vol: .4 }); }
    else if (e === 'gold') { sliced(o, angle); flash = 1; fx.word('MASALA MADNESS!', v.W / 2, v.H * .4, 42 * u); tune([523, 659, 784, 1047, 1319, 1568], .06, { type: 'square', vol: .06 }); feel('yum', 5); }
    else if (e === 'miss') { fx.shake = .4; heartPop = 1; fx.word(pick(['MISSED!', 'IT GOT AWAY!', 'BYE BYE!']), clamp(X(o.x), 90 * u, v.W - 90 * u), v.H * .78, 32 * u, '#fff'); tone(400, 140, .3, { type: 'sawtooth', vol: .07 }); feel('angry'); }
    else if (e === 'boom') { const x = X(o.x), y = Y(o.y); flash = 1; fx.shake = 1.500; heartPop = 1; fx.word('KABOOM!', v.W / 2, v.H * .4, 62 * u, '#ff7a3d'); fx.burst(x, y, 34, ['#ff7a3d', '#ffcf2e', '#5a4a4a', '#fff'], { speed: 720 * u, size: 13 * u, life: .9 }); for (let i = 0; i < 12; i++) fx.puff(x, y, 24 * u, Math.cos(i) * 230 * u, Math.sin(i) * 230 * u, '#5a4a4a', .9); noise(.6, 400, 50, { vol: .6 }); tone(160, 40, .5, { type: 'square', vol: .12 }); feel('shock', 1.600); }
    else if (e === 'order') { orderPop = 1; tune([784, 988], .09); }
    else if (e === 'order-late') { feel('angry'); tone(300, 200, .3, { type: 'triangle' }); }
    else if (e === 'order-done') { fx.word(heart ? 'ORDER UP! +1 ♥' : 'ORDER UP! +20', v.W / 2, v.H * .36, 44 * u, '#7dff9a'); fx.burst(v.W - 60 * u, 110 * u, 24, ['#ff3d5a', '#ffcf2e', '#2fbf71', '#246bfe'], { speed: 420 * u, size: 8 * u, life: 1 }); tune([659, 784, 988, 1319], .08); feel('yum', 1.800); if (heart) heartPop = 1; }
    else if (e === 'over') { state = 'end'; endT = 0; feel('angry', 9); tune([494, 440, 392, 294], .16, { type: 'sawtooth', vol: .05 }); }
  }
  g.setScore(game.score);
}

// Every finger is its own knife.
const point = e => ({ x: e.clientX, y: e.clientY, t });
g.stage.addEventListener('pointerdown', e => { if (state === 'play') { blades.set(e.pointerId, [point(e)]); } });
addEventListener('pointermove', e => {
  const b = blades.get(e.pointerId); if (!b || state !== 'play' || g.isOver) return;
  for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
    const a = b.at(-1), p = point(q), d = Math.hypot(p.x - a.x, p.y - a.y); if (d < 3) continue;
    b.push(p); if (b.length > 24) b.shift();
    react(cut(game, a.x / U, (v.H - a.y) / U, p.x / U, (v.H - p.y) / U).map(c => c.angle === undefined ? c : { ...c, angle: -c.angle }));
    if (d > 60 && Math.random() < .25) noise(.1, 1200, 3000, { vol: .05 });
  }
});
const lift = e => blades.delete(e.pointerId); addEventListener('pointerup', lift); addEventListener('pointercancel', lift);

function knife(b) {
  const p = b.filter(q => t - q.t < .16); if (p.length < 2) return; const u = unit();
  for (const [w, c] of [[17, '#ff7a3d88'], [11, '#fff']]) { const l = [], r = []; p.forEach((q, i) => { const n = p[Math.min(i + 1, p.length - 1)], m = p[Math.max(i - 1, 0)], a = Math.atan2(n.y - m.y, n.x - m.x), k = w * u * .5 * i / (p.length - 1); l.push([q.x - Math.sin(a) * k, q.y + Math.cos(a) * k]); r.unshift([q.x + Math.sin(a) * k, q.y - Math.cos(a) * k]); }); shape(ctx, c, 0, s => [...l, ...r].forEach(q => s.lineTo(...q))); }
}

loop(dt => {
  t += dt; const u = unit(), slow = game.juggle ? .06 : 1;
  if (state === 'play') react(update(game, dt));
  else if (state === 'title') { // the vegetables show off behind the title
    if ((titleWait -= dt) < 0) { titleWait = .55; potHop = 1; const w = game.w, r = 7; game.items.push({ k: pick(VEG), r: Math.min(r, w * .13), x: w / 2, y: 0, vx: (Math.random() - .5) * w * .42, vy: 92 + Math.random() * 18, rot: 0, vr: (Math.random() - .5) * 4 }); }
    for (const o of game.items) { o.vy -= 98 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.vr * dt; } game.items = game.items.filter(o => o.y > -9);
  } else if (state === 'end' && (endT += dt) > 1.300) { state = 'over'; g.over('Kitchen closed!', `You scored ${game.score}. ${pick(ENDS)}`); }
  if (swipe.n && t - swipe.t > .32) { if (swipe.n >= 3) { game.score += swipe.n; g.setScore(game.score); fx.word(`COMBO x${swipe.n}!`, clamp(swipe.x, 100 * u, v.W - 100 * u), clamp(swipe.y, v.H * .3, v.H * .7), 42 * u); tune([784, 988, 1175], .06); feel('yum', 1); } swipe.n = 0; }
  if ((moodT -= dt) < 0) mood = 'happy'; for (const s of splats) s.life -= dt; splats = splats.filter(s => s.life > 0);
  potHop = Math.max(0, potHop - dt * 2.500); flash = Math.max(0, flash - dt * 2.500); heartPop = Math.max(0, heartPop - dt * 2); orderPop = Math.max(0, orderPop - dt * 4); fx.update(dt);

  ctx.save(); fx.jolt(ctx, 24 * u); kitchen();
  for (const h of halves) { h.vy += 1150 * u * dt * slow; h.x += h.vx * dt * slow; h.y += h.vy * dt * slow; h.rot += h.vr * dt * slow; half(h); } halves = halves.filter(h => h.y < v.H + h.r * 2);
  for (const o of game.items) {
    const x = X(o.x), y = Y(o.y), r = o.r * U; let look = { m: o.vy < -20 ? 'scared' : 'calm', x: Math.sin(t * 5 + o.r), y: -.3 };
    for (const b of blades.values()) { const p = b.at(-1), d = Math.hypot(p.x - x, p.y - y); if (d < r * 5) { const a = Math.atan2(p.y - y, p.x - x) - o.rot; look = { m: 'scared', x: Math.cos(a), y: Math.sin(a) }; } }
    const stretch = 1 + clamp(Math.abs(o.vy) / 900, 0, .12), big = game.juggle?.o === o ? 1 + Math.sin(t * 50) * .04 : 1;
    ctx.save(); ctx.translate(x, y); ctx.scale(big / stretch, big * stretch); ctx.rotate(o.rot); ctx.scale(r, r); if (o.k === 'gold') { ctx.save(); ctx.rotate(t * 2); for (let i = 0; i < 8; i++) { ctx.rotate(TAU / 8); shape(ctx, '#fff8c988', 0, c => { c.moveTo(0, 0); c.lineTo(-.25, -1.900); c.lineTo(.25, -1.900); }); } ctx.restore(); }
    if (o.k === 'cooker') { ctx.rotate(-o.rot * .8); cooker(look); } else veg(o.k, look); ctx.restore();
  }
  pot(); for (const b of blades.values()) knife(b); if (state !== 'title') hud(); fx.draw(ctx); ctx.restore();
  if (flash > 0 && !calm) { ctx.fillStyle = `rgba(255,255,255,${flash * .6})`; ctx.fillRect(0, 0, v.W, v.H); }
});
