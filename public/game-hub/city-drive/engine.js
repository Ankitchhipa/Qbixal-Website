// City Drive: the city plan, car handling, traffic, signals and tasks. No drawing in here, so it can be tested alone.
// Units are metres. Roads run on a grid; people drive on the left. Heading 0 faces north (-z).
export const P = 90, N = 6, HALF = 6, WALK = 3.5, EDGE = (N - 1) * P, TOP = 27;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const heading = d => -d * Math.PI / 2;
export const lane = (d, off = 3) => [DIRS[d][1] * off, -DIRS[d][0] * off];
export const forward = h => [-Math.sin(h), -Math.cos(h)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const inCity = (i, j) => i >= 0 && j >= 0 && i < N && j < N;
export function seeded(s) { return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }

// ---- the city. T towers, S shops, H homes, P park, C car park, L clock tower ----
export const MAP = ['TSHPS', 'HCTSH', 'STLTS', 'PHSCT', 'STHSP'];
export function buildCity() {
  const r = seeded(77), city = { buildings: [], trees: [], lamps: [], props: [], bays: [], solids: [] };
  const solid = (bx, bz, s) => ((city.solids[bz * 5 + bx] ??= []).push(s), s);
  for (let bz = 0; bz < 5; bz++) for (let bx = 0; bx < 5; bx++) {
    const kind = MAP[bz][bx], x0 = bx * P + HALF + WALK, z0 = bz * P + HALF + WALK, S = P - 2 * (HALF + WALK), cx = x0 + S / 2, cz = z0 + S / 2;
    const build = (x, z, w, d, h, k) => { const b = { x, z, w, d, h, kind: k, tint: r() }; city.buildings.push(b); solid(bx, bz, b); };
    const tree = (x, z, s = 1) => { city.trees.push({ x, z, s: s * (.8 + r() * .5), a: r() * 6 }); solid(bx, bz, { x, z, r: .4 }); };
    if (kind === 'T') for (const i of [0, 1]) for (const j of [0, 1]) build(cx + (i - .5) * S / 2, cz + (j - .5) * S / 2, 24 + r() * 7, 24 + r() * 7, 26 + r() * 46, 'tower');
    if (kind === 'S') for (const i of [-1, 0, 1]) for (const j of [0, 1]) build(cx + i * S / 3, cz + (j - .5) * S * .56, 21, 25, 8 + (r() * 4 | 0) * 3.500, 'shop');
    if (kind === 'H') for (const i of [-1, 0, 1]) for (const j of [0, 1]) { const x = cx + i * S / 3, z = cz + (j - .5) * S * .56; build(x, z, 13, 12, 5.500 + (r() * 2 | 0) * 3, 'home'); tree(x + 9.500, z - 5 + r() * 9, .9); }
    if (kind === 'P') { solid(bx, bz, { x: cx, z: cz, r: 7 }); city.fountain = [...(city.fountain || []), [cx, cz]]; for (let i = 0; i < 30; i++) { const x = x0 + 4 + r() * (S - 8), z = z0 + 4 + r() * (S - 8); if (Math.hypot(x - cx, z - cz) > 13) tree(x, z, 1.200); } }
    if (kind === 'L') { build(cx, cz, 9, 9, 38, 'clock'); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; tree(cx + Math.cos(a) * 26, cz + Math.sin(a) * 26, 1.100); } }
    if (kind === 'C') for (const row of [-1, 1]) for (let i = 0; i < 16; i++) { // two rows facing a wide aisle
      const b = { x: cx + (i - 7.500) * 3.900, z: cz + row * 15, h: row < 0 ? 0 : Math.PI, full: r() < .62 }; city.bays.push(b);
      if (b.full) { b.tint = r(); solid(bx, bz, { x: b.x, z: b.z, w: 1.900, d: 4.300, h: 1.500, parked: true }); }
    }
    for (let k = 0; k < 5; k++) { // trees and lamps along the pavement
      const a = 8 + k * (S - 8) / 5, e = -2.850; for (const [x, z, d] of [[x0 + a, z0 + e, 2], [x0 + S - a, z0 + S - e, 0], [x0 + e, z0 + S - a, 1], [x0 + S - e, z0 + a, 3]]) {
        if (k % 2) { city.lamps.push({ x, z, d }); solid(bx, bz, { x, z, r: .25 }); } else if (kind !== 'C') tree(x, z, .8);
      }
      if (k === 1 || k === 3) { const q = a + 4, o = -.55; for (const [x, z, d] of [[x0 + q, z0 + o, 2], [x0 + S - q, z0 + S - o, 0], [x0 + o, z0 + S - q, 1], [x0 + S - o, z0 + q, 3]]) { city.props.push({ x, z, d, bin: k === 3 }); solid(bx, bz, { x, z, r: k === 3 ? .3 : .6 }); } }
    }
  }
  return city;
}

