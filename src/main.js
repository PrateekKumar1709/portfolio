import './page.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { THREE, C, clock, clamp, ease, lerp, span, damp } from './scene/kit.js';
import { makeFleet, R } from './scene/fleet.js';
import { makeFibres } from './scene/fibres.js';
import { makeCity } from './scene/city.js';
import { makeOrbit } from './scene/orbit.js';

const root = document.documentElement, $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
root.classList.add('js');
const mq = matchMedia('(prefers-reduced-motion: reduce)');
let reduce = mq.matches;
const setReduce = () => { reduce = mq.matches; root.classList.toggle('still', reduce); };
mq.addEventListener?.('change', setReduce); setReduce();
const narrow = () => innerWidth <= 900;

/* ---------- scroll state: which scene is on stage, and how far through it we are ---------- */
const sections = $$('[data-scene]'), navLinks = $$('.nav nav a'), heroCopy = $('.hero-copy'), rail = $('.rail'), stops = $$('.rail a:not(.on)');
const state = { scene: 'hero', p: 0, live: true };
function readScroll() {
  const vh = innerHeight, mid = vh / 2; let cur = null; state.live = false;
  for (const s of sections) {
    const r = s.getBoundingClientRect();
    if (s.dataset.scene !== 'none' && r.bottom > -vh * 0.1 && r.top < vh * 1.1) state.live = true;
    if (r.top <= mid && r.bottom > mid) cur = [s, r];
  }
  rail.classList.toggle('show', !!cur?.[0].closest('#work'));
  if (cur) {
    const [s, r] = cur, nx = s.dataset.scene; if (nx !== 'none') state.scene = nx;
    state.p = reduce && nx === 'hero' ? 0 : clamp(-r.top / Math.max(1, r.height - vh));
    const id = s.closest('#work') ? 'work' : s.id;
    if (id === 'work') { let done = true; stops.forEach((a) => { const here = a.hash === `#${s.id}`; a.style.setProperty('--p', here ? state.p : +done); if (here) { done = false; a.setAttribute('aria-current', 'true'); } else a.removeAttribute('aria-current'); }); }
    navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${id}`));
    if (nx === 'hero') {
      const out = reduce ? 0 : span(state.p, 0.16, 0.42); // the headline lifts away as the fleet starts to curl
      heroCopy.style.opacity = root.classList.contains('landed') ? 1 - out : ''; heroCopy.style.transform = `translateY(${-out * 90}px)`; heroCopy.inert = out > 0.6; $('.hero-pin').style.setProperty('--shade', 1 - out); $('.proof').style.opacity = 1 - out; $('.proof').inert = out > 0.6;
    }
    const steps = $$('.how li', s); if (steps.length) { const k = Math.min(steps.length - 1, Math.floor(state.p * steps.length * 1.05)); steps.forEach((l, i) => l.classList.toggle('now', i === k)); }
  }
}
addEventListener('scroll', readScroll, { passive: true }); addEventListener('resize', readScroll);

const ready = () => requestAnimationFrame(() => { root.classList.add('ready'); setTimeout(() => { root.classList.add('landed'); readScroll(); }, 1500); });
if (document.fonts?.ready) Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 900))]).then(ready); else ready();
readScroll();

function webglOK() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }
if (!webglOK()) root.classList.add('no-webgl'); else try { start(); } catch (e) { console.error(e); root.classList.add('no-webgl'); }

function start() {
  const canvas = $('#scene'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping; 
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.5, 1400);
  const night = new THREE.Color(0.0155, 0.0162, 0.0178); // lands on the page's ground colour after tone mapping
  scene.background = night; scene.fog = new THREE.Fog(night.clone(), 900, 1400);

  /* a dark studio to reflect: one soft panel overhead, two blue strips, a faint fill */
  {
    const st = new THREE.Scene(), pan = (w, h, col, k, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); st.add(m); };
    st.background = new THREE.Color('#141a24'); pan(16, 7, '#f2f5ff', 4.4, 2, 9, -3); pan(5, 9, '#ffffff', 2.4, -11, 5, 3); pan(1.6, 12, '#4da3ff', 7, 11, 2, 3); pan(14, 1.6, '#ffffff', 2.2, 0, 3, 11); pan(24, 24, '#0b1220', 1, 0, -10, 0);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(st, 0.03).texture; pm.dispose();
  }
  const key = new THREE.DirectionalLight('#ffffff', 1.45); key.position.set(5, 10, 6);
  const torch = new THREE.DirectionalLight('#d5e8ff', 1.1); scene.add(key, torch); // the torch follows the cursor

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.6, 1.0); composer.addPass(bloom); composer.addPass(new OutputPass());

  const say = (id) => { const el = $(`[data-say="${id}"]`); let now = el?.textContent, t; return (s) => { if (!el || s === now) return; now = s; el.classList.add('swap'); clearTimeout(t); t = setTimeout(() => { el.textContent = s; el.classList.remove('swap'); }, 240); }; };
  const fleet = makeFleet(say('delivery')), S = { routing: makeFibres(say('routing')), telemetry: makeCity(say('telemetry')), health: makeOrbit(say('health')) };
  scene.add(fleet.group); for (const k in S) scene.add(S[k].group);

  /* ---------- camera: one pose per scene, and a path from the floor to the globe ---------- */
  //            dist pitch yaw   target           x-shift
  const FLOOR = [104, 0.6, 0.36, 0, R + 13, 0, 0], OVER = [190, 0.5, -0.1, 0, 18, 0, 0.08], GLOBE = [192, 0.12, 0, 0, -1, 0, 0.2];
  const POSE = { delivery: GLOBE, end: [104, 0.56, 0.36, 0, R + 15, 0, 0], routing: [24, 0.15, -0.55, 0.3, 0, 0, 0.2], telemetry: [27.5, 0.46, -0.42, 0.2, 0.7, 0, 0.215], health: [29.5, 0.4, 0.62, 0, 0, 0, 0.19] };
  const mixPose = (a, b, t) => a.map((v, k) => (k ? lerp(v, b[k], t) : Math.exp(lerp(Math.log(v), Math.log(b[0]), t))));
  const heroPose = (p) => { const t = span(p, 0.12, 1); return t < 0.55 ? mixPose(FLOOR, OVER, ease(t / 0.55)) : mixPose(OVER, GLOBE, ease((t - 0.55) / 0.45)); };
  const cam = heroPose(0); let shiftY = 0, W = 1, H = 1;

  /* ---------- sizing and quality ---------- */
  const cap = () => Math.max(1, Math.min(devicePixelRatio || 1, 1.75, Math.sqrt(2.6e6 / (innerWidth * innerHeight)))); let best = cap(), q = best; // a pixel budget, so a big window costs no more than a small one
  function resize() { W = innerWidth; H = innerHeight; camera.aspect = W / H; renderer.setPixelRatio(q); renderer.setSize(W, H, false); composer.setPixelRatio(q); composer.setSize(W, H); }
  addEventListener('resize', () => { best = cap(); q = Math.min(q, best); resize(); }); resize();

  /* ---------- input: hover, click, drag ---------- */
  const ptr = { x: 0, y: 0, sx: 0, sy: 0, over: false, moved: false, px: 0, py: 0 }, drag = { on: false, d: 0, x: 0, y: 0, touch: false }, orbit = { x: 0, y: 0 };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tip = $('#tip'); let hit = null, target = null;
  const flat = () => state.scene === 'hero' || state.scene === 'end', actor = () => (flat() || state.scene === 'delivery' ? fleet : S[state.scene] ?? null);
  const onStage = (e) => state.live && !!e.target.closest?.('.stage') && !e.target.closest('.chapter-copy, .hero-copy, .console, a, button');
  addEventListener('pointermove', (e) => {
    ptr.x = (e.clientX / W) * 2 - 1; ptr.y = (e.clientY / H) * 2 - 1; ptr.px = e.clientX; ptr.py = e.clientY; ptr.moved = true;
    if (drag.on) {
      const dx = (e.clientX - drag.x) / H, dy = (e.clientY - drag.y) / H; drag.x = e.clientX; drag.y = e.clientY; drag.d += Math.abs(dx) + Math.abs(dy);
      if (drag.d > 0.008) { const a = actor(); if (a?.drag && !flat()) { a.drag(dx, dy); a.held = true; } else { orbit.x = clamp(orbit.x - dx * 2, -0.9, 0.9); orbit.y = clamp(orbit.y + dy * 1.4, -0.3, 0.45); } }
    }
    ptr.over = e.pointerType !== 'touch' && onStage(e);
  }, { passive: true });
  addEventListener('scroll', () => { if (ptr.over && !document.elementFromPoint(ptr.px, ptr.py)?.closest('.stage')) ptr.over = false; }, { passive: true }); // content moved under a still cursor
  addEventListener('pointerdown', (e) => { if (e.button || !onStage(e)) return; Object.assign(drag, { on: true, d: 0, x: e.clientX, y: e.clientY }); ptr.x = (e.clientX / W) * 2 - 1; ptr.y = (e.clientY / H) * 2 - 1; root.classList.add('dragging'); });
  const release = (e) => {
    if (!drag.on) return; drag.on = false; root.classList.remove('dragging'); fleet.held = false;
    if (e.type === 'pointerup' && drag.d <= 0.008) { const a = actor(); if (!a) return; const h = cast(a); if (h) a.click(h, camera); }
  };
  addEventListener('pointerup', release); addEventListener('pointercancel', release);
  document.addEventListener('pointerleave', () => { ptr.over = false; });
  function cast(a) { ndc.set(ptr.x, -ptr.y); ray.setFromCamera(ndc, camera); return a.pick(ray); }

  const v = new THREE.Vector3(), rgt = new THREE.Vector3(), pos = new THREE.Vector3(), keep = { x: 0.5, y: 0 };
  const measure = () => { const e = $(state.scene === 'end' ? '#contact .contact-in' : '.hero-copy').getBoundingClientRect(); keep.x = Math.min(narrow() ? 1.3 : 0.68, e.width / W + 0.07); keep.y = 1 - ((e.bottom + H * 0.05) / H) * 2; };

  /* ---------- the loop ---------- */
  let time = 0, sp = state.p, age = 0, last = state.scene, curl = 0; const w = { fleet: 1, routing: 0, telemetry: 0, health: 0 };
  function step(dt) {
    if (!reduce) time += dt; clock.value = time; const s = state.scene, k = (r) => (reduce ? 1 : damp(r, dt));
    if (s !== last) { last = s; age = 0; if (s === 'hero') sp = state.p; } age += dt;
    const J = s === 'hero', F = J || s === 'delivery' || s === 'end'; if (J) sp += (state.p - sp) * k(6);
    w.fleet = clamp(w.fleet + (F ? dt / 0.9 : -dt / 0.5), 0, 1); if (reduce) w.fleet = F ? 1 : 0;
    for (const n in S) { w[n] = clamp(w[n] + (s === n ? dt / 1.2 : -dt / 0.5), 0, 1); if (reduce) w[n] = s === n ? 1 : 0; }
    const curlTo = J ? span(sp, 0.14, 0.92) : s === 'end' ? 0 : s === 'delivery' ? 1 : curl; curl = w.fleet < 0.02 && s !== 'hero' ? (s === 'end' ? 0 : 1) : curl + (curlTo - curl) * (J ? k(14) : k(3)); if (s === 'delivery' && curl > 0.999) curl = 1; if (s === 'end' && curl < 0.001) curl = 0;

    /* camera */
    const mob = narrow(), pose = J ? heroPose(sp) : POSE[s], r = J && age > 1.2 ? k(12) : k(2.8), want = pose.slice();
    if (mob) { want[0] *= J ? lerp(1.05, 1.85, clamp(sp * 1.3)) : { end: 1.05, telemetry: 1.7, routing: 1.75, health: 1.7, delivery: 1.85 }[s]; want[6] = 0; } else if (W / H < 1.45 && !flat()) want[0] *= 1.45 / (W / H);
    const jump = Math.abs(Math.log(cam[0] / want[0])) > 1.4 && !J && w.fleet < 0.5 && s !== 'delivery'; // different scales: cut under cover, then settle
    if (jump) { want.forEach((x, i) => { cam[i] = x; }); cam[0] *= 1.5; cam[2] += 0.5; }
    cam[0] = Math.exp(lerp(Math.log(cam[0]), Math.log(want[0]), r)); for (let i = 1; i < 7; i++) cam[i] += (want[i] - cam[i]) * r;
    shiftY += ((mob ? (J ? lerp(0, 0.2, clamp(sp * 1.4)) : s === 'end' ? 0 : 0.2) : 0) - shiftY) * r;
    ptr.sx += ((mob ? 0 : ptr.x) - ptr.sx) * k(3); ptr.sy += ((mob ? 0 : ptr.y) - ptr.sy) * k(3);
    if (!drag.on) { orbit.x *= 1 - damp(0.7, dt); orbit.y *= 1 - damp(0.7, dt); }
    const sway = reduce ? 0 : 1, yaw = cam[2] + (flat() ? Math.sin(time * 0.11) * 0.2 * (1 - clamp(curl * 3)) * sway : 0) + orbit.x + ptr.sx * (flat() ? 0.07 : 0.1) * sway, pit = clamp(cam[1] + orbit.y + ptr.sy * 0.04 * sway, 0.04, 1.5), d = cam[0];
    v.set(cam[3], cam[4], cam[5]); camera.position.set(v.x + Math.sin(yaw) * Math.cos(pit) * d, v.y + Math.sin(pit) * d, v.z + Math.cos(yaw) * Math.cos(pit) * d); camera.lookAt(v); camera.setViewOffset(W, H, -cam[6] * W, shiftY * H, W, H); camera.updateMatrixWorld();
    const ground = flat() ? 1 - clamp(curl * 3) : 0; scene.fog.near = d * lerp(3, 0.82, ground); scene.fog.far = d * lerp(6, 1.72, ground);
    rgt.setFromMatrixColumn(camera.matrixWorld, 0); torch.position.copy(rgt).multiplyScalar(ptr.sx * 9).addScaledVector(pos.copy(camera.position).sub(v).normalize(), 5).add(pos.set(0, 5 - ptr.sy * 5, 0));

    /* actors */
    if (flat()) measure();
    fleet.update(dt, time, { vis: w.fleet, curl, reduce, held: fleet.held, camera, keep: flat() ? keep : null, go: root.classList.contains('ready') });
    S.routing.update(dt, time, { vis: w.routing, p: s === 'routing' ? state.p : 1, reduce }); S.telemetry.update(dt, time, { vis: w.telemetry, p: s === 'telemetry' ? state.p : s === 'health' ? 1 : 0, reduce }); S.health.update(dt, time, { vis: w.health, reduce });
    scene.traverseVisible((o) => { if (o.isPoints && o.material.uniforms?.uScale) o.material.uniforms.uH.value = H * q; });

    /* hover */
    const a = actor(); if (a !== target) { target?.hover(null); target = a; hit = null; ptr.moved = true; }
    if (a && (ptr.moved || age < 3 || a !== S.routing)) { hit = ptr.over && !(drag.on && drag.d > 0.008) && !(J && curl > 0.1 && curl < 0.95) ? cast(a) : null; a.hover(hit); ptr.moved = false; }
    root.classList.toggle('hot', !!hit); const label = hit && !drag.on ? a.tip(hit) : '';
    if (label) { tip.textContent = label; tip.style.transform = `translate(${Math.min(ptr.px + 16, W - 290)}px, ${ptr.py + 18}px)`; } tip.classList.toggle('on', !!label);
  }
  let prev = performance.now(), paused = false, raises = 0, span2 = 0, seen = 0, good = 0; const settle = prev + 3000; // loading is always slow: judge speed after it
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - prev) / 1000; prev = now;
    if (!state.live || document.hidden) { if (!paused) tip.classList.remove('on'); ptr.over = false; paused = true; return; } // covered by a solid section: stop drawing
    if (!paused && raw < 0.7 && now > settle) { // watch the real frame rate, half a second or more at a time (a longer gap is a throttled tab, not a slow one)
      span2 += raw; seen++;
      if (span2 > 0.6 && seen > 2) {
        const fps = seen / span2; span2 = seen = 0;
        if (fps < 42 && q > 0.8) { q = Math.max(0.8, q * (fps < 24 ? 0.62 : 0.82)); good = 0; resize(); }
        else if (fps < 55) good = 0;
        else if (++good >= 5 && q < best && raises < 3) { q = Math.min(best, q * 1.25); raises++; good = 0; resize(); } // a hiccup should not leave it soft
      }
    } else span2 = seen = 0;
    paused = false;
    step(Math.min(raw, 0.05)); composer.render();
  }
  if (typeof LAB !== 'undefined' && LAB) window.__lab = { Ray: THREE.Raycaster, step, draw: () => composer.render(), state, S, fleet, camera, renderer, ptr, get hit() { return hit; }, click: () => { const a = actor(), h = a && cast(a); if (h) a.click(h); return h; } };
  else requestAnimationFrame(frame);
}
