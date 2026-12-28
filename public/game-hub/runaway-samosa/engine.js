// Runaway Samosa: the running, obstacles and collisions. No drawing in here, so it can be tested alone.
export const LANE = 1.2, VIEW = 46;
const GRAVITY = 26, JUMP = 8.6, SLIDE = .62, TURBO = 4.5;
const SOLID = ['jar', 'cooker', 'fork'];

export function newRun(rnd = Math.random) {
  return { rnd, dist: 0, speed: 9, t: 0, jalebi: 0, lane: 0, x: 0, y: 0, vy: 0, slide: 0, slideNext: false, turbo: 0, lid: false, safe: 0, danger: 0, dead: false, objs: [], nextRow: 24, nextGift: 110 };
}
export const score = r => Math.floor(r.dist) + r.jalebi * 5;

function addRow(r) {
  const { rnd } = r, d = r.nextRow, gap = r.base * .95 + 4 + rnd() * 5, roll = rnd(), add = (k, lane, at = d, y = 0) => r.objs.push({ k, lane, d: at, y });
  const free = [-1, 0, 1].sort(() => rnd() - .5);
  if (roll < .2) { // jump over, with an arc of jalebi showing the way
    add('pin', null);
    for (let i = -2; i <= 2; i++) add('jalebi', free[0], d + i * 1.300, 1.500 - i * i * .28);
  } else if (roll < .38) { // slide under
    add('bar', null);
    for (let i = -1; i <= 1; i++) add('jalebi', free[0], d + i * 1.300);
  } else {
    add(SOLID[rnd() * 3 | 0], free.pop());
    if (rnd() < Math.min(.7, .15 + d / 1500)) add(SOLID[rnd() * 3 | 0], free.pop());
    if (rnd() < .3) add('pin', free.at(-1));
  }
  if (d > r.nextGift) { add(rnd() < .55 ? 'chilli' : 'lid', free[0], d + gap / 2); r.nextGift = d + 130 + rnd() * 70; }
  else if (rnd() < .75) { const n = 3 + (rnd() * 3 | 0); for (let i = 0; i < n; i++) add('jalebi', free[0], d + gap / 2 + (i - n / 2) * 1.300); }
  r.nextRow += gap;
}

export function press(r, dir) {
  if (r.dead) return null;
  if (dir === 'left' || dir === 'right') { const to = r.lane + (dir === 'left' ? -1 : 1); if (Math.abs(to) > 1) return null; r.lane = to; return 'swish'; }
  if (dir === 'up') { if (r.y > .25) return null; r.vy = JUMP; r.y = Math.max(r.y, .01); r.slide = 0; r.slideNext = false; return 'jump'; }
  if (r.y > 0) { r.vy = -17; r.slideNext = true; } else r.slide = SLIDE;
  return 'slide';
}

// Moves the world on by dt and returns what happened: [{ e, o }].
export function update(r, dt) {
  const out = [];
  if (r.dead) return out;
  r.t += dt;
  r.base = Math.min(21, 9 + r.dist * .0085);
  const want = r.base * (r.turbo > 0 ? 1.600 : 1) * (r.danger > 6.200 ? .7 : 1);
  r.speed += (want - r.speed) * Math.min(1, dt * 5);
  const move = r.speed * dt;
  r.dist += move;
  for (const k of ['turbo', 'safe', 'danger', 'slide']) if (r[k] > 0) { r[k] = Math.max(0, r[k] - dt); if (k === 'turbo' && !r.turbo) { r.safe = 1.200; out.push({ e: 'turbo-end' }); } }
  r.x += (r.lane * LANE - r.x) * Math.min(1, dt * 15);
  if (r.y > 0 || r.vy > 0) {
    r.vy -= GRAVITY * dt; r.y += r.vy * dt;
    if (r.y <= 0) { r.y = r.vy = 0; out.push({ e: 'land' }); if (r.slideNext) { r.slide = SLIDE; r.slideNext = false; } }
  }
  while (r.nextRow < r.dist + VIEW) addRow(r);
  for (const o of r.objs) {
    if (o.gone) continue;
    const z = o.d - r.dist, dx = o.lane === null ? 0 : Math.abs(o.lane * LANE - r.x);
    if (o.k === 'jalebi') {
      const pull = r.turbo > 0; // turbo also vacuums up nearby jalebi
      if (z < .5 && z > -move - .5 && (pull || (dx < .65 && Math.abs(o.y - r.y) < 1))) { o.gone = true; r.jalebi++; out.push({ e: 'jalebi', o }); }
      continue;
    }
    if (z > .38 || z < -move - .38 || dx > .74) continue;
    if (o.k === 'chilli') { o.gone = true; r.turbo = TURBO; r.danger = 0; out.push({ e: 'chilli', o }); continue; }
    if (o.k === 'lid') { o.gone = true; r.lid = true; out.push({ e: 'lid', o }); continue; }
    if (o.k === 'pin' && r.y > .42) continue;
    if (o.k === 'bar' && (r.slide > 0 && r.y < .3)) continue;
    if (r.turbo > 0) { o.gone = true; out.push({ e: 'smash', o }); continue; }
    if (r.safe > 0) continue;
    o.gone = true;
    if (r.lid) { r.lid = false; r.safe = 1.200; out.push({ e: 'lid-lost', o }); }
    else if (r.danger > 0) { r.dead = true; out.push({ e: 'dead', o }); return out; }
    else { r.danger = 7; r.safe = 1.200; out.push({ e: 'hit', o }); } // first bump: the cat gets close
  }
  r.objs = r.objs.filter(o => !o.gone && o.d > r.dist - 3);
  return out;
}