// ---- signals: north-south and east-west take turns ----
export function signal(i, j, d, t) {
  const p = (t + ((i + j) % 2) * 8 + (d % 2) * 8) % 16;
  return p < 5.500 ? 'green' : p < 7 ? 'yellow' : 'red';
}

// ---- finding the way ----
export function segmentAt(x, z) { // nearest piece of road: [node a, node b, point on the road]
  const i = clamp(Math.round(x / P), 0, N - 1), j = clamp(Math.round(z / P), 0, N - 1);
  if (Math.abs(x - i * P) <= Math.abs(z - j * P)) { const k = clamp(Math.floor(z / P), 0, N - 2); return [[i, k], [i, k + 1], [i * P, clamp(z, 0, EDGE)]]; }
  const k = clamp(Math.floor(x / P), 0, N - 2); return [[k, j], [k + 1, j], [clamp(x, 0, EDGE), j * P]];
}
export function route(ax, az, bx, bz) {
  const A = segmentAt(ax, az), B = segmentAt(bx, bz), len = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]), at = n => [n[0] * P, n[1] * P];
  if (A[0] + '' === B[0] + '' && A[1] + '' === B[1] + '') return { points: [A[2], B[2]], length: len(A[2], B[2]) };
  let best = null;
  for (const a of [A[0], A[1]]) for (const b of [B[0], B[1]]) {
    const L = len(A[2], at(a)) + len(at(a), at(b)) + len(at(b), B[2]);
    if (best && L >= best.length) continue;
    const pts = [A[2]], c = [...a], first = a[0] === A[0][0] && A[0][0] === A[1][0] ? 1 : 0; pts.push(at(c)); // keep going straight first
    for (const ax2 of [first, 1 - first]) while (c[ax2] !== b[ax2]) { c[ax2] += Math.sign(b[ax2] - c[ax2]); pts.push(at(c)); }
    pts.push(B[2]); best = { points: pts, length: L };
  }
  return best;
}

