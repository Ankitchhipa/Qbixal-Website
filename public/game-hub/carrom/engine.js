// Carrom physics, rules and computer player. No drawing in here, so it can be tested alone.
// The playing surface is SIZE x SIZE. White ('w') shoots from the bottom, black ('b') from the top.
export const SIZE = 576, COIN = 12.5, STRIKER = 16, POCKET = 22, MAX_SPEED = 1500;
const FRICTION = 560, WALL = .75, BOUNCE = .92, STEP = 1 / 240, HEAVY = 2.5;
const MID = SIZE / 2, BASE = 100;
export const MIN_X = BASE, MAX_X = SIZE - BASE;
export const HOLES = [[POCKET, POCKET], [SIZE - POCKET, POCKET], [POCKET, SIZE - POCKET], [SIZE - POCKET, SIZE - POCKET]];
export const other = c => c === 'w' ? 'b' : 'w';
export const baseY = c => c === 'w' ? SIZE - BASE : BASE;

const coin = (kind, x, y) => ({ kind, x, y, vx: 0, vy: 0, r: COIN, m: 1 });

export function newGame(turn = 'w') {
  const coins = [coin('q', MID, MID)], d = COIN * 2 + .4;
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 - Math.PI / 2, b = a + Math.PI / 6;
    coins.push(coin(i % 2 ? 'b' : 'w', MID + d * Math.cos(a), MID + d * Math.sin(a)));
    coins.push(coin('w', MID + 2 * d * Math.cos(a), MID + 2 * d * Math.sin(a)));
    coins.push(coin('b', MID + Math.sqrt(3) * d * Math.cos(b), MID + Math.sqrt(3) * d * Math.sin(b)));
  }
  // Six inner coins alternate and the outer ring has six of each: nine white, nine black.
  return { coins, turn, score: { w: 0, b: 0 }, queen: 'board', winner: null };
}
const copy = g => ({ ...g, coins: g.coins.map(c => ({ ...c })), score: { ...g.score } });

// Nearest x on the baseline where the striker touches no coin.
export function freeX(g, x, side = g.turn) {
  const y = baseY(side), ok = v => v >= MIN_X && v <= MAX_X && g.coins.every(c => Math.hypot(c.x - v, c.y - y) > COIN + STRIKER + .5);
  x = Math.max(MIN_X, Math.min(MAX_X, x));
  for (let d = 0; d <= SIZE; d += 2) { if (ok(x + d)) return x + d; if (ok(x - d)) return x - d; }
  return x;
}
export const striker = (g, x, vx = 0, vy = 0) => ({ kind: 's', x, y: baseY(g.turn), vx, vy, r: STRIKER, m: HEAVY });

// Moves every disc one step. Pocketed discs leave `discs` and are added to `gone`.
export function step(discs, gone) {
  let moving = false;
  for (const p of discs) {
    const v = Math.hypot(p.vx, p.vy);
    if (!v) continue;
    const k = Math.max(0, v - FRICTION * STEP) / v;
    p.vx *= k; p.vy *= k; p.x += p.vx * STEP; p.y += p.vy * STEP;
    if (k) moving = true;
  }
  if (!moving) return false;
  for (let i = 0; i < discs.length; i++) for (let j = i + 1; j < discs.length; j++) {
    const a = discs[i], b = discs[j], dx = b.x - a.x, dy = b.y - a.y, R = a.r + b.r;
    if (dx > R || dx < -R || dy > R || dy < -R) continue;
    const d = Math.hypot(dx, dy) || .01;
    if (d >= R) continue;
    const nx = dx / d, ny = dy / d, sum = a.m + b.m, gap = R - d;
    a.x -= nx * gap * b.m / sum; a.y -= ny * gap * b.m / sum;
    b.x += nx * gap * a.m / sum; b.y += ny * gap * a.m / sum;
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel <= 0) continue;
    const J = (1 + BOUNCE) * rel / sum;
    a.vx -= J * b.m * nx; a.vy -= J * b.m * ny; b.vx += J * a.m * nx; b.vy += J * a.m * ny;
  }
  for (let i = discs.length; i--;) {
    const p = discs[i];
    if (HOLES.some(([x, y]) => (p.x - x) ** 2 + (p.y - y) ** 2 < (POCKET - 4) ** 2)) { gone.push(...discs.splice(i, 1)); continue; }
    if (p.x < p.r) { p.x = p.r; p.vx = Math.abs(p.vx) * WALL; } else if (p.x > SIZE - p.r) { p.x = SIZE - p.r; p.vx = -Math.abs(p.vx) * WALL; }
    if (p.y < p.r) { p.y = p.r; p.vy = Math.abs(p.vy) * WALL; } else if (p.y > SIZE - p.r) { p.y = SIZE - p.r; p.vy = -Math.abs(p.vy) * WALL; }
  }
  return true;
}

