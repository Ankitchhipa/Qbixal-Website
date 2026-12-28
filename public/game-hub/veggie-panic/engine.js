// Veggie Panic: throwing, slicing, orders and scoring. No drawing in here, so it can be tested alone.
// The world is 100 high and w wide, with y going up.
export const VEG = ['tomato', 'onion', 'brinjal', 'carrot', 'lemon', 'pepper'];
const G = 98;

export function newPanic(w, rnd = Math.random) {
  return { rnd, w, t: 0, score: 0, hearts: 3, items: [], queue: [], wait: .6, order: null, orderWait: 3, frenzy: 0, juggle: null, sinceMelon: 0, sinceGold: 0, over: false };
}
export const radius = p => Math.max(5.200, Math.min(8.500, Math.min(p.w, 100) * .118));

function launch(p, k) {
  const { rnd, w } = p, r = radius(p) * (k === 'melon' ? 1.600 : k === 'cooker' ? 1.100 : 1), h = 58 + rnd() * 24;
  const x = w / 2 + (rnd() - .5) * Math.min(w * .5, 40), vy = Math.sqrt(2 * G * (h + 6)), time = 2 * vy / G; // leaves from the pot
  const land = r + rnd() * (w - 2 * r);
  p.items.push({ k, r, x, y: -6, vx: (land - x) / time, vy, rot: (rnd() - .5) * .6, vr: (rnd() - .5) * 3, cuts: 0 });
}
function wave(p) {
  const { rnd } = p, hard = Math.min(1, p.t / 90);
  if (p.frenzy > 0) { p.queue.push({ k: VEG[rnd() * 6 | 0], at: 0 }); p.wait = .2; return; }
  if (p.sinceMelon > 17) { p.sinceMelon = 0; p.queue.push({ k: 'melon', at: 0 }); p.wait = 2.300; return; }
  const n = 1 + (rnd() * (2 + hard * 2.500) | 0);
  for (let i = 0; i < n; i++) p.queue.push({ k: p.order && rnd() < .4 ? p.order.k : VEG[rnd() * 6 | 0], at: i * (.12 + rnd() * .16) });
  if (p.t > 7 && rnd() < .22 + hard * .25) p.queue.push({ k: 'cooker', at: rnd() * .4 });
  if (p.sinceGold > 24) { p.sinceGold = 0; p.queue.push({ k: 'gold', at: .3 }); }
  p.wait = 1.900 - hard * .75 + rnd() * .4;
}
function lose(p, out, e, o) { p.hearts--; out.push({ e, o }); if (p.hearts <= 0) { p.over = true; out.push({ e: 'over' }); } }

export function update(p, dt) {
  const out = [];
  if (p.over) return out;
  if (p.juggle) { // everything nearly stops while the melon is being chopped
    p.juggle.left -= dt;
    if (p.juggle.left <= 0) { const o = p.juggle.o; p.score += 5; p.items = p.items.filter(i => i !== o); p.juggle = null; out.push({ e: 'melon-burst', o }); }
    dt *= .06;
  }
  p.t += dt; p.sinceMelon += dt; p.sinceGold += dt;
  if (p.frenzy > 0) { p.frenzy = Math.max(0, p.frenzy - dt); if (!p.frenzy) { p.wait = 1.500; out.push({ e: 'frenzy-end' }); } }
  if ((p.wait -= dt) <= 0) wave(p);
  for (const q of p.queue) if ((q.at -= dt) <= 0) { q.done = true; launch(p, q.k); out.push({ e: 'pop', k: q.k }); }
  p.queue = p.queue.filter(q => !q.done);
  if (p.order) { if ((p.order.left -= dt) <= 0) { p.order = null; p.orderWait = 4; out.push({ e: 'order-late' }); } }
  else if ((p.orderWait -= dt) <= 0) { p.order = { k: VEG[p.rnd() * 6 | 0], need: 3 + (p.rnd() * 3 | 0), got: 0, left: 16, total: 16 }; out.push({ e: 'order' }); }
  for (const o of p.items) {
    o.vy -= G * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.vr * dt;
    if (o.y < -8 && o.vy < 0) {
      o.gone = true;
      if (VEG.includes(o.k) && !p.over && !(p.frenzy > 0) && !o.free) lose(p, out, 'miss', o);
    }
  }
  p.items = p.items.filter(o => !o.gone);
  return out;
}

// One piece of a swipe, from a to b. Returns what was cut.
export function cut(p, ax, ay, bx, by) {
  const out = [], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  if (p.over || L2 < .02) return out;
  const angle = Math.atan2(dy, dx);
  for (const o of p.items) {
    if (p.over || o.gone) continue;
    const s = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.y - ay) * dy) / L2));
    if (Math.hypot(ax + dx * s - o.x, ay + dy * s - o.y) > o.r * (o.k === 'cooker' ? .72 : 1)) continue;
    if (o.k === 'melon') {
      if (!p.juggle) p.juggle = { o, left: 1.700, last: 9 };
      if (p.juggle.o !== o || (o.hot && p.juggle.left > o.hot - .07)) continue; // one chop per moment, not per pixel
      o.hot = p.juggle.left; o.cuts++; p.score++; out.push({ e: 'chop', o, angle });
      continue;
    }
    if (p.juggle && o.k === 'cooker') continue; // no accidents while chopping the melon
    o.gone = true;
    if (o.k === 'cooker') { p.items.forEach(i => { i.free = true; }); lose(p, out, 'boom', o); continue; }
    if (o.k === 'gold') { p.frenzy = 5.500; p.wait = .2; p.score += 5; p.items.forEach(i => { if (i.k === 'cooker') i.gone = true; }); out.push({ e: 'gold', o, angle }); continue; }
    const wanted = p.order?.k === o.k;
    p.score += wanted ? 3 : 1; out.push({ e: 'cut', o, angle, wanted });
    if (wanted && ++p.order.got >= p.order.need) { p.score += 20; const heart = p.hearts < 3; if (heart) p.hearts++; p.order = null; p.orderWait = 4; out.push({ e: 'order-done', heart }); }
  }
  p.items = p.items.filter(o => !o.gone);
  return out;
}
