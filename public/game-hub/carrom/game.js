import { shell, board, loop, getBest } from '../assets/shell.js';
import { SIZE, COIN, STRIKER, POCKET, MAX_SPEED, MIN_X, MAX_X, HOLES, newGame, freeX, striker, step, settle, think, baseY, other } from './engine.js';

// "Wins" counts every win against the computer, kept between visits.
const g = shell({ id: 'carrom', name: 'Carrom', label: 'Wins', announceBest: false, help: '' });
document.querySelector('dl div:last-child').hidden = true;
document.querySelector('.help').hidden = true;
let wins = getBest('carrom'); g.setScore(wins);

const css = document.createElement('style');
css.textContent = `
#stage{grid-template:auto minmax(0,1fr) auto/minmax(0,1fr);gap:10px;margin-bottom:12px}
.info{width:100%;max-width:560px}
.who{display:flex;gap:8px}
.who div{flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:12px;background:#0d2b49;color:#a9c3e0;font-weight:700;font-size:15px;border:2px solid transparent}
.who .on{color:#fff;border-color:#18e7ff}
.who i{flex:none;width:18px;height:18px;border-radius:50%;border:3px solid #fff}
.who .w i{background:#fff3d6;border-color:#d9b778}.who .b i{background:#23232b;border-color:#6b6b7a}
.who span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.who b{color:#fff;font-variant-numeric:tabular-nums}
.who em{flex:none;width:14px;height:14px;border-radius:50%;background:#ff236d}
.who em[hidden]{display:none}
.msg{margin:8px 0 0;min-height:42px;font-size:15px;line-height:1.4;text-align:center;text-wrap:balance}
.hold{width:100%;height:100%;min-height:0;min-width:0;display:grid;place-items:center;overflow:hidden}
.hold .board{border-radius:16px;background:#5a2d17;touch-action:none;cursor:crosshair}
.slide{width:100%;max-width:440px;display:block;text-align:center;font-size:14px;color:#a9c3e0}
.slide input{-webkit-appearance:none;appearance:none;display:block;width:100%;height:46px;margin:0;background:none;cursor:pointer;touch-action:none}
.slide input::-webkit-slider-runnable-track{height:12px;border-radius:6px;background:#1c456f}
.slide input::-moz-range-track{height:12px;border-radius:6px;background:#1c456f}
.slide input::-webkit-slider-thumb{-webkit-appearance:none;width:44px;height:44px;margin-top:-16px;border-radius:50%;background:#246bfe;border:5px solid #fff}
.slide input::-moz-range-thumb{width:34px;height:34px;border-radius:50%;background:#246bfe;border:5px solid #fff}
.slide input:disabled{opacity:.35}
.setup{position:fixed;inset:0;z-index:4;display:grid;place-items:center;padding:16px;background:#071d33d9;overflow:auto}
.setup[hidden]{display:none}
.setup form{background:#fff;color:#102a43;border-radius:22px;padding:24px;width:100%;max-width:360px}
.setup h2{margin:0 0 16px;font-size:26px;font-weight:800;letter-spacing:-.04em;line-height:1.15}
.setup fieldset{border:0;padding:0;margin:0 0 16px}
.setup legend{padding:0;margin-bottom:6px;font-size:14px;font-weight:600;color:#566a82}
.seg{display:flex;background:#e8eff7;border-radius:12px;padding:4px}
.seg label{flex:1;position:relative;cursor:pointer}
.seg input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0;cursor:pointer}
.seg span{display:block;text-align:center;padding:10px 4px;border-radius:9px;font-weight:700;font-size:15px}
.seg :checked+span{background:#246bfe;color:#fff}
.seg :focus-visible+span{outline:3px solid #102a43}
.setup .rules{margin:0 0 18px;padding-left:18px;font-size:14px;line-height:1.5;color:#566a82}
@media(max-width:430px){.who div{padding:8px;gap:5px;font-size:14px}.who em{width:12px;height:12px}}
@media(max-height:520px) and (orientation:landscape){
 #stage{grid-template:minmax(0,1fr)/minmax(0,1fr) min(100vh - 60px,46vw) minmax(0,1fr);gap:14px;margin-bottom:6px}
 .who{flex-direction:column}
 .setup form{max-width:560px;padding:16px 20px}.setup .rules{display:none}.setup h2{margin-bottom:8px}.setup fieldset{margin-bottom:10px}
}`;
document.head.append(css);

