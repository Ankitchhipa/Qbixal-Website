import { shell, fit } from '../assets/shell.js';

const g = shell({ id: 'memory', name: 'Memory Match', label: 'Moves', lowerIsBetter: true, help: 'Tap two cards at a time and find all 8 pairs.' });
const css = document.createElement('style');
css.textContent = `
.cards{display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(4,1fr);gap:10px}
.c{border:0;padding:0;background:none;cursor:pointer;perspective:600px;border-radius:14px;min-width:0;min-height:0}
.c span{display:block;position:relative;width:100%;height:100%;transform-style:preserve-3d;transition:transform .28s ease-out}
.c.up span{transform:rotateY(180deg)}
.c i{position:absolute;inset:0;border-radius:14px;display:grid;place-items:center;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.c .bk{background:#662dff}.c .bk img{width:46%}
.c .fr{background:#fff;transform:rotateY(180deg)}.c .fr svg{width:58%}
.c.ok .fr{background:#d9fbf4}
@media(prefers-reduced-motion:reduce){.c span{transition:none}}`;
document.head.append(css);

const PICS = [
  ['circle', '#246bfe', '<circle cx="20" cy="20" r="15"/>'],
  ['square', '#ff236d', '<rect x="6" y="6" width="28" height="28" rx="4"/>'],
  ['triangle', '#0b9c86', '<path d="M20 5 37 34H3Z"/>'],
  ['star', '#f29a00', '<path d="m20 3 5.200 10.800 11.800 1.600-8.600 8.200 2.100 11.800L20 29.700 9.500 35.400l2.100-11.800L3 15.400l11.800-1.600Z"/>'],
  ['heart', '#d3104f', '<path d="M20 35C6 25 3 18 5 12c2.500-7 11.500-7 15 0 3.500-7 12.500-7 15 0 2 6-1 13-15 23Z"/>'],
  ['plus', '#662dff', '<path d="M14 4h12v10h10v12H26v10H14V26H4V14h10Z"/>'],
  ['moon', '#102a43', '<path d="M25 4a16 16 0 1 0 11 22A14 14 0 0 1 25 4Z"/>'],
  ['ring', '#0a93b0', '<path fill-rule="evenodd" d="M20 4a16 16 0 1 0 0 32 16 16 0 0 0 0-32Zm0 9a7 7 0 1 1 0 14 7 7 0 0 1 0-14Z"/>'],
];
const box = document.createElement('div'); box.className = 'cards'; g.stage.append(box);
fit(g.stage, box, 100, 116, 480);

let open, moves, found, timer;
function hide() { clearTimeout(timer); timer = 0; open.forEach(c => { c.classList.remove('up'); c.setAttribute('aria-label', 'Hidden card'); }); open = []; }
function reset() {
  clearTimeout(timer); timer = 0; open = []; moves = found = 0; g.setScore(0);
  const deck = [...PICS, ...PICS];
  for (let i = deck.length - 1; i; i--) { const j = Math.random() * (i + 1) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; }
  box.replaceChildren(...deck.map(([name, col, path]) => {
    const b = document.createElement('button');
    b.className = 'c'; b.type = 'button'; b.setAttribute('aria-label', 'Hidden card');
    b.innerHTML = '<span><i class="bk"><img src="../assets/logo.svg" alt="" draggable="false"></i><i class="fr"></i></span>';
    b.onclick = () => flip(b, name, `<svg viewBox="0 0 40 40" fill="${col}" aria-hidden="true">${path}</svg>`);
    return b;
  }));
}
function flip(b, name, svg) {
  if (b.classList.contains('up')) return;
  if (timer) hide(); // a third tap closes the last wrong pair straight away
  b.querySelector('.fr').innerHTML = svg; // drawn only now, so the page source gives nothing away
  b.name = name; b.classList.add('up'); b.setAttribute('aria-label', name);
  open.push(b);
  if (open.length < 2) return;
  g.setScore(++moves);
  if (open[0].name === open[1].name) {
    open.forEach(c => c.classList.add('ok')); open = [];
    if (++found === 8) setTimeout(() => g.over('All pairs found', `It took you ${moves} moves.`), 600);
  } else timer = setTimeout(hide, 850);
}
g.onRestart(reset);
reset();
