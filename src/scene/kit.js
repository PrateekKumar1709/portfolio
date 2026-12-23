// Shared pieces: palette, materials, instancing helpers, particles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export { THREE, RoundedBoxGeometry };
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = (t) => t * t * (3 - 2 * t);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const span = (v, a, b) => clamp((v - a) / (b - a));
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
const c = (h) => new THREE.Color(h);
export const C = {
  accent: c('#4da3ff'), pale: c('#b8dcff'), white: c('#f5f5f7'), steel: c('#6f86a6'),
  red: c('#e0574b'), line: c('#3b4657'), ground: c('#05070b'),
};
// four prompt prefixes: one blue family plus white and steel
export const GROUPS = ['#2f8bff', '#a9d4ff', '#f5f5f7', '#7a8fb0'].map(c);

/* ---- geometry: several boxes merged into one, each with its own tint and "lit" amount ---- */
export function box(w, h, d, x = 0, y = 0, z = 0, tint = 0xffffff, lit = 0, r = 0, cell = -1) {
  let g = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
  if (g.index) g = g.toNonIndexed();
  g.translate(x, y, z);
  return paint(g, tint, lit, cell);
}
export function paint(g, tint, lit = 0, cell = -1) {
  const n = g.attributes.position.count, col = new THREE.Color(tint);
  const a = new Float32Array(n * 3), l = new Float32Array(n).fill(lit);
  for (let i = 0; i < n; i++) col.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.setAttribute('aLit', new THREE.BufferAttribute(l, 1));
  g.setAttribute('aCell', new THREE.BufferAttribute(new Float32Array(n).fill(cell), 1));
  return g;
}
export const merge = (list) => mergeGeometries(list);

/* a standard material whose "lit" vertices emit a per-instance colour (LEDs, light strips, cells) */
export const clock = { value: 0 };
export function glowMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.38, ...o });
  m.mono = { value: 0 }; // 1 = reflected light goes graphite, so only the glow carries colour
  m.onBeforeCompile = (s) => {
    s.uniforms.uClock = clock; s.uniforms.uMono = m.mono;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLit, aCell; attribute vec3 aGlow; uniform float uClock; varying vec3 vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ch = fract(sin(float(gl_InstanceID) * 12.9898 + aCell * 78.233) * 43758.5453);\nvGlow = aGlow * aLit * (aCell < 0. ? 1. : .3 + 1.5 * pow(.5 + .5 * sin(uClock * (.7 + ch * 2.2) + ch * 40.), 3.));');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlow; uniform float uMono;')
      .replace('#include <opaque_fragment>', 'vec3 refl = outgoingLight - totalEmissiveRadiance; refl = mix(refl, dot(refl, vec3(.3, .55, .15)) * vec3(.66, .7, .78), uMono); outgoingLight = refl + totalEmissiveRadiance;\n#include <opaque_fragment>')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;');
  };
  return m;
}

/* instanced mesh with cheap per-instance position / scale / glow writes */
export function instances(geo, mat, n) {
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const glow = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aGlow', glow);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const e = mesh.instanceMatrix.array;
  for (let i = 0; i < n; i++) { e[i * 16] = e[i * 16 + 5] = e[i * 16 + 10] = e[i * 16 + 15] = 1; }
  return Object.assign(mesh, {
    put(i, x, y, z, sx = 1, sy = sx, sz = sx) {
      const o = i * 16; e[o] = sx; e[o + 5] = sy; e[o + 10] = sz; e[o + 12] = x; e[o + 13] = y; e[o + 14] = z;
    },
    glow(i, col, k) { const a = glow.array, o = i * 3; a[o] = col.r * k; a[o + 1] = col.g * k; a[o + 2] = col.b * k; },
    commit() { mesh.instanceMatrix.needsUpdate = true; glow.needsUpdate = true; mesh.boundingSphere = null; },
  });
}

/* the one object the whole site is built from: a node, eight cells of work in a dark frame. 6.2 x 4.2 */
export function tileGeometry(cols = 4, rows = 2) {
  const cells = [], w = 5.6 / cols, d = 3.6 / rows;
  for (let x = 0; x < cols; x++) for (let z = 0; z < rows; z++) cells.push(box(w - 0.24, 0.3, d - 0.24, (x - (cols - 1) / 2) * w, 0.5, (z - (rows - 1) / 2) * d, 0x2a3240, 0.62, 0, x * rows + z));
  return merge([box(6.2, 0.6, 4.2, 0, 0.16, 0, 0x3a424f), box(6.26, 0.1, 4.26, 0, 0.36, 0, 0x0a0d12, 0.8), ...cells]);
}

/* ---- soft points ---- */
export function makePoints(count, scale) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), size = new Float32Array(count);
  const A = (n, a, k) => { const b = new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; };
  const bs = [A('position', pos, 3), A('aColor', col, 3), A('aSize', size, 1)];
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: scale }, uH: { value: 900 }, uOpacity: { value: 1 } },
    vertexShader: `attribute float aSize; attribute vec3 aColor; uniform float uScale, uH; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = clamp(aSize * uScale * uH / -mv.z, 0., 90.); gl_Position = projectionMatrix * mv; vC = aColor; }`,
    fragmentShader: `uniform float uOpacity; varying vec3 vC;
      void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(vC * pow(1. - d, 1.8) * uOpacity, 1.); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false;
  return {
    pts, m, pos, col, size, count,
    set(i, x, y, z, cl, k, s) { const o = i * 3; pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; col[o] = cl.r * k; col[o + 1] = cl.g * k; col[o + 2] = cl.b * k; size[i] = s; },
    off(i) { size[i] = 0; const o = i * 3; col[o] = col[o + 1] = col[o + 2] = 0; },
    commit() { bs.forEach((b) => { b.needsUpdate = true; }); },
  };
}
export const lineMat = (color, opacity = 1) => new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
export const bez = (a, b, d, t, out) => {
  const u = 1 - t, p = u * u, q = 2 * u * t, r = t * t;
  return out.set(p * a.x + q * b.x + r * d.x, p * a.y + q * b.y + r * d.y, p * a.z + q * b.z + r * d.z);
};