// ---- traffic ----
const KINDS = [{ k: 'hatch', len: 4.200, v: 11 }, { k: 'auto', len: 2.900, v: 8.500 }, { k: 'van', len: 4.800, v: 10 }, { k: 'bus', len: 10, v: 8.500 }];
const ENTER = 10;
function makeTraffic(r, n) {
  const list = [];
  for (let tries = 0; list.length < n && tries < 900; tries++) {
    const d = r() * 4 | 0, i = r() * N | 0, j = r() * N | 0, s = 18 + r() * 50; if (!inCity(i + DIRS[d][0], j + DIRS[d][1])) continue;
    if (list.some(o => o.d === d && o.i === i && o.j === j && Math.abs(o.s - s) < 16)) continue;
    const roll = r(), kind = KINDS[roll < .5 ? 0 : roll < .75 ? 1 : roll < .9 ? 2 : 3];
    const c = { ...kind, cruise: kind.v * (.85 + r() * .3), d, i, j, s, v: 0, turn: null, tint: r(), x: 0, z: 0, h: 0, wait: 0, free: 0, honk: 0 }; place(c); list.push(c);
  }
  return list;
}
function place(c) {
  if (c.turn) {
    const { a, m, b, len } = c.turn, u = clamp(c.s / len, 0, 1), w = 1 - u; c.x = w * w * a[0] + 2 * w * u * m[0] + u * u * b[0]; c.z = w * w * a[1] + 2 * w * u * m[1] + u * u * b[1];
    const tx = w * (m[0] - a[0]) + u * (b[0] - m[0]), tz = w * (m[1] - a[1]) + u * (b[1] - m[1]); c.h = Math.atan2(-tx, -tz); return;
  }
  const [dx, dz] = DIRS[c.d], [lx, lz] = lane(c.d); c.x = c.i * P + dx * c.s + lx; c.z = c.j * P + dz * c.s + lz; c.h = heading(c.d);
}
function moveTraffic(g, dt, out) {
  const all = [...g.traffic, g.car];
  for (const c of g.traffic) {
    let want = c.cruise; const [fx, fz] = forward(c.h);
    if (!c.turn) { const left = P - ENTER - c.len / 2 - c.s, ni = c.i + DIRS[c.d][0], nj = c.j + DIRS[c.d][1]; if (left > -1.500 && left < 26 && signal(ni, nj, c.d, g.t) !== 'green') want = Math.min(want, left < .6 ? 0 : Math.sqrt(2 * 3.500 * left)); if (left < 14) want = Math.min(want, 8); }
    let blocker = null;
    if (c.free > 0) c.free -= dt; else for (const o of all) {
      if (o === c) continue; const dx = o.x - c.x, dz = o.z - c.z, f = dx * fx + dz * fz, side = Math.abs(dx * -fz + dz * fx);
      const gap = f - (c.len + o.len) / 2; if (f > 0 && gap < 14 && side < (o === g.car ? 2 : 1.700)) { const w = gap < 2 ? 0 : (gap - 2) * 1.100; if (w < want) { want = w; blocker = o; } }
    }
    c.v += clamp(want - c.v, -11 * dt, 3.500 * dt); if (c.v < .05 && want === 0) c.v = 0;
    c.brake = want < c.v - .3 || c.v < .2;
    if (c.v < .3 && blocker) { c.wait += dt; if (blocker === g.car && c.wait > 2.500 && g.t > c.honk) { c.honk = g.t + 4 + g.r() * 3; out.push({ e: 'honk', o: c }); } if (blocker !== g.car && c.wait > 9) { c.free = 2; c.wait = 0; } } else c.wait = 0;
    c.s += c.v * dt;
    if (c.turn) { if (c.s >= c.turn.len) { c.s = ENTER + c.s - c.turn.len; c.turn = null; } }
    else if (c.s >= P - ENTER) { // straight on or left; right only at corners, so nobody cuts across traffic
      const ni = c.i + DIRS[c.d][0], nj = c.j + DIRS[c.d][1], open = d => inCity(ni + DIRS[d][0], nj + DIRS[d][1]), L = (c.d + 3) % 4, R = (c.d + 1) % 4;
      const nd = open(c.d) && (!open(L) || g.r() < .7) ? c.d : open(L) ? L : R, [ax, az] = DIRS[c.d], [bx, bz] = DIRS[nd], l1 = lane(c.d), l2 = lane(nd), X = ni * P, Z = nj * P;
      const a = [X - ax * ENTER + l1[0], Z - az * ENTER + l1[1]], b = [X + bx * ENTER + l2[0], Z + bz * ENTER + l2[1]], m = nd === c.d ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : ax ? [b[0], a[1]] : [a[0], b[1]];
      c.turn = { a, b, m, len: nd === c.d ? 20 : Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.150 }; c.s -= P - ENTER; c.i = ni; c.j = nj; c.d = nd;
    }
    place(c);
  }
}

