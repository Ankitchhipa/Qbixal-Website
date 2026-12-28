// City Drive: draws the rules in engine.js in 3D and connects the wheel, pedals, keys, map and sounds.
import * as T from '../assets/three/three.min.js';
import { shell, loop } from '../assets/shell.js';
import { tone, noise, tune, isMuted } from '../assets/sfx.js';
import { muteButton, calm, clamp, lerp } from '../assets/toons.js';
import { P, N, EDGE, HALF, MAP, forward, newGame, update, wayTo, signal } from './engine.js';
import { makeCity, makeSky, HOURS, Build, at } from './city.js';
import { makeFilm } from './look.js';
import { playerCar, trafficMeshes, parkedCars, makePeople } from './cars.js';

const g = shell({ id: 'city-drive', name: 'City Drive', label: 'Earned ₹', help: '' }); muteButton();
const $ = s => document.querySelector(s), coarse = matchMedia('(pointer:coarse)').matches, pick = a => a[Math.random() * a.length | 0];
const el = (cls, html, parent = document.body) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.append(d); return d; };
const icon = p => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;

// ---- screen furniture ----
const hud = el('hud', `<div class="hurt"></div>
  <div class="card" hidden><b><span class="name"></span><span class="left"></span></b><p></p><small></small><div class="meter chai" hidden><i></i></div></div>
  <canvas class="map" role="img" aria-label="Map around your car"></canvas>
  <div class="side"><button type="button" class="horn" aria-label="Horn">${icon('<path d="M4 10v4h3l7 4V6l-7 4ZM18 9a4 4 0 0 1 0 6"/>')}</button><button type="button" class="view" aria-label="Change camera">${icon('<path d="M4 8h3l2-3h6l2 3h3v11H4Z"/><circle cx="12" cy="13" r="3.500"/>')}</button></div>
  <div class="dash"><strong>0</strong><span>km/h</span><div class="meter car" role="img" aria-label="Car condition"><i></i></div></div>
  <svg class="wheel" viewBox="-80 -80 160 160" role="img" aria-label="Steering wheel: drag round to steer"><g><circle r="66" fill="none" stroke="#0d1626" stroke-width="22"/><circle r="66" fill="none" stroke="#39445a" stroke-width="15"/><path d="M-60 -4Q0 -22 60 -4L58 12Q24 10 14 60L-14 60Q-24 10 -58 12Z" fill="#1c2739" stroke="#0d1626" stroke-width="3"/><circle r="19" cy="6" fill="#2b384f"/><path d="M-9 -70h18v9h-18Z" fill="#ffd23e"/></g></svg>
  <div class="pedals"><button type="button" class="stop">Brake</button><button type="button" class="gas">Go</button></div>
  <div class="toast" role="status"></div>`);
hud.hidden = true;
const intro = el('intro', `<p class="logo"><span>City</span><span>Drive</span></p><div class="go"><p>${coarse ? 'Turn the wheel to steer. Hold Go to drive and Brake to stop or reverse.' : 'Arrow keys or WASD to drive. H for the horn, C to change the camera.'} Keep left and stop at red signals.</p><div class="modes"><button type="button" class="work">Start tasks</button><button type="button" class="free">Free drive</button></div></div>`);
const doors = [...intro.querySelectorAll('.modes button')]; doors[0].textContent = 'Building the city…'; for (const b of doors) b.disabled = true;
const touchMode = () => document.body.classList.add('touch'); if (coarse) touchMode(); addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touchMode(); }, true);
const ui = { card: $('.card'), name: $('.card .name'), left: $('.card .left'), say: $('.card p'), far: $('.card small'), chai: $('.chai'), speed: $('.dash strong'), car: $('.meter.car i'), toast: $('.toast'), hurt: $('.hurt'), wheel: $('.wheel g') };
const toast = (big, small = '', bad = false) => { const t = ui.toast; t.className = 'toast'; t.textContent = big; if (small) { const s = document.createElement('small'); s.textContent = small; t.append(s); } void t.offsetWidth; t.className = 'toast in' + (bad ? ' bad' : ''); };
const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };

// ---- 3D set-up ----
let renderer; try { renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); } catch { intro.querySelector('.modes').remove(); intro.querySelector('.go p').textContent = 'This game needs 3D graphics (WebGL), which this browser has turned off or does not support.'; throw new Error('WebGL is not available'); }
const canvas = renderer.domElement; g.stage.append(canvas);
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = .92; renderer.debug.checkShaderErrors = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(58, 1, .3, 1800); scene.fog = new T.Fog('#fff', 170, 1350);
let ratio = Math.min(devicePixelRatio || 1, coarse ? 1.400 : 1.750), slow = 0, fast = 0; const film = makeFilm(renderer);
const size = () => { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; const full = film ? Math.min(devicePixelRatio || 1, 2) : ratio; renderer.setPixelRatio(full); renderer.setSize(w, h, false); film?.size(Math.round(w * ratio), Math.round(h * ratio), ratio < full ? .22 : .08); cam.aspect = w / h; cam.updateProjectionMatrix(); };
new ResizeObserver(size).observe(canvas); size();

