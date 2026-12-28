// How City Drive gets its look: painted surfaces with real depth, leaves, and the camera effects (glow and colour).
import * as T from '../assets/three/three.min.js';
import { seeded } from './engine.js';

export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); return c; } // kept in normal memory: some devices hand over an empty picture otherwise
export function texture(c, { srgb = true, repeat = true } = {}) { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; }
export const paint = (w, h, draw, o) => texture(canvas(w, h, draw), o);
export function relief(c, depth = 2) { // light and dark in a drawing become bumps and dents
  const { width: w, height: h } = c, s = c.getContext('2d').getImageData(0, 0, w, h).data, d = new Uint8Array(w * h * 4), at = (x, y) => s[(((y + h) % h) * w + (x + w) % w) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (at(x - 1, y) - at(x + 1, y)) * depth, dy = (at(x, y + 1) - at(x, y - 1)) * depth, l = 1 / Math.hypot(dx, dy, 1), i = ((h - 1 - y) * w + x) * 4; d[i] = (dx * l * .5 + .5) * 255; d[i + 1] = (dy * l * .5 + .5) * 255; d[i + 2] = (l * .5 + .5) * 255; d[i + 3] = 255; }
  const t = new T.DataTexture(d, w, h); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export const clouds = (() => { // soft patches that tile; breaks up repeated surfaces
  let t; return () => { if (t) return t; const n = 256, r = seeded(31), d = new Uint8Array(n * n * 4), sum = new Float32Array(n * n); for (const [g, a] of [[4, .5], [8, .27], [16, .15], [32, .08]]) { const v = Array.from({ length: g * g }, () => r()), q = (x, y) => v[(y % g) * g + x % g]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fx = x / n * g, fy = y / n * g, i = fx | 0, j = fy | 0, sm = u => u * u * (3 - 2 * u), u = sm(fx - i), w = sm(fy - j); sum[y * n + x] += a * ((q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - w) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * w); } } for (let i = 0; i < n * n; i++) { const v = Math.max(0, Math.min(1, (sum[i] - .5) * 2.200 + .5)) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
})();
// Uneven tone and shine across a whole surface.
export function weather(m, scale, amount, shine = 0) {
  m.onBeforeCompile = s => { s.uniforms.uCloud = { value: clouds() }; s.fragmentShader = 'uniform sampler2D uCloud;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\nfloat cl=texture2D(uCloud,vMapUv*${scale.toFixed(4)}).r;diffuseColor.rgb*=${(1 - amount).toFixed(3)}+cl*${(amount * 2).toFixed(3)};`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor-smoothstep(.5,.85,cl)*${shine.toFixed(3)},.05,1.);`); };
  m.customProgramCacheKey = () => `w${scale}|${amount}|${shine}`; return m;
}
export function leaves(kind) { // a spray of leaves (or grass blades) on a see-through card
  const S = 256, r = seeded(kind === 'grass' ? 9 : 44), c = canvas(S, S, x => {
    if (kind === 'grass') { for (let i = 0; i < 70; i++) { const b = 20 + r() * 216, l = 70 + r() * 170, k = (r() - .5) * 90; x.fillStyle = `hsl(${82 + r() * 26} ${42 + r() * 16}% ${24 + r() * 24}%)`; x.beginPath(); x.moveTo(b - 4, S); x.quadraticCurveTo(b + k * .3, S - l * .6, b + k, S - l); x.quadraticCurveTo(b + k * .3 + 5, S - l * .5, b + 5, S); x.fill(); } return; }
    for (let i = 0; i < 210; i++) { const a = r() * 6.300, d = Math.sqrt(r()) * 104, L = 13 + r() * 13; x.save(); x.translate(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d); x.rotate(a + (r() - .5) * 2); x.fillStyle = `hsl(${84 + r() * 32} ${40 + r() * 22}% ${22 + i / 210 * 20 + r() * 9}%)`; x.beginPath(); x.moveTo(-L, 0); x.quadraticCurveTo(0, -L * .62, L, 0); x.quadraticCurveTo(0, L * .62, -L, 0); x.fill(); x.strokeStyle = '#ffffff22'; x.lineWidth = 1.200; x.beginPath(); x.moveTo(-L, 0); x.lineTo(L, 0); x.stroke(); x.restore(); }
  }), p = c.getContext('2d').getImageData(0, 0, S, S).data, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, o = ((S - 1 - y) * S + x) * 4, on = p[i + 3] > 20; d[o] = on ? p[i] : 58; d[o + 1] = on ? p[i + 1] : 84; d[o + 2] = on ? p[i + 2] : 34; d[o + 3] = p[i + 3]; }
  const t = new T.DataTexture(d, S, S); t.colorSpace = T.SRGBColorSpace; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// Things that move every frame: tell the graphics chip so, and send only the ones in use.
export function live(m) { m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor?.setUsage(T.DynamicDrawUsage); return m; }
export function send(m, n) { m.count = n; m.visible = n > 0; for (const a of [m.instanceMatrix, m.instanceColor]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * a.itemSize); a.needsUpdate = n > 0; } }

// ---- camera effects: glow round bright things, film-like colour ----
const VERT = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export function makeFilm(renderer) {
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return null;
  const small = renderer.extensions.has('EXT_color_buffer_float') ? { type: T.UnsignedInt101111Type, format: T.RGBFormat } : { type: T.HalfFloatType }; // half the memory traffic where it is allowed
  const target = (o = {}) => new T.WebGLRenderTarget(4, 4, { ...small, depthBuffer: false, ...o }), main = target({ depthBuffer: true, samples: 2, resolveDepthBuffer: false }), chain = [0, 1, 2].map(() => [target(), target()]);
  const mat = (f, u) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'varying vec2 v;' + f, uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, toneMapped: false });
  const bright = mat('uniform sampler2D t;uniform vec2 p;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);vec3 s=min(texture2D(t,v+o*p).rgb,vec3(12.));float l=max(s.r,max(s.g,s.b));c+=s*smoothstep(1.,2.200,l);}gl_FragColor=vec4(c*.25,1.);}', { t: null, p: new T.Vector2() });
  const blur = mat('uniform sampler2D t;uniform vec2 p;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+p*1.385).rgb+texture2D(t,v-p*1.385).rgb)*.316;c+=(texture2D(t,v+p*3.231).rgb+texture2D(t,v-p*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: null, p: new T.Vector2() });
  const last = mat(`uniform sampler2D t,b0,b1,b2;uniform float glow,dark,crisp;uniform vec2 px;uniform vec3 lift;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec3 c=texture2D(t,v).rgb;if(crisp>0.){vec3 a=texture2D(t,v+vec2(px.x,0.)).rgb,b=texture2D(t,v-vec2(px.x,0.)).rgb,d=texture2D(t,v+vec2(0.,px.y)).rgb,e=texture2D(t,v-vec2(0.,px.y)).rgb;c=clamp(c+(c*4.-a-b-d-e)*crisp,min(c,min(min(a,b),min(d,e))),max(c,max(max(a,b),max(d,e))));}c+=(texture2D(b0,v).rgb*.45+texture2D(b1,v).rgb*.35+texture2D(b2,v).rgb*.3)*glow;c=aces(c*.86);
float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.020);c=mix(c,c*c*(3.-2.*c),.22);c+=lift*(1.-l)*.03;vec2 q=v-.5;c*=1.-dot(q,q)*(.34+dark*.25);c=clamp(c,0.,1.);
c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(c,1.);}`, { t: main.texture, b0: chain[0][0].texture, b1: chain[1][0].texture, b2: chain[2][0].texture, glow: .5, dark: 0, crisp: 0, px: new T.Vector2(), lift: new T.Color('#4a68a8') });
  const view = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheet = new T.Mesh(new T.PlaneGeometry(2, 2), last), stage = new T.Scene(); sheet.frustumCulled = false; stage.add(sheet);
  const pass = (m, out) => { sheet.material = m; renderer.setRenderTarget(out); renderer.render(stage, view); };
  return {
    main, size(w, h, crisp = 0) { main.setSize(w, h); last.uniforms.px.value.set(1 / w, 1 / h); last.uniforms.crisp.value = crisp; chain.forEach((c, i) => c.forEach(t => t.setSize(Math.max(2, w >> (2 + i)), Math.max(2, h >> (2 + i))))); },
    render(scene, cam, dark) {
      renderer.setRenderTarget(main); renderer.render(scene, cam); const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      bright.uniforms.t.value = main.texture; bright.uniforms.p.value.set(1 / main.width, 1 / main.height); pass(bright, chain[0][0]);
      chain.forEach(([a, b], i) => { if (i) { blur.uniforms.t.value = chain[i - 1][0].texture; blur.uniforms.p.value.set(1 / a.width, 0); } else { blur.uniforms.t.value = a.texture; blur.uniforms.p.value.set(1 / a.width, 0); } pass(blur, b); blur.uniforms.t.value = b.texture; blur.uniforms.p.value.set(0, 1 / a.height); pass(blur, a); });
      last.uniforms.dark.value = dark; last.uniforms.glow.value = .4 + dark * .5; pass(last, null); renderer.shadowMap.autoUpdate = auto;
    },
  };
}
