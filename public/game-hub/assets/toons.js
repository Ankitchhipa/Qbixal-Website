// Shared by the two cartoon games: the full-screen canvas, drawing helpers, the cat, bursts and pop-up words.
import { isMuted, setMuted } from './sfx.js';
export const INK = '#3b1d12', TAU = Math.PI * 2;
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export const mix = (a, b, t) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], t))).join()})`; };

export function fullCanvas(stage, onSize) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d'), v = { c, ctx, W: 1, H: 1 };
  stage.append(c);
  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 2);
    v.W = c.clientWidth || innerWidth; v.H = c.clientHeight || innerHeight;
    c.width = Math.round(v.W * d); c.height = Math.round(v.H * d); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.lineJoin = ctx.lineCap = 'round';
    onSize?.(v);
  };
  new ResizeObserver(size).observe(c); size();
  return v;
}

export function muteButton() {
  const b = document.createElement('button'); b.className = 'mute'; b.type = 'button';
  const show = () => { b.setAttribute('aria-label', isMuted() ? 'Turn sound on' : 'Turn sound off'); b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500Z" fill="currentColor"/><path d="${isMuted() ? 'M16 9.500l5 5m0-5l-5 5' : 'M16 9a4.500 4.500 0 0 1 0 6M18.700 6.500a8 8 0 0 1 0 11'}"/></svg>`; };
  b.onclick = () => { setMuted(!isMuted()); b.blur(); show(); };
  show(); document.querySelector('.full').before(b);
}

export function intro(top, bottom, how, onPlay) {
  const el = document.createElement('div'); el.className = 'intro';
  el.innerHTML = `<p class="logo"><span>${top}</span><span>${bottom}</span></p><div class="go"><p>${how}</p><button type="button">Play</button></div>`;
  document.body.append(el);
  el.querySelector('button').onclick = () => { el.hidden = true; onPlay(); };
  return el;
}

// ---- drawing ----
export function shape(ctx, fill, line, draw, stroke = INK) {
  ctx.beginPath(); draw(ctx);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (line) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
}
export const oval = (ctx, x, y, rx, ry, fill, line, rot = 0) => shape(ctx, fill, line, c => c.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, TAU));
export const box = (ctx, x, y, w, h, r, fill, line) => shape(ctx, fill, line, c => c.roundRect(x, y, w, h, r));

// Two googly eyes. look is -1..1 each way; open 1 = normal, 1.3 = shocked, 0 = shut.
export function eyes(ctx, x, y, r, gap, lx = 0, ly = 0, open = 1, line = r * .22) {
  for (const s of [-1, 1]) {
    const ex = x + s * gap;
    if (open < .15) { shape(ctx, null, line * 1.300, c => c.arc(ex, y, r * .7, .15 * Math.PI, .85 * Math.PI)); continue; }
    oval(ctx, ex, y, r, r * open, '#fff', line);
    const p = r * (open > 1.150 ? .36 : .5);
    oval(ctx, ex + lx * (r - p) * .8, y + ly * (r * open - p) * .8, p, p, '#1d120c');
    oval(ctx, ex + lx * (r - p) * .8 - p * .3, y + ly * (r * open - p) * .8 - p * .35, p * .32, p * .32, '#fff');
  }
}
export function mouth(ctx, x, y, w, mood, line) {
  if (mood === 'scream') { oval(ctx, x, y + w * .35, w * .62, w * .75, '#7d1230', line); ctx.save(); ctx.beginPath(); ctx.ellipse(x, y + w * .35, w * .6, w * .73, 0, 0, TAU); ctx.clip(); oval(ctx, x, y + w * .95, w * .5, w * .4, '#ff7d95'); ctx.restore(); }
  else if (mood === 'grin') { shape(ctx, '#7d1230', line, c => { c.moveTo(x - w, y); c.quadraticCurveTo(x, y + w * 1.700, x + w, y); c.closePath(); }); shape(ctx, '#fff', 0, c => c.rect(x - w * .72, y + line * .4, w * 1.440, w * .24)); }
  else if (mood === 'worry') shape(ctx, null, line, c => { c.moveTo(x - w, y + w * .3); c.quadraticCurveTo(x - w * .5, y - w * .35, x, y + w * .15); c.quadraticCurveTo(x + w * .5, y + w * .65, x + w, y); });
  else if (mood === 'angry') { shape(ctx, '#fff', line, c => c.roundRect(x - w, y, w * 2, w * .8, w * .25)); shape(ctx, null, line * .7, c => { c.moveTo(x - w, y + w * .4); c.lineTo(x + w, y + w * .4); for (const i of [-.5, 0, .5]) { c.moveTo(x + w * i, y); c.lineTo(x + w * i, y + w * .8); } }); }
  else shape(ctx, null, line, c => { c.moveTo(x - w, y); c.quadraticCurveTo(x, y + w, x + w, y); });
}

