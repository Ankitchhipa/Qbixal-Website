// Shared by every game: header, scores, game-over panel, canvas sizing, input.
import { canFullscreen, isFullscreen, enterFullscreen, exitFullscreen, onFullscreenChange, fullscreenOnFirstPlay } from './fullscreen.js';

const key = id => 'qbixal-games:' + id;
export function getBest(id) { try { return +localStorage.getItem(key(id)) || 0; } catch { return 0; } }
export function saveBest(id, n, lowerIsBetter) {
  const old = getBest(id);
  if (!n || (old && (lowerIsBetter ? n >= old : n <= old))) return false;
  try { localStorage.setItem(key(id), n); } catch { /* private mode: score is not kept */ }
  return true;
}

export function shell({ id, name, help, label = 'Score', bestLabel = 'Best', lowerIsBetter = false, announceBest = true }) {
  document.body.innerHTML = `
    <header class="top">
      <a class="back" href="../" aria-label="All games"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></a>
      <h1>${name}</h1>
      <dl><div><dt>${label}</dt><dd id="score">0</dd></div><div><dt>${bestLabel}</dt><dd id="best">–</dd></div></dl>
      <button class="full" type="button"${canFullscreen ? '' : ' hidden'}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path/></svg></button>
      <button class="again" type="button" aria-label="Restart"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500"/></svg></button>
    </header>
    <main id="stage"></main>
    <p class="help">${help}</p>
    <div class="over" hidden role="dialog" aria-modal="true" aria-labelledby="ot"><div>
      <h2 id="ot"></h2><p id="om"></p>
      <button class="play" type="button">Play again</button><a href="../">All games</a>
    </div></div>`;
  const $ = s => document.querySelector(s);
  const over = $('.over'), bestEl = $('#best');
  let score = 0, isNew = false, restart = () => {};
  const showBest = () => { bestEl.textContent = getBest(id) || '–'; };
  const go = () => { over.hidden = true; isNew = false; document.activeElement?.blur(); restart(); };
  $('.again').onclick = go;
  $('.play').onclick = go;
  showBest();

  const full = $('.full');
  const showFull = () => {
    const on = isFullscreen();
    full.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen');
    full.querySelector('path').setAttribute('d', on ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5');
  };
  full.onclick = () => { full.blur(); isFullscreen() ? exitFullscreen() : enterFullscreen(); };
  onFullscreenChange(showFull);
  showFull();
  fullscreenOnFirstPlay();

  return {
    stage: $('#stage'),
    get isOver() { return !over.hidden; },
    setScore(n) { score = n; $('#score').textContent = n; },
    save() { if (saveBest(id, score, lowerIsBetter)) isNew = true; showBest(); },
    over(title, msg = '') {
      this.save();
      $('#ot').textContent = title;
      $('#om').textContent = msg + (isNew && announceBest ? ' New best!' : '');
      over.hidden = false;
      // A tap meant for the game should not hit "Play again" by accident.
      const b = $('.play'); b.disabled = true;
      setTimeout(() => { b.disabled = false; if (!over.hidden) b.focus({ preventScroll: true }); }, 450);
    },
    onRestart(fn) { restart = fn; },
  };
}

// Keeps a w:h box as large as possible inside the stage.
export function fit(stage, el, w, h, max = 560) {
  const size = () => {
    const s = Math.min(stage.clientWidth / w, stage.clientHeight / h, max / w);
    el.style.width = Math.floor(w * s) + 'px';
    el.style.height = Math.floor(h * s) + 'px';
    el.onfit?.(s);
  };
  new ResizeObserver(size).observe(stage);
  size();
}

// Canvas drawn in fixed w x h units, sharp on any screen.
export function board(stage, w, h, max) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  c.className = 'board';
  stage.append(c);
  c.onfit = s => {
    const k = s * Math.min(devicePixelRatio || 1, 3);
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    ctx.setTransform(k, 0, 0, k, 0, 0);
  };
  fit(stage, c, w, h, max);
  return { canvas: c, ctx };
}

export function loop(fn) {
  let last = performance.now();
  const f = t => { fn(Math.min(Math.max(t - last, 0) / 1000, .05)); last = t; requestAnimationFrame(f); };
  requestAnimationFrame(f);
}

const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
// fn(dir) for swipes anywhere on el and for arrow keys / WASD.
// repeat: one long drag can turn several times (Snake).
export function onDirection(el, fn, repeat = false) {
  let x, y, active = null;
  el.addEventListener('pointerdown', e => { if (active === null) { active = e.pointerId; x = e.clientX; y = e.clientY; } });
  addEventListener('pointermove', e => {
    if (e.pointerId !== active) return;
    const dx = e.clientX - x, dy = e.clientY - y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    fn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    if (repeat) { x = e.clientX; y = e.clientY; } else active = null;
  });
  const end = e => { if (e.pointerId === active) active = null; };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  addEventListener('keydown', e => {
    const d = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (d && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); fn(d); }
  });
}
