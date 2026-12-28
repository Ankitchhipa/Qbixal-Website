import { shell, fit, onDirection } from '../assets/shell.js';

const g = shell({ id: 'merge', name: 'Number Merge', help: 'Swipe to slide the tiles. Matching numbers join together.' });
const css = document.createElement('style');
css.textContent = `
.grid{position:relative;border-radius:16px;background:#0d2b49;padding:1.5%}
.in{position:relative;width:100%;height:100%}
.cell,.tile{position:absolute;left:0;top:0;width:25%;height:25%;padding:1.5%}
.cell i,.tile b{display:grid;place-items:center;width:100%;height:100%;border-radius:12%}
.cell i{background:#ffffff12}
.tile{transition:transform .11s ease-out}
.tile b{font-weight:800;letter-spacing:-.04em;font-size:calc(var(--u)*var(--f))}
.new b{animation:pop .16s .08s backwards}.bump b{animation:bump .18s .08s}
@keyframes pop{from{transform:scale(0)}}@keyframes bump{50%{transform:scale(1.13)}}
@media(prefers-reduced-motion:reduce){.tile{transition:none}.new b,.bump b{animation:none}}`;
document.head.append(css);

const COL = { 2: ['#fff', '#102a43'], 4: ['#bdf3ff', '#102a43'], 8: ['#5fe3f5', '#102a43'], 16: ['#65d9c5', '#102a43'], 32: ['#ffd77a', '#102a43'], 64: ['#ffb31a', '#102a43'], 128: ['#246bfe', '#fff'], 256: ['#662dff', '#fff'], 512: ['#b51fd0', '#fff'], 1024: ['#e01560', '#fff'], 2048: ['#fff', '#d3104f'] };
const box = document.createElement('div'), inner = document.createElement('div');
box.className = 'grid'; inner.className = 'in'; box.append(inner); g.stage.append(box);
box.onfit = s => box.style.setProperty('--u', s * 100 + 'px');
fit(g.stage, box, 100, 100, 480);

const place = t => { t.el.style.transform = `translate(${t.c * 100}%,${t.r * 100}%)`; };
function paint(t) {
  const [bg, fg] = COL[t.v] || ['#fff', '#d3104f'], b = t.el.firstChild;
  b.textContent = t.v; b.style.background = bg; b.style.color = fg;
  b.style.setProperty('--f', [0, .11, .1, .08, .062, .05, .042][String(t.v).length]);
}
let cells, score, won;
function spawn() {
  const free = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!cells[r][c]) free.push([r, c]);
  const [r, c] = free[Math.random() * free.length | 0];
  const el = document.createElement('div'); el.className = 'tile new'; el.append(document.createElement('b'));
  const t = cells[r][c] = { r, c, v: Math.random() < .9 ? 2 : 4, el };
  place(t); paint(t); inner.append(el);
}
function reset() {
  inner.innerHTML = Array.from({ length: 16 }, (_, i) => `<div class="cell" style="transform:translate(${i % 4 * 100}%,${(i >> 2) * 100}%)"><i></i></div>`).join('');
  cells = Array.from({ length: 4 }, () => Array(4).fill(null));
  score = 0; won = false; g.setScore(0); spawn(); spawn();
}
const canMove = () => cells.some((row, r) => row.some((t, c) => !t || row[c + 1]?.v === t.v || cells[r + 1]?.[c]?.v === t.v));

function move(dir) {
  if (g.isOver) return;
  const flat = dir === 'left' || dir === 'right', rev = dir === 'right' || dir === 'down';
  let moved = false;
  for (let i = 0; i < 4; i++) {
    const at = j => { const k = rev ? 3 - j : j; return flat ? [i, k] : [k, i]; };
    const line = [];
    for (let j = 0; j < 4; j++) { const [r, c] = at(j); if (cells[r][c]) line.push(cells[r][c]); cells[r][c] = null; }
    let n = 0, prev = null;
    for (const t of line) {
      if (prev && prev.v === t.v) { // t slides under prev, which doubles
        t.r = prev.r; t.c = prev.c; place(t); setTimeout(() => t.el.remove(), 110);
        prev.v *= 2; score += prev.v; moved = true;
        const p = prev; p.el.className = 'tile'; void p.el.offsetWidth; p.el.className = 'tile bump';
        setTimeout(() => paint(p), 80);
        prev = null;
        continue;
      }
      const [r, c] = at(n++);
      if (t.r !== r || t.c !== c) moved = true;
      t.r = r; t.c = c; cells[r][c] = t; place(t); prev = t;
    }
  }
  if (!moved) return;
  g.setScore(score); spawn();
  if (!won && cells.flat().some(t => t?.v === 2048)) { won = true; document.querySelector('.help').textContent = 'You made 2048! Keep going for a higher score.'; }
  g.save();
  if (!canMove()) setTimeout(() => g.over('No moves left', `You scored ${score}.`), 350);
}
onDirection(g.stage, move);
g.onRestart(reset);
reset();
