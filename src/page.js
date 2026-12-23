// Everything on the page that is not the 3D world: article art, the Cloak and PolicyGuard demos, reveals, menu.
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t);

/* headings rise once, line by line, the first time they are seen */
const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
$$('.rise').forEach((el) => seen.observe(el));

/* card edges follow the cursor */
if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => { $$('.card').forEach((c) => { const r = c.getBoundingClientRect(); if (r.bottom < -200 || r.top > innerHeight + 200) return; c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`); }); }, { passive: true });
/* the career line fills as you read */
const line = $('.line'), fill = () => { const r = line.getBoundingClientRect(); line.style.setProperty('--p', still() ? 1 : clamp((innerHeight * 0.62 - r.top) / r.height)); };
if (line) { addEventListener('scroll', fill, { passive: true }); fill(); }
/* filter writing by type */
$$('[data-filter]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.filter; $$('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); $$('#writing [data-kind]').forEach((el) => { el.hidden = k !== 'all' && el.dataset.kind !== k; }); const ps = $('.posts'); ps.hidden = !$$('.post', ps).some((x) => !x.hidden); }));

/* phone menu closes once a section is picked */
const menu = $('.menu'); menu?.addEventListener('click', (e) => { if (e.target.closest('a')) menu.open = false; });

/* ---- article art: drawn only while on screen ---- */
function art(canvas, draw) {
  const x = canvas.getContext('2d'); let on = false, t0 = 0, m = null;
  const size = () => { const d = Math.min(devicePixelRatio || 1, 2); canvas.width = canvas.clientWidth * d; canvas.height = canvas.clientHeight * d; x.setTransform(d, 0, 0, d, 0, 0); if (still()) draw(x, canvas.clientWidth, canvas.clientHeight, 6.4, null); };
  new ResizeObserver(size).observe(canvas); size();
  canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); m = { x: e.clientX - r.left, y: e.clientY - r.top }; }); canvas.addEventListener('pointerleave', () => { m = null; });
  const loop = (n) => { if (!on) return; draw(x, canvas.clientWidth, canvas.clientHeight, (n - t0) / 1000, m); requestAnimationFrame(loop); };
  new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting && !still(); if (on && !was) { t0 ||= performance.now(); requestAnimationFrame(loop); } }).observe(canvas);
}
const BLUE = '77,163,255', PALE = '184,220,255', font = (s, w = 500) => `${w} ${s}px Geist, system-ui, sans-serif`;
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/* prefill computes a cache, the cache crosses over RDMA, decode turns it into tokens */
function handoff(x, W, H, t, m) {
  x.clearRect(0, 0, W, H); const n = W < 420 ? 8 : 10, rows = W < 420 ? 6 : 7, s = Math.min(W * 0.3 / n, H * 0.6 / rows), g = s * 0.2, top = (H - rows * s) / 2 + H * 0.03, L = W * 0.06, Rr = W * 0.55, T = 6.8, u = t % T, name = Math.max(13, Math.min(17, W * 0.014));
  x.font = font(name); x.fillStyle = 'rgba(161,161,166,1)'; x.textBaseline = 'alphabetic'; x.fillText(W < 700 ? 'Prefill' : 'Prefill reads the prompt', L, top - 18); x.fillText(W < 700 ? 'Decode' : 'Decode writes the answer', Rr, top - 18);
  for (let c = 0; c < n; c++) for (let r = 0; r < rows; r++) {
    const i = c * rows + r, made = 0.15 + (c / n) * 1.7 + hash(i) * 0.35, go = 2.1 + hash(i + 9) * 1.5 + (1 - c / n) * 0.5, land = go + 1.05, k = clamp((u - go) / 1.05), lx = L + c * s, ly = top + r * s, rx = Rr + c * s, ry = top + r * s, near = m ? Math.exp(-((m.x - lx) ** 2 + (m.y - ly) ** 2) / 2600) + Math.exp(-((m.x - rx) ** 2 + (m.y - ry) ** 2) / 2600) : 0;
    x.fillStyle = `rgba(255,255,255,${0.05 + near * 0.12})`; x.fillRect(lx, ly, s - g, s - g); x.fillRect(rx, ry, s - g, s - g);
    const a = clamp((u - made) / 0.25) * (u < go ? 1 : 0); if (a) { const f = Math.exp(-(u - made) * 5); x.fillStyle = `rgba(${f > 0.4 ? PALE : BLUE},${a * (0.62 + f * 0.38)})`; x.fillRect(lx, ly, s - g, s - g); }
    if (k > 0 && k < 1) { const e = ease(k), arch = Math.sin(Math.PI * e), px = lx + (rx - lx) * e, py = ly + (ry - ly) * e + (H * 0.5 - s / 2 - (ly + (ry - ly) * e)) * arch * 0.82; for (let q = 0; q < 5; q++) { x.fillStyle = `rgba(${q ? BLUE : PALE},${(1 - q / 5) * 0.8})`; const z = (s - g) * (1 - arch * 0.45); x.fillRect(px - q * z * 0.5 * arch, py + (s - g - z) / 2, z, z); } }
    if (u > land) { const f = Math.exp(-(u - land) * 4), out = clamp((T - u) / 0.5); x.fillStyle = `rgba(${f > 0.4 ? PALE : BLUE},${(0.55 + f * 0.45) * out})`; x.fillRect(rx, ry, s - g, s - g); }
  }
  const ex = Rr + n * s + s * 0.4; for (let k = 0; k < 40; k++) { const b = 3.4 + k * 0.1, p = (u - b) / 1.5; if (p < 0 || p > 1) continue; const w = s * (0.6 + hash(k + 40) * 1.6), row = k % 3; x.fillStyle = `rgba(${k % 3 ? PALE : BLUE},${Math.sin(Math.PI * p) * 0.9})`; x.beginPath(); x.roundRect(ex + p * (W - ex) * 1.05, H * 0.5 + (row - 1) * s * 0.85, w, s * 0.42, s * 0.21); x.fill(); }
}
/* one request, seen span by span */
const SPANS = [['Request', 0, 1, 0], ['Gateway', 0.01, 0.98, 1], ['Score endpoints', 0.02, 0.09, 2], ['Match prefix', 0.035, 0.04, 3], ['Coordinator', 0.12, 0.85, 1], ['Prefill', 0.13, 0.25, 2], ['Forward pass', 0.16, 0.2, 3], ['KV transfer', 0.38, 0.09, 2], ['Decode', 0.48, 0.48, 2], ['First token', 0.48, 0.05, 3], ['Token stream', 0.54, 0.4, 3]];
function trace(x, W, H, t, m) {
  x.clearRect(0, 0, W, H); const T = 7, u = clamp((t % T) / 4.6) * 1.04, fade = clamp((T - (t % T)) / 0.6), L = W * 0.06, lab = W < 420 ? 104 : 124, X = L + lab, w = W * 0.94 - X, h = Math.min(H * 0.84 / SPANS.length, 44), top = (H - h * SPANS.length) / 2, over = m ? Math.floor((m.y - top) / h) : -1;
  for (let k = 0; k <= 10; k++) { x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(X + (w * k) / 10, top - 10, 1, h * SPANS.length + 20); }
  SPANS.forEach(([name, a, d, dep], i) => {
    const y = top + i * h, k = clamp((u - a) / d), hot = over === i, main = dep === 0; x.font = font(W < 420 ? 11 : 13); x.textBaseline = 'middle'; x.fillStyle = hot ? '#fff' : `rgba(161,161,166,${u > a ? 1 : 0.4})`; x.fillText(name, L + dep * 7, y + h / 2);
    x.fillStyle = 'rgba(255,255,255,.035)'; x.fillRect(X + a * w, y + h * 0.22, d * w, h * 0.56); if (!k) return;
    const live = k < 1, col = main ? '245,245,247' : dep === 3 ? PALE : BLUE, al = (main ? 0.16 : dep === 1 ? 0.3 : dep === 2 ? 0.72 : 0.9) * fade; x.fillStyle = `rgba(${col},${hot ? Math.min(1, al + 0.3) : al})`; x.fillRect(X + a * w, y + h * 0.22, d * w * k, h * 0.56);
    if (name === 'Token stream') for (let q = 0; q < 46; q++) { const p = q / 46; if (p > k) break; x.fillStyle = `rgba(5,7,11,${0.75 * fade})`; x.fillRect(X + (a + d * p) * w, y + h * 0.22, 2, h * 0.56); }
    if (live) { x.fillStyle = '#fff'; x.fillRect(X + (a + d * k) * w - 1, y + h * 0.16, 2, h * 0.68); }
  });
  if (u < 1.02) { const g = x.createLinearGradient(X + u * w - 60, 0, X + u * w, 0); g.addColorStop(0, `rgba(${BLUE},0)`); g.addColorStop(1, `rgba(${BLUE},.2)`); x.fillStyle = g; x.fillRect(X + u * w - 60, top - 10, 60, h * SPANS.length + 20); }
}
const A = { handoff, trace }; $$('canvas[data-art]').forEach((c) => art(c, A[c.dataset.art]));

/* ---- Cloak, in miniature: the same idea with a few patterns, running in this page ---- */
const RULES = [['EMAIL', /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g], ['PHONE', /(?:\+?\d{1,2}[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/g], ['IP', /\b(?:\d{1,3}\.){3}\d{1,3}\b/g], ['HOST', /\b(?:[a-z]+-)+(?:prod|staging|dev|db|node)?-?\d+\b/gi], ['NAME', /\b(?:Jane|John|Priya|Alex|Maria|Sam)(?: [A-Z][a-z]+)?\b/g]], BLOCK = /\bAKIA[0-9A-Z]{8,}\b|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-[A-Za-z0-9_-]{12,}/;
const inp = $('#cloak-in'), out = $('#cloak-out'), note = $('#cloak-note');
function cloak() {
  const text = inp.value, map = new Map(), count = {}; out.textContent = '';
  if (BLOCK.test(text)) { out.classList.add('blocked'); out.textContent = 'Nothing. This one holds a secret, so it is answered on the device.'; note.textContent = 'Blocked by policy'; return; }
  out.classList.remove('blocked'); const hits = [];
  RULES.forEach(([kind, re]) => { for (const m of text.matchAll(re)) if (!hits.some((h) => m.index < h.b && m.index + m[0].length > h.a)) hits.push({ a: m.index, b: m.index + m[0].length, kind, raw: m[0] }); });
  hits.sort((p, q) => p.a - q.a); let at = 0;
  hits.forEach((h) => { out.append(text.slice(at, h.a)); if (!map.has(h.raw)) { count[h.kind] = (count[h.kind] || 0) + 1; map.set(h.raw, `${h.kind}_${count[h.kind]}`); } const b = document.createElement('b'); b.textContent = map.get(h.raw); out.append(b); at = h.b; });
  out.append(text.slice(at)); note.textContent = hits.length ? 'Swapped before it leaves, restored in the answer' : text ? 'Nothing sensitive found' : '\u00a0';
}
if (inp) { inp.addEventListener('input', cloak); cloak(); }

/* ---- PolicyGuard: an agent asks before it acts ---- */
const verdict = $('#verdict'); $$('[data-ask]').forEach((b) => b.addEventListener('click', () => { $$('[data-ask]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); verdict.className = `verdict ${b.dataset.ask}`; verdict.textContent = b.dataset.why; }));

/* both demos play themselves while they are on screen, until someone takes over */
function play(el, tick) { let id = 0, over = false; const stop = () => { over = true; clearTimeout(id); }, run = () => { id = setTimeout(run, tick()); }; if (!still()) new IntersectionObserver(([e]) => { clearTimeout(id); if (e.isIntersecting && !over) id = setTimeout(run, 2200); }, { threshold: 0.6 }).observe(el); return stop; }
if (inp) {
  const says = [inp.value, 'Call Priya Shah on 212 555 0184, she is on gpu-node-12', 'Why does AKIAIOSFODNN7EXAMPLE get access denied?']; let l = 0, typing = false;
  const stop = play(inp.closest('.demo'), () => {
    if (typing) { inp.value = says[l].slice(0, inp.value.length + 1); cloak(); if (inp.value === says[l]) { typing = false; return 3600; } return 34; }
    inp.value = inp.value.slice(0, -3); cloak(); if (!inp.value) { typing = true; l = (l + 1) % says.length; return 260; } return 16;
  }); inp.addEventListener('pointerdown', stop); inp.addEventListener('focus', stop);
}
if (verdict) { const asks = $$('[data-ask]'); let auto = false; const stop = play(verdict.closest('.card'), () => { const k = asks.findIndex((b) => b.getAttribute('aria-pressed') === 'true'); auto = true; asks[(k + 1) % asks.length].click(); auto = false; return 3200; }); asks.forEach((b) => b.addEventListener('click', () => { if (!auto) stop(); })); }

/* toolkit carousel: each row loops for ever; hover slows it, a drag or swipe throws it */
const belts = $('.belts');
if (belts && still()) belts.classList.add('rest');
else if (belts) {
  const rows = $$('.belt', belts).map((el) => {
    const set = el.firstElementChild; for (let k = 0; k < 3; k++) { const c = set.cloneNode(true); c.setAttribute('aria-hidden', 'true'); el.append(c); }
    const r = { el, set, way: +el.dataset.way, x: 0, v: 0, over: false, held: false, px: 0 }; r.v = r.way * 34;
    el.addEventListener('pointerenter', (e) => { r.over = e.pointerType === 'mouse'; }); el.addEventListener('pointerleave', () => { r.over = false; });
    el.addEventListener('pointerdown', (e) => { if (e.button) return; r.held = true; r.px = e.clientX; r.pt = e.timeStamp; r.v = 0; el.setPointerCapture(e.pointerId); el.classList.add('held'); });
    el.addEventListener('pointermove', (e) => { if (!r.held) return; const d = e.clientX - r.px, t = Math.max(1, e.timeStamp - r.pt); r.x += d; r.v += (d / t * 1000 - r.v) * 0.4; r.px = e.clientX; r.pt = e.timeStamp; });
    const drop = (e) => { if (!r.held) return; r.held = false; if (e.timeStamp - r.pt > 90) r.v = 0; r.v = Math.max(-2200, Math.min(2200, r.v)); el.classList.remove('held'); }; el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop); return r;
  });
  let on = false, last = 0; const glide = (now) => { if (!on) return; requestAnimationFrame(glide); const dt = Math.min(0.05, (now - last) / 1000); last = now;
    rows.forEach((r) => { if (!r.held) { r.v += (r.way * (r.over ? 5 : 34) - r.v) * (1 - Math.exp(-dt * 2.4)); r.x += r.v * dt; } const w = r.set.offsetWidth; r.x = ((r.x % w) - w) % w; r.el.style.transform = `translate3d(${r.x}px, 0, 0)`; }); };
  new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting; if (on && !was) { last = performance.now(); requestAnimationFrame(glide); } }).observe(belts);
}