function putBack(g, kind) {
  for (let r = 0; r < SIZE / 2; r += 3) for (let a = 0; a < 6.28; a += r ? 6 / r : 7) {
    const x = MID + r * Math.cos(a), y = MID + r * Math.sin(a);
    if (g.coins.every(c => Math.hypot(c.x - x, c.y - y) > COIN * 2 + .2)) { g.coins.push(coin(kind, x, y)); return; }
  }
}

// Applies the rules once everything has stopped. `gone` is what fell in, striker included.
// Returns what happened, for the message line.
export function settle(g, gone) {
  const me = g.turn, op = other(me), n = k => gone.filter(c => c.kind === k).length;
  const own = n(me), opp = n(op), foul = n('s') > 0, events = [];
  let again = own > 0;
  g.score[me] += own; g.score[op] += opp;
  if (n('q')) g.queen = 'pending';
  const queenBack = () => { g.queen = 'board'; putBack(g, 'q'); events.push('queen-back'); };

  if (foul) { // this shot's coins come back, plus one more as the penalty
    const back = Math.min(g.score[me], own + 1);
    g.score[me] -= back;
    for (let i = 0; i < back; i++) putBack(g, me);
    if (g.queen === 'pending') queenBack();
    again = false; events.push('foul');
  } else if (g.queen === 'pending') {
    if (own) { g.queen = me; events.push('queen-covered'); }
    else if (n('q') && g.score[me] > 0) { again = true; events.push('queen-pending'); } // one more shot to cover it
    else queenBack();
  }
  // The last coin only counts once somebody has covered the queen.
  for (const c of [me, op]) if (g.score[c] === 9) {
    if (g.queen === 'w' || g.queen === 'b') g.winner ??= c;
    else { g.score[c]--; putBack(g, c); events.push('last-back'); if (c === me && g.queen !== 'pending') again = false; }
  }
  if (own && !foul) events.push('own');
  if (opp) events.push('opp');
  if (!again && !g.winner) g.turn = op;
  return { events, again };
}

// Plays a whole shot at once on a copy of the game.
export function simulate(g, shot) {
  const s = copy(g), gone = [];
  s.coins.push(striker(g, shot.x, shot.vx, shot.vy));
  for (let i = 0; i < 1600 && step(s.coins, gone); i++);
  s.coins = s.coins.filter(c => c.kind !== 's');
  settle(s, gone);
  return s;
}

export const LEVELS = {
  easy: { tries: 0, wobble: .05 },    // takes the obvious shot, often misses
  medium: { tries: 10, wobble: .024 }, // thinks a little, sometimes misses
  hard: { tries: 90, wobble: .002 },  // tests many shots and rarely misses
};
const normal = rnd => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