g.stage.innerHTML = `
  <div class="info"><div class="who"><div class="w"><i></i><span></span><em hidden></em><b></b></div><div class="b"><i></i><span></span><em hidden></em><b></b></div></div><p class="msg" aria-live="polite"></p></div>
  <div class="hold"></div>
  <label class="slide"><input type="range" min="${MIN_X}" max="${MAX_X}" step="1">Slide to place the striker</label>`;
const setup = document.createElement('div');
setup.className = 'setup';
setup.innerHTML = `<form><h2>New carrom game</h2>
  <fieldset><legend>Play against</legend><div class="seg"><label><input type="radio" name="mode" value="pc" checked><span>Computer</span></label><label><input type="radio" name="mode" value="two"><span>Two players</span></label></div></fieldset>
  <fieldset class="lv"><legend>Computer level</legend><div class="seg"><label><input type="radio" name="level" value="easy" checked><span>Easy</span></label><label><input type="radio" name="level" value="medium"><span>Medium</span></label><label><input type="radio" name="level" value="hard"><span>Hard</span></label></div></fieldset>
  <ul class="rules"><li>Pocket all 9 of your coins first to win.</li><li>Pocket a coin and you shoot again.</li><li>Pocket the red queen, then one of your own coins to keep her.</li><li>If the striker falls in, you lose a coin and your turn.</li></ul>
  <button class="play" type="submit">Start</button></form>`;
document.body.append(setup);

const $ = s => g.stage.querySelector(s), form = setup.querySelector('form'), slider = $('input'), msg = $('.msg');
const FRAME = 32, FULL = SIZE + FRAME * 2, PULL = 170;
const { canvas, ctx } = board($('.hold'), FULL, FULL, 720);

let game = newGame(), mode = 'pc', level = 'easy', state = 'setup', round = 0;
let x = SIZE / 2, aim = null, power = 0, discs = [], gone = [], sinking = [], acc = 0;
const human = () => mode === 'two' || game.turn === 'w';
const flipped = () => mode === 'two' && game.turn === 'b'; // whoever shoots always sits at the bottom
const names = () => mode === 'two' ? { w: 'White', b: 'Black' } : { w: 'You', b: 'Computer' };
const said = () => mode === 'two' ? names() : { w: 'You', b: 'The computer' }; // the same, inside a sentence
const wait = ms => new Promise(r => setTimeout(r, ms));

function info(text) {
  const n = names();
  for (const c of ['w', 'b']) {
    const el = $('.who .' + c);
    el.classList.toggle('on', game.turn === c && !game.winner);
    el.querySelector('span').textContent = n[c];
    el.querySelector('b').textContent = `${game.score[c]}/9`;
    el.querySelector('em').hidden = game.queen !== c;
  }
  if (text !== undefined) msg.textContent = text;
}
function describe({ events, again }, me) {
  const n = said(), you = n[me] === 'You', e = k => events.includes(k), out = [];
  if (e('foul')) out.push('Foul! The striker went in.');
  if (e('queen-covered')) out.push(you ? 'The queen is yours!' : `${n[me]} keeps the queen.`);
  if (e('queen-pending')) out.push('Queen in! Now pocket one of your own coins to keep her.');
  if (e('queen-back')) out.push('The queen goes back to the centre.');
  if (e('last-back')) out.push('The last coin comes back: the queen must be taken first.');
  if (!out.length && e('own')) out.push(you ? 'Good shot!' : `${n[me]} pocketed a coin.`);
  if (e('opp') && !e('own')) out.push(you ? "That was the computer's coin." : mode === 'pc' ? 'The computer pocketed your coin.' : "That was the other player's coin.");
  if (!game.winner) out.push(again ? (you ? 'Shoot again.' : `${n[me]} shoots again.`) : n[game.turn] === 'You' ? 'Your turn.' : `${n[game.turn]}'s turn.`);
  return out.join(' ');
}

