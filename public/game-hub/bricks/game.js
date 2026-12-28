import { shell, board, loop } from '../assets/shell.js';

const g = shell({ id: 'bricks', name: 'Brick Breaker', help: 'Drag left and right to move. Tap to launch the ball.' });
const W = 360, H = 520, R = 7, PY = H - 44, PW = 74, COLS = 7, BW = 44, BH = 18, GAP = 5;
const { canvas, ctx } = board(g.stage, W, H, 480);
const COL = ['#ff236d', '#ffb31a', '#65d9c5', '#18c8eb', '#246bfe', '#8a5cff'];
const MAPS = [
  ['1111111', '1111111', '1111111', '1111111'],
  ['1010101', '0101010', '1010101', '0101010', '1111111'],
  ['0001000', '0011100', '0111110', '1111111', '0111110', '0011100'],
  ['1110111', '1010101', '1110111', '0011100', '1111111', '1010101'],
];
const X0 = (W - COLS * BW - (COLS - 1) * GAP) / 2;
let px, ball, bricks, level, lives, score, state, keys = {};

function build() {
  bricks = [];
  MAPS[level % MAPS.length].forEach((row, r) => [...row].forEach((v, c) => { if (v === '1') bricks.push({ x: X0 + c * (BW + GAP), y: 50 + r * (BH + GAP), c: COL[r] }); }));
  hold();
}
function hold() { state = 'hold'; ball = { x: px, y: PY - R - 1, vx: 0, vy: 0 }; }
function reset() { px = W / 2; level = 0; lives = 3; score = 0; g.setScore(0); build(); }
function launch() {
  if (state !== 'hold') return;
  const v = 300 + Math.min(level, 6) * 25, a = (Math.random() - .5) * .9;
  ball.vx = v * Math.sin(a); ball.vy = -v * Math.cos(a); state = 'play';
}
const clampP = x => Math.max(PW / 2, Math.min(W - PW / 2, x));

// The paddle follows how far the finger moves, so a thumb never has to cover it.
let from = null;
g.stage.addEventListener('pointerdown', e => { from = { id: e.pointerId, x: e.clientX, px }; });
addEventListener('pointermove', e => {
  if (!from || e.pointerId !== from.id) return;
  const dx = (e.clientX - from.x) * W / canvas.clientWidth;
  px = clampP(from.px + dx * 1.200);
});
addEventListener('pointerup', e => { if (from?.id === e.pointerId) { if (!g.isOver) launch(); from = null; } });
addEventListener('pointercancel', () => { from = null; });
addEventListener('keydown', e => {
  keys[e.key] = true;
  if (e.code === 'Space' && !g.isOver && !e.target.closest('button,a')) { e.preventDefault(); launch(); }
});
addEventListener('keyup', e => { keys[e.key] = false; });

function move(dt) {
  ball.x += ball.vx * dt; ball.y += ball.vy * dt;
  if (ball.x < R) { ball.x = R; ball.vx = Math.abs(ball.vx); }
  if (ball.x > W - R) { ball.x = W - R; ball.vx = -Math.abs(ball.vx); }
  if (ball.y < R) { ball.y = R; ball.vy = Math.abs(ball.vy); }
  if (ball.vy > 0 && ball.y > PY - R && ball.y < PY + 12 && Math.abs(ball.x - px) < PW / 2 + R) {
    const v = Math.min(Math.hypot(ball.vx, ball.vy) * 1.015, 520);
    const a = Math.max(-1, Math.min(1, (ball.x - px) / (PW / 2))) * 1.050; // where it lands sets the angle
    ball.vx = v * Math.sin(a); ball.vy = -v * Math.cos(a); ball.y = PY - R;
  }
  for (let i = 0; i < bricks.length; i++) {
    const b = bricks[i], nx = Math.max(b.x, Math.min(ball.x, b.x + BW)), ny = Math.max(b.y, Math.min(ball.y, b.y + BH));
    const dx = ball.x - nx, dy = ball.y - ny;
    if (dx * dx + dy * dy > R * R) continue;
    if (Math.abs(dx) > Math.abs(dy)) ball.vx = Math.sign(dx) * Math.abs(ball.vx);
    else ball.vy = (Math.sign(dy) || -Math.sign(ball.vy)) * Math.abs(ball.vy);
    bricks.splice(i, 1); g.setScore(score += 10);
    if (!bricks.length) { level++; build(); }
    return;
  }
  if (ball.y > H + 20) {
    if (--lives) hold();
    else { state = 'over'; g.over('Out of balls', `You scored ${score} and reached level ${level + 1}.`); }
  }
}
const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); };
loop(dt => {
  const k = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0);
  if (k) px = clampP(px + k * 420 * dt);
  if (state === 'hold') ball.x = px;
  for (let i = 0; i < 4 && state === 'play'; i++) move(dt / 4);
  ctx.clearRect(0, 0, W, H);
  bricks.forEach(b => { ctx.fillStyle = b.c; rr(b.x, b.y, BW, BH, 4); });
  ctx.fillStyle = '#fff'; rr(px - PW / 2, PY, PW, 11, 5.500);
  if (state !== 'over') { ctx.beginPath(); ctx.arc(ball.x, ball.y, R, 0, 7); ctx.fill(); }
  for (let i = 0; i < lives; i++) { ctx.beginPath(); ctx.arc(18 + i * 16, 22, 5, 0, 7); ctx.fill(); }
  ctx.font = '700 14px Manrope,sans-serif'; ctx.textAlign = 'right'; ctx.fillText('Level ' + (level + 1), W - 14, 27);
  if (state === 'hold') { ctx.textAlign = 'center'; ctx.font = '700 20px Manrope,sans-serif'; ctx.fillText('Tap to launch', W / 2, 330); }
});
g.onRestart(reset);
reset();