const sky = makeSky(), sun = new T.DirectionalLight('#fff', 3), hemi = new T.HemisphereLight('#cfe6ff', '#8b8371', 1); scene.add(sky.mesh, sun, sun.target, hemi);
sun.castShadow = true; sun.shadow.mapSize.set(coarse ? 1024 : 1280, coarse ? 1024 : 1280); Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 320 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06;
const setSky = (h, dir) => { sky.u.top.value.set(h.top); sky.u.low.value.set(h.low); sky.u.sun.value.set(h.sun); sky.u.dir.value.set(...dir); sky.u.dark.value = h.dark; };
const pm = new T.PMREMGenerator(renderer), skyScene = new T.Scene(), envs = HOURS.map(h => { setSky(h, h.dir); skyScene.add(sky.mesh); const t = pm.fromScene(skyScene, 0, .1, 100, { size: coarse ? 128 : 256 }).texture; return t; }); scene.add(sky.mesh); pm.dispose();
const cA = new T.Color(), cB = new T.Color(), blend = (out, a, b, k) => out.copy(cA.set(a)).lerp(cB.set(b), k);
let dark = 0, day = 0, shown3 = null, views = [], shiny = () => [];
function light() {
  const f = day % 4, i = f | 0, k = T.MathUtils.smoothstep(f - i, .7, 1), a = HOURS[i], b = HOURS[(i + 1) % 4], n = key => lerp(a[key], b[key], k), dir = a.dir.map((v, j) => lerp(v, b.dir[j], k));
  dark = n('dark'); blend(sky.u.top.value, a.top, b.top, k); blend(sky.u.low.value, a.low, b.low, k); blend(sky.u.sun.value, a.sun, b.sun, k); sky.u.dir.value.set(...dir); sky.u.dark.value = dark;
  blend(sun.color, a.sun, b.sun, k); sun.intensity = n('power'); hemi.intensity = n('sky') * .55; blend(hemi.color, a.low, b.low, k); blend(scene.fog.color, a.fog, b.fog, k); scene.environment = envs[k > .5 ? (i + 1) % 4 : i]; scene.environmentIntensity = .62 - dark * .1; const mirror = views[k > .5 ? (i + 1) % 4 : i]; if (mirror && mirror !== shown3) { shown3 = mirror; for (const m of shiny()) { m.envMap = mirror; m.envMapIntensity = 1; } }
  const L = Math.hypot(...dir), cx = Math.round(eye.x / 4) * 4, cz = Math.round(eye.z / 4) * 4; sun.target.position.set(cx, 0, cz); sun.position.set(cx + dir[0] / L * 150, dir[1] / L * 150, cz + dir[2] / L * 150);
}

let run = newGame({ tasks: false }), state = 'title', mode = 'work', t = 0, view = 0, over = 0, shake = 0, hurt = 0, look = 0, shown = 0, lift = 0;
const eye = { x: run.car.x, z: run.car.z }, city = makeCity(scene, run.city); const lotPaint = parkedCars(scene, run.city.bays, city.soft);
let cars = trafficMeshes(scene, run.traffic, city.soft); const me = playerCar(), people = makePeople(scene, coarse ? 34 : 60); scene.add(me.car);
const beam = new T.SpotLight('#ffe9c4', 0, 60, .55, .6, 1.300); beam.position.set(0, .9, -1.900); beam.target.position.set(0, -.6, -16); me.car.add(beam, beam.target);
const shade = new T.Mesh(new T.PlaneGeometry(2.700, 5.200).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: city.soft, color: '#000', transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })); shade.position.y = .03; me.car.add(shade);
// Let the browser prepare every surface at once instead of one after another.
light(); renderer.setRenderTarget(film?.main || null); try { await renderer.compileAsync(scene, cam); } catch { /* it will prepare them while drawing */ } renderer.setRenderTarget(null);
// Photograph the finished city from a junction at each time of day, so paint and windows reflect real streets.
{ const all = () => true, p2 = new T.PMREMGenerator(renderer), home = { ...eye }; me.car.visible = false; eye.x = eye.z = 2 * P; views = HOURS.map((h, i) => { day = i; light(); city.update(0, dark, () => 'red', all); return p2.fromScene(scene, 0, .5, 1500, { size: coarse ? 128 : 256, position: new T.Vector3(2 * P, 4, 2 * P) }).texture; }); p2.dispose(); day = 0; Object.assign(eye, home); me.car.visible = true; shiny = () => [...city.shiny, ...me.shiny, ...cars.shiny, lotPaint]; }

