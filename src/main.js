import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const root = document.documentElement;
root.classList.add('js');
const mq = matchMedia('(prefers-reduced-motion: reduce)');
let reduce = mq.matches;
mq.addEventListener?.('change', (e) => { reduce = e.matches; });

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const isNarrow = () => innerWidth <= 900;

/* ------------------------------------------------------------------ */
/* Shared scroll state (drives both the DOM readouts and the 3D scene) */
/* ------------------------------------------------------------------ */
const sections = [...document.querySelectorAll('[data-scene]')].filter((el) => el.tagName !== 'BODY');
const navLinks = [...document.querySelectorAll('.nav nav a')];
const state = { scene: 'stage', p: 0, x: 2.7, y: 0, z: 15.5, s: 1, el: sections[0], route: 'prefix' };

// GPU health layout is shared so the counter matches the picture.
const HEALTH_OK = new Set([1, 4, 6, 9, 11]); // illustrative, not the real fleet
const healthBoards = [];
[[4, -1.7], [4, 0], [4, 1.7]].forEach(([count, z]) => {
  for (let c = 0; c < count; c++) healthBoards.push({ x: (c - (count - 1) / 2) * 2.15, z });
});
// each board is checked in turn as you scroll: [start, end] in chapter progress
const checkStart = (k) => 0.08 + k * 0.057, checkEnd = (k) => checkStart(k) + 0.05;
const checkState = (k, p) => (p < checkStart(k) ? 0 : p < checkEnd(k) ? 1 : 2); // 0 flagged, 1 checking, 2 done

const scrubSamples = document.querySelector('[data-scrub="samples"]');
const scrubHealthy = document.querySelector('[data-scrub="healthy"]');

