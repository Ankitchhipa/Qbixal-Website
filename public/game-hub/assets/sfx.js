// Small cartoon sounds made in the browser, so there are no audio files to load.
const KEY = 'qbixal-games:mute';
let ac = null, muted = false;
try { muted = localStorage.getItem(KEY) === '1'; } catch { /* not kept */ }
export const isMuted = () => muted;
export function setMuted(v) { muted = v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* not kept */ } }

function ready() {
  if (muted) return null;
  try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { return null; }
  return ac;
}
// A note sliding from f1 to f2.
export function tone(f1, f2, time, { type = 'sine', vol = .16, delay = 0 } = {}) {
  const a = ready(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + time);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + time);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + time + .02);
}
// A burst of filtered noise: whooshes, splats and bangs.
export function noise(time, f1, f2, { vol = .2, q = 1, delay = 0 } = {}) {
  const a = ready(); if (!a) return;
  const t = a.currentTime + delay, b = a.createBuffer(1, Math.ceil(a.sampleRate * time), a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = b; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + time); g.gain.value = vol;
  s.connect(f).connect(g).connect(a.destination); s.start(t);
}
export const tune = (notes, gap = .09, opt) => notes.forEach((n, i) => tone(n, n, .16, { type: 'triangle', delay: i * gap, ...opt }));