// ---- markers: beam, ring, gate, parking space, parcels ----
const fade = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 128; const x = c.getContext('2d', { willReadFrequently: true }), q = x.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, '#0000'); q.addColorStop(1, '#fff'); x.fillStyle = q; x.fillRect(0, 0, 4, 128); return new T.CanvasTexture(c); })();
const glowMat = o => new T.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, side: T.DoubleSide, ...o }), mark = new T.Group(), ray = new T.Mesh(new T.CylinderGeometry(3.300, 3.300, 9, 40, 1, true).translate(0, 4.500, 0), glowMat({ map: fade, color: '#ffcf33', opacity: .55 })), ring = new T.Mesh(new T.RingGeometry(3.500, 4.200, 48).rotateX(-Math.PI / 2), glowMat({ color: '#ffcf33', opacity: .9 })); mark.add(ray, ring); scene.add(mark);
const flat = (w, d, x, z) => new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, 0, z), bayB = new Build(); for (const s of [-1, 1]) { bayB.add(flat(.22, 6, s * 1.850, 0), '#fff'); bayB.add(flat(3.900, .22, 0, s * 2.900), '#fff'); } const bay = new T.Mesh(bayB.geometry(), glowMat({ color: '#35e08a' })); scene.add(bay);
const gateB = new Build(); for (const s of [-1, 1]) { gateB.add(new T.CylinderGeometry(.16, .22, 6.200, 12), '#f4f5f7', at(s * 6.300, 3.100, 0)); for (let i = 0; i < 3; i++) gateB.add(new T.CylinderGeometry(.24, .24, .7, 12), '#e3202e', at(s * 6.300, 1 + i * 1.900, 0)); } for (let i = 0; i < 18; i++) for (const j of [0, 1]) gateB.box(-5.950 + i * .7, 5 + j * .6, 0, .7, .6, .12, (i + j) % 2 ? '#14181d' : '#f7f7f4');
const gate = new T.Mesh(gateB.geometry(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, emissive: '#fff', emissiveIntensity: .08 })); gate.castShadow = true; scene.add(gate);
const boxB = new Build(); for (const [x, y, z, s] of [[-.4, 0, 0, .7], [.4, 0, .1, .6], [0, .65, .05, .5]]) { boxB.box(x, y, z, s, s * .9, s, '#c4935a'); boxB.box(x, y + s * .9, z, s * .16, .01, s, '#efe0b9'); } const parcels = new T.Mesh(boxB.geometry(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .9 })); parcels.castShadow = true; scene.add(parcels);
// arrows on the road
const arrow = new T.Shape(); [[0, .9], [1.050, -.25], [1.050, -.95], [0, .15], [-1.050, -.95], [-1.050, -.25]].forEach(([x, y], i) => i ? arrow.lineTo(x, y) : arrow.moveTo(x, y));
const ARROWS = 16, arrows = new T.InstancedMesh(new T.ShapeGeometry(arrow).rotateX(-Math.PI / 2), glowMat({ color: '#3fb4ff', opacity: .85, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), ARROWS); arrows.frustumCulled = false; arrows.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(arrows);
let trail = [], trailAt = 0, way = null;
function plan() { // the route, moved into the left lane and with rounded corners
  way = wayTo(run); trail = []; if (!way) return; const s = run.task.steps[run.task.at], pts = way.points.filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > .5), dir = i => { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  if (pts.length < 2) { trail = [[run.car.x, run.car.z], [s.x, s.z]]; return; }
  const line = pts.map((p, i) => { const a = i ? dir(i - 1) : dir(0), b = i < pts.length - 1 ? dir(i) : a, bend = Math.abs(a[0] * b[1] - a[1] * b[0]) > .5; return [p[0] + (a[1] + (bend ? b[1] : 0)) * 3, p[1] - (a[0] + (bend ? b[0] : 0)) * 3]; }), raw = [];
  if (s.type === 'park') line.push([s.x, s.z]);
  for (let i = 0; i < line.length - 1 && raw.length < 140; i++) { const [a, b] = [line[i], line[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = 0; k < l; k++) raw.push([lerp(a[0], b[0], k / l), lerp(a[1], b[1], k / l)]); }
  trail = raw.map((_, i) => { let x = 0, z = 0, n = 0; for (let k = Math.max(0, i - 4); k <= Math.min(raw.length - 1, i + 4); k++) { x += raw[k][0]; z += raw[k][1]; n++; } return [x / n, z / n]; });
}

// ---- smoke, sparks, tyre marks and confetti ----
const puffs = Array.from({ length: coarse ? 26 : 44 }, () => { const s = new T.Sprite(new T.SpriteMaterial({ map: city.soft, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); return { s, life: 0 }; }); let pn = 0;
const puff = (x, y, z, o = {}) => { const p = puffs[pn++ % puffs.length]; Object.assign(p, { life: o.life || .8, max: o.life || .8, size: o.size || .8, grow: o.grow ?? 2.600, vx: o.vx || 0, vy: o.vy ?? .8, vz: o.vz || 0, g: o.g || 0, o: o.o || .4 }); p.s.position.set(x, y, z); p.s.material.color.set(o.color || '#d9d9d6'); p.s.visible = true; };
const skids = new T.InstancedMesh(new T.PlaneGeometry(.2, .75).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#0c0c0e', transparent: true, opacity: .4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 300); skids.frustumCulled = false; for (let i = 0; i < 300; i++) skids.setMatrixAt(i, at(0, -50, 0)); scene.add(skids); let sn = 0;
const bits = new T.InstancedMesh(new T.PlaneGeometry(.2, .12), new T.MeshBasicMaterial({ side: T.DoubleSide }), 90), bit = []; bits.frustumCulled = false; bits.visible = false; for (let i = 0; i < 90; i++) bits.setColorAt(i, cA.set(['#ffd23e', '#ff4d5e', '#38b6ff', '#49d17d', '#fff'][i % 5])); scene.add(bits); const bm = new T.Object3D();
const party = () => { bit.length = 0; for (let i = 0; i < 90; i++) { const a = Math.random() * 7, r = 1.500 + Math.random() * 4; bit.push({ x: run.car.x + Math.cos(a), y: 1.500, z: run.car.z + Math.sin(a), vx: Math.cos(a) * r, vz: Math.sin(a) * r, vy: 6 + Math.random() * 6, a, w: 4 + Math.random() * 9 }); } bits.visible = true; };

// ---- engine and tyre sound: two loops that follow the car ----
let au = null;
function motor() {
  if (isMuted()) { au?.out.gain.setTargetAtTime(0, au.a.currentTime, .05); return; }
  if (!au) { try { const a = new (window.AudioContext || window.webkitAudioContext)(), out = a.createGain(), low = a.createBiquadFilter(), o1 = a.createOscillator(), o2 = a.createOscillator(), b = a.createBuffer(1, a.sampleRate, a.sampleRate), d = b.getChannelData(0), n = a.createBufferSource(), nf = a.createBiquadFilter(), ng = a.createGain(); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; o1.type = 'sawtooth'; o2.type = 'square'; low.type = 'lowpass'; n.buffer = b; n.loop = true; nf.type = 'bandpass'; nf.Q.value = 3; ng.gain.value = 0; out.gain.value = 0; o1.connect(low); o2.connect(low); low.connect(out); n.connect(nf).connect(ng).connect(a.destination); out.connect(a.destination); o1.start(); o2.start(); n.start(); au = { a, out, low, o1, o2, nf, ng }; } catch { au = { a: { currentTime: 0 }, out: { gain: { setTargetAtTime() {} } }, dead: true }; } }
  if (au.dead) return; if (au.a.state === 'suspended') au.a.resume(); const c = run.car, on = state === 'drive' && !g.isOver && !document.hidden, v = Math.abs(c.v), gear = Math.min(4, v / 6.500 | 0), rpm = 42 + (v - gear * 6.500) * 8 + gear * 9 + input().gas * 10, now = au.a.currentTime, set = (p, x) => p.setTargetAtTime(x, now, .06);
  set(au.o1.frequency, rpm); set(au.o2.frequency, rpm * .5); set(au.low.frequency, 260 + rpm * 5); set(au.out.gain, on ? .035 + input().gas * .025 : 0); const skid = on && v > 3 ? clamp(c.slip, 0, 1) : 0; set(au.nf.frequency, skid > .1 ? 1500 : 500); set(au.ng.gain, on ? skid * .09 + v * .0012 : 0);
}
addEventListener('visibilitychange', () => { if (au && !au.dead) document.hidden ? au.a.suspend() : au.a.resume(); });
const horn = () => { for (const f of [392, 494]) tone(f, f, .38, { type: 'square', vol: .06 }); };

// ---- steering wheel, pedals and keys ----
const keys = new Set(), held = { gas: 0, stop: 0 }, wheel = { a: 0, on: null, last: 0 };
const input = () => { const k = (...n) => n.some(x => keys.has(x)) ? 1 : 0; return { gas: Math.max(held.gas, k('arrowup', 'w')), brake: Math.max(held.stop, k('arrowdown', 's', ' ')), steer: clamp(wheel.a / 1.900 + k('arrowright', 'd') - k('arrowleft', 'a'), -1, 1) }; };
addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (state !== 'drive' || g.isOver || e.ctrlKey || e.metaKey || e.altKey) return; if (/^(arrow|[wasd]$| $)/.test(k)) { if (k === ' ' && e.target.closest?.('button,a')) return; e.preventDefault(); keys.add(k); } else if (!e.repeat && k === 'h') horn(); else if (!e.repeat && k === 'c') nextView(); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => { keys.clear(); held.gas = held.stop = 0; wheel.on = null; });
for (const [k, b] of [['gas', $('.gas')], ['stop', $('.pedals .stop')]]) { const set = v => e => { if (v) { e.preventDefault(); b.setPointerCapture?.(e.pointerId); } held[k] = v; b.classList.toggle('on', !!v); }; b.addEventListener('pointerdown', set(1)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, set(0)); b.addEventListener('contextmenu', e => e.preventDefault()); }
const wl = $('.wheel'), turn = e => { const r = wl.getBoundingClientRect(); return Math.atan2(e.clientY - r.y - r.height / 2, e.clientX - r.x - r.width / 2); };
wl.addEventListener('pointerdown', e => { e.preventDefault(); wl.setPointerCapture(e.pointerId); wheel.on = e.pointerId; wheel.last = turn(e); });
wl.addEventListener('pointermove', e => { if (wheel.on !== e.pointerId) return; const a = turn(e), d = Math.atan2(Math.sin(a - wheel.last), Math.cos(a - wheel.last)); wheel.last = a; wheel.a = clamp(wheel.a + d, -1.900, 1.900); });
for (const n of ['pointerup', 'pointercancel']) wl.addEventListener(n, e => { if (wheel.on === e.pointerId) wheel.on = null; });
const nextView = () => { view = (view + 1) % 3; snap = true; }; let snap = true;
$('.horn').addEventListener('pointerdown', horn); $('.view').onclick = e => { nextView(); e.currentTarget.blur(); };

// ---- starting and stopping ----
function start(m) {
  mode = m; intro.hidden = true; hud.hidden = false; cars.remove(); run = newGame({ tasks: m === 'work', city: run.city }); cars = trafficMeshes(scene, run.traffic, city.soft); shown3 = null; state = 'drive'; over = 0; day = 0; snap = true; hurt = shake = 0; trail = []; trailAt = 0; wheel.a = 0; keys.clear(); held.gas = held.stop = 0; g.setScore(0); motor(); tune([392, 523, 659], .09);
  toast(m === 'work' ? 'First task coming up' : 'Free drive', m === 'work' ? 'Follow the blue arrows to the yellow light' : 'No timer and no fines. Enjoy the city!');
}
$('.work').onclick = () => start('work'); $('.free').onclick = () => start('free');
g.onRestart(() => { if (state === 'over') return start(mode); state = 'title'; hud.hidden = true; intro.hidden = false; });

const NOTE = { taxi: 'Stop in the yellow light to pick up your passenger', parcel: 'Collect the parcels, then drop each one off', park: 'Fit the car inside the green lines', chai: 'Turn, brake and speed up gently', race: 'Drive through every gate' };
const ENDS = { time: ['Out of time', ['The passenger has started walking.', 'The city moves fast. So can you.', 'Traffic, as always, gets the blame.']], wreck: ['The car gave up', ['The mechanic sends his thanks.', 'Bumper cars are at the other park.']], spill: ['Chai everywhere!', ['The seats now smell wonderful.', 'Not one drop made it.']] };
function react(e) {
  const c = run.car;
  if (e.e === 'task') { toast(run.task.title, NOTE[run.task.kind]); tune([523, 659, 784], .09); trailAt = 0; }
  if (e.e === 'step') { trailAt = 0; if (e.s.type === 'gate') { tone(880, 1320, .16, { type: 'triangle', vol: .14 }); } else if (run.task) { tune([659, 880], .1); toast(e.s.person ? 'Picked up!' : e.s.box ? 'Loaded!' : 'Delivered!', run.task.steps[run.task.at].say); } }
  if (e.e === 'done') { party(); tune([523, 659, 784, 1047, 1319], .09); const extra = [`Fare ₹${e.pay}`, `Time ₹${e.quick}`]; if (e.clean) extra.push(`No bumps ₹${e.clean}`); if (e.dry) extra.push(`Chai saved ₹${e.dry}`); toast(`+₹${e.pay + e.quick + e.clean + e.dry}`, extra.join('  ·  ')); }
  if (e.e === 'fine') { if (e.n) toast(`${e.why}: −₹${e.n}`, '', true); else if (e.why === 'Red signal') toast('That signal was red!', '', true); if (e.why === 'Red signal') tone(700, 500, .3, { type: 'square', vol: .05 }); }
  if (e.e === 'crash') { const k = Math.min(1, e.power / 14); shake = Math.max(shake, .3 + k); if (e.power > 4) hurt = Math.max(hurt, k); noise(.15 + k * .3, 900, 120, { vol: .15 + k * .3 }); tone(150, 60, .2, { type: 'square', vol: .08 }); for (let i = 0; i < 5 + k * 12; i++) puff(e.x, .7, e.z, { size: .14, grow: 0, life: .35 + Math.random() * .3, vx: (Math.random() - .5) * 9, vy: 2 + Math.random() * 4, vz: (Math.random() - .5) * 9, g: 14, o: 1, color: '#ffc46b' }); puff(e.x, .8, e.z, { size: 1.200 }); if (e.o?.k) tone(440, 440, .3, { type: 'square', vol: .04, delay: .3 }); }
  if (e.e === 'honk') { const d = Math.hypot(e.o.x - c.x, e.o.z - c.z), v = .05 / (1 + d * .06), f = e.o.k === 'bus' ? 260 : e.o.k === 'auto' ? 620 : 420; for (const q of [0, .22]) tone(f, f, .15, { type: 'square', vol: v, delay: q }); }
  if (e.e === 'over') { state = 'over'; over = 0; tune([494, 440, 392, 330], .16, { type: 'triangle' }); const [h, s] = ENDS[run.over]; ui.toast.className = 'toast'; run.end = [h, `You finished ${run.done} ${run.done === 1 ? 'task' : 'tasks'} and earned ₹${run.score}. ${pick(s)}`]; }
}

// ---- small map, always pointing the way you drive ----
const mc = $('.map'), mx = mc.getContext('2d'); let mapAt = 0;
function miniMap() {
  const w = mc.clientWidth, d = Math.min(devicePixelRatio || 1, 2), c = run.car; if (!w) return; if (mc.width !== Math.round(w * d)) mc.width = mc.height = Math.round(w * d);
  mx.setTransform(d, 0, 0, d, 0, 0); mx.clearRect(0, 0, w, w); mx.save(); mx.beginPath(); mx.arc(w / 2, w / 2, w / 2, 0, 7); mx.clip(); mx.fillStyle = '#1d2b45'; mx.fillRect(0, 0, w, w); const s = w / 210; mx.translate(w / 2, w * .6); mx.rotate(c.h); mx.scale(s, s); mx.translate(-c.x, -c.z);
  for (let z = 0; z < 5; z++) for (let x = 0; x < 5; x++) { mx.fillStyle = { P: '#2f6b4a', C: '#3c4b68', L: '#6b5a43' }[MAP[z][x]] || '#2b3b59'; mx.fillRect(x * P + HALF, z * P + HALF, P - HALF * 2, P - HALF * 2); }
  mx.lineCap = mx.lineJoin = 'round'; mx.strokeStyle = '#8393b0'; mx.lineWidth = 10; mx.beginPath(); for (let i = 0; i < N; i++) { mx.moveTo(i * P, 0); mx.lineTo(i * P, EDGE); mx.moveTo(0, i * P); mx.lineTo(EDGE, i * P); } mx.stroke();
  if (way) { mx.strokeStyle = '#3fb4ff'; mx.lineWidth = 6; mx.beginPath(); way.points.forEach(([x, z], i) => i ? mx.lineTo(x, z) : mx.moveTo(x, z)); const s = run.task.steps[run.task.at]; mx.lineTo(s.x, s.z); mx.stroke(); }
  mx.fillStyle = '#e8edf5'; for (const o of run.traffic) { mx.beginPath(); mx.arc(o.x, o.z, 2.800, 0, 7); mx.fill(); }
  if (run.task) { const q = run.task.steps[run.task.at], dx = q.x - c.x, dz = q.z - c.z, l = Math.hypot(dx, dz), m = Math.min(1, 72 / l); mx.fillStyle = '#ffd23e'; mx.strokeStyle = '#0d1626'; mx.lineWidth = 3; mx.beginPath(); mx.arc(c.x + dx * m, c.z + dz * m, 8, 0, 7); mx.fill(); mx.stroke(); }
  mx.restore(); mx.save(); mx.translate(w / 2, w * .6); mx.fillStyle = '#ff4d5e'; mx.strokeStyle = '#fff'; mx.lineWidth = 2; mx.beginPath(); mx.moveTo(0, -9); mx.lineTo(6.500, 7); mx.lineTo(0, 3.500); mx.lineTo(-6.500, 7); mx.closePath(); mx.fill(); mx.stroke(); mx.restore();
}

// near enough to draw, and not behind the camera (a little margin keeps their shadows)
const aimed = new T.Vector3(), sees = (x, z, far) => { const dx = x - cam.position.x, dz = z - cam.position.z; return dx * dx + dz * dz < far * far && dx * aimed.x + dz * aimed.z > -16; };
const inside = (x, z) => run.city.buildings.some(b => Math.abs(x - b.x) < b.w / 2 + .7 && Math.abs(z - b.z) < b.d / 2 + .7), pos = new T.Vector3(), aim = new T.Vector3(), wantAim = new T.Vector3();
function camera(dt) {
  const c = run.car, tall = cam.aspect < .9, v = Math.abs(c.v);
  if (state === 'title') { const a = c.h + Math.PI + .75 + Math.sin(t * .22) * .5; pos.set(c.x + Math.sin(a) * -7, 1.900 + Math.sin(t * .3) * .4, c.z + Math.cos(a) * -7); aim.set(c.x, tall ? 1.100 : .9, c.z); cam.position.copy(pos); cam.lookAt(aim); cam.fov = tall ? 62 : 48; cam.updateProjectionMatrix(); snap = true; return; }
  look = snap ? c.h : look + Math.atan2(Math.sin(c.h - look), Math.cos(c.h - look)) * Math.min(1, dt * (view === 1 ? 30 : 4.200)); const [fx, fz] = forward(look);
  if (view === 1) { cam.position.set(c.x + fx * .7, 1.450 + lift, c.z + fz * .7); cam.lookAt(c.x + fx * 14, .95 + lift, c.z + fz * 14); }
  else { const far = view ? 15 : (tall ? 7.600 : 6.600) + v * .06, up = view ? 11 : 2.750; let k = 1; while (k > .3 && inside(c.x - fx * far * k, c.z - fz * far * k)) k -= .1; cam.position.set(c.x - fx * far * k, up + (1 - k) * 2.500 + lift, c.z - fz * far * k); wantAim.set(c.x + fx * (view ? 7 : 5), view ? 0 : 1.050, c.z + fz * (view ? 7 : 5)); cam.lookAt(wantAim); }
  if (shake > 0 && !calm) { cam.position.x += (Math.random() - .5) * shake * .35; cam.position.y += (Math.random() - .5) * shake * .3; } const f = (tall ? 70 : 55) + (view === 1 ? 6 : 0) + (calm ? 0 : v * .42); cam.fov = snap ? f : lerp(cam.fov, f, Math.min(1, dt * 4)); cam.updateProjectionMatrix(); snap = false;
}

function pose(dt) {
  const c = run.car, bx = c.x > HALF && c.z > HALF && c.x < EDGE - HALF && c.z < EDGE - HALF && [c.x, c.z].every(v => v % P > HALF && v % P < P - HALF); lift += ((bx ? .2 : 0) - lift) * Math.min(1, dt * 12);
  me.car.position.set(c.x, lift, c.z); me.car.rotation.y = c.h; const b = me.body, k = Math.min(1, dt * 8); b.rotation.z += (clamp(c.ay * .0075, -.09, .09) - b.rotation.z) * k; b.rotation.x += (clamp(c.ax * .0055, -.06, .05) - b.rotation.x) * k; b.position.y = Math.sin(t * 38) * .004 + Math.sin(c.x * 1.300 + c.z * 1.100) * .006 * Math.min(1, Math.abs(c.v) / 6);
  for (const w of me.wheels) { w.w.rotation.x -= c.v * dt / .33; if (w.front) w.hub.rotation.y = -c.steer; }
  me.head.emissiveIntensity = .5 + dark * 4; me.tail.emissiveIntensity = c.brake ? 5 : .5 + dark * 1.600; me.amber.emissiveIntensity = Math.abs(c.steer) > .22 && Math.sin(t * 11) > 0 ? 3 : 0; beam.intensity = dark * 62;
  const [fx, fz] = forward(c.h); if (c.slip > .35 && Math.abs(c.v) > 4 && state === 'drive') { for (const s of [-.75, .75]) { const x = c.x - fx * 1.250 - fz * s, z = c.z - fz * 1.250 + fx * s; skids.setMatrixAt(sn++ % 300, at(x, lift + .03, z, c.h)); if (Math.random() < .35) puff(x, .25, z, { size: .5, o: .3 }); } skids.instanceMatrix.needsUpdate = true; }
  if (run.health < 35 && Math.random() < dt * 14) puff(c.x + fx * 1.700, 1.050, c.z + fz * 1.700, { size: .4, vy: 1.600, color: run.health < 18 ? '#3a3a3c' : '#bdbdbd', life: 1.100 }); if (c.off && Math.abs(c.v) > 4 && Math.random() < dt * 20) puff(c.x - fx * 1.500, .3, c.z - fz * 1.500, { size: .6, color: '#b9a06f' });
}

function markers() {
  const s = state === 'title' ? null : run.task?.steps[run.task.at], stop = s?.type === 'stop'; mark.visible = stop; bay.visible = s?.type === 'park'; gate.visible = s?.type === 'gate'; parcels.visible = !!s?.box; arrows.visible = !!s && !run.over;
  if (stop) { mark.position.set(s.x, .06, s.z); ring.scale.setScalar(1 + Math.sin(t * 4) * .06); ray.material.opacity = .22 - dark * .04 + Math.sin(t * 3) * .06; } if (bay.visible) { bay.position.set(s.x, .24, s.z); bay.rotation.y = s.h; bay.material.opacity = .7 + Math.sin(t * 6) * .3; } if (gate.visible) { gate.position.set(s.x, 0, s.z); gate.rotation.y = s.h; } if (parcels.visible) parcels.position.set(s.x + s.curb[0] * 3.300, .18, s.z + s.curb[1] * 3.300);
  if (!s) return stop; const flow = (t * 7) % 6; for (let i = 0; i < ARROWS; i++) { const k = 5 + i * 6 + flow | 0, p = trail[k], q = trail[k + 2]; if (!p || !q) { arrows.setMatrixAt(i, at(0, -60, 0)); continue; } const h = Math.atan2(-(q[0] - p[0]), -(q[1] - p[1])), S = clamp((k - 4) / 6, 0, 1) * clamp((100 - k) / 20, 0, 1); arrows.setMatrixAt(i, at(p[0], s.type === 'park' && k > trail.length - 45 ? .24 : .04, p[1], h, Math.max(.01, S))); } arrows.instanceMatrix.needsUpdate = true;
}

function effects(dt) {
  for (const p of puffs) if (p.life > 0) { p.life -= dt; const u = 1 - p.life / p.max; p.vy -= p.g * dt; p.s.position.x += p.vx * dt; p.s.position.y = Math.max(.08, p.s.position.y + p.vy * dt); p.s.position.z += p.vz * dt; p.s.scale.setScalar(p.size + p.grow * u); p.s.material.opacity = p.o * (1 - u); if (p.life <= 0) p.s.visible = false; }
  if (bits.visible) { let alive = false; bit.forEach((b, i) => { b.vy = Math.max(-2.500, b.vy - 12 * dt); b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vx *= 1 - dt; b.vz *= 1 - dt; b.a += b.w * dt; if (b.y > 0) alive = true; bm.position.set(b.x, b.y, b.z); bm.rotation.set(b.a, b.a * .7, 0); bm.updateMatrix(); bits.setMatrixAt(i, bm.matrix); }); bits.instanceMatrix.needsUpdate = true; bits.visible = alive; }
}

function panel() {
  const c = run.car, k = run.task, kmh = Math.round(Math.abs(c.v) * 3.600); put(ui.speed, String(kmh)); ui.car.style.transform = `scaleX(${run.health / 100})`; ui.car.style.background = run.health > 50 ? '' : run.health > 25 ? '#ffb52e' : '#ff5a4d'; ui.wheel.style.transform = `rotate(${wheel.a}rad)`;
  shown += (run.score - shown) * .12; if (Math.abs(run.score - shown) < .6) shown = run.score; g.setScore(Math.round(shown)); ui.hurt.style.opacity = calm ? 0 : hurt * .8; ui.card.hidden = !k; if (!k) return;
  const s = k.steps[k.at], sec = Math.ceil(k.left), far = Math.hypot(s.x - c.x, s.z - c.z), road = Math.max(far, way?.length || 0); put(ui.name, k.title); put(ui.left, `${sec / 60 | 0}:${String(sec % 60).padStart(2, '0')}`); ui.left.classList.toggle('low', sec <= 10); put(ui.say, s.say);
  put(ui.far, s.type === 'park' && far < 14 ? (far < 1.100 ? 'Now line up and stop' : `${far.toFixed(1)} m to the middle`) : s.type === 'stop' && far < 7 ? 'Stop here' : `${Math.round(road / 10) * 10} m away`); ui.chai.hidden = !s.chai; if (s.chai) ui.chai.firstChild.style.transform = `scaleX(${1 - Math.min(1, k.spill / 100)})`;
}


const fewer = k => () => { ratio = Math.max(.55, ratio * k); size(); }, savings = [fewer(.85), fewer(.85), () => { sun.shadow.mapSize.set(768, 768); sun.shadow.map?.dispose(); sun.shadow.map = null; }, fewer(.85), () => { sun.castShadow = false; }, fewer(.8), fewer(.8)];
doors[0].textContent = 'Start tasks'; for (const b of doors) b.disabled = false;
loop(dt => {
  t += dt; const c = run.car;
  if (state === 'drive') { if (wheel.on === null) wheel.a *= Math.max(0, 1 - dt * 9); if (mode === 'free') run.health = 100; const inp = input(); for (let n = Math.max(1, Math.ceil(dt * 60 - .2)), i = 0; i < n; i++) for (const e of update(run, dt / n, inp)) react(e); day += dt / 75; if ((trailAt -= dt) <= 0) { trailAt = .3; plan(); } }
  else if (state === 'title') { update(run, dt, { brake: c.v > .1 ? 1 : 0 }); }
  else if (over >= 0) { over += dt; c.v *= 1 - Math.min(1, dt * 2); if (over > 1.400) { over = -1; shown = run.score; g.setScore(run.score); g.over(...run.end); } }
  shake = Math.max(0, shake - dt * 2.500); hurt = Math.max(0, hurt - dt * 1.800); eye.x = c.x; eye.z = c.z;
  light(); sky.u.t.value = t; cam.getWorldDirection(aimed); city.update(t, dark, (i, j, d) => signal(i, j, d, run.t), sees); cars.update(t, dark, sees); const s = state === 'drive' && run.task?.steps[run.task.at]; people.update(dt, t, c, s && s.person ? { x: s.x + s.curb[0] * 3.200, z: s.z + s.curb[1] * 3.200, h: Math.atan2(s.curb[0], s.curb[1]) } : null, sees);
  pose(dt); markers(); effects(dt); camera(dt); if (state !== 'title') { panel(); if ((mapAt -= dt) <= 0) { mapAt = .05; miniMap(); } } motor();
  if (film) film.render(scene, cam, dark); else renderer.render(scene, cam);
  // on a slow device, drop the costliest extras one at a time so driving stays smooth
  if (t < 2.500) return; if (dt > .0215) { slow += dt; fast = 0; } else if ((fast += dt) > .5) slow = Math.max(0, slow - dt); if (slow > 1.300 && savings.length) { slow = 0; savings.shift()(); }
});