// ---- tasks ----
const WHO = ['Meera', 'Arjun', 'Kabir', 'Anaya', 'Rohan', 'Zoya', 'Dadi ji', 'Dev'], WHERE = { T: 'the office towers', S: 'the market', H: 'the homes', P: 'the park', C: 'the car park', L: 'the clock tower' };
function spot(g, near, min = 130, max = 420, want) {
  for (let k = 0; k < 400; k++) {
    const d = g.r() * 4 | 0, i = g.r() * N | 0, j = g.r() * N | 0; if (!inCity(i + DIRS[d][0], j + DIRS[d][1])) continue;
    const s = 26 + g.r() * 38, [lx, lz] = lane(d, 3.900), x = i * P + DIRS[d][0] * s + lx, z = j * P + DIRS[d][1] * s + lz, L = route(near.x, near.z, x, z).length;
    const bx = Math.floor((x + lx * 3) / P), bz = Math.floor((z + lz * 3) / P), kind = MAP[bz]?.[bx]; if (!kind || kind === 'C' || (want && k < 200 && !want.includes(kind))) continue;
    if (L >= min && L <= max + k) return { type: 'stop', x, z, h: heading(d), place: WHERE[kind], curb: [lx / 3.900, lz / 3.900] };
  }
}
export function newTask(g) {
  const n = g.done, r = g.r, order = ['taxi', 'parcel', 'park', 'chai', 'race'];
  let kind = n < 5 ? order[n] : order.filter(k => k !== g.last)[r() * 4 | 0]; g.last = kind;
  const pick = a => a[r() * a.length | 0], steps = [], from = g.car, prev = () => steps.at(-1) || from; let title;
  if (kind === 'taxi') { const who = pick(WHO); steps.push({ ...spot(g, from, 60, 200), say: `Pick up ${who}`, person: true }); const to = spot(g, prev(), 200, 420); steps.push({ ...to, say: `Take ${who} to ${to.place}` }); title = 'Taxi ride'; }
  if (kind === 'parcel') { steps.push({ ...spot(g, from, 60, 200, 'S'), say: 'Collect the parcels at the market', box: true }); const c = Math.min(4, 2 + (n / 5 | 0)); for (let i = 0; i < c; i++) steps.push({ ...spot(g, prev(), 90, 230, 'HT'), say: `Deliver parcel ${i + 1} of ${c}` }); title = 'Parcel delivery'; }
  if (kind === 'chai') { steps.push({ ...spot(g, from, 60, 200, 'S'), say: 'Collect the hot chai', box: true }); const to = spot(g, prev(), 170, 330, 'T'); steps.push({ ...to, say: `Take it to ${to.place}. Gently!`, chai: true }); title = "Don't spill the chai"; }
  if (kind === 'park') { const free = g.city.bays.filter(b => !b.full && Math.hypot(b.x - from.x, b.z - from.z) > 60), b = pick(free); steps.push({ type: 'park', x: b.x, z: b.z, h: b.h, say: 'Park in the marked space' }); title = 'Perfect parking'; }
  if (kind === 'race') { let [a, b] = segmentAt(from.x, from.z), [fx, fz] = forward(from.h), c = (b[0] - a[0]) * fx + (b[1] - a[1]) * fz > 0 ? b : a, d = ((Math.round(-from.h / (Math.PI / 2)) % 4) + 4) % 4; const total = 6 + Math.min(4, n / 5 | 0); for (let i = 0; i < total; i++) { const go = [d, (d + 1) % 4, (d + 3) % 4].filter(k => inCity(c[0] + DIRS[k][0], c[1] + DIRS[k][1])); d = pick(go); steps.push({ type: 'gate', x: c[0] * P + DIRS[d][0] * P / 2, z: c[1] * P + DIRS[d][1] * P / 2, h: heading(d), say: `Gate ${i + 1} of ${total}` }); c = [c[0] + DIRS[d][0], c[1] + DIRS[d][1]]; } title = 'Checkpoint race'; }
  let length = 0, p = from; for (const s of steps) { length += route(p.x, p.z, s.x, s.z).length; p = s; }
  const stops = steps.filter(s => s.type !== 'gate').length, pace = 7 + Math.min(2.500, n * .15), time = Math.ceil(length / pace + stops * 10 + (kind === 'park' ? 35 : 20) + ({ chai: 24, race: 26, parcel: 15 }[kind] || 0) + (n ? 0 : 20));
  g.task = { kind, title, steps, at: 0, time, left: time, length, hold: 0, spill: 0, clean: true }; g.path = null;
}

export function newGame({ tasks = true, rnd = Math.random, traffic = 26, city = buildCity() } = {}) {
  const [lx, lz] = lane(0), g = { r: rnd, city, t: 0, tasks, score: 0, done: 0, health: 100, over: null, task: null, next: 1.500, path: null, inside: false, safe: 0, last: null };
  g.car = { x: 2 * P + lx, z: 3 * P - 30 + lz, h: 0, v: 0, steer: 0, len: 4.200, slip: 0, ax: 0, ay: 0, off: false };
  g.traffic = makeTraffic(rnd, traffic).filter(c => Math.hypot(c.x - g.car.x, c.z - g.car.z) > 25);
  return g;
}