// Chef Billu, the hungry cat, seen from the front. r is the size of his head.
export function cat(ctx, x, y, r, { mood = 'happy', t = 0, lx = 0, ly = 0 } = {}) {
  const L = r * .07;
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 2.200) * .04);
  for (const s of [-1, 1]) { shape(ctx, '#f7932b', L, c => { c.moveTo(s * r * .95, -r * .1); c.lineTo(s * r * .98, -r * .98); c.lineTo(s * r * .3, -r * .75); }); shape(ctx, '#ffb9b0', 0, c => { c.moveTo(s * r * .84, -r * .4); c.lineTo(s * r * .87, -r * .78); c.lineTo(s * r * .55, -r * .64); }); }
  oval(ctx, 0, 0, r * 1.080, r * .88, '#f7932b', L);
  for (const s of [-1, 1]) for (const i of [0, 1]) shape(ctx, '#c9621a', 0, c => { c.moveTo(s * r * 1.050, -r * (.02 - i * .24)); c.lineTo(s * r * .72, r * (.06 + i * .22)); c.lineTo(s * r * 1.020, r * (.13 + i * .24)); });
  hat(ctx, r, L, t);
  oval(ctx, 0, r * .36, r * .55, r * .38, '#fff3dc');
  eyes(ctx, 0, -r * .1, r * .25, r * .36, lx, ly, mood === 'shock' ? 1.350 : mood === 'yum' ? 0 : 1, L * .8);
  if (mood === 'angry') for (const s of [-1, 1]) shape(ctx, null, L * 1.600, c => { c.moveTo(s * r * .68, -r * .48); c.lineTo(s * r * .16, -r * .3); });
  shape(ctx, '#ff6f86', L * .7, c => { c.moveTo(-r * .11, r * .16); c.lineTo(r * .11, r * .16); c.lineTo(0, r * .28); c.closePath(); });
  if (mood === 'shock') mouth(ctx, 0, r * .4, r * .2, 'scream', L * .8);
  else if (mood === 'angry') mouth(ctx, 0, r * .4, r * .24, 'angry', L * .7);
  else { mouth(ctx, 0, r * .34, r * .32, 'grin', L * .8); if (mood === 'yum') oval(ctx, r * .2, r * .66, r * .14, r * .2, '#ff7d95', L * .7); }
  for (const s of [-1, 1]) for (const i of [-1, 0, 1]) shape(ctx, null, L * .5, c => { c.moveTo(s * r * .5, r * (.36 + i * .07)); c.lineTo(s * r * 1.250, r * (.32 + i * .17)); });
  ctx.restore();
}
export function hat(ctx, r, L, t = 0) {
  const w = Math.sin(t * 5) * r * .02;
  shape(ctx, '#fff', L, c => { c.moveTo(-r * .52, -r * .72); c.bezierCurveTo(-r * 1.050, -r * 1.250 + w, -r * .7, -r * 1.750, -r * .3, -r * 1.550); c.bezierCurveTo(-r * .15, -r * 1.950 - w, r * .3, -r * 1.900, r * .32, -r * 1.560); c.bezierCurveTo(r * .75, -r * 1.720, r * 1, -r * 1.220 - w, r * .52, -r * .72); c.quadraticCurveTo(0, -r * .86, -r * .52, -r * .72); });
  shape(ctx, null, L * .6, c => { for (const i of [-.2, .16]) { c.moveTo(r * i, -r * 1.050); c.lineTo(r * i * 1.200, -r * 1.350); } });
}

// ---- particles and pop-up words ----
export class Fx {
  constructor() { this.p = []; this.w = []; this.shake = 0; }
  burst(x, y, n, colours, { speed = 260, size = 7, life = .7, g = 700, up = 0 } = {}) {
    for (let i = 0; i < n && this.p.length < 260; i++) { const a = Math.random() * TAU, v = speed * (.3 + Math.random() * .7); this.p.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, s: size * (.5 + Math.random() * .8), c: colours[i % colours.length], life, max: life, g, rot: a }); }
  }
  puff(x, y, size, vx = 0, vy = -30, c = '#fff8ea', life = .5) { if (this.p.length < 260) this.p.push({ x, y, vx, vy, s: size, c, life, max: life, g: 0, puff: true }); }
  word(text, x, y, size, colour = '#ffc52e') { this.w.push({ text, x, y, size, colour, t: 0, tilt: (Math.random() - .5) * .3 }); }
  update(dt) {
    this.shake = Math.max(0, this.shake - dt * 2.500);
    for (const p of this.p) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    for (const w of this.w) w.t += dt;
    this.p = this.p.filter(p => p.life > 0); this.w = this.w.filter(w => w.t < 1);
  }
  jolt(ctx, unit) { if (this.shake > 0 && !calm) ctx.translate((Math.random() - .5) * unit * this.shake, (Math.random() - .5) * unit * this.shake); }
  draw(ctx) {
    for (const p of this.p) {
      const k = p.life / p.max;
      ctx.globalAlpha = p.puff ? k * .8 : Math.min(1, k * 2);
      oval(ctx, p.x, p.y, p.s * (p.puff ? 1.600 - k : k), p.s * (p.puff ? 1.600 - k : k), p.c);
    }
    ctx.globalAlpha = 1;
    for (const w of this.w) {
      const s = w.t < .15 ? lerp(.2, 1.250, w.t / .15) : w.t < .25 ? lerp(1.250, 1, (w.t - .15) / .1) : 1;
      ctx.save(); ctx.globalAlpha = clamp((1 - w.t) * 4); ctx.translate(w.x, w.y - w.t * w.size * .9); ctx.rotate(w.tilt); ctx.scale(s, s);
      text(ctx, w.text, 0, 0, w.size, w.colour); ctx.restore();
    }
  }
}
export function text(ctx, str, x, y, size, colour = '#fff', align = 'center') {
  ctx.font = `800 ${size}px "Baloo 2",Manrope,sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = size * .26; ctx.strokeStyle = INK; ctx.strokeText(str, x, y); ctx.fillStyle = colour; ctx.fillText(str, x, y);
}