function startTurn() {
  aim = null; power = 0;
  x = freeX(game, SIZE / 2);
  slider.value = flipped() ? SIZE - x : x;
  slider.disabled = !human();
  state = human() ? 'aim' : 'think';
  info();
  if (!human()) computer(round);
}
async function computer(r) {
  const stale = () => r !== round;
  await wait(450); if (stale()) return;
  const shot = await think(game, level, { pause: () => wait(0) });
  if (stale()) return;
  const from = x, v = Math.hypot(shot.vx, shot.vy);
  for (let i = 1; i <= 18; i++) { x = from + (shot.x - from) * i / 18; await wait(16); if (stale()) return; }
  x = shot.x; aim = { x: shot.vx / v, y: shot.vy / v }; power = v / MAX_SPEED;
  await wait(550); if (stale()) return;
  shoot(shot.vx, shot.vy);
}
function shoot(vx, vy) {
  discs = game.coins; discs.push(striker(game, x, vx, vy));
  gone = []; acc = 0; aim = null; state = 'move'; slider.disabled = true;
}
function finish() {
  game.coins = discs.filter(c => c.kind !== 's');
  const me = game.turn, result = settle(game, gone);
  info(describe(result, me));
  if (!game.winner) return startTurn();
  state = 'over'; info();
  const n = said(), youWon = mode === 'pc' && game.winner === 'w', r = round;
  if (youWon) { g.setScore(++wins); g.save(); }
  setTimeout(() => {
    if (r !== round) return;
    g.over(n[game.winner] === 'You' ? 'You win!' : `${n[game.winner]} wins`, `${n[game.winner]} ${n[game.winner] === 'You' ? 'have' : 'has'} pocketed all 9 coins, with ${9 - game.score[other(game.winner)]} left for ${n[other(game.winner)] === 'You' ? 'you' : n[other(game.winner)].toLowerCase()}.`);
  }, 700);
}

function openSetup() { round++; state = 'setup'; aim = null; discs = []; game = newGame(); x = SIZE / 2; slider.disabled = true; info(''); setup.hidden = false; }
form.onchange = () => { form.querySelector('.lv').hidden = form.elements.mode.value === 'two'; };
form.onsubmit = e => {
  e.preventDefault();
  mode = form.elements.mode.value; level = form.elements.level.value;
  setup.hidden = true; document.activeElement?.blur();
  round++; game = newGame(); sinking = [];
  info('Pull back anywhere on the board to aim, then let go to shoot.');
  startTurn();
};
g.onRestart(openSetup);

