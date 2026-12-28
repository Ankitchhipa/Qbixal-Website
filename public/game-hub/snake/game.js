import { shell, board, loop, onDirection } from '../assets/shell.js';

const g = shell({ id: 'snake', name: 'Snake', help: 'Swipe to turn, or use the arrow keys. Avoid the walls and your tail.' });
const N = 15, M = 19, S = 24;
const { ctx } = board(g.stage, N * S, M * S, 480);
const D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
let snake, tail, dir, queue, food, t, state, score;

function reset() {
  snake = [[7, 9], [6, 9], [5, 9]]; tail = [4, 9];
  dir = 'right'; queue = []; t = 1; score = 0; state = 'ready'; g.setScore(0); feed();
}
function feed() {
  const free = [];
  for (let x = 0; x < N; x++) for (let y = 0; y < M; y++) if (!snake.some(p => p[0] === x && p[1] === y)) free.push([x, y]);
  food = free[Math.random() * free.length | 0];
}
function step() {
  if (queue.length) dir = queue.shift();
  const head = [snake[0][0] + D[dir][0], snake[0][1] + D[dir][1]];
  const eat = food && head[0] === food[0] && head[1] === food[1];
  const body = eat ? snake : snake.slice(0, -1);
  if (head[0] < 0 || head[1] < 0 || head[0] >= N || head[1] >= M || body.some(p => p[0] === head[0] && p[1] === head[1])) {
    state = 'over'; t = 1;
    setTimeout(() => g.over('Game over', `You ate ${score}.`), 350);
    return;
  }
  tail = snake.at(-1);
  snake = [head, ...body];
  if (eat) {
    g.setScore(++score); feed();
    if (!food) { state = 'over'; g.over('You filled the board!', 'Perfect game.'); }
  }
}
onDirection(g.stage, d => {
  if (state === 'over') return;
  const last = queue.at(-1) || dir;
  const opposite = D[d][0] === -D[last][0] && D[d][1] === -D[last][1];
  if (state === 'ready') { if (opposite) return; state = 'play'; t = 1; }
  if (d !== last && !opposite && queue.length < 2) queue.push(d);
}, true);

const mid = v => (v + .5) * S, mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
loop(dt => {
  if (state === 'play') {
    t += dt / Math.max(.085, .17 - score * .002);
    if (t >= 1) { t %= 1; step(); }
  }
  ctx.clearRect(0, 0, N * S, M * S);
  ctx.fillStyle = '#ffffff0a';
  for (let x = 0; x < N; x++) for (let y = x % 2; y < M; y += 2) ctx.fillRect(x * S, y * S, S, S);
  if (food) { ctx.fillStyle = '#ff236d'; ctx.beginPath(); ctx.arc(mid(food[0]), mid(food[1]), 8.500, 0, 7); ctx.fill(); }
  const head = mix(snake[1], snake[0], t), end = mix(tail, snake.at(-1), t);
  ctx.strokeStyle = state === 'over' ? '#8fa7bd' : '#65d9c5'; ctx.lineWidth = 17; ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath(); [head, ...snake.slice(1), end].forEach(p => ctx.lineTo(mid(p[0]), mid(p[1]))); ctx.stroke();
  const [dx, dy] = D[dir];
  ctx.fillStyle = '#071d33';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(mid(head[0]) + dx * 3 + dy * s * 4, mid(head[1]) + dy * 3 + dx * s * 4, 2.200, 0, 7); ctx.fill(); }
  if (state === 'ready') {
    ctx.fillStyle = '#fff'; ctx.font = '700 20px Manrope,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Swipe to start', N * S / 2, 150);
  }
});
g.onRestart(reset);
reset();
