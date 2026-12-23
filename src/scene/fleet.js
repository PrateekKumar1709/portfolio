// The fleet. Flat, it is the hero: prompts fall as small points of light and answers rise as words.
// Curled up, it is the peer-to-peer cache: the same nodes, passing a model to each other.
import { THREE, C, instances, glowMaterial, tileGeometry, makePoints, clamp, ease, easeOut, lerp, rand, damp, lineMat, bez } from './kit.js';

const COLS = 23, ROWS = 17, N = COLS * ROWS, PX = 8.2, PZ = 7.6;
export const R = 47; // globe radius; the flat floor sits at y = R, where the globe's crown will be
const PIECES = 6, UP = new THREE.Vector3(0, 1, 0);
const PHRASES = ['Route to the warm cache.', 'Prefill once, decode fast.', 'Stream tokens back.', 'KV blocks move over RDMA.', 'Scale out when queues grow.', 'Trace every request.', 'Cache hit. Skip prefill.', 'Serve more with less.', 'First token, sooner.', 'Batch, schedule, serve.', 'Keep the cache warm.'].map((p) => p.split(' '));

export function makeFleet(say) {
  const ball = new THREE.Group(), q = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Vector3();

  /* flat grid and globe positions, matched so each node has a short way to travel */
  const globe = [], ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) { const y = 1 - ((i + 0.5) / N) * 2; globe.push({ th: Math.acos(y), ph: Math.atan2(Math.sin(ga * i), Math.cos(ga * i)), used: false }); }
  const nodes = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const x = (c - (COLS - 1) / 2) * PX, z = (r - (ROWS - 1) / 2) * PZ; nodes.push({ x, z, r0: Math.hypot(x, z), k: Math.hypot(x / COLS / PX, z / ROWS / PZ), ph: Math.atan2(z, x) }); }
  nodes.slice().sort((p, s) => p.k - s.k).forEach((n, i) => {
    const th = Math.acos(1 - ((i + 0.5) / N) * 2); let best = null, bd = 1e9;
    globe.forEach((g) => { if (g.used) return; const dp = Math.atan2(Math.sin(g.ph - n.ph), Math.cos(g.ph - n.ph)); const d = (g.th - th) ** 2 * 3 + (dp * Math.sin(Math.max(0.25, Math.min(th, Math.PI - 0.25)))) ** 2; if (d < bd) { bd = d; best = g; } });
    best.used = true; n.th = best.th; n.dph = Math.atan2(Math.sin(best.ph - n.ph), Math.cos(best.ph - n.ph));
  });
  const rmax = Math.max(...nodes.map((n) => n.r0));
  const cs = nodes.map((n) => new THREE.Vector3(Math.sin(n.th) * Math.cos(n.ph + n.dph), Math.cos(n.th), Math.sin(n.th) * Math.sin(n.ph + n.dph)).multiplyScalar(R));
  const adj = cs.map(() => []), edges = [];
  cs.forEach((c, i) => cs.map((o, j) => [j, c.distanceToSquared(o)]).filter((d) => d[0] !== i).sort((x, y) => x[1] - y[1]).slice(0, 4).forEach(([j]) => { if (!adj[i].includes(j)) { adj[i].push(j); adj[j].push(i); edges.push([i, j]); } }));

  const mesh = instances(tileGeometry(), glowMaterial({ metalness: 0.82, roughness: 0.3 }), N); ball.add(mesh);
  const st = nodes.map(() => ({ fill: 1, next: 0, inbound: 0, pop: 0, h: 0, hot: 0, y: 0 }));
  const core = new THREE.Mesh(new THREE.SphereGeometry(R - 3, 64, 40), new THREE.MeshStandardMaterial({ color: '#0a0f18', metalness: 0.6, roughness: 0.55 })); ball.add(core);
  const SEG = 5, lp = new Float32Array(edges.length * SEG * 6), lc = new Float32Array(lp.length), lg = new THREE.BufferGeometry();
  edges.forEach(([i, j], e) => { for (let s = 0; s < SEG; s++) [s, s + 1].forEach((t, k) => q.lerpVectors(cs[i], cs[j], t / SEG).setLength(R + 0.2).toArray(lp, (e * SEG + s) * 6 + k * 3)); });
  lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); const lca = new THREE.BufferAttribute(lc, 3); lg.setAttribute('color', lca);
  const lines = new THREE.LineSegments(lg, Object.assign(lineMat(0xffffff), { vertexColors: true })); ball.add(lines);

  /* ---- flat fleet: each node sits in a glass tray, on a grid of aisles ---- */
  const TW = 3.35, TD = 2.35, TH = 1.75, ep = [], et = [], wp = [], wt = [], wi = [];
  for (const y of [0, 1]) for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { ep.push(x0 * TW, y * TH, z0 * TD, x1 * TW, y * TH, z1 * TD); et.push(y, y); }
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ep.push(x * TW, 0, z * TD, x * TW, TH, z * TD); et.push(0, 1); }
  [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].forEach(([x0, z0, x1, z1], k) => { wp.push(x0 * TW, 0, z0 * TD, x1 * TW, 0, z1 * TD, x1 * TW, TH, z1 * TD, x0 * TW, TH, z0 * TD); wt.push(0, 0, 1, 1); wi.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); });
  const tPos = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage), tGlow = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage), tray = new THREE.Group(); ball.add(tray);
  const trayGeo = (pos, t, idx) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(t, 1)); if (idx) g.setIndex(idx); g.setAttribute('iP', tPos); g.setAttribute('iG', tGlow); g.instanceCount = N; return g; };
  const trayMat = (line) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uK: { value: 1 } }]),
    vertexShader: `attribute float aH; attribute vec3 iP, iG; varying float vH; varying vec3 vG; #include <fog_pars_vertex>
      void main(){ vH = aH; vG = iG; vec4 mvPosition = modelViewMatrix * vec4(position + iP, 1.); gl_Position = projectionMatrix * mvPosition; #include <fog_vertex>
      }`.replace(/ #include/g, '\n#include'),
    fragmentShader: `uniform float uK; uniform vec3 fogColor; uniform float fogNear, fogFar; varying float vH, vFogDepth; varying vec3 vG;
      void main(){ float f = 1. - smoothstep(fogNear, fogFar, vFogDepth); vec3 c = ${line ? 'vec3(.082, .092, .112) * (.55 + .45 * vH) + vG * (1.15 - .5 * vH)' : 'vG * pow(max(0., 1. - vH), 1.6) * .42 + vec3(.006, .007, .009)'}; gl_FragColor = vec4(c * uK * f, 1.); }` });
  const tEdge = new THREE.LineSegments(trayGeo(ep, et), trayMat(true)), tWall = new THREE.Mesh(trayGeo(wp, wt, wi), trayMat(false)); tEdge.frustumCulled = tWall.frustumCulled = false; tray.add(tWall, tEdge);
  const gp = [], GX = COLS * PX / 2, GZ = ROWS * PZ / 2; for (let c = 0; c <= COLS; c++) gp.push(c * PX - GX, 0, -GZ, c * PX - GX, 0, GZ); for (let r = 0; r <= ROWS; r++) gp.push(-GX, 0, r * PZ - GZ, GX, 0, r * PZ - GZ);
  const aisles = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)), new THREE.LineBasicMaterial({ color: '#1b2029', transparent: true })); aisles.position.y = R - 0.5; tray.add(aisles);
  // a cache block leaves the node that computed it and travels the aisles to a neighbour that needs it
  const RUN = 26, RT = 16, runs = Array.from({ length: RUN }, () => ({ on: false })), rpts = makePoints(RUN * RT, 0.8); tray.add(rpts.pts);
  function send(n, wait) { const o = runs.find((x) => !x.on); if (!o) return; const c = n % COLS, r = Math.floor(n / COLS), c2 = clamp(c + Math.round(rand(-3, 3)), 0, COLS - 1), r2 = clamp(r + Math.round(rand(-2, 2)), 0, ROWS - 1); if (c2 === c && r2 === r) return; const lane = nodes[n].z + (r2 >= r ? 1 : -1) * PZ / 2, side = nodes[r2 * COLS + c2].x;
    const P0 = [[nodes[n].x, nodes[n].z], [nodes[n].x, lane], [side, lane], [side, nodes[r2 * COLS + c2].z]], len = P0.slice(1).map((p, i) => Math.abs(p[0] - P0[i][0]) + Math.abs(p[1] - P0[i][1])); Object.assign(o, { on: true, t: -wait, P0, len, L: len.reduce((x, y) => x + y), to: r2 * COLS + c2 }); }
  const along = (o, d) => { let k = 0; while (k < o.len.length - 1 && d > o.len[k]) d -= o.len[k++]; const f = o.len[k] ? clamp(d / o.len[k]) : 1; return [lerp(o.P0[k][0], o.P0[k + 1][0], f), lerp(o.P0[k][1], o.P0[k + 1][1], f)]; };

  /* ---- prompts: a few small dots falling straight down, and the node that takes one lights up ---- */
  const DR = 18, DT = 7, mets = Array.from({ length: DR }, () => ({ on: false })), dots = makePoints(DR * DT, 1), quad = new THREE.PlaneGeometry(1, 1, 1, 1); ball.add(dots.pts);
  const waves = []; // impacts still rippling, faintly, through the floor

  /* ---- words ---- */
  const WORDS = [...new Set(PHRASES.flat())], tile = Object.fromEntries(WORDS.map((w, i) => [w, i])), AC = 4, AR = 16, atlas = document.createElement('canvas'); atlas.width = AC * 256; atlas.height = AR * 64;
  const tex = new THREE.CanvasTexture(atlas); tex.anisotropy = 4;
  const draw = () => { const x = atlas.getContext('2d'); x.clearRect(0, 0, atlas.width, atlas.height); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '400 38px Geist, -apple-system, "Segoe UI", sans-serif'; WORDS.forEach((w, i) => x.fillText(w, (i % AC) * 256 + 128, Math.floor(i / AC) * 64 + 34)); tex.needsUpdate = true; };
  draw(); document.fonts?.ready.then(draw);
  const TK = 80, toks = Array.from({ length: TK }, () => ({ on: false })), tg = new THREE.InstancedBufferGeometry(); tg.index = quad.index; tg.setAttribute('position', quad.attributes.position); tg.setAttribute('uv', quad.attributes.uv);
  const tp = new THREE.InstancedBufferAttribute(new Float32Array(TK * 4), 4), tt = new THREE.InstancedBufferAttribute(new Float32Array(TK), 1); tg.setAttribute('aPos', tp); tg.setAttribute('aTile', tt); tg.instanceCount = TK;
  const words = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uMap: { value: tex }, uC: { value: C.white } },
    vertexShader: `attribute vec4 aPos; attribute float aTile; varying vec2 vU; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(aPos.xyz, 1.); float h = 1.75; mv.xy += vec2(position.x * h * 4., position.y * h); gl_Position = projectionMatrix * mv; vU = vec2((mod(aTile, ${AC}.) + uv.x) / ${AC}., 1. - (floor(aTile / ${AC}.) + 1. - uv.y) / ${AR}.); vA = aPos.w; }`,
    fragmentShader: 'uniform sampler2D uMap; uniform vec3 uC; varying vec2 vU; varying float vA; void main(){ float k = texture2D(uMap, vU).a * vA; if (k < .01) discard; gl_FragColor = vec4(uC, k); }' })); words.frustumCulled = false; words.renderOrder = 4; ball.add(words);

  let cur = 0, tc = 0, fall = 1.6, now = 0, lanes = [], lane = 0, below = 0, intro = 0;
  const screen = (n, y, cam) => q.set(nodes[n].x, R + y, nodes[n].z).applyMatrix4(ball.matrixWorld).project(cam);
  function launch(n, cam, force) {
    const x = screen(n, 8, cam).x; lanes = lanes.filter((l) => l.until > now);
    const side = Math.abs(x) > lane + 0.09; if (force) { toks.forEach((t) => { if (t.on && Math.abs(t.sx - x) < 0.24) t.on = false; }); mets.forEach((o) => { if (o.on && Math.abs(o.sx - x) < 0.24) o.on = false; }); }
    const quiet = !force && (!side || Math.abs(x) > 0.86 || lanes.some((l) => Math.abs(l.x - x) < 0.26)); // no clear lane for words: a prompt still lands, silently
    let h = 34; if (!side) { while (h > 8 && screen(n, h, cam).y > below - 0.06) h -= 2; if (h <= 8) return false; } // under the headline: start below it
    const o = mets.find((k) => !k.on); if (!o) return false; if (!quiet) lanes.push({ x, until: now + 4.6 });
    Object.assign(o, { on: true, n, sx: x, t: 0, h, dur: (force ? 0.7 : rand(1.1, 1.5)) * Math.sqrt(h / 34), k: force ? 0.7 : quiet ? 0.16 : 0.24, phrase: quiet ? [] : PHRASES[cur++ % PHRASES.length] }); return true;
  }
  function impact(o) {
    const n = nodes[o.n]; st[o.n].hot = Math.max(st[o.n].hot, 0.42); waves.push({ x: n.x, z: n.z, t: 0, k: o.k }); if (waves.length > 14) waves.shift();
    if (o.phrase.length) send(o.n, 0.3);
    o.phrase.forEach((w, k) => Object.assign(toks[tc++ % TK], { on: true, sx: o.sx, x: n.x, z: n.z, t: 0, delay: 0.22 + k * 0.42, tile: tile[w] }));
  }

  /* ---- peer-to-peer delivery on the globe ---- */
  const PK = 1100, TR = 4, pts = makePoints(PK * TR, 0.5); ball.add(pts.pts);
  const packs = Array.from({ length: PK }, () => ({ on: false })), ORIGIN = new THREE.Vector3(92, 72, 30); let pc = 0;
  const rot = { x: 0, y: 0, vx: 0, vy: 0 }; let hov = -1, spreading = false, idle = 2, front = 0;
  const fly = (from, to, v, col) => { for (let k = 0; k < 40; k++) { const p = packs[pc++ % PK]; if (!p.on) { Object.assign(p, { on: true, a: from, b: to, t: 0, v, col }); return true; } } return false; };
  function ship(i) {
    st.forEach((s) => { s.fill = 0; s.inbound = 0; s.next = rand(0, 0.1); }); packs.forEach((p) => { p.on = false; });
    if (i == null) { ball.updateMatrixWorld(); let best = -1e9; cs.forEach((c, k) => { const z = q.copy(c).applyMatrix4(ball.matrixWorld).z; if (z > best) { best = z; i = k; } }); }
    for (let k = 0; k < PIECES; k++) { st[i].inbound++; packs[k] = { on: true, a: -1, b: i, t: -k * 0.09, v: 1.15, col: C.white }; }
    spreading = true; front = 0; say('The origin sends the model once.');
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), nrm = new THREE.Vector3(), soft = new THREE.Vector3(0, 0, 40); let near = 0, curl = 0;
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R), at = new THREE.Vector3();
  return {
    group: ball, rot,
    drag(dx, dy) { rot.vy = dx * 4; rot.vx = dy * 3; rot.y += dx * 4; rot.x = clamp(rot.x + dy * 3, -1, 1); },
    pick(ray) {
      if (curl < 0.5) { if (!ray.ray.intersectPlane(plane, at)) return null; let id = -1, d = 40; nodes.forEach((n, i) => { const e = (n.x - at.x) ** 2 + (n.z - at.z) ** 2; if (e < d) { d = e; id = i; } }); return id < 0 ? null : { id }; }
      const h = ray.intersectObject(core, false)[0]; if (!h) return null;
      ball.worldToLocal(q.copy(h.point)); let id = 0, d = 1e9; cs.forEach((c, i) => { const e = c.distanceToSquared(q); if (e < d) { d = e; id = i; } }); return { id };
    },
    tip: () => '',
    hover(h) { hov = h ? h.id : -1; },
    click(h, cam) { if (curl < 0.5) launch(h ? h.id : 11 * COLS + 5 + Math.floor(Math.random() * 13), cam, true); else ship(h ? h.id : null); },
    // curl 0 = floor, 1 = globe
    update(dt, time, { vis, curl: cu, reduce, held, camera, keep, go }) {
      ball.visible = vis > 0.002; if (!ball.visible) return; now = time; curl = cu; const V = ease(clamp(vis)), G = clamp((cu - 0.86) / 0.14);
      ball.scale.setScalar(0.35 + 0.65 * V);
      if (!held) { rot.y += rot.vy * dt * 6 + (reduce ? 0 : dt * 0.09 * cu); rot.x += rot.vx * dt * 6; rot.x += (0.12 - rot.x) * damp(0.6, dt); }
      rot.vx *= Math.exp(-dt * 4); rot.vy *= Math.exp(-dt * 4); rot.x = clamp(rot.x, -1, 1); if (cu < 0.02) rot.y = 0; rot.y = ((rot.y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
      ball.rotation.set(rot.x * G, rot.y * ease(cu), 0);

      /* prompts keep falling while the fleet is flat */
      const rain = clamp(1 - cu * 4) * V;
      if (rain > 0.5 && !reduce) { fall -= dt; if (fall <= 0) { fall = rand(0.35, 0.8); for (let k = 0; k < 5; k++) { const n = Math.floor(Math.random() * ROWS) * COLS + Math.floor(Math.random() * COLS), s = screen(n, 0, camera); if (Math.abs(s.x) < 0.9 && s.y > -0.86 && s.y < 0.35 && launch(n, camera)) break; } } }
      near += ((hov >= 0 && cu < 0.5 ? 1 : 0) - near) * damp(5, dt); if (hov >= 0 && cu < 0.5) soft.lerp(at, damp(8, dt));
      for (let i = waves.length; i--;) { waves[i].t += dt; if (waves[i].t > 3) waves.splice(i, 1); }

      let done = 0; if (go) intro += reduce ? 9 : dt; lane = keep ? keep.x : 0; below = keep ? keep.y : 1; const flatK = clamp(1 - cu * 4) * V; tray.visible = flatK > 0.002; tEdge.material.uniforms.uK.value = tWall.material.uniforms.uK.value = flatK; aisles.material.opacity = flatK * clamp(intro / 1.6);
      runs.forEach((o, i) => { if (o.on) { o.t += dt; if (o.t * 26 > o.L) { o.on = false; const x = st[o.to]; x.hot = Math.max(x.hot, 0.5); } } for (let k = 0; k < RT; k++) { const d = o.t * 26 - k * 0.55; if (!o.on || d < 0) { rpts.off(i * RT + k); continue; } const [x, z] = along(o, d); rpts.set(i * RT + k, x, R - 0.2, z, k < 2 ? C.pale : C.accent, (1 - k / RT) ** 1.6 * 2.6 * flatK, 1.15 - k * 0.05); } }); rpts.commit();
      nodes.forEach((n, i) => {
        const s = st[i]; s.pop = Math.max(0, s.pop - dt * 2.2); s.hot = Math.max(0, s.hot - dt * (s.hot > 0.6 ? 0.6 : 0.42)); s.h += ((hov === i ? 1 : 0) - s.h) * damp(12, dt);
        if (s.fill >= 0.999) done++;
        else if (spreading && s.inbound + s.fill * PIECES < PIECES - 0.01) { s.next -= dt; if (s.next <= 0) { const have = adj[i].filter((j) => st[j].fill > 0.3); s.next = rand(0.04, 0.11); if (have.length && fly(have[Math.floor(Math.random() * have.length)], i, rand(1.7, 2.6), C.accent)) s.inbound++; } }
        const e = ease(clamp((cu - 0.22 * (n.r0 / rmax)) / 0.78)), th = n.th * e, ph = n.ph + n.dph * e;
        // bend the sheet: the same arc length, wrapped round an ever tighter circle
        const rr = e < 1e-3 ? 0 : lerp(n.r0 / (n.th * Math.max(e, 1e-3)), R, e), rad = e < 1e-3 ? n.r0 : Math.sin(th) * rr, y = e < 1e-3 ? 0 : (Math.cos(th) - 1) * rr;
        nrm.set(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); P.set(Math.cos(ph) * rad, R + y, Math.sin(ph) * rad);
        let rip = 0, ring = 0; if (e < 0.9) { for (const w of waves) { const d = Math.hypot(n.x - w.x, n.z - w.z), f = d - w.t * 34, k = Math.exp(-(f * f) / 46) * Math.exp(-w.t * 1.15) * w.k; rip += k * 3 - Math.exp(-d * d / 60) * Math.exp(-w.t * 5) * 3 * w.k; ring += k; } }
        const dd = Math.exp(-((n.x - soft.x) ** 2 + (n.z - soft.z) ** 2) / 120) * near, swell = reduce ? 0 : Math.sin(time * 0.7 + n.x * 0.05 + n.z * 0.07) * 0.32;
        s.y += ((rip + swell + dd * 2.2) * (1 - e) + (s.pop * 2.4 + s.h * 2.2) * e - s.y) * (reduce ? 1 : damp(14, dt));
        P.addScaledVector(nrm, s.y); Q.setFromUnitVectors(UP, nrm); M.compose(P, Q, S.setScalar(1 + (s.pop * 0.4 + s.h * 0.35) * e)); mesh.setMatrixAt(i, M);
        const born = clamp((intro - n.r0 / rmax * 1.5) / 0.7), first = Math.sin(Math.PI * born) * 0.4, tr = 1 - clamp(e * 5);
        if (tray.visible) { const gl = (ring * 0.32 + s.hot * 1.5 + dd * 0.35 + first * 0.5) * tr, base = (born - 1) * 0.08 + (tr - 1) * 0.09; P.toArray(tPos.array, i * 3); tPos.array[i * 3 + 1] -= 0.3; const cl = s.hot > 0.7 ? C.pale : C.accent; tGlow.array[i * 3] = cl.r * gl + base; tGlow.array[i * 3 + 1] = cl.g * gl + base; tGlow.array[i * 3 + 2] = cl.b * gl + base; }
        const flat = 0.004 + ring * 0.34 + s.hot * 2.7 + dd * 0.5 + first * 0.7, round = s.fill >= 0.999 ? 0.95 + s.pop * 4 + s.h * 2 : 0.03 + s.fill * 0.5 + s.h * 1.2;
        mesh.glow(i, e < 0.5 ? (s.hot > 0.45 ? C.pale : C.accent) : s.fill >= 0.999 ? C.accent : C.steel, lerp(flat, round, e) * V);
      }); mesh.material.mono.value = 1 - clamp(cu * 2.2); mesh.commit(); tPos.needsUpdate = tGlow.needsUpdate = true;
      core.visible = G > 0; core.scale.setScalar(Math.max(0.01, 0.9 + 0.1 * G)); lines.visible = G > 0;

      /* prompts, and their words */
      mets.forEach((o, i) => {
        if (o.on) { o.t += dt; if (o.t >= o.dur) { o.on = false; impact(o); } }
        for (let k = 0; k < DT; k++) { const u = o.on ? o.t / o.dur - k * 0.04 : -1; if (u < 0) { dots.off(i * DT + k); continue; } const n = nodes[o.n]; dots.set(i * DT + k, n.x, R + 1 + o.h * (1 - u * u), n.z, C.accent, (1 - k / DT) * Math.min(1, u * 6) * rain * 0.9, k ? 0.85 - k * 0.07 : 1.15); }
      }); dots.commit(); dots.pts.visible = rain > 0.01;
      toks.forEach((t, i) => {
        if (t.on) { t.t += dt; if (t.t > t.delay + 3) t.on = false; } const g = t.t - t.delay; if (!t.on || g < 0) { tp.array[i * 4 + 3] = 0; return; }
        const u = g / 3, y = R + 3.4 + g * 4.2; q.set(t.x, y, t.z).applyMatrix4(ball.matrixWorld).project(camera);
        const clear = keep ? (1 - clamp((q.y - keep.y + 0.07) / 0.07) * clamp((keep.x + 0.07 - Math.abs(q.x)) / 0.06)) * (1 - clamp((q.y - 0.7) / 0.14)) * (1 - clamp((Math.abs(q.x) - 0.88) / 0.05)) : 1; // never over the headline
        tp.array.set([t.x, y, t.z, Math.min(1, u * 9) * Math.min(1, (1 - u) * 2.4) * rain * clear * 0.72], i * 4); tt.array[i] = t.tile;
      }); tp.needsUpdate = tt.needsUpdate = true;

      /* the model spreading across the globe */
      if (spreading && done > 12 && !front) { front = 1; say('Every node that has pieces hands them on.'); }
      if (spreading && done === N) { spreading = false; idle = 6; say('Whole fleet warm. The origin was asked once.'); }
      if (!spreading && G >= 1 && vis > 0.9 && !reduce) { idle -= dt; if (idle <= 0) ship(null); if (Math.random() < dt * 12) { const i = Math.floor(Math.random() * N); fly(i, adj[i][0], rand(0.7, 1.1), C.accent); } }
      if (spreading && (reduce || G < 0.2)) { spreading = false; idle = 1.5; st.forEach((s) => { s.fill = 1; }); packs.forEach((p) => { p.on = false; }); }
      packs.forEach((p, i) => {
        if (p.on) { p.t += dt * p.v; if (p.t >= 1) { p.on = false; const s = st[p.b]; if (s.fill < 0.999) { s.inbound = Math.max(0, s.inbound - 1); s.fill = Math.min(1, s.fill + 1 / PIECES + 0.0001); if (s.fill >= 0.999) { s.fill = 1; s.pop = 1; } } } }
        if (p.on) { p.a < 0 ? a.copy(ORIGIN) : a.copy(cs[p.a]).setLength(R + 1.2); b.copy(cs[p.b]).setLength(R + 1.2); m.addVectors(a, b).multiplyScalar(0.5); m.setLength(p.a < 0 ? R + 36 : R + 6.5); }
        for (let k = 0; k < TR; k++) { const t = p.t - k * 0.06; if (!p.on || t < 0) { pts.off(i * TR + k); continue; } bez(a, m, b, t, q); pts.set(i * TR + k, q.x, q.y, q.z, p.col, (1 - k / TR) * 3 * V * G, (p.a < 0 ? 2.6 : 1.6) - k * 0.24); }
      }); pts.commit();
      if (lines.visible) { edges.forEach(([i, j], e) => { const f = Math.min(st[i].fill, st[j].fill), hh = Math.max(st[i].h, st[j].h), k = (0.05 + f * 0.13 + hh * 0.9 + (st[i].pop + st[j].pop) * 0.35) * V * G, cl = hh > 0.3 ? C.pale : C.accent; for (let s = 0; s < SEG * 2; s++) { const o = (e * SEG * 2 + s) * 3; lc[o] = cl.r * k; lc[o + 1] = cl.g * k; lc[o + 2] = cl.b * k; } }); lca.needsUpdate = true; }
    },
  };
}