// Straight shots that could send a useful coin into a pocket, best looking first.
function options(g, rnd) {
  const me = g.turn, y0 = baseY(me), out = [];
  const queenOn = g.queen === 'board', last = g.score[me] === 8 && queenOn;
  const clear = (x1, y1, x2, y2, r, skip) => {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    return g.coins.every(c => {
      if (c === skip) return true;
      const t = Math.max(0, Math.min(L, ((c.x - x1) * dx + (c.y - y1) * dy) / L));
      return Math.hypot(c.x - x1 - dx * t / L, c.y - y1 - dy * t / L) > r + COIN;
    });
  };
  for (const c of g.coins) {
    if (c.kind === 'q' ? !(queenOn && g.score[me] > 0) : c.kind !== me || last) continue;
    for (const [hx, hy] of HOLES) {
      const d = Math.hypot(hx - c.x, hy - c.y) || 1, ux = (hx - c.x) / d, uy = (hy - c.y) / d;
      const gx = c.x - ux * (COIN + STRIKER), gy = c.y - uy * (COIN + STRIKER); // where the striker must be on contact
      if (gx < STRIKER || gy < STRIKER || gx > SIZE - STRIKER || gy > SIZE - STRIKER) continue;
      const open = clear(c.x, c.y, hx, hy, COIN, c);
      for (let i = 0; i < 13; i++) {
        const x = freeX(g, MIN_X + (MAX_X - MIN_X) * i / 12);
        const L = Math.hypot(gx - x, gy - y0) || 1, ax = (gx - x) / L, ay = (gy - y0) / L, cut = ax * ux + ay * uy;
        if (cut < .3) continue;
        const good = open && clear(x, y0, gx, gy, STRIKER, c);
        const hit = Math.sqrt(2 * FRICTION * d + 150 ** 2) / (1.37 * cut);
        const v = Math.min(MAX_SPEED, Math.sqrt(hit * hit + 2 * FRICTION * L));
        out.push({ x, vx: ax * v, vy: ay * v, rank: cut * 2 - d / SIZE - (good ? 0 : 3) + (c.kind === 'q' ? .3 : 0) + rnd() * .05 });
      }
    }
  }
  return out.sort((a, b) => b.rank - a.rank);
}
function anyShot(g, rnd) { // at a random coin, hard
  const mine = g.coins.filter(c => c.kind === g.turn), c = mine[rnd() * mine.length | 0] || g.coins[0];
  const x = freeX(g, MIN_X + rnd() * (MAX_X - MIN_X)), a = Math.atan2(c.y - baseY(g.turn), c.x - x) + (rnd() - .5) * .12, v = MAX_SPEED * (.6 + rnd() * .4);
  return { x, vx: Math.cos(a) * v, vy: Math.sin(a) * v };
}
function worth(g, me) {
  const op = other(me);
  if (g.winner) return g.winner === me ? 1000 : -1000;
  return g.score[me] * 10 - g.score[op] * 9 + (g.queen === me ? 25 : g.queen === op ? -25 : g.queen === 'pending' ? 12 : 0) + (g.turn === me ? 6 : 0);
}

// Picks the computer's shot. `pause` lets the page draw between batches of thinking.
export async function think(g, level, { rnd = Math.random, pause } = {}) {
  const { tries, wobble } = LEVELS[level], list = options(g, rnd), me = g.turn;
  let best = null;
  if (!tries) best = list.length && list[0].rank > -1 ? list[rnd() * Math.min(3, list.length) | 0] : anyShot(g, rnd);
  else {
    let top = -Infinity;
    for (let i = 0; i < tries; i++) {
      // Two thirds planned shots (at a few strengths), the rest free tries that can find banks and combinations.
      const base = i % 3 < 2 ? list[i - Math.floor(i / 3)] : null, k = [1, 1.25, .92][i % 3 === 0 ? 0 : 1];
      let shot = base ? { x: base.x, vx: base.vx * k, vy: base.vy * k } : anyShot(g, rnd);
      const v = Math.hypot(shot.vx, shot.vy);
      if (v > MAX_SPEED) shot = { x: shot.x, vx: shot.vx * MAX_SPEED / v, vy: shot.vy * MAX_SPEED / v };
      const w = worth(simulate(g, shot), me) + rnd() * .01;
      if (w > top) { top = w; best = shot; }
      if (pause && i % 6 === 5) await pause();
    }
  }
  const a = normal(rnd) * wobble, c = Math.cos(a), s = Math.sin(a), p = 1 + normal(rnd) * wobble;
  const vx = (best.vx * c - best.vy * s) * p, vy = (best.vx * s + best.vy * c) * p, lim = Math.min(1, MAX_SPEED / Math.hypot(vx, vy));
  return { x: best.x, vx: vx * lim, vy: vy * lim };
}