function bump(g, nx, nz, depth, out, what, other) {
  const c = g.car, [fx, fz] = forward(c.h), into = -(fx * nx + fz * nz) * c.v; c.x += nx * depth; c.z += nz * depth;
  if (into <= .4) return; // already moving apart
  const head = Math.abs(fx * nx + fz * nz); c.v *= 1 - head * 1.250; const side = fx * nz - fz * nx; if (what !== 'car') c.h += clamp(side * (1 - head) * .06, -.06, .06) * Math.sign(c.v || 1);
  if (into > 2 && g.safe <= 0) { g.safe = .7; const hurt = Math.max(0, into - 2.500) * 1.500; g.health = Math.max(0, g.health - hurt); if (g.task) { g.task.clean = false; if (g.task.steps[g.task.at].chai) g.task.spill += into * 3.500; } out.push({ e: 'crash', power: into, what, o: other, x: c.x - nx, z: c.z - nz }); if (what === 'car' && g.tasks) { fine(g, 10); out.push({ e: 'fine', n: 10, why: 'Hit another vehicle' }); } }
}
const fine = (g, n) => { g.score = Math.max(0, g.score - n); };

function drive(g, dt, inp, out) {
  const c = g.car, before = c.v, gas = inp.gas || 0, brake = inp.brake || 0;
  const bx = ((c.x % P) + P) % P, bz = ((c.z % P) + P) % P, onRoad = bx < HALF + .5 || bx > P - HALF - .5 || bz < HALF + .5 || bz > P - HALF - .5, block = MAP[Math.floor(c.z / P)]?.[Math.floor(c.x / P)];
  c.off = !onRoad && block !== 'C' && block !== 'L' && block !== 'S' && block !== 'T'; const top = c.off ? 9 : TOP;
  if (gas) c.v += (c.v < 0 ? 14 : 8.200 * Math.max(-.5, 1 - c.v / top)) * gas * dt;
  if (brake) c.v = c.v > .3 ? Math.max(0, c.v - 15 * brake * dt) : Math.max(-6, c.v - 4.500 * brake * dt);
  if (!gas && !brake) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), (1.400 + Math.abs(c.v) * .07) * dt);
  if (c.off && c.v > top) c.v -= 9 * dt;
  const most = Math.min(.58, Math.atan(9.500 * 2.600 / Math.max(1, c.v * c.v))), want = clamp(inp.steer || 0, -1, 1) * most;
  c.steer += clamp(want - c.steer, -2.600 * dt, 2.600 * dt); c.steer = clamp(c.steer, -most - .05, most + .05);
  const yaw = c.v * Math.tan(c.steer) / 2.600; c.h -= yaw * dt; const [fx, fz] = forward(c.h); c.x += fx * c.v * dt; c.z += fz * c.v * dt;
  c.ay = yaw * c.v; c.ax = (c.v - before) / dt; c.slip = Math.max(0, (Math.abs(c.ay) - 7) / 3, brake && c.v > 9 ? .8 : 0); c.brake = brake > 0 && c.v > -.1; c.reverse = c.v < -.2;
  // solid things
  const RIM = 9; for (const [k, n] of [['x', 0], ['z', 1]]) { if (c[k] < -RIM) bump(g, n ? 0 : 1, n ? 1 : 0, -RIM - c[k], out, 'wall'); if (c[k] > EDGE + RIM) bump(g, n ? 0 : -1, n ? -1 : 0, c[k] - EDGE - RIM, out, 'wall'); }
  const near = new Set(); for (const x of [c.x - 5, c.x + 5]) for (const z of [c.z - 5, c.z + 5]) { const i = Math.floor(x / P), j = Math.floor(z / P); if (i >= 0 && j >= 0 && i < 5 && j < 5) near.add(j * 5 + i); }
  for (const f of [1.250, -1.250]) for (const k of near) for (const s of g.city.solids[k] || []) {
    const [dx, dz] = forward(c.h), px = c.x + dx * f, pz = c.z + dz * f, R = 1;
    if (s.r) { const ex = px - s.x, ez = pz - s.z, d = Math.hypot(ex, ez) || .01; if (d < R + s.r) bump(g, ex / d, ez / d, R + s.r - d, out, s.r < 1 ? 'pole' : 'wall', s); continue; }
    const qx = clamp(px, s.x - s.w / 2, s.x + s.w / 2), qz = clamp(pz, s.z - s.d / 2, s.z + s.d / 2), ex = px - qx, ez = pz - qz, d = Math.hypot(ex, ez);
    if (d > 0 && d < R) bump(g, ex / d, ez / d, R - d, out, s.parked ? 'car' : 'wall', s);
    else if (!d) { const l = [[px - s.x + s.w / 2, -1, 0], [s.x + s.w / 2 - px, 1, 0], [pz - s.z + s.d / 2, 0, -1], [s.z + s.d / 2 - pz, 0, 1]].sort((a, b) => a[0] - b[0])[0]; bump(g, l[1], l[2], l[0] + R, out, 'wall', s); }
  }
  for (const o of g.traffic) {
    if (Math.abs(o.x - c.x) > 9 || Math.abs(o.z - c.z) > 9) continue; const [ox, oz] = forward(o.h), reach = Math.max(0, o.len / 2 - .95);
    for (const f of [1.250, -1.250]) { const [dx, dz] = forward(c.h), px = c.x + dx * f, pz = c.z + dz * f, u = clamp((px - o.x) * ox + (pz - o.z) * oz, -reach, reach), ex = px - o.x - ox * u, ez = pz - o.z - oz * u, d = Math.hypot(ex, ez) || .01, R = 2 + (o.k === 'bus' ? .3 : 0); if (d < R) { bump(g, ex / d, ez / d, R - d, out, 'car', o); if ((dx * f) * (o.x - c.x) + (dz * f) * (o.z - c.z) > 0) o.v *= .6; } }
  }
}

