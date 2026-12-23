// Routing as light in fibre. Random: a tangle, and most prompts land where their prefix is not cached.
// Prefix-aware: every prompt with the same prefix leaves the router in one beam, to the pod that holds it.
import { THREE, C, GROUPS, instances, glowMaterial, box, merge, clamp, ease, rand, damp } from './kit.js';

const F = 1300, SEG = 84, PODS = 4, CC = 12, CR = 5, X0 = -7.4, XR = -2.2, X1 = 6.4;
export function makeFibres(say) {
  const group = new THREE.Group();
  const home = [0, 1, 2, 3].map((k) => new THREE.Vector3(X1, (1.5 - k) * 2.35, (k % 2 ? 1 : -1) * 0.9));
  const pods = home.map((p, k) => ({ k, p, up: true, live: 1, h: 0, hit: 0 }));
  const dest = home.map((p) => p.clone()), alt = home.map((p) => p.clone()), serves = [0, 1, 2, 3];

  const g = new THREE.InstancedBufferGeometry(), t = new Float32Array(SEG); for (let i = 0; i < SEG; i++) t[i] = i / (SEG - 1);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEG * 3), 3)); g.setAttribute('aT', new THREE.BufferAttribute(t, 1));
  const A = new Float32Array(F * 4), B = new Float32Array(F * 4), D = new Float32Array(F * 4);
  for (let i = 0; i < F; i++) {
    const gr = i % 4, r = Math.floor(Math.random() * 4), an = rand(0, 6.283), ra = Math.sqrt(Math.random());
    A.set([gr, r, Math.random(), rand(0.16, 0.34)], i * 4);                                    // prefix, random pod, phase, speed
    B.set([Math.cos(an) * ra * 4.6, Math.sin(an) * ra * 3.2, rand(0, 6.283), Math.sqrt(Math.random())], i * 4); // where the prompt starts, twist, radius in the beam
    D.set([rand(-1, 1), rand(-0.42, 0.42), rand(-1, 1), rand(-1, 1)], i * 4);                   // where it lands on the pod, how it strays
  }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('aD', new THREE.InstancedBufferAttribute(D, 4)); g.instanceCount = F;
  const u = { uT: { value: 0 }, uMix: { value: 0 }, uV: { value: 0 }, uDest: { value: dest }, uAlt: { value: alt }, uCol: { value: GROUPS }, uRed: { value: C.red }, uHov: { value: -1 }, uHK: { value: 0 }, uBurst: { value: 9 }, uFocus: { value: new THREE.Vector3(99, 99, 99) }, uServes: { value: [0, 1, 2, 3] } };
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: `attribute float aT; attribute vec4 aA, aB, aD; uniform float uT, uMix, uV, uHov, uHK, uBurst; uniform vec3 uDest[4], uAlt[4], uCol[4], uRed; varying vec3 vC;
      vec3 cub(vec3 a, vec3 b, vec3 c, vec3 d, float t){ float u = 1. - t; return u*u*u*a + 3.*u*u*t*b + 3.*u*t*t*c + t*t*t*d; }
      void main(){
        int gr = int(aA.x + .5), rd = int(aA.y + .5);
        float late = clamp(uMix * 1.6 - aA.z * .6, 0., 1.); late = late * late * (3. - 2. * late);   // fibres let go one after another
        vec3 S = vec3(${X0.toFixed(1)}, aB.x, aB.y);
        float an = aB.z + uT * .12, qa = (float(gr) + .5) * 1.5708 + (aB.w - .5) * 1.3;
        float ang = mix(an, qa, late), rr = mix(1.15 * aB.w, .35 + .5 * aB.w, late);
        vec3 K = vec3(${XR.toFixed(1)}, cos(ang) * rr, sin(ang) * rr);
        vec3 good = uDest[gr] + vec3(-.75, aD.y * 1.5, aD.x * .95), bad = uAlt[rd] + vec3(-.75, aD.y * 1.7, aD.x * 1.1), E = mix(bad, good, late);
        vec3 p; float t = aT;
        if (t < .42) { float s = t / .42; p = cub(S, S + vec3(2.6, 0., 0.), K - vec3(2.4, 0., 0.), K, s); }
        else { float s = (t - .42) / .58; vec3 stray = vec3(0., aD.z * 5.2, aD.w * 4.4) * (1. - late);
          vec3 tight = mix(K, vec3(K.x, uDest[gr].y * .62, uDest[gr].z * .6) + vec3(0., cos(aB.z) * .2 * aB.w, sin(aB.z) * .2 * aB.w), .0);
          vec3 c1 = tight + vec3(3.1, 0., 0.) + stray, c2 = mix(E - vec3(3.6, 0., 0.) - stray * .9, vec3(${(X1 - 4).toFixed(1)}, uDest[gr].y + cos(aB.z) * .16 * aB.w, uDest[gr].z + sin(aB.z) * .16 * aB.w), late);
          p = cub(K, c1, c2, E, s); }
        p.yz += vec2(sin(uT * .7 + aB.z + t * 7.), cos(uT * .6 + aB.z * 2. + t * 6.)) * .09 * sin(3.1416 * t) * (1.4 - late);
        float head = fract(uT * aA.w + aA.z), d = head - t; d += step(d, 0.);
        float pulse = exp(-d * 9.) , wave = exp(-pow((t - uBurst * .9) * 7., 2.)) * step(uBurst, 1.4);
        float miss = (gr == rd ? 0. : 1.) * (1. - late), past = smoothstep(.42, .5, t);
        vec3 col = mix(uCol[gr], uRed, miss * past * .72);
        float focus = mix(1., abs(float(gr) - uHov) < .5 ? 2.2 : .18, uHK * late);
        vC = col * (.05 + pulse * (.85 - .35 * miss * past) + wave * 1.8) * focus * uV * smoothstep(.0, .3, t) * (gr == 2 ? .62 : 1.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.); }' });
  const lines = new THREE.Line(g, mat); lines.frustumCulled = false; group.add(lines);

  /* the router: one ring everything passes through */
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.05, 16, 120).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c6d2e6', metalness: 1, roughness: 0.16 })); ring.position.x = XR; group.add(ring);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.012, 8, 120).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.accent.clone().multiplyScalar(2.2), transparent: true })); halo.position.x = XR; group.add(halo);
  /* pods: a wall of cache cells, coloured by whose prefix they hold */
  const cell = merge([box(0.12, 0.27, 0.2, 0, 0, 0, 0x1a2538, 1)]), cells = instances(cell, glowMaterial({ metalness: 0.3, roughness: 0.5 }), PODS * CC * CR);
  const slab = instances(merge([box(0.16, 1.86, 3.1, 0.16, 0, 0, 0x4b586c, 0, 0.06), box(0.05, 1.9, 0.05, 0.02, 0, 1.56, 0x0a0d12, 1), box(0.05, 1.9, 0.05, 0.02, 0, -1.56, 0x0a0d12, 1), box(0.05, 0.05, 3.14, 0.02, 0.94, 0, 0x0a0d12, 1), box(0.05, 0.05, 3.14, 0.02, -0.94, 0, 0x0a0d12, 1)]), glowMaterial({ metalness: 0.9, roughness: 0.25 }), PODS);
  group.add(cells, slab);
  const own = new Int8Array(PODS * CC * CR), wait = new Float32Array(own.length), fresh = new Float32Array(own.length); own.forEach((_, i) => { own[i] = Math.floor(Math.random() * 4); });
  const LUM = [1.25, 0.6, 0.4, 0.95]; let hov = -1, policy = null, mix = 0, told = '', hold = 0, auto = 3.5, turn = 1;
  const tell = (x) => { if (x !== told) { told = x; say(x); } };
  const alive = () => pods.filter((p) => p.up);
  function reroute() { serves.forEach((_, gr) => { if (pods[gr].up) serves[gr] = gr; else if (!pods[serves[gr]].up) serves[gr] = alive()[gr % alive().length].k; }); }
  function toggle(k) {
    const p = pods[k]; if (p.up && alive().length === 1) { say('That is the last pod standing.'); return; }
    p.up = !p.up; reroute(); told = ''; hold = 3; auto = 6.5; say(p.up ? 'Pod back. Its beam swings home.' : 'Pod down. Its whole beam moves to one other pod, so the cache warms there once.');
  }
  return {
    group, toggle, get mode() { return policy ?? (mix > 0.5 ? 'prefix' : 'random'); },
    policy(x) { policy = x; }, burst() { u.uBurst.value = 0; }, fail() { const d = pods.find((p) => !p.up); toggle(d ? d.k : 1); }, isDown: () => pods.some((p) => !p.up),
    pick(ray) { const h = ray.intersectObjects([slab, cells], false)[0]; return h ? { id: h.object === slab ? h.instanceId : Math.floor(h.instanceId / (CC * CR)) } : null; },
    tip: () => '', hover(h) { hov = h ? h.id : -1; }, click(h) { if (h) toggle(h.id); else this.burst(); },
    update(dt, time, { vis, p, reduce }) {
      group.visible = vis > 0.002; if (!group.visible) return; const V = ease(vis);
      const want = policy ? (policy === 'prefix' ? 1 : 0) : p > 0.3 || reduce ? 1 : 0; // scrolling untangles it, unless the visitor chose
      mix += clamp(want - mix, -dt / 1.9, dt / 1.9); if (reduce) mix = want;
      // once it settles, lose a pod now and then and bring it back: the beam moves as one
      if (!reduce && vis > 0.9) { const d = pods.find((x) => !x.up); if (d || mix >= 1) { auto -= dt; if (auto <= 0) toggle(d ? d.k : turn++ % PODS); } else auto = 3.5; }
      hold -= dt; if (hold <= 0 && !pods.some((x) => !x.up)) tell(want ? 'Prefix-aware routing. Each prefix leaves in one beam, to the pod that already holds it.' : 'Random routing. Red fibres are cache misses: the prefix has to be computed again.');
      u.uT.value = time; u.uMix.value = mix; u.uV.value = V; u.uBurst.value += dt * 0.8;
      if (hov >= 0) u.uHov.value = serves.indexOf(hov) >= 0 ? serves.indexOf(hov) : hov; u.uHK.value += ((hov >= 0 && pods[hov].up ? 1 : 0) - u.uHK.value) * damp(7, dt);
      serves.forEach((to, gr) => { const shared = serves.filter((x) => x === to).length > 1; a.copy(home[to]); if (shared) a.y += gr === to ? 0.36 : -0.36; dest[gr].lerp(a, damp(2.6, dt)); });
      pods.forEach((x, k) => { const to = x.up ? k : alive()[k % alive().length].k; alt[k].lerp(home[to], damp(2.6, dt)); });
      ring.scale.setScalar(Math.max(0.01, V)); halo.scale.setScalar(V * (1 + 0.04 * Math.sin(time * 3))); halo.material.opacity = V; ring.rotation.x = time * 0.2;
      pods.forEach((x, k) => {
        x.live += ((x.up ? 1 : 0) - x.live) * damp(4, dt); x.h += ((hov === k ? 1 : 0) - x.h) * damp(10, dt); const inn = ease(clamp(vis * 1.7 - k * 0.18)), X = x.p.x + (1 - inn) * 9 + (1 - x.live) * 0.9 - x.h * 0.25;
        slab.put(k, X, x.p.y, x.p.z); slab.glow(k, x.up ? C.accent : C.red, (x.up ? 0.5 + x.h * 2 : 0.9) * V);
        const held = serves.map((to, gr) => (to === k ? gr : -1)).filter((gr) => gr >= 0);
        for (let c = 0; c < CC; c++) for (let r = 0; r < CR; r++) {
          const i = (k * CC + c) * CR + r; wait[i] -= dt; fresh[i] = Math.max(0, fresh[i] - dt * 1.5);
          if (wait[i] <= 0) { wait[i] = rand(0.15, 1.1); if (mix < 0.55) { own[i] = Math.floor(Math.random() * 4); fresh[i] = 1; } else { const g2 = held.length ? held[r < CR / 2 ? 0 : held.length - 1] : -1; if (g2 >= 0 && own[i] !== g2) { own[i] = g2; fresh[i] = 1; } else if (Math.random() < 0.3) fresh[i] = 0.7; } }
          const bad = mix < 0.55 && fresh[i] > 0.5 && (i * 7) % 3 === 0; cells.put(i, X - 0.02 - fresh[i] * 0.12, x.p.y + (r - (CR - 1) / 2) * 0.35, x.p.z + (c - (CC - 1) / 2) * 0.245);
          cells.glow(i, bad ? C.red : GROUPS[own[i]], (bad ? 1.3 : (0.55 + fresh[i] * 1.5) * LUM[own[i]]) * x.live * V);
        }
      }); slab.commit(); cells.commit();
    },
  };
}
const a = new THREE.Vector3();
