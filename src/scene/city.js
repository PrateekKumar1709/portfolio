// Telemetry as a city at night. Every row of towers is one metric series, moving through time.
// A blade of light sweeps across: what nobody queries is levelled, what engineers act on stands taller.
import { THREE, C, clamp, ease, damp } from './kit.js';

const SX = 58, SZ = 34, PX = 0.27, PZ = 0.29, W = SX * PX, D = SZ * PZ;
const KEPT = ['GPU temperature', 'KV cache usage', 'Requests waiting', 'Time to first token', 'Power draw', 'Memory errors', 'Node readiness', 'Queue depth'], LOST = ['Duplicate scrape', 'Label nobody uses', 'Series nobody queries', 'Default exporter noise'];
const keep = Array.from({ length: SX }, (_, i) => (i % 7 === 3 ? 1 : 0));
export function makeCity(say) {
  const group = new THREE.Group(), g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(0.17, 1, 0.17); b.translate(0, 0.5, 0); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('normal', b.attributes.normal);
  const I = new Float32Array(SX * SZ * 3); for (let x = 0; x < SX; x++) for (let z = 0; z < SZ; z++) I.set([x, z, keep[x]], (x * SZ + z) * 3);
  g.setAttribute('aI', new THREE.InstancedBufferAttribute(I, 3)); g.instanceCount = SX * SZ;
  const u = { uT: { value: 0 }, uS: { value: 0 }, uV: { value: 0 }, uA: { value: C.accent }, uP: { value: C.pale }, uR: { value: C.red }, uHov: { value: -9 }, uHK: { value: 0 }, uAl: { value: new THREE.Vector3(0, 0, 9) }, uCur: { value: new THREE.Vector2(99, 99) } };
  const common = `uniform float uT, uS, uV, uHov, uHK; uniform vec3 uAl; uniform vec2 uCur;
    float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
    float n1(float s, float t){ float i = floor(t), f = fract(t); f = f * f * (3. - 2. * f); return mix(h1(s * 17.3 + i), h1(s * 17.3 + i + 1.), f); }`;
  const towers = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u,
    vertexShader: `attribute vec3 aI; ${common} varying float vY, vK, vHot, vTop, vH, vRed; varying vec3 vN;
      void main(){
        float speed = uT * 1.5, row = aI.y + floor(speed), z = (aI.y - fract(speed) - ${(SZ / 2).toFixed(1)}) * ${PZ}, x = (aI.x - ${((SX - 1) / 2).toFixed(1)}) * ${PX};
        float s = aI.x, busy = .25 + h1(s + 3.) * .9, h = (n1(s, row * .16) * .55 + n1(s + 50., row * .55) * .45); h = pow(max(h, 0.), 1.7) * 2.5 * busy + .06;
        float swept = smoothstep(-.02, .02, uS - (s + 1.) / ${(SX + 2).toFixed(1)});
        float calm = .55 + 1.75 * smoothstep(.15, .85, n1(s + 9., row * .09)) + .25 * n1(s, row * .4);
        h = mix(h, mix(.035, calm, aI.z), swept);
        float edge = smoothstep(0., 3., aI.y - fract(speed)) * smoothstep(0., 3., ${SZ}. - 1. - aI.y + fract(speed));
        float da = length(vec2(x, z) - uAl.xy), ringd = da - uAl.z * 7.; float spike = exp(-da * da * 1.6) * exp(-uAl.z * .9) * smoothstep(0., .25, uAl.z), rr = exp(-ringd * ringd * 2.6) * exp(-uAl.z * 1.3);
        h += spike * 3.6 + rr * .55 * mix(1., .4, swept);
        float dc = length(vec2(x, z) - uCur); h *= 1. + exp(-dc * dc * 1.1) * .5;
        float grow = clamp(uV * 1.9 - abs(x) * .1, 0., 1.); h *= edge * grow * grow * (3. - 2. * grow);
        vRed = clamp(spike * 2.2 + rr * 1.1, 0., 1.); vK = aI.z * swept; vHot = (1. - step(.5, abs(s - uHov))) * uHK; vY = position.y; vTop = step(.5, normal.y); vH = h; vN = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x + x, position.y * max(h, .004), position.z + z, 1.);
      }`,
    fragmentShader: `uniform vec3 uA, uP, uR; uniform float uS; varying float vY, vK, vHot, vTop, vH, vRed; varying vec3 vN;
      void main(){
        float side = .55 + .45 * abs(vN.x), lift = vY * vY;
        vec3 base = mix(vec3(.018, .024, .036), vec3(.09, .125, .19), lift) * side + vec3(.17, .22, .32) * vTop * (.4 + min(vH, 1.6) * .5);
        float win = step(.55, fract(vY * vH * 9.)) * .5 + .5;
        vec3 live = uA * (.05 + lift * .95 * win) * side + uP * vTop * 1.25;
        vec3 c = mix(base, live, vK); c = mix(c, uR * (.35 + lift * 1.3 + vTop * 1.7), vRed); c += uP * vHot * (.12 + lift * .55 + vTop * .8);
        gl_FragColor = vec4(c + .012, 1.);
      }` })); towers.frustumCulled = false; group.add(towers);

  /* the blade */
  const blade = new THREE.Mesh(new THREE.PlaneGeometry(D + 0.6, 3.6).rotateY(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: u.uA, uK: { value: 0 }, uT: u.uT }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 uA; uniform float uK, uT; varying vec2 vU; void main(){ float e = smoothstep(0., .06, vU.x) * (1. - smoothstep(.94, 1., vU.x)); float a = pow(max(0., 1. - vU.y), 2.4) * .55 + (1. - smoothstep(0., .018, vU.y)) * 5. + .06 * step(.94, fract(vU.y * 30. - uT)); gl_FragColor = vec4(uA * a * e * uK, 1.); }' })); blade.position.y = 1.8; group.add(blade);
  const plane = new THREE.Plane(UP, 0), at = new THREE.Vector3(); let hov = -1, sweep = 0, manual = 0, alert = null, auto = 2.5, clean = false;
  const raise = (x, z) => { if (u.uAl.value.z < 1.6) return; u.uAl.value.set(x, z, 0); alert = 0; say('A GPU error spikes in one cluster.'); };
  return {
    group, raise,
    pick(ray) { group.updateMatrixWorld(); const inv = m4.copy(group.matrixWorld).invert(), r = ray.ray.clone().applyMatrix4(inv), p = r.intersectPlane(plane, at); if (!p || Math.abs(p.x) > W / 2 || Math.abs(p.z) > D / 2) return null; return { id: Math.round(p.x / PX + (SX - 1) / 2), x: p.x, z: p.z }; },
    tip(h) { const s = h.id, cut = (s + 1) / (SX + 2) < sweep, name = keep[s] ? KEPT[Math.floor(s / 7) % KEPT.length] : LOST[s % LOST.length]; return cut ? `${name}. ${keep[s] ? 'Kept, because people act on it.' : 'Dropped before it is stored.'}` : name; },
    hover(h) { hov = h ? h.id : -1; if (h) u.uCur.value.set(h.x, h.z); else u.uCur.value.set(99, 99); }, click(h) { if (h) raise(h.x, h.z); else raise((Math.random() - 0.5) * W * 0.6, (Math.random() - 0.3) * D * 0.5); }, again() { manual = -0.12; say('Everything every exporter sends.'); },
    update(dt, time, { vis, p, reduce }) {
      group.visible = vis > 0.002; if (!group.visible) return; const V = ease(vis);
      const want = reduce ? 1.05 : clamp((p - 0.06) / 0.62) * 1.08; if (manual !== 0) { manual = Math.min(1.08, manual + dt * 0.3); sweep = manual; if (manual >= 1.08) { manual = 0; say('What is left is the signal.'); } if (want < 1) manual = manual >= want ? 0 : manual; } else sweep += (want - sweep) * damp(5, dt);
      u.uT.value = time; u.uV.value = vis; u.uS.value = sweep; u.uHov.value = hov; u.uHK.value += ((hov >= 0 ? 1 : 0) - u.uHK.value) * damp(9, dt); u.uAl.value.z += dt;
      if (sweep > 0.98 !== clean) { clean = !clean; say(clean ? 'The sweep keeps what engineers act on. What is left is the signal.' : 'Each row of towers is a metric. Most of them, nobody reads.'); }
      if (!reduce && vis > 0.9 && clean && alert === null) { auto -= dt; if (auto <= 0) { auto = 7; raise((3 + 7 * (3 + Math.floor(Math.random() * 4)) - (SX - 1) / 2) * PX, (Math.random() - 0.2) * D * 0.45); } } else if (!clean) auto = 2.5;
      if (alert !== null) { alert += dt; if (alert > 1.6) { alert = null; say('One pipeline, one alert, sent to the engineer who can act on it.'); } }
      blade.position.x = (sweep * (SX + 2) - 1 - (SX - 1) / 2) * PX; blade.material.uniforms.uK.value = V * clamp(sweep * 12) * clamp((1.05 - sweep) * 14); if (!reduce) group.rotation.y = Math.sin(time * 0.1) * 0.09;
    },
  };
}
const UP = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4();