export function update(g, dt, inp = {}) {
  const out = []; if (g.over || !(dt > 0)) return out;
  g.t += dt; g.safe -= dt; drive(g, dt, inp, out); moveTraffic(g, dt, out); const c = g.car;
  // jumping a red signal
  const i = Math.round(c.x / P), j = Math.round(c.z / P), inside = Math.abs(c.x - i * P) < HALF && Math.abs(c.z - j * P) < HALF;
  if (inside && !g.inside && c.v > 2.500) { const d = ((Math.round(-c.h / (Math.PI / 2)) % 4) + 4) % 4; if (signal(i, j, d, g.t) === 'red' && signal(i, j, d, g.t - .6) === 'red') { if (g.tasks) fine(g, 20); out.push({ e: 'fine', n: g.tasks ? 20 : 0, why: 'Red signal' }); } }
  g.inside = inside;
  if (g.health <= 0) { g.over = 'wreck'; out.push({ e: 'over' }); return out; }
  if (!g.tasks) return out;
  const k = g.task;
  if (!k) { if ((g.next -= dt) <= 0) { newTask(g); out.push({ e: 'task' }); } return out; }
  if ((k.left -= dt) <= 0) { k.left = 0; g.over = 'time'; out.push({ e: 'over' }); return out; }
  const s = k.steps[k.at], d = Math.hypot(s.x - c.x, s.z - c.z); let ok = false;
  if (s.type === 'gate') ok = d < 7.500;
  else { const turned = Math.abs(angle(c.h - s.h)), good = s.type === 'park' ? d < 1.100 && Math.min(turned, Math.PI - turned) < .3 : d < 5; k.hold = good && Math.abs(c.v) < .8 ? k.hold + dt : 0; ok = k.hold > (s.type === 'park' ? .8 : .6); }
  if (s.chai) { const rough = Math.max(0, Math.abs(c.ay) - 4.200) * 5 + Math.max(0, Math.abs(c.ax) - 8.500) * 2.500; k.spill += Math.min(rough, 45) * dt; if (k.spill >= 100) { g.over = 'spill'; out.push({ e: 'over' }); return out; } }
  if (ok) {
    k.hold = 0; k.at++; g.path = null; out.push({ e: 'step', s });
    if (k.at >= k.steps.length) { const pay = Math.round(40 + k.length * .12), quick = Math.round(k.left * 1.200), clean = k.clean ? 30 : 0, dry = k.kind === 'chai' ? Math.round((100 - k.spill) * .4) : 0; g.score += pay + quick + clean + dry; g.done++; g.health = Math.min(100, g.health + 20); g.task = null; g.next = 3.200; out.push({ e: 'done', kind: k.kind, pay, quick, clean, dry }); }
  }
  return out;
}
export function wayTo(g) { const k = g.task; if (!k) return null; const s = k.steps[k.at]; return route(g.car.x, g.car.z, s.x, s.z); }
