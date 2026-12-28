import { shell, fit, getBest } from '../assets/shell.js';

// "Wins" counts every win against the computer, kept between visits.
const g = shell({ id: 'ttt', name: 'Tic Tac Toe', label: 'Wins', announceBest: false, help: ' ' });
document.querySelector('dl div:last-child').hidden = true;
let wins = getBest('ttt'); g.setScore(wins);

const css = document.createElement('style');
css.textContent = `
#stage{grid-template-rows:auto 1fr;gap:14px}
.mode{display:flex;background:#0d2b49;border-radius:12px;padding:4px}
.mode button{border:0;background:none;border-radius:9px;padding:10px 18px;font-weight:700;font-size:15px;color:#a9c3e0;cursor:pointer;min-height:44px}
.mode button[aria-pressed=true]{background:#fff;color:#102a43}
.hold{width:100%;height:100%;display:grid;place-items:center;min-height:0;overflow:hidden}
.ttt{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);gap:10px}
.ttt button{border:0;border-radius:16px;background:#0d2b49;cursor:pointer;padding:22%;min-width:0;min-height:0}
@media(hover:hover){.ttt button:not([data-m]):hover{background:#143a60}}
.ttt svg{display:block;width:100%;height:100%;fill:none;stroke-width:8;stroke-linecap:round}
.ttt [data-m=X] svg{stroke:#18e7ff}.ttt [data-m=O] svg{stroke:#ffb31a}
.ttt .win{background:#fff}.ttt .win[data-m=X] svg{stroke:#246bfe}.ttt .win[data-m=O] svg{stroke:#e08a00}
.help{font-size:17px;font-weight:700;color:#fff}`;
document.head.append(css);
g.stage.innerHTML = `<div class="mode" role="group" aria-label="Players"><button type="button" data-n="1">Vs computer</button><button type="button" data-n="2">Two players</button></div><div class="hold"><div class="ttt"></div></div>`;
const grid = g.stage.querySelector('.ttt'), hold = g.stage.querySelector('.hold'), status = document.querySelector('.help');
status.setAttribute('aria-live', 'polite');
fit(hold, grid, 100, 100, 440);

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const ART = { X: '<svg viewBox="0 0 40 40"><path d="M6 6l28 28M34 6 6 34"/></svg>', O: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="15"/></svg>' };
const line = b => LINES.find(([x, y, z]) => b[x] && b[x] === b[y] && b[x] === b[z]);
let b, turn, done, players = 1, timer, first = 'O';

const cells = Array.from({ length: 9 }, (_, i) => { const e = document.createElement('button'); e.type = 'button'; e.onclick = () => { if (players === 2 || turn === 'X') play(i); }; grid.append(e); return e; });
function reset() {
  clearTimeout(timer);
  b = Array(9).fill(''); done = false;
  first = first === 'X' ? 'O' : 'X'; turn = first; // take turns going first
  cells.forEach((e, i) => { e.innerHTML = ''; e.className = ''; delete e.dataset.m; e.setAttribute('aria-label', `Square ${i + 1}, empty`); });
  next();
}
function next() {
  status.textContent = players === 2 ? `${turn}'s turn` : turn === 'X' ? 'Your turn (X)' : 'Computer is thinking';
  if (players === 1 && turn === 'O') timer = setTimeout(() => play(think()), 450);
}
function play(i) {
  if (done || b[i]) return;
  b[i] = turn; cells[i].dataset.m = turn; cells[i].innerHTML = ART[turn]; cells[i].setAttribute('aria-label', `Square ${i + 1}, ${turn}`);
  const l = line(b);
  if (l || b.every(Boolean)) {
    done = true;
    l?.forEach(k => cells[k].classList.add('win'));
    if (l && players === 1 && turn === 'X') { g.setScore(++wins); g.save(); }
    const title = !l ? "It's a draw" : players === 2 ? `${turn} wins` : turn === 'X' ? 'You win!' : 'Computer wins';
    status.textContent = title;
    timer = setTimeout(() => g.over(title), 900);
    return;
  }
  turn = turn === 'X' ? 'O' : 'X'; next();
}
function value(me) { // minimax, from O's side
  const l = line(b); if (l) return b[l[0]] === 'O' ? 1 : -1;
  if (b.every(Boolean)) return 0;
  let best = me === 'O' ? -2 : 2;
  for (let i = 0; i < 9; i++) if (!b[i]) { b[i] = me; const v = value(me === 'O' ? 'X' : 'O'); b[i] = ''; best = me === 'O' ? Math.max(best, v) : Math.min(best, v); }
  return best;
}
function think() {
  const free = b.flatMap((v, i) => v ? [] : i);
  const pick = a => a[Math.random() * a.length | 0];
  if (Math.random() < .28) return pick(free); // slips sometimes, so it can be beaten
  const s = free.map(i => { b[i] = 'O'; const v = value('X'); b[i] = ''; return v; }), top = Math.max(...s);
  return pick(free.filter((_, k) => s[k] === top));
}
const modes = [...g.stage.querySelectorAll('.mode button')];
const mark = () => modes.forEach(m => m.setAttribute('aria-pressed', +m.dataset.n === players));
modes.forEach(m => { m.onclick = () => { players = +m.dataset.n; first = 'O'; mark(); reset(); }; });
mark(); g.onRestart(reset); reset();