function readScroll() {
  const mid = innerHeight * 0.5;
  for (const s of sections) {
    const r = s.getBoundingClientRect();
    if (r.top <= mid && r.bottom > mid) {
      state.el = s;
      state.scene = s.dataset.scene;
      // chapters are pinned: progress runs over the pinned stretch only
      state.p = s.classList.contains('chapter')
        ? clamp(-r.top / Math.max(1, r.height - innerHeight))
        : clamp((mid - r.top) / r.height);
      state.x = isNarrow() ? 0 : parseFloat(s.dataset.x || '0');
      state.y = parseFloat(s.dataset.y || '0') + (isNarrow() ? (s.classList.contains('chapter') ? 2.8 : 1.2) : 0);
      state.s = parseFloat(s.dataset.s || '1') * (isNarrow() ? 0.8 : 1);
      state.z = parseFloat(s.dataset.z || '14') + (isNarrow() ? 4 : 0);
      break;
    }
  }
  document.body.dataset.scene = state.scene;

  if (state.scene === 'observe' && scrubSamples) {
    const v = lerp(100, 2, ease(clamp((state.p - 0.1) / 0.7)));
    scrubSamples.textContent = `${Math.round(v)}%`;
  }
  if (state.scene === 'health' && scrubHealthy) {
    let n = 0;
    healthBoards.forEach((b, k) => { if (HEALTH_OK.has(k) && checkState(k, state.p) === 2) n++; });
    scrubHealthy.textContent = `${n} of 11`;
  }

  // big numbers in a chapter count up over the first stretch of its scroll
  state.el.querySelectorAll?.('[data-scrubcount]').forEach((el) => {
    const t = parseFloat(el.dataset.scrubcount), d = +el.dataset.dec || 0;
    el.textContent = (t * ease(clamp(state.p / 0.3))).toFixed(d) + (el.dataset.suffix || '');
  });

  const id = state.el.closest('#work') ? 'work' : state.el.id;
  navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${id}`));
}
const navEl = document.querySelector('.nav');
addEventListener('scroll', () => { readScroll(); navEl?.classList.toggle('scrolled', scrollY > 8); }, { passive: true });
addEventListener('resize', readScroll);
readScroll();

// Routing policy toggle
document.querySelectorAll('[data-route]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.route = btn.dataset.route;
    document.querySelectorAll('[data-route]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    const r = document.querySelector('[data-readout="routing"]');
    if (r) r.textContent = state.route === 'random'
      ? 'Random routing: most requests land on a pod holding a different prefix, recompute prefill, and queue.'
      : 'Prefix-aware routing: each prefix keeps landing on the pod that already has it cached.';
  });
});

// Page-load moment
const markReady = () => requestAnimationFrame(() => {
  root.classList.add('ready');
  // the hero's facts count up once, with the page-load moment
  const nums = [...document.querySelectorAll('.proof [data-count]')];
  if (reduce) return;
  const t0 = performance.now() + 500;
  const tick = (now) => {
    const k = ease(clamp((now - t0) / 1400));
    nums.forEach((el) => { el.textContent = (parseFloat(el.dataset.count) * k).toFixed(+el.dataset.dec || 0) + (el.dataset.suffix || ''); });
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
if (document.fonts?.ready) Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 900))]).then(markReady);
else markReady();

/* ------------------------------------------------------------------ */
/* WebGL                                                               */
/* ------------------------------------------------------------------ */
function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch { return false; }
}
if (!webglOK()) root.classList.add('no-webgl');
else {
  try { init3D(); } catch (err) { console.error(err); root.classList.add('no-webgl'); }
}

function init3D() {
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const PR = Math.min(devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(PR);
  // the composer's clear path is encoded twice, so hand it the doubly-linearised value
  renderer.setClearColor(new THREE.Color('#05070b').convertSRGBToLinear(), 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 200);
  camera.position.set(0, 0, 15.5);

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(Math.min(PR, 1.5));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.5, 0.18);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  scene.fog = new THREE.Fog(new THREE.Color('#05070b').convertSRGBToLinear(), 14, 200);
  const world = new THREE.Group();
  scene.add(world);

  const C = {
    ice: new THREE.Color('#e6e8ef'),     // GPUs: neutral silver
    dim: new THREE.Color('#3a3a3c'),
    faint: new THREE.Color('#1c1c1e'),
    amber: new THREE.Color('#4da3ff'),   // the one accent: anything live (requests, tokens, hits)
    mint: new THREE.Color('#e6e8ef'),    // healthy: back to fleet silver
    coral: new THREE.Color('#c95b52'),   // fault / external: one muted red, used sparingly
    line: new THREE.Color('#48484a'),
    white: new THREE.Color('#f5f5f7'),
  };
  // four prompt prefixes as shades of the accent, plus white and steel: one family, still distinct
  const GROUPS = ['#4da3ff', '#b8dcff', '#f5f5f7', '#6f86a6'].map((h) => new THREE.Color(h));

  /* ---------- point material ---------- */
  function pointMaterial(scale, drift = 0) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uScale: { value: scale }, uPR: { value: PR }, uOpacity: { value: 1 },
        uTime: { value: 0 }, uCut: { value: 0 }, uDrift: { value: drift },
      },
      vertexShader: /* glsl */`
        attribute float aSize; attribute vec3 aColor; attribute float aKeep;
        uniform float uScale, uPR, uTime, uCut, uDrift;
        varying vec3 vC; varying float vA;
        void main(){
          vec3 p = position;
          p += uDrift * vec3(sin(uTime*.23 + aKeep*41.), cos(uTime*.19 + aKeep*29.), sin(uTime*.17 + aKeep*17.)) * .35;
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_PointSize = aSize * uScale * uPR / -mv.z;
          gl_Position = projectionMatrix * mv;
          vC = aColor;
          vA = smoothstep(uCut - .015, uCut + .015, aKeep);
        }`,
      fragmentShader: /* glsl */`
        uniform float uOpacity; varying vec3 vC; varying float vA;
        void main(){
          float d = length(gl_PointCoord - .5);
          if (d > .5) discard;
          float a = pow(1. - d * 2., 1.7);
          gl_FragColor = vec4(vC * a * uOpacity * vA, 1.);
        }`,
    });
  }
  function makePoints(count, scale, drift) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
    const size = new Float32Array(count), keep = new Float32Array(count).fill(1);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aKeep', new THREE.BufferAttribute(keep, 1));
    const m = pointMaterial(scale, drift);
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    return { pts, g, m, pos, col, size, keep };
  }
  function lineMat(color, opacity = 0) {
    return new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  }

  /* ---------- the GPUs (an illustrative fleet size) ---------- */
  const NODES = 120, PER = 8, N = NODES * PER;
  const G = makePoints(N, 26);
  world.add(G.pts);
  const tPos = new Float32Array(N * 3), tCol = new Float32Array(N * 3), tSize = new Float32Array(N);
  const kRate = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    kRate[i] = rand(1.6, 4.2);
    // start scattered far away for the opening convergence
    const v = new THREE.Vector3().randomDirection().multiplyScalar(rand(18, 34));
    if (reduce) v.set(0, 0, 0);
    G.pos.set([v.x, v.y, v.z], i * 3);
    C.dim.toArray(G.col, i * 3);
    G.size[i] = 0.6;
  }

  /* fleet formation: node centres on a Fibonacci sphere, 8 GPUs in a ring around each */
  function fib(n, r) {
    const out = [], ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2, rr = Math.sqrt(1 - y * y), th = ga * i;
      out.push(new THREE.Vector3(Math.cos(th) * rr * r, y * r, Math.sin(th) * rr * r));
    }
    return out;
  }
  const centers = fib(NODES, 5);
  const fleetPos = new Float32Array(N * 3);
  {
    const up = new THREE.Vector3(0, 1, 0), alt = new THREE.Vector3(1, 0, 0);
    const n = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), p = new THREE.Vector3();
    centers.forEach((c, ni) => {
      n.copy(c).normalize();
      t1.crossVectors(n, Math.abs(n.y) > 0.95 ? alt : up).normalize();
      t2.crossVectors(n, t1);
      for (let g = 0; g < PER; g++) {
        const a = (g / PER) * Math.PI * 2;
        p.copy(c).addScaledVector(t1, Math.cos(a) * 0.2).addScaledVector(t2, Math.sin(a) * 0.2);
        p.toArray(fleetPos, (ni * PER + g) * 3);
      }
    });
  }
  // peer edges: 3 nearest neighbours each
  const adj = centers.map(() => []);
  const edges = [];
  {
    const seen = new Set();
    centers.forEach((c, i) => {
      centers.map((o, j) => [j, c.distanceToSquared(o)]).filter((d) => d[0] !== i)
        .sort((a, b) => a[1] - b[1]).slice(0, 3)
        .forEach(([j]) => {
          const key = i < j ? `${i}-${j}` : `${j}-${i}`;
          if (seen.has(key)) return;
          seen.add(key); edges.push([i, j]); adj[i].push(j); adj[j].push(i);
        });
    });
  }
  const edgeGeo = new THREE.BufferGeometry();
  {
    const a = new Float32Array(edges.length * 6);
    edges.forEach(([i, j], k) => { centers[i].toArray(a, k * 6); centers[j].toArray(a, k * 6 + 3); });
    edgeGeo.setAttribute('position', new THREE.BufferAttribute(a, 3));
  }
  const edgeLines = new THREE.LineSegments(edgeGeo, lineMat(C.line));
  world.add(edgeLines);
  const ORIGIN = new THREE.Vector3(7.5, 5.5, -5);

  /* every scene after the hero draws the same physical object: a board with GPUs on it */
  function makeBoardSet(list, o) {
    const n = list.length, nd = o.cols * o.rows;
    const base = new THREE.Color('#111113');
    const bMat = new THREE.MeshBasicMaterial({ color: base.clone() });
    const boards = new THREE.InstancedMesh(new THREE.BoxGeometry(o.w, 0.06, o.d), bMat, n);
    const dGeo = new THREE.PlaneGeometry(o.dw, o.dd); dGeo.rotateX(-Math.PI / 2);
    const dMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const dies = new THREE.InstancedMesh(dGeo, dMat, n * nd);
    const eGeo = new THREE.BufferGeometry(), pos = [], m = new THREE.Matrix4();
    list.forEach((b, k) => {
      m.makeTranslation(b.x, -0.03, b.z); boards.setMatrixAt(k, m);
      const x0 = b.x - o.w / 2, x1 = b.x + o.w / 2, z0 = b.z - o.d / 2, z1 = b.z + o.d / 2, y = 0.002;
      pos.push(x0, y, z0, x1, y, z0, x1, y, z0, x1, y, z1, x1, y, z1, x0, y, z1, x0, y, z1, x0, y, z0);
      for (let g = 0; g < nd; g++) {
        m.makeTranslation(b.x + (o.ox || 0) + ((g % o.cols) - (o.cols - 1) / 2) * o.dx, 0.005, b.z + (Math.floor(g / o.cols) - (o.rows - 1) / 2) * o.dz);
        dies.setMatrixAt(k * nd + g, m); dies.setColorAt(k * nd + g, C.faint);
      }
    });
    eGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    eGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
    const edges = new THREE.LineSegments(eGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    boards.frustumCulled = dies.frustumCulled = edges.frustumCulled = false;
    world.add(boards, dies, edges);
    return {
      n, nd,
      vis(v) { const on = v > 0.01; boards.visible = dies.visible = edges.visible = on; bMat.color.copy(base).multiplyScalar(v); dMat.color.setScalar(v); return on; },
      die(i, c) { dies.setColorAt(i, c); },
      edge(k, c) { const a = eGeo.attributes.color.array; for (let v2 = 0; v2 < 8; v2++) c.toArray(a, (k * 8 + v2) * 3); },
      commit() { dies.instanceColor.needsUpdate = true; eGeo.attributes.color.needsUpdate = true; },
    };
  }
  function curve(a, b, c, t, out) { // quadratic bezier
    const u = 1 - t;
    return out.set(u * u * a.x + 2 * u * t * b.x + t * t * c.x, u * u * a.y + 2 * u * t * b.y + t * t * c.y, u * u * a.z + 2 * u * t * b.z + t * t * c.z);
  }
  function polyline(pts, mat) { const g = new THREE.BufferGeometry().setFromPoints(pts); const l = new THREE.Line(g, mat); world.add(l); return l; }

  /* routing formation, on the floor like the hero: gateway, router, and four serving pods.
     Each pod is a board with GPUs on the left and its KV cache (a grid of blocks) on the right. */
  const PODS = 4, PER_POD = N / PODS, KC = 20, KR = PER_POD / KC; // 240 cache blocks = 20 x 12
  const GATE = new THREE.Vector3(-4.7, 0.08, 0), ROUTER = new THREE.Vector3(-2.0, 0.08, 0);
  const POD_W = 3.5, POD_D = 1.32;
  const pods = [-2.7, -0.9, 0.9, 2.7].map((z, k) => ({ x: 2.3, z, group: k, fill: 1, busy: null, queue: [], pulse: 0 }));
  const podBoards = makeBoardSet(pods, { w: POD_W, d: POD_D, cols: 2, rows: 2, dx: 0.44, dz: 0.5, dw: 0.36, dd: 0.4, ox: -1.2 });
  const routePos = new Float32Array(N * 3), podOf = new Uint8Array(N), colOf = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const k = Math.floor(i / PER_POD), j = i % PER_POD, c = j % KC, r = Math.floor(j / KC), pd = pods[k];
    podOf[i] = k; colOf[i] = c;
    routePos.set([pd.x - 0.45 + c * (2.0 / (KC - 1)), 0.03, pd.z - 0.48 + r * (0.96 / (KR - 1))], i * 3);
  }
  const podIn = (pd) => new THREE.Vector3(pd.x - POD_W / 2 - 0.25, 0.1, pd.z);
  const ctrlFor = (pd) => new THREE.Vector3(ROUTER.x + 2.1, 0.1, pd.z * 0.9);
  const pathMat = lineMat(C.line);
  const routeLinesList = [polyline([GATE, ROUTER], pathMat)];
  pods.forEach((pd) => {
    const pts = []; for (let t = 0; t <= 1.0001; t += 0.05) pts.push(curve(ROUTER, ctrlFor(pd), podIn(pd), t, new THREE.Vector3()));
    routeLinesList.push(polyline(pts, pathMat));
  });
  const ringPts = (cx, cz, r, y) => Array.from({ length: 65 }, (_, i) => { const a = (i / 64) * Math.PI * 2; return new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r); });
  const routerRing = polyline(ringPts(ROUTER.x, 0, 0.5, 0.06), lineMat(C.white));
  const routerRing2 = polyline(ringPts(ROUTER.x, 0, 0.78, 0.06), lineMat(C.white));
  const gatePad = polyline([[-0.32, -0.32], [0.32, -0.32], [0.32, 0.32], [-0.32, 0.32], [-0.32, -0.32]].map(([x, z]) => new THREE.Vector3(GATE.x + x, 0.06, z)), lineMat(C.white));
  const routeLines = { material: { set opacity(v) { pathMat.opacity = v; } } };

  /* observability formation: cluster boards around the floor stream telemetry up into one
     pipeline. A filter ring halfway drops duplicate and unused series; as you scroll, it drops more. */
  const CL = 10;
  const clusterCenters = Array.from({ length: CL }, (_, c) => { const a = (c / CL) * Math.PI * 2 + 0.3; return new THREE.Vector3(Math.cos(a) * 4.3, 0, Math.sin(a) * 3.3); });
  const clBoards = makeBoardSet(clusterCenters, { w: 1.3, d: 0.84, cols: 4, rows: 2, dx: 0.27, dz: 0.32, dw: 0.19, dd: 0.23 });
  const CORE = new THREE.Vector3(0, 2.1, 0);
  const coreRing = polyline(ringPts(0, 0, 0.55, CORE.y), lineMat(C.white));
  const coreRing2 = polyline(ringPts(0, 0, 0.9, CORE.y), lineMat(C.white));
  const filterRing = polyline(ringPts(0, 0, 2.3, 1.25), lineMat(C.line));
  const flow = Array.from({ length: N }, (_, i) => ({
    c: i % CL, ph: Math.random(), sp: rand(0.16, 0.3), keep: Math.random(),
    ox: rand(-0.5, 0.5), oz: rand(-0.3, 0.3), jx: rand(-0.25, 0.25), jz: rand(-0.25, 0.25),
  }));
  const fA = new THREE.Vector3(), fB = new THREE.Vector3(), fC = new THREE.Vector3(), fP = new THREE.Vector3();
  const obsLines = { material: { opacity: 0 } };
  // metric "samples" dust
  const DUST = 3600;
  const D = makePoints(DUST, 10, 1);
  for (let i = 0; i < DUST; i++) {
    D.pos.set([rand(-8, 8), rand(-4.5, 4.5), rand(-5, 4)], i * 3);
    C.dim.clone().multiplyScalar(rand(1.2, 2.4)).toArray(D.col, i * 3);
    D.size[i] = rand(0.4, 0.9);
    D.keep[i] = Math.random();
  }
  D.g.attributes.position.needsUpdate = true; D.g.attributes.aColor.needsUpdate = true;
  D.g.attributes.aSize.needsUpdate = true; D.g.attributes.aKeep.needsUpdate = true;
  D.m.uniforms.uOpacity.value = 0;
  world.add(D.pts);

  /* health formation: the 11 flagged 8-GPU baseboards, checked one after another.
     Flagged boards glow a muted red; the board under test sweeps blue; it then returns to fleet silver (healthy)
     or stays red (hardware fault). The rest of the fleet sits faintly underneath. */
  const healthPos = new Float32Array(N * 3), healthNode = new Int16Array(N).fill(-1), healthDie = new Int8Array(N);
  const HB_W = 1.72, HB_D = 1.12, DX = 0.36, DZ = 0.44;
  {
    let i = 0;
    healthBoards.forEach((b, k) => {
      for (let g = 0; g < 8; g++, i++) {
        healthPos.set([b.x + ((g % 4) - 1.5) * DX, 0.04, b.z + (Math.floor(g / 4) - 0.5) * DZ], i * 3);
        healthNode[i] = k; healthDie[i] = g;
      }
    });
    for (let r = 0; i < N; i++, r++) { // remaining GPUs: a faint floor beneath the boards
      const cx = r % 53, cz = Math.floor(r / 53);
      healthPos.set([(cx - 26) * 0.48, -0.08, (cz - 7.5) * 0.48], i * 3);
    }
  }
  const hBoardBase = new THREE.Color('#111113');
  const hBoardMat = new THREE.MeshBasicMaterial({ color: hBoardBase.clone() });
  const hBoards = new THREE.InstancedMesh(new THREE.BoxGeometry(HB_W, 0.06, HB_D), hBoardMat, healthBoards.length);
  const hDieGeo = new THREE.PlaneGeometry(0.26, 0.31); hDieGeo.rotateX(-Math.PI / 2);
  const hDieMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const hDies = new THREE.InstancedMesh(hDieGeo, hDieMat, healthBoards.length * 8);
  const hEdgeGeo = new THREE.BufferGeometry();
  {
    const m = new THREE.Matrix4(), pos = [];
    healthBoards.forEach((b, k) => {
      m.makeTranslation(b.x, -0.03, b.z); hBoards.setMatrixAt(k, m);
      const x0 = b.x - HB_W / 2, x1 = b.x + HB_W / 2, z0 = b.z - HB_D / 2, z1 = b.z + HB_D / 2, y = 0.002;
      pos.push(x0, y, z0, x1, y, z0, x1, y, z0, x1, y, z1, x1, y, z1, x0, y, z1, x0, y, z1, x0, y, z0);
      for (let g = 0; g < 8; g++) {
        m.makeTranslation(b.x + ((g % 4) - 1.5) * DX, 0.005, b.z + (Math.floor(g / 4) - 0.5) * DZ);
        hDies.setMatrixAt(k * 8 + g, m); hDies.setColorAt(k * 8 + g, C.faint);
      }
    });
    hEdgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    hEdgeGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
  }
  const hEdges = new THREE.LineSegments(hEdgeGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  hBoards.frustumCulled = hDies.frustumCulled = hEdges.frustumCulled = false;
  world.add(hBoards, hDies, hEdges);
  const hRed = new THREE.Color('#c95b52'), hGreen = new THREE.Color('#e6e8ef'), hScan = new THREE.Color('#f5f5f7'), hTmp = new THREE.Color();
  // colour of die g on board k at progress p
  function dieColor(k, g, p, out) {
    const st = checkState(k, p);
    if (st === 0) return out.copy(hRed).multiplyScalar(0.3);
    if (st === 2) return HEALTH_OK.has(k) ? out.copy(hGreen).multiplyScalar(0.3) : out.copy(hRed).multiplyScalar(0.42);
    const sweep = (p - checkStart(k)) / (checkEnd(k) - checkStart(k)) * 8;
    return g < sweep ? out.copy(C.amber).multiplyScalar(0.9) : out.copy(hRed).multiplyScalar(0.3);
  }
  // scanning beam over the board under test, and a status badge once each check finishes
  const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#4da3ff'), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beamGeo = new THREE.BoxGeometry(HB_W, 1, HB_D); beamGeo.translate(0, 0.5, 0);
  const beam = new THREE.Mesh(beamGeo, beamMat); world.add(beam);
  function badgeTexture(text, bg) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 80;
    const x = c.getContext('2d');
    x.fillStyle = '#1d1d1f'; x.beginPath(); x.roundRect(4, 8, 312, 64, 32); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.14)'; x.lineWidth = 2; x.stroke();
    x.fillStyle = bg; x.beginPath(); x.arc(46, 40, 9, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#f5f5f7'; x.font = '500 26px "Geist Mono", ui-monospace, monospace'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText(text.toUpperCase(), 70, 42);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const texOK = badgeTexture('Back in service', '#4da3ff'), texFix = badgeTexture('Repair', '#c95b52');
  document.fonts?.ready.then(() => { const a = badgeTexture('Back in service', '#4da3ff'), b = badgeTexture('Repair', '#c95b52'); texOK.image = a.image; texFix.image = b.image; texOK.needsUpdate = texFix.needsUpdate = true; });
  const badges = healthBoards.map((b, k) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: HEALTH_OK.has(k) ? texOK : texFix, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    sp.scale.set(1.3, 0.33, 1); sp.position.set(b.x, 0.5, b.z - HB_D / 2 + 0.05); world.add(sp); return sp;
  });
  function activeBoard(p) { for (let k = 0; k < healthBoards.length; k++) if (checkState(k, p) === 1) return k; return -1; }

  /* field formation: a quiet terrain of points under the later sections */
  const FX = 40, FZ = 24; // 960
  const fieldBase = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) fieldBase.set([((i % FX) - (FX - 1) / 2) * 0.62, (Math.floor(i / FX) - (FZ - 1) / 2) * 0.62], i * 2);

  /* ---------- moving sprites: fleet packets and routed requests ---------- */
  const TRAIL = 6;
  const PK = 80;
  const P = makePoints(PK * TRAIL, 30);
  world.add(P.pts);
  const packets = Array.from({ length: PK }, () => newPacket());
  function newPacket(p = {}) {
    const fromOrigin = Math.random() < 0.012;
    p.a = fromOrigin ? -1 : Math.floor(Math.random() * NODES);
    p.b = p.a === -1 ? Math.floor(Math.random() * NODES) : adj[p.a][Math.floor(Math.random() * adj[p.a].length)];
    p.t = Math.random(); p.speed = fromOrigin ? 0.22 : rand(0.5, 1.1);
    p.origin = fromOrigin;
    return p;
  }
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  function packetPoint(p, t, out) {
    (p.a === -1 ? tmpA.copy(ORIGIN) : tmpA.copy(centers[p.a]));
    tmpB.copy(centers[p.b]);
    out.lerpVectors(tmpA, tmpB, clamp(t));
    // arc slightly outward so traffic reads over the sphere
    const lift = Math.sin(clamp(t) * Math.PI) * (p.a === -1 ? 0.8 : 0.25);
    out.addScaledVector(out.clone().normalize(), lift);
    return out;
  }

  /* stage formation (hero): the whole fleet laid out as a floor of 8-GPU nodes.
     Requests fall in from above, the node that takes one lights up, and a column
     of tokens streams back out. Routing, serving and fleet in one picture. */
  const SC = 12, SR = 10, SP = 1.2;
  const stagePos = new Float32Array(N * 3), stageNode = new Uint16Array(N);
  const stageNodes = [];
  for (let n = 0; n < NODES; n++) {
    const cx = ((n % SC) - (SC - 1) / 2) * SP, cz = (Math.floor(n / SC) - (SR - 1) / 2) * SP;
    stageNodes.push(new THREE.Vector3(cx, 0, cz));
    for (let g = 0; g < PER; g++) {
      const i = n * PER + g;
      stagePos.set([cx + ((g % 4) - 1.5) * 0.2, 0.03, cz + (Math.floor(g / 4) - 0.5) * 0.24], i * 3);
      stageNode[i] = n;
    }
  }
  // a faint floor grid through the node rows and columns, so the fleet reads in perspective
  const floorGeo = new THREE.BufferGeometry();
  {
    const a = [], hx = ((SC - 1) / 2 + 0.7) * SP, hz = ((SR - 1) / 2 + 0.7) * SP;
    for (let c = 0; c <= SC; c++) { const x = (c - SC / 2) * SP; a.push(x, -0.02, -hz, x, -0.02, hz); }
    for (let r = 0; r <= SR; r++) { const z = (r - SR / 2) * SP; a.push(-hx, -0.02, z, hx, -0.02, z); }
    floorGeo.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
  }
  const floorLines = new THREE.LineSegments(floorGeo, lineMat(C.line));
  world.add(floorLines);

  /* each node is an 8-GPU baseboard: a dark slab with a hairline edge and eight dies */
  // drawn opaque (before the additive particles) and faded by colour, so words and light always sit on top
  const boardBase = new THREE.Color('#0f0f11');
  const boardMat = new THREE.MeshBasicMaterial({ color: boardBase.clone() });
  const boards = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 0.05, 0.66), boardMat, NODES);
  const dieMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const dieGeo = new THREE.PlaneGeometry(0.14, 0.17); dieGeo.rotateX(-Math.PI / 2);
  const dies = new THREE.InstancedMesh(dieGeo, dieMat, N);
  {
    const m = new THREE.Matrix4(), edge = [];
    stageNodes.forEach((c, n) => {
      m.makeTranslation(c.x, -0.025, c.z); boards.setMatrixAt(n, m);
      const x0 = c.x - 0.49, x1 = c.x + 0.49, z0 = c.z - 0.33, z1 = c.z + 0.33, ya = -0.05, yb = 0.2;
      for (const y of [ya, yb]) edge.push(x0, y, z0, x1, y, z0, x1, y, z0, x1, y, z1, x1, y, z1, x0, y, z1, x0, y, z1, x0, y, z0);
      for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) edge.push(x, ya, z, x, yb, z);
    });
    for (let i = 0; i < N; i++) { m.makeTranslation(stagePos[i * 3], 0.004, stagePos[i * 3 + 2]); dies.setMatrixAt(i, m); dies.setColorAt(i, C.faint); }
    var boardEdgeGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(edge, 3));
    boardEdgeGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(edge.length), 3));
    var boardEdges = new THREE.LineSegments(boardEdgeGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  }
  boards.frustumCulled = dies.frustumCulled = false;
  world.add(boards, dies, boardEdges);
  const dieBase = new THREE.Color('#2a2a2e'), dieHot = new THREE.Color('#b8dcff'), dieTmp = new THREE.Color(), dTmp2 = new THREE.Color();

  /* network fabric: pulses run along the aisles between boards (RDMA, KV transfer, cache traffic) */
  const NPULSE = 18, PTRAIL = 6;
  const NP = makePoints(NPULSE * PTRAIL, 26); world.add(NP.pts);
  const pulses = Array.from({ length: NPULSE }, () => newPulse({}));
  function newPulse(p) {
    p.horiz = Math.random() < 0.6;
    p.lane = p.horiz ? (Math.floor(Math.random() * (SR + 1)) - SR / 2) * SP : (Math.floor(Math.random() * (SC + 1)) - SC / 2) * SP;
    p.span = p.horiz ? ((SC - 1) / 2 + 0.7) * SP : ((SR - 1) / 2 + 0.7) * SP;
    p.dir = Math.random() < 0.5 ? 1 : -1; p.t = Math.random(); p.speed = rand(0.12, 0.25);
    return p;
  }
  const nodeGlow = new Float32Array(NODES);
  const DROPS = 28, DTRAIL = 7, TOK = 160;
  const SD = makePoints(DROPS * DTRAIL, 30); world.add(SD.pts);

  /* tokens are real words: a texture atlas of subword pieces, drawn as camera-facing quads */
  // each stream is one short phrase, read top to bottom as it rises
  const PHRASES = [
    'Route to the warm cache.', 'Prefill once, decode fast.', 'Stream tokens back.',
    'KV blocks move over RDMA.', 'Scale out when queues grow.', 'Trace every request.',
    'Cache hit. Skip prefill.', 'Serve more with less.', 'First token, sooner.',
    'Batch, schedule, serve.', 'Disaggregate prefill and decode.', 'Keep the cache warm.',
  ].map((p) => p.split(' '));
  const WORDS = [...new Set(PHRASES.flat())];
  const tileOf = Object.fromEntries(WORDS.map((wd, k) => [wd, k]));
  const ACOLS = 4, AROWS = 16, CW = 256, CH = 64;
  const atlas = document.createElement('canvas');
  atlas.width = ACOLS * CW; atlas.height = AROWS * CH;
  const atlasTex = new THREE.CanvasTexture(atlas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = 4;
  function drawAtlas() {
    const ctx = atlas.getContext('2d');
    ctx.clearRect(0, 0, atlas.width, atlas.height);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '500 38px Geist, -apple-system, "Segoe UI", sans-serif';
    WORDS.forEach((wd, k) => ctx.fillText(wd, (k % ACOLS) * CW + CW / 2, Math.floor(k / ACOLS) * CH + CH / 2 + 2));
    atlasTex.needsUpdate = true;
  }
  drawAtlas();
  document.fonts?.ready.then(drawAtlas);
  const tokGeo = new THREE.InstancedBufferGeometry();
  { const pl = new THREE.PlaneGeometry(1, 1); tokGeo.index = pl.index; tokGeo.setAttribute('position', pl.attributes.position); tokGeo.setAttribute('uv', pl.attributes.uv); }
  const tPosA = new THREE.InstancedBufferAttribute(new Float32Array(TOK * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const tTileA = new THREE.InstancedBufferAttribute(new Float32Array(TOK), 1).setUsage(THREE.DynamicDrawUsage);
  const tAlphaA = new THREE.InstancedBufferAttribute(new Float32Array(TOK), 1).setUsage(THREE.DynamicDrawUsage);
  tokGeo.setAttribute('aPos', tPosA); tokGeo.setAttribute('aTile', tTileA); tokGeo.setAttribute('aAlpha', tAlphaA);
  tokGeo.instanceCount = TOK;
  const tokMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uMap: { value: atlasTex }, uH: { value: 0.27 }, uCols: { value: ACOLS }, uRows: { value: AROWS }, uColor: { value: new THREE.Color('#f5f5f7') } },
    vertexShader: /* glsl */`
      attribute vec3 aPos; attribute float aTile; attribute float aAlpha;
      uniform float uH, uCols, uRows; varying vec2 vUv; varying float vA;
      void main(){
        vec4 mv = modelViewMatrix * vec4(aPos, 1.);
        mv.xy += vec2(position.x * uH * 4., position.y * uH);
        gl_Position = projectionMatrix * mv;
        float c = mod(aTile, uCols), r = floor(aTile / uCols);
        vUv = vec2((c + uv.x) / uCols, 1. - (r + 1. - uv.y) / uRows);
        vA = aAlpha;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; uniform vec3 uColor; varying vec2 vUv; varying float vA;
      void main(){ float a = texture2D(uMap, vUv).a * vA; if (a < .01) discard; gl_FragColor = vec4(uColor * a, 1.); }`,
  });
  const tokMesh = new THREE.Mesh(tokGeo, tokMat);
  tokMesh.frustumCulled = false;
  world.add(tokMesh);
  // one phrase per column at a time, and neighbouring columns stay clear so words never collide
  const colBusy = new Float32Array(SC);
  let phraseCursor = 0;
  function pickNode() {
    const free = [];
    for (let c = 0; c < SC; c++) {
      if (c > 2 && c < SC - 3) continue; // keep word streams to the sides, clear of the headline and facts
      let ok = true;
      for (let k = Math.max(0, c - 1); k <= Math.min(SC - 1, c + 1); k++) if (colBusy[k] > time) { ok = false; break; }
      if (ok) free.push(c);
    }
    if (!free.length) return -1;
    const c = free[Math.floor(Math.random() * free.length)];
    const r = 5 + Math.floor(Math.random() * (SR - 5)); // front rows: streams rise through open space
    return r * SC + c;
  }
  const drops = Array.from({ length: DROPS }, () => ({ on: false }));
  const toks = Array.from({ length: TOK }, () => ({ on: false }));
  let dropClock = 0, tokCursor = 0;

  function stepStage(dt) {
    const vis = w.stage;
    const live = vis > 0.01 && !reduce;
    if (live) {
      dropClock -= dt;
      if (dropClock <= 0) {
        dropClock = rand(0.18, 0.4);
        const d = drops.find((x) => !x.on), n = d ? pickNode() : -1;
        if (n >= 0) {
          const phrase = PHRASES[phraseCursor++ % PHRASES.length], dur = rand(0.9, 1.3);
          colBusy[n % SC] = time + dur + phrase.length * 0.36 + 2.3;
          Object.assign(d, { on: true, n, t: 0, dur, h: rand(5.5, 7.5), phrase });
        }
      }
    }
    for (let n = 0; n < NODES; n++) nodeGlow[n] = Math.max(0, nodeGlow[n] - dt * 0.8);
    let o = 0;
    for (const d of drops) {
      if (d.on && live) {
        d.t += dt;
        if (d.t >= d.dur) {
          d.on = false; nodeGlow[d.n] = 1;
          const c = stageNodes[d.n];
          d.phrase.forEach((wd, k) => {
            const tk = toks[tokCursor++ % TOK];
            Object.assign(tk, { on: true, x: c.x, z: c.z, vy: 1.0, delay: k * 0.36, t: 0, life: 2.3, tile: tileOf[wd] });
          });
        }
      }
      for (let k = 0; k < DTRAIL; k++, o++) {
        const f = d.on ? d.t / d.dur - k * 0.04 : -1;
        if (f < 0) { P0(SD, o); continue; }
        const c = stageNodes[d.n], e = f * f;
        SD.pos[o * 3] = c.x; SD.pos[o * 3 + 1] = lerp(d.h, 0.05, e); SD.pos[o * 3 + 2] = c.z;
        const a = (1 - k / DTRAIL) * vis;
        SD.col[o * 3] = C.amber.r * a; SD.col[o * 3 + 1] = C.amber.g * a; SD.col[o * 3 + 2] = C.amber.b * a;
        SD.size[o] = k === 0 ? 2.6 : 1.8 - k * 0.18;
      }
    }
    for (let j = 0; j < TOK; j++) {
      const tk = toks[j];
      if (tk.on && live) { tk.t += dt; if (tk.t > tk.delay + tk.life) tk.on = false; }
      if (!tk.on || tk.t < tk.delay) { tAlphaA.array[j] = 0; continue; }
      const age = tk.t - tk.delay, u = Math.min(1, age / tk.life);
      tPosA.array[j * 3] = tk.x; tPosA.array[j * 3 + 1] = 0.35 + age * tk.vy; tPosA.array[j * 3 + 2] = tk.z;
      tTileA.array[j] = tk.tile;
      tAlphaA.array[j] = Math.min(1, u * 10) * Math.pow(1 - u, 1.3) * vis * 1.15;
    }
    tPosA.needsUpdate = true; tTileA.needsUpdate = true; tAlphaA.needsUpdate = true;

    const on = vis > 0.01;
    boards.visible = dies.visible = boardEdges.visible = on;
    boardMat.color.copy(boardBase).multiplyScalar(vis); dieMat.color.setScalar(vis); boardEdges.material.opacity = 1;
    if (on) {
      const ec = boardEdgeGeo.attributes.color.array, per = 24 * 3;
      for (let n = 0; n < NODES; n++) {
        const g = nodeGlow[n];
        dieTmp.copy(C.line).multiplyScalar(0.55 * (1 - g)).add(dTmp2.copy(C.amber).multiplyScalar(g * 1.1)).multiplyScalar(vis);
        for (let v2 = 0; v2 < 24; v2++) { ec[n * per + v2 * 3] = dieTmp.r; ec[n * per + v2 * 3 + 1] = dieTmp.g; ec[n * per + v2 * 3 + 2] = dieTmp.b; }
      }
      boardEdgeGeo.attributes.color.needsUpdate = true;
    }
    if (on) {
      for (let i = 0; i < N; i++) { dieTmp.copy(dieBase).lerp(dieHot, nodeGlow[stageNode[i]]); dies.setColorAt(i, dieTmp); }
      dies.instanceColor.needsUpdate = true;
    }
    let q = 0;
    for (const p of pulses) {
      if (live) { p.t += dt * p.speed; if (p.t > 1) newPulse(p), (p.t = 0); }
      for (let k = 0; k < PTRAIL; k++, q++) {
        const u = p.t - k * 0.012;
        if (u < 0 || !on) { P0(NP, q); continue; }
        const along = (u * 2 - 1) * p.span * p.dir;
        NP.pos[q * 3] = p.horiz ? along : p.lane; NP.pos[q * 3 + 1] = 0.03; NP.pos[q * 3 + 2] = p.horiz ? p.lane : along;
        const a = (1 - k / PTRAIL) * vis * Math.sin(Math.PI * Math.min(1, u)) * 0.8;
        NP.col[q * 3] = C.amber.r * a; NP.col[q * 3 + 1] = C.amber.g * a; NP.col[q * 3 + 2] = C.amber.b * a;
        NP.size[q] = k === 0 ? 1.5 : 1.1 - k * 0.12;
      }
    }
    NP.g.attributes.position.needsUpdate = true; NP.g.attributes.aColor.needsUpdate = true; NP.g.attributes.aSize.needsUpdate = true;
    SD.g.attributes.position.needsUpdate = true; SD.g.attributes.aColor.needsUpdate = true; SD.g.attributes.aSize.needsUpdate = true;
  }

  const RQ = 56;
  const R = makePoints(RQ * 4, 30);
  world.add(R.pts);
  const reqs = Array.from({ length: RQ }, () => ({ on: false }));
  let spawnClock = 0;

  /* ---------- scene weights ---------- */
  const SCENES = ['stage', 'fleet', 'routing', 'observe', 'health', 'field'];
  const w = Object.fromEntries(SCENES.map((s) => [s, s === 'stage' ? 1 : 0]));

  /* ---------- labels ---------- */
  const labels = [...document.querySelectorAll('#labels .label')];
  const anchors = {
    origin: ORIGIN, gateway: new THREE.Vector3(GATE.x - 0.35, 0.1, -0.55), router: new THREE.Vector3(ROUTER.x - 0.4, 0.1, -0.95),
    pods: new THREE.Vector3(pods[0].x - POD_W / 2, 0.1, pods[0].z - POD_D / 2 - 0.2), core: new THREE.Vector3(1.0, CORE.y + 0.1, 0), filter: new THREE.Vector3(-2.3, 1.25, 0.6),
    scan: new THREE.Vector3(),
  };

  /* ---------- pointer ---------- */
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
  }
  addEventListener('resize', resize);
  resize();

  /* ---------- main loop ---------- */
  let last = performance.now();
  const dTmp = new THREE.Color();
  let time = 0, spin = 0;
  const v = new THREE.Vector3(), proj = new THREE.Vector3();

  function setTargets(dt) {
    const s = state.scene;
    if (s === 'stage') {
      tPos.set(stagePos);
      for (let i = 0; i < N; i++) {
        const g = nodeGlow[stageNode[i]], k = 0.35 + g * 1.2;
        tCol[i * 3] = lerp(C.ice.r, C.amber.r, g * 0.35) * k;
        tCol[i * 3 + 1] = lerp(C.ice.g, C.amber.g, g * 0.35) * k;
        tCol[i * 3 + 2] = lerp(C.ice.b, C.amber.b, g * 0.35) * k;
        tSize[i] = 0.9 + g * 0.8;
      }
    } else if (s === 'fleet') {
      tPos.set(fleetPos);
      const chapter = state.el.id === 'delivery';
      for (let i = 0; i < N; i++) {
        (chapter ? C.ice : C.ice).toArray(tCol, i * 3);
        tSize[i] = 1.0;
      }
    } else if (s === 'routing') {
      tPos.set(routePos);
      for (let i = 0; i < N; i++) {
        const pd = pods[podOf[i]];
        const lit = colOf[i] / (KC - 1) < pd.fill;
        const c = lit ? GROUPS[pd.group] : C.dim;
        const k = lit ? 0.85 + pd.pulse * 0.6 : 0.7;
        tCol[i * 3] = c.r * k; tCol[i * 3 + 1] = c.g * k; tCol[i * 3 + 2] = c.b * k;
        tSize[i] = lit ? 1.35 : 0.8;
      }
    } else if (s === 'observe') {
      const cut = ease(clamp((state.p - 0.1) / 0.7)) * 0.98;
      for (let i = 0; i < N; i++) {
        const f = flow[i], cc = clusterCenters[f.c];
        const t = (time * f.sp + f.ph) % 1;
        fA.set(cc.x + f.ox, 0.06, cc.z + f.oz);
        fB.set(cc.x * 0.55, 1.6, cc.z * 0.55);
        fC.set(CORE.x + f.jx, CORE.y, CORE.z + f.jz);
        curve(fA, fB, fC, t, fP).toArray(tPos, i * 3);
        const dropped = f.keep < cut;
        let a = Math.min(1, t / 0.06) * Math.min(1, (1 - t) / 0.08);
        if (dropped) a *= 1 - clamp((t - 0.48) / 0.08); // filtered at the ring
        const past = t > 0.5 && !dropped;
        const c = past ? C.amber : C.ice;
        const k = (past ? 1.2 : 0.7) * a;
        tCol[i * 3] = c.r * k; tCol[i * 3 + 1] = c.g * k; tCol[i * 3 + 2] = c.b * k;
        tSize[i] = past ? 1.5 : 1.1;
      }
    } else if (s === 'health') {
      tPos.set(healthPos);
      for (let i = 0; i < N; i++) {
        const n = healthNode[i];
        if (n < 0) { tCol[i * 3] = C.dim.r * 0.9; tCol[i * 3 + 1] = C.dim.g * 0.9; tCol[i * 3 + 2] = C.dim.b * 0.9; tSize[i] = 0.55; continue; }
        dieColor(n, healthDie[i], state.p, hTmp).multiplyScalar(0.25).toArray(tCol, i * 3);
        tSize[i] = 0.9;
      }
    } else {
      for (let i = 0; i < N; i++) {
        const x = fieldBase[i * 2], z = fieldBase[i * 2 + 1];
        const y = -2.6 + Math.sin(x * 0.45 + time * 0.5) * 0.28 + Math.cos(z * 0.55 + time * 0.35) * 0.28;
        tPos[i * 3] = x; tPos[i * 3 + 1] = y; tPos[i * 3 + 2] = z;
        const fade = clamp(1 - Math.abs(z) / 9) * 0.8 + 0.2;
        tCol[i * 3] = C.dim.r * 2.2 * fade; tCol[i * 3 + 1] = C.dim.g * 2.2 * fade; tCol[i * 3 + 2] = C.dim.b * 2.4 * fade;
        tSize[i] = 1.15;
      }
    }
    void dt;
  }

  let sceneAge = 0, lastScene = state.scene;
  function stepPoints(dt) {
    const speed = reduce ? 60 : 1;
    const snap = state.scene === 'observe' && sceneAge > 1.4;
    for (let i = 0; i < N; i++) {
      const f = snap ? 1 : 1 - Math.exp(-dt * kRate[i] * speed);
      const fc = 1 - Math.exp(-dt * 5 * speed);
      const j = i * 3;
      G.pos[j] += (tPos[j] - G.pos[j]) * f;
      G.pos[j + 1] += (tPos[j + 1] - G.pos[j + 1]) * f;
      G.pos[j + 2] += (tPos[j + 2] - G.pos[j + 2]) * f;
      G.col[j] += (tCol[j] - G.col[j]) * fc;
      G.col[j + 1] += (tCol[j + 1] - G.col[j + 1]) * fc;
      G.col[j + 2] += (tCol[j + 2] - G.col[j + 2]) * fc;
      G.size[i] += (tSize[i] - G.size[i]) * fc;
    }
    G.g.attributes.position.needsUpdate = true;
    G.g.attributes.aColor.needsUpdate = true;
    G.g.attributes.aSize.needsUpdate = true;
  }

  function stepPackets(dt) {
    const vis = w.fleet;
    let o = 0;
    for (const p of packets) {
      if (!reduce) p.t += dt * p.speed;
      if (p.t >= 1) {
        if (p.origin) newPacket(p);
        else { p.a = p.b; p.b = adj[p.a][Math.floor(Math.random() * adj[p.a].length)]; p.t = 0; p.origin = false; }
        if (Math.random() < 0.012) newPacket(p), (p.t = 0);
      }
      const c = p.origin ? C.coral : C.amber;
      for (let k = 0; k < TRAIL; k++) {
        packetPoint(p, p.t - k * 0.045, v);
        v.toArray(P.pos, o * 3);
        const fade = (1 - k / TRAIL) * vis * (p.t - k * 0.045 < 0 ? 0 : 1);
        P.col[o * 3] = c.r * fade; P.col[o * 3 + 1] = c.g * fade; P.col[o * 3 + 2] = c.b * fade;
        P.size[o] = (k === 0 ? 1.6 : 1.1 - k * 0.12);
        o++;
      }
    }
    P.g.attributes.position.needsUpdate = true;
    P.g.attributes.aColor.needsUpdate = true;
    P.g.attributes.aSize.needsUpdate = true;
  }

  /* request lifecycle for the routing illustration */
  function podEntry(pd, q = 0) { const p = podIn(pd); p.x -= Math.min(q, 6) * 0.2; return p; }
  function stepRequests(dt) {
    const active = w.routing > 0.01;
    if (active && !reduce) {
      spawnClock -= dt;
      if (spawnClock <= 0) {
        spawnClock = 0.4;
        const r = reqs.find((x) => !x.on);
        if (r) Object.assign(r, { on: true, group: Math.floor(Math.random() * 4), stage: 0, t: 0, pod: null, p: GATE.clone(), hist: [] });
      }
      for (const pd of pods) {
        pd.pulse = Math.max(0, pd.pulse - dt * 2);
        if (!pd.busy && pd.queue.length) {
          const r = pd.queue.shift();
          const hit = pd.group === r.group && pd.fill >= 1;
          if (!hit) { pd.group = r.group; pd.fill = 0; }
          else pd.pulse = 1;
          r.stage = 3; r.t = 0; r.dur = hit ? 0.55 : 2.3; r.hit = hit;
          pd.busy = r;
        }
      }
      for (const r of reqs) {
        if (!r.on) continue;
        r.t += dt;
        if (r.stage === 0) {
          const d = 1.0; r.p.lerpVectors(GATE, ROUTER, ease(clamp(r.t / d)));
          if (r.t >= d) {
            r.stage = 1; r.t = 0;
            r.pod = state.route === 'prefix' ? pods[r.group] : pods[Math.floor(Math.random() * PODS)];
            r.from = ROUTER.clone();
          }
        } else if (r.stage === 1) {
          const q = r.pod.queue.length;
          const d = 0.8; curve(r.from, ctrlFor(r.pod), podEntry(r.pod, q), ease(clamp(r.t / d)), r.p);
          if (r.t >= d) { r.stage = 2; r.pod.queue.push(r); }
        } else if (r.stage === 2) {
          const q = r.pod.queue.indexOf(r);
          r.p.lerp(podEntry(r.pod, q), 1 - Math.exp(-dt * 6));
        } else if (r.stage === 3) {
          const pd = r.pod, k = clamp(r.t / r.dur);
          if (!r.hit) pd.fill = k;
          r.p.set(pd.x - POD_W / 2 + 0.2 + k * (POD_W - 0.4), 0.12, pd.z);
          if (k >= 1) { pd.fill = 1; pd.busy = null; r.stage = 4; r.t = 0; r.from = r.p.clone(); }
        } else if (r.stage === 4) {
          const d = 1.1, pd = r.pod; // the response streams up and out of the pod
          r.p.set(pd.x + POD_W / 2 + 0.1, 0.12 + ease(clamp(r.t / d)) * 1.8, pd.z);
          if (r.t >= d) r.on = false;
        }
        r.hist.unshift(r.p.clone()); if (r.hist.length > 12) r.hist.length = 12;
      }
    }
    let o = 0;
    for (const r of reqs) {
      for (let k = 0; k < 4; k++, o++) {
        if (!r.on || !r.hist?.length) { P0(R, o); continue; }
        const h = r.hist[Math.min(k * 3, r.hist.length - 1)];
        h.toArray(R.pos, o * 3);
        const c = GROUPS[r.group], f = (1 - k / 4) * w.routing * (r.stage === 4 ? 1 - clamp(r.t / 1.1) : 1);
        R.col[o * 3] = c.r * f; R.col[o * 3 + 1] = c.g * f; R.col[o * 3 + 2] = c.b * f;
        R.size[o] = k === 0 ? 2.8 : 1.9 - k * 0.3;
      }
    }
    R.g.attributes.position.needsUpdate = true;
    R.g.attributes.aColor.needsUpdate = true;
    R.g.attributes.aSize.needsUpdate = true;
  }
  function P0(S, o) { S.col[o * 3] = S.col[o * 3 + 1] = S.col[o * 3 + 2] = 0; S.size[o] = 0; }

  // When the routing policy changes, clear the board so the difference is immediate.
  let lastRoute = state.route;

  function frame() {
    const now = performance.now();
    const dtRaw = Math.min((now - last) / 1000, 0.05);
    last = now;
    const dt = dtRaw;
    if (!reduce) time += dt;

    if (state.route !== lastRoute) {
      lastRoute = state.route;
      reqs.forEach((r) => { r.on = false; });
      pods.forEach((pd, k) => { pd.queue.length = 0; pd.busy = null; if (state.route === 'prefix') { pd.group = k; pd.fill = 1; } });
    }

    if (state.scene !== lastScene) { lastScene = state.scene; sceneAge = 0; } else sceneAge += dt;
    // scene weights
    for (const s of SCENES) w[s] += ((s === state.scene ? 1 : 0) - w[s]) * (1 - Math.exp(-dt * 3.5));

    setTargets(dt);
    stepPoints(dt);
    stepPackets(dt);
    stepStage(dt);
    stepRequests(dt);

    // fixtures
    edgeLines.material.opacity = 0.35 * w.fleet;
    floorLines.material.opacity = 0.28 * w.stage;
    scene.fog.near = lerp(60, 13, w.stage); scene.fog.far = lerp(200, 25, w.stage);
    routeLines.material.opacity = 0.6 * w.routing;
    routerRing.material.opacity = 0.9 * w.routing;
    routerRing2.material.opacity = (0.25 + 0.2 * Math.sin(time * 3)) * w.routing;
    gatePad.material.opacity = 0.6 * w.routing;
    if (podBoards.vis(w.routing)) {
      pods.forEach((pd, k) => {
        const busy = !!pd.busy;
        for (let g = 0; g < 4; g++) podBoards.die(k * 4 + g, busy ? dTmp.copy(GROUPS[pd.group]).multiplyScalar(pd.busy && !pd.busy.hit ? 0.95 : 0.6) : dTmp.copy(C.dim).multiplyScalar(0.9));
        podBoards.edge(k, dTmp.copy(GROUPS[pd.group]).multiplyScalar((0.3 + pd.pulse * 0.6) * w.routing));
      });
      podBoards.commit();
    }
    coreRing.material.opacity = 0.9 * w.observe;
    coreRing2.material.opacity = (0.25 + 0.15 * Math.sin(time * 2.4)) * w.observe;
    filterRing.material.opacity = 0.7 * w.observe;
    if (clBoards.vis(w.observe)) {
      for (let c = 0; c < CL; c++) {
        for (let g = 0; g < 8; g++) clBoards.die(c * 8 + g, dTmp.copy(C.ice).multiplyScalar(0.22 + 0.12 * Math.sin(time * 2 + c + g)));
        clBoards.edge(c, dTmp.copy(C.line).multiplyScalar(1.4 * w.observe));
      }
      clBoards.commit();
    }
    D.m.uniforms.uOpacity.value = 0;
    // health boards: opaque slabs faded by colour, dies and edges coloured by check state
    {
      const k = activeBoard(state.p);
      if (k >= 0 && w.health > 0.01) {
        const sweep = (state.p - checkStart(k)) / (checkEnd(k) - checkStart(k));
        beam.position.set(healthBoards[k].x, 0, healthBoards[k].z);
        beam.scale.y = 1.4; beamMat.opacity = 0.07 * w.health * (0.6 + 0.4 * Math.sin(time * 12)) * Math.sin(Math.PI * clamp(sweep));
        beam.visible = true;
      } else beam.visible = false;
      badges.forEach((b, kk) => {
        const target = checkState(kk, state.p) === 2 ? w.health * 0.92 : 0;
        b.material.opacity += (target - b.material.opacity) * (1 - Math.exp(-dt * 6));
        b.visible = b.material.opacity > 0.01;
      });
    }
    const hOn = w.health > 0.01;
    hBoards.visible = hDies.visible = hEdges.visible = hOn;
    if (hOn) {
      hBoardMat.color.copy(hBoardBase).multiplyScalar(w.health);
      hDieMat.color.setScalar(w.health);
      const ec = hEdgeGeo.attributes.color.array;
      healthBoards.forEach((b, k) => {
        for (let g = 0; g < 8; g++) hDies.setColorAt(k * 8 + g, dieColor(k, g, state.p, hTmp));
        const st = checkState(k, state.p);
        hTmp.copy(st === 1 ? C.amber : st === 2 && HEALTH_OK.has(k) ? hGreen : hRed).multiplyScalar((st === 0 ? 0.25 : st === 1 ? 0.8 : HEALTH_OK.has(k) ? 0.3 : 0.45) * w.health);
        for (let v2 = 0; v2 < 8; v2++) hTmp.toArray(ec, (k * 8 + v2) * 3);
      });
      hDies.instanceColor.needsUpdate = true; hEdgeGeo.attributes.color.needsUpdate = true;
    }

    // world orientation: slow spin only for the fleet
    if (state.scene === 'fleet') spin += dt * 0.06;
    else { const target = Math.round(spin / (Math.PI * 2)) * Math.PI * 2; spin += (target - spin) * (1 - Math.exp(-dt * 2)); }
    pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-dt * 2.5));
    pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-dt * 2.5));
    const tiltScale = state.scene === 'fleet' ? 0.35 : 0.12;
    world.rotation.y = spin + pointer.sx * tiltScale + w.stage * Math.sin(time * 0.11) * 0.32;
    world.rotation.x = 0.18 * w.fleet + 0.62 * w.stage + 0.78 * w.health + 0.72 * w.routing + 0.5 * w.observe + pointer.sy * tiltScale * 0.6;
    world.position.x += (state.x - world.position.x) * (1 - Math.exp(-dt * 2.5));
    world.position.y += (state.y - world.position.y) * (1 - Math.exp(-dt * 2.5));
    world.scale.setScalar(world.scale.x + (state.s - world.scale.x) * (1 - Math.exp(-dt * 2.5)));
    camera.position.z += (state.z - camera.position.z) * (1 - Math.exp(-dt * 2));
    const camY = state.scene === 'field' ? 1.6 : 0;
    camera.position.y += (camY - camera.position.y) * (1 - Math.exp(-dt * 2));
    camera.lookAt(0, state.scene === 'field' ? -0.6 : 0, 0);

    world.updateMatrixWorld();
    for (const el of labels) {
      const on = el.dataset.for === state.scene && !isNarrow();
      el.classList.toggle('on', on);
      if (!on) continue;
      let a = anchors[el.dataset.anchor];
      if (el.dataset.anchor === 'scan') {
        const k = activeBoard(state.p);
        if (k < 0) { el.classList.remove('on'); continue; }
        a = v.set(healthBoards[k].x - HB_W / 2, 0.1, healthBoards[k].z - HB_D / 2 - 0.15);
      }
      proj.copy(a).applyMatrix4(world.matrixWorld).project(camera);
      const x = (proj.x * 0.5 + 0.5) * innerWidth, y = (-proj.y * 0.5 + 0.5) * innerHeight;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }

    composer.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
