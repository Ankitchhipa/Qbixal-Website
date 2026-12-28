import { loop } from './shell.js';

const STOPS = [[24, 200, 235], [36, 107, 254], [112, 60, 255], [242, 24, 170], [255, 70, 100], [255, 179, 26]];
function colour(level, shade) {
  const n = STOPS.length, p = (((level / 4) % n) + n) % n, i = Math.floor(p), f = p - i;
  const a = STOPS[i], b = STOPS[(i + 1) % STOPS.length];
  return `rgb(${a.map((v, k) => Math.min(255, Math.round((v + (b[k] - v) * f) * shade))).join(',')})`;
}
const BH = 26, RANGE = 135, COS = Math.cos(Math.PI / 6);

export function createStack(canvas, { onScore = () => {}, onOver = () => {}, demo = false } = {}) {
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, tower, bits, cur, cam, score, state, overAt = 0, flash = 0;

  new ResizeObserver(() => {
    const d = Math.min(devicePixelRatio || 1, 3);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * d; canvas.height = H * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (tower) draw();
  }).observe(canvas);

  function reset(next) {
    tower = [{ x: 0, z: 0, w: 100, d: 100 }];
    bits = []; score = 0; cam = 0; flash = 0; state = next;
    spawn();
    if (next === 'play') onScore(0);
  }
  function spawn() {
    const top = tower.at(-1), axis = tower.length % 2 ? 'x' : 'z';
    cur = { ...top, axis, dir: 1, [axis]: top[axis] - RANGE };
  }
  function drop() {
    const top = tower.at(-1), a = cur.axis, s = a === 'x' ? 'w' : 'd';
    let off = cur[a] - top[a];
    if (Math.abs(off) < 4) { off = 0; flash = 1; }
    const left = top[s] - Math.abs(off);
    if (left <= 0 && score === 0) return; // the first tap can come too early; let it pass
    const level = tower.length;
    if (left <= 0) {
      bits.push({ ...cur, level, y: level * BH, v: 0 });
      cur = null;
      if (state === 'demo') return reset('demo');
      state = 'over'; overAt = performance.now();
      return onOver(score);
    }
    const kept = { x: top.x, z: top.z, w: top.w, d: top.d };
    kept[s] = left; kept[a] = top[a] + off / 2;
    if (off) {
      const piece = { ...kept, level, y: level * BH, v: 0 };
      piece[s] = Math.abs(off);
      piece[a] = kept[a] + Math.sign(off) * (left + Math.abs(off)) / 2;
      bits.push(piece);
    }
    tower.push(kept);
    score++;
    if (state === 'play') onScore(score);
    if (state === 'demo' && score > 14) return reset('demo');
    spawn();
  }

  function block(b, y, level) {
    const k = Math.min(W / 330, H / 370);
    const ox = W / 2, oy = H * .6 + cam * k;
    const p = (x, z, h) => [ox + (x - z) * COS * k, oy + ((x + z) / 2 - h) * k];
    const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, t = y + BH;
    const base = y;
    const face = (pts, shade) => {
      ctx.beginPath(); pts.forEach(q => ctx.lineTo(...q)); ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle = colour(level, shade); ctx.lineWidth = .6; ctx.fill(); ctx.stroke();
    };
    face([p(x0, z1, t), p(x1, z1, t), p(x1, z1, base), p(x0, z1, base)], .62);
    face([p(x1, z0, t), p(x1, z1, t), p(x1, z1, base), p(x1, z0, base)], .82);
    face([p(x0, z0, t), p(x1, z0, t), p(x1, z1, t), p(x0, z1, t)], 1.18);
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    const top = tower.at(-1), front = b => b.x + b.z >= top.x + top.z;
    bits.filter(b => !front(b)).forEach(b => block(b, b.y, b.level));
    // Coloured blocks below the start, so the tower always runs off the screen.
    for (let i = Math.floor(cam / BH) - 14; i < 0; i++) block(tower[0], i * BH, i);
    tower.forEach((b, i) => block(b, i * BH, i));
    if (flash > 0) {
      ctx.globalAlpha = flash * .7; ctx.fillStyle = '#fff';
      const k = Math.min(W / 330, H / 370), h = tower.length * BH, ox = W / 2, oy = H * .6 + cam * k;
      ctx.beginPath();
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j]) => {
        const x = top.x + i * top.w / 2, z = top.z + j * top.d / 2;
        ctx.lineTo(ox + (x - z) * COS * k, oy + ((x + z) / 2 - h) * k);
      });
      ctx.fill(); ctx.globalAlpha = 1;
    }
    bits.filter(front).forEach(b => block(b, b.y, b.level));
    if (cur) block(cur, tower.length * BH, tower.length);
  }

  reset(demo ? 'demo' : 'play');
  loop(dt => {
    if (!W) return;
    if (cur && !(still && state === 'demo')) {
      const a = cur.axis, top = tower.at(-1), before = cur[a] - top[a];
      cur[a] += cur.dir * Math.min(120 + tower.length * 3.500, 270) * dt;
      const now = cur[a] - top[a];
      if (Math.abs(now) > RANGE) { cur.dir = -Math.sign(now); cur[a] = top[a] + Math.sign(now) * RANGE; }
      if (state === 'demo' && before < 0 && now >= 0) {
        // The demo is good but not perfect, so the tower slims as it grows.
        cur[a] = top[a] + (Math.random() < .5 ? 0 : 7);
        drop();
      }
    }
    bits.forEach(b => { b.v += 700 * dt; b.y -= b.v * dt; });
    bits = bits.filter(b => b.y > cam - 500);
    flash = Math.max(0, flash - dt * 3);
    cam += ((tower.length - 1) * BH - cam) * Math.min(1, dt * 6);
    draw();
  });

  return {
    tap() {
      if (state === 'play') drop();
      else if (state === 'demo' || performance.now() - overAt > 500) reset('play');
    },
    restart() { reset('play'); },
  };
}