// Placing: the slider. Aiming: pull back like a slingshot, starting anywhere on the board.
slider.oninput = () => { if (state === 'aim') { x = freeX(game, flipped() ? SIZE - slider.value : +slider.value); } };
slider.onchange = () => { slider.value = flipped() ? SIZE - x : x; };
let from = null;
canvas.addEventListener('pointerdown', e => { if (state === 'aim' && !from) { from = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already up */ } } });
canvas.addEventListener('pointermove', e => {
  if (!from || e.pointerId !== from.id || state !== 'aim') return;
  const k = FULL / canvas.clientWidth * (flipped() ? -1 : 1), dx = (from.x - e.clientX) * k, dy = (from.y - e.clientY) * k, d = Math.hypot(dx, dy);
  if (d < 14) { aim = null; power = 0; return; } // back near the start: let go to cancel
  aim = { x: dx / d, y: dy / d }; power = Math.min(1, d / PULL);
});
const speed = () => 140 + (MAX_SPEED - 140) * power;
const release = () => { if (state === 'aim' && aim) shoot(aim.x * speed(), aim.y * speed()); };
canvas.addEventListener('pointerup', e => { if (from?.id === e.pointerId) { from = null; release(); } });
canvas.addEventListener('pointercancel', e => { if (from?.id === e.pointerId) { from = null; aim = null; } });
// Keyboard: left/right place, A/D turn the aim, up/down set the strength, space shoots.
addEventListener('keydown', e => {
  if (state !== 'aim' || g.isOver || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('button,a')) return;
  const f = flipped() ? -1 : 1, k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'arrowright') {
    const dir = (k === 'arrowleft' ? -1 : 1) * f, y = baseY(game.turn);
    for (let v = x + dir * 5; v >= MIN_X && v <= MAX_X; v += dir * 3) if (game.coins.every(c => Math.hypot(c.x - v, c.y - y) > COIN + STRIKER + .5)) { x = v; break; }
    slider.value = flipped() ? SIZE - x : x;
  } else if ('ad'.includes(k) || k === 'arrowup' || k === 'arrowdown') {
    if (!aim) { aim = { x: 0, y: -f }; power = .5; }
    else if (k === 'arrowup') power = Math.min(1, power + .05);
    else if (k === 'arrowdown') power = Math.max(.05, power - .05);
    else { const a = Math.atan2(aim.y, aim.x) + (k === 'a' ? -1 : 1) * .02; aim = { x: Math.cos(a), y: Math.sin(a) }; }
  } else if (k === ' ') { if (e.repeat) return; release(); } else return;
  e.preventDefault();
});

const circle = (px, py, r) => { ctx.beginPath(); ctx.arc(px, py, r, 0, 7); };
function drawBoard() {
  ctx.fillStyle = '#5a2d17'; ctx.fillRect(-FRAME, -FRAME, FULL, FULL);
  ctx.fillStyle = '#f1d3a0'; ctx.fillRect(0, 0, SIZE, SIZE);
  const m = SIZE / 2;
  ctx.strokeStyle = '#7a4524'; ctx.lineWidth = 1.5;
  for (let i = 0; i < 4; i++) {
    ctx.save(); ctx.translate(m, m); ctx.rotate(i * Math.PI / 2); ctx.translate(-m, -m);
    ctx.beginPath(); ctx.moveTo(MIN_X, SIZE - 100 + STRIKER); ctx.lineTo(MAX_X, SIZE - 100 + STRIKER); ctx.moveTo(MIN_X, SIZE - 100 - STRIKER); ctx.lineTo(MAX_X, SIZE - 100 - STRIKER); ctx.stroke();
    for (const px of [MIN_X, MAX_X]) { circle(px, SIZE - 100, STRIKER); ctx.fillStyle = '#f1d3a0'; ctx.fill(); ctx.stroke(); circle(px, SIZE - 100, 10); ctx.fillStyle = '#c8323c'; ctx.fill(); }
    ctx.beginPath(); ctx.moveTo(56, 56); ctx.lineTo(178, 178); ctx.stroke();
    ctx.beginPath(); ctx.arc(172, 172, 18, -2.05, 3.6); ctx.stroke();
    ctx.restore();
  }
  circle(m, m, 78); ctx.lineWidth = 2.5; ctx.stroke(); circle(m, m, 14); ctx.fillStyle = '#c8323c'; ctx.fill();
  for (const [hx, hy] of HOLES) { circle(hx, hy, POCKET); ctx.fillStyle = '#1d120c'; ctx.fill(); }
}
const LOOK = { w: ['#fffdf6', '#b98a4a', '#7d5526'], b: ['#23232b', '#6b6b7a', '#111'], q: ['#ff236d', '#ffc0d4', '#a30d43'], s: ['#246bfe', '#fff', '#123f9e'] };
function disc(c, scale = 1) {
  const r = c.r * scale, [fill, ring, edge] = LOOK[c.kind];
  circle(c.x + 1.5, c.y + 2.5, r); ctx.fillStyle = '#3a1c0a55'; ctx.fill();
  circle(c.x, c.y, r); ctx.fillStyle = fill; ctx.fill();
  circle(c.x, c.y, Math.max(0, r - .75)); ctx.strokeStyle = edge; ctx.lineWidth = 1.5; ctx.stroke();
  circle(c.x, c.y, r * .66); ctx.strokeStyle = ring; ctx.lineWidth = 2; ctx.stroke();
}
function drawAim() {
  const y = baseY(game.turn);
  let t = Infinity, hit = null; // first coin or wall in the way
  for (const c of game.coins) {
    const dx = c.x - x, dy = c.y - y, along = dx * aim.x + dy * aim.y, off2 = dx * dx + dy * dy - along * along, R = COIN + STRIKER;
    if (along <= 0 || off2 >= R * R) continue;
    const d = along - Math.sqrt(R * R - off2);
    if (d < t) { t = d; hit = c; }
  }
  for (const [p, a] of [[x, aim.x], [y, aim.y]]) if (a) { const d = ((a > 0 ? SIZE - STRIKER : STRIKER) - p) / a; if (d < t) { t = d; hit = null; } }
  const ex = x + aim.x * t, ey = y + aim.y * t;
  ctx.strokeStyle = '#102a43'; ctx.lineWidth = 2.5; ctx.setLineDash([9, 7]);
  ctx.beginPath(); ctx.moveTo(x + aim.x * STRIKER, y + aim.y * STRIKER); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
  circle(ex, ey, STRIKER); ctx.stroke();
  if (hit) { const d = Math.hypot(hit.x - ex, hit.y - ey); ctx.beginPath(); ctx.moveTo(hit.x, hit.y); ctx.lineTo(hit.x + (hit.x - ex) / d * 46, hit.y + (hit.y - ey) / d * 46); ctx.stroke(); }
  // strength, shown behind the striker
  ctx.strokeStyle = power > .75 ? '#e01560' : power > .4 ? '#e07b00' : '#0b8f7a'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - aim.x * (STRIKER + 8), y - aim.y * (STRIKER + 8)); ctx.lineTo(x - aim.x * (STRIKER + 8 + power * 62), y - aim.y * (STRIKER + 8 + power * 62)); ctx.stroke(); ctx.lineCap = 'butt';
}

loop(dt => {
  if (state === 'move') {
    acc += dt;
    while (acc >= 1 / 240) {
      acc -= 1 / 240;
      const before = gone.length, going = step(discs, gone);
      for (const c of gone.slice(before)) {
        const h = HOLES.reduce((a, b) => Math.hypot(a[0] - c.x, a[1] - c.y) < Math.hypot(b[0] - c.x, b[1] - c.y) ? a : b);
        sinking.push({ kind: c.kind, r: c.r, x: c.x, y: c.y, h, t: 1 });
      }
      if (!going) { finish(); break; }
    }
  }
  ctx.save();
  if (flipped()) { ctx.translate(FULL, FULL); ctx.rotate(Math.PI); }
  ctx.translate(FRAME, FRAME);
  drawBoard();
  for (const s of sinking) { s.t -= dt * 5; s.x += (s.h[0] - s.x) * .3; s.y += (s.h[1] - s.y) * .3; if (s.t > 0) disc(s, s.t); }
  sinking = sinking.filter(s => s.t > 0);
  (state === 'move' ? discs : game.coins).forEach(c => disc(c));
  if (state === 'aim' || state === 'think') { if (aim) drawAim(); disc({ kind: 's', x, y: baseY(game.turn), r: STRIKER }); }
  ctx.restore();
});
openSetup();
