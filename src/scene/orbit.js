// GPU health as an orbit. A faulty node is pulled out of the ring and through a scanning gate.
// A stuck one comes out working and rejoins. A broken one comes apart, and a repaired node takes its place.
import { THREE, C, instances, glowMaterial, tileGeometry, box, makePoints, clamp, ease, easeOut, lerp, rand, damp, bez } from './kit.js';

const N = 54, RA = 7.3, SH = 8, MAXB = 6;
export function makeOrbit(say) {
  const group = new THREE.Group(), tilt = new THREE.Group(); group.add(tilt);
  const tiles = instances(tileGeometry(), glowMaterial({ metalness: 0.82, roughness: 0.28 }), N); tilt.add(tiles);
  const st = Array.from({ length: N }, (_, i) => ({ i, a: (i / N) * Math.PI * 2, r: RA + (i % 3 - 1) * 0.62, y: rand(-0.12, 0.12), s: 'ok', t: 0, h: 0, bad: false, glow: 0, wob: rand(0, 6) }));
  /* dust, so the ring reads as one body */
  const DN = 1700, dust = makePoints(DN, 0.09), dd = Array.from({ length: DN }, () => ({ a: rand(0, 6.283), r: RA + (Math.random() + Math.random() - 1) * 2.1, y: (Math.random() - 0.5) * 0.35, v: rand(0.06, 0.1), k: rand(0.12, 0.6) })); tilt.add(dust.pts);
  /* the gate */
  const gate = new THREE.Group(); tilt.add(gate); gate.position.y = 0.9;
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.1, 20, 140), new THREE.MeshStandardMaterial({ color: '#c6d2e6', metalness: 1, roughness: 0.16 })); gate.add(hoop);
  const teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.22, 0.3), new THREE.MeshBasicMaterial({ color: 0xffffff }), 48), tm = new THREE.Matrix4(), tc = new THREE.Color(); gate.add(teeth);
  const film = new THREE.Mesh(new THREE.CircleGeometry(2.0, 96), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: C.accent }, uT: { value: 0 }, uK: { value: 0 }, uHit: { value: 9 }, uHC: { value: C.accent.clone() } }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uC, uHC; uniform float uT, uK, uHit; varying vec2 vP; void main(){ float r = length(vP) / 2., an = atan(vP.y, vP.x);
      float rim = pow(r, 6.) * .9, web = pow(.5 + .5 * sin(r * 34. - uT * 3.2), 10.) * .16, swirl = pow(.5 + .5 * sin(an * 3. + r * 7. - uT * 1.6), 5.) * .1 * r; float d = r - uHit * 1.1; float hit = exp(-d * d * 60.) * exp(-uHit * 1.6);
      gl_FragColor = vec4((uC * (rim + web + swirl + .025) + uHC * hit * 3.4) * uK, 1.); }` })); gate.add(film);
  /* shards */
  const SN = MAXB * SH, shards = instances(box(1.2, 0.5, 1.6, 0, 0, 0, 0x33435e, 1), glowMaterial({ metalness: 0.7, roughness: 0.35 }), SN), sh = Array.from({ length: SN }, () => ({ t: 9, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3() })); tilt.add(shards); let sc = 0;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), slot = new THREE.Vector3(), c1 = new THREE.Vector3(), IN = new THREE.Vector3(0, 0.9, -1.6), OUT = new THREE.Vector3(0, 0.9, 1.6), SCALE = 0.17;
  let spin = 0, hov = -1, clock = 0.4, flip = 0;
  const active = () => st.filter((s) => s.s !== 'ok').length;
  const fault = (i, asked) => { const s = st[i]; if (s.s !== 'ok') return false; s.s = 'flag'; s.t = 0; s.bad = flip++ % 2 === 1; s.asked = asked; if (asked) say('Flagged. Pulling it out of the ring for diagnostics.'); return true; };
  const slotOf = (s, out) => { const a = s.a + spin; return out.set(Math.cos(a) * s.r, s.y + Math.sin(a * 3 + s.wob) * 0.07, Math.sin(a) * s.r); };
  return {
    group,
    pick(ray) { const h = ray.intersectObject(tiles, false)[0]; return h && st[h.instanceId].s === 'ok' ? { id: h.instanceId } : null; }, tip: () => '', hover(h) { hov = h ? h.id : -1; },
    click(h) { if (h) fault(h.id, true); else for (let k = 0, n = 0; k < 40 && n < 4; k++) if (fault(Math.floor(Math.random() * N), n === 0)) n++; },
    update(dt, time, { vis, reduce }) {
      group.visible = vis > 0.002; if (!group.visible) return; const V = ease(vis); if (!reduce) spin += dt * 0.085; tilt.rotation.set(0.16, 0, 0.09);
      if (!reduce && vis > 0.8) { clock -= dt; if (clock <= 0) { clock = rand(1.5, 2.4); if (active() < 4) { // take the next one coming round the back
        const c = st.filter((s) => s.s === 'ok' && Math.sin(s.a + spin) < -0.55); if (c.length) fault(c[Math.floor(Math.random() * c.length)].i, !st.some((s) => s.asked)); } } }
      const fu = film.material.uniforms; fu.uT.value = time; fu.uK.value = V; fu.uHit.value += dt; hoop.rotation.z = time * 0.1; gate.scale.setScalar(Math.max(0.01, V)); gate.rotation.y = 0;
      for (let k = 0; k < 48; k++) { const a = (k / 48) * Math.PI * 2 + time * 0.12, on = Math.pow(0.5 + 0.5 * Math.sin(a * 2 - time * 2.2), 8); tm.makeRotationZ(a - Math.PI / 2).setPosition(Math.cos(a) * 2.34, Math.sin(a) * 2.34, 0); teeth.setMatrixAt(k, tm); teeth.setColorAt(k, tc.copy(C.accent).multiplyScalar(0.25 + on * 2.6)); } teeth.instanceMatrix.needsUpdate = teeth.instanceColor.needsUpdate = true;
      st.forEach((s, i) => {
        s.h += ((hov === i ? 1 : 0) - s.h) * damp(12, dt); s.glow = Math.max(0, s.glow - dt); slotOf(s, slot); if (s.s !== 'ok') s.t += dt; let col = C.accent, k = 0.75 + s.h * 2.4 + s.glow * 4, sc2 = SCALE * (1 + s.h * 0.25);
        const inn = ease(clamp(vis * 2 - (i / N))); const a = s.a + spin; Q.setFromEuler(E.set(0.12, -a, 0.18 + s.h * 0.2, 'YXZ')); P.copy(slot);
        const flick = 0.55 + 0.45 * Math.sin(time * 24 + i) * Math.sin(time * 9.7);
        if (s.s === 'flag') { col = C.red; k = 2.6 * flick; if (s.t > 0.8) { s.s = 'pull'; s.t = 0; s.from = slot.clone(); s.q = Q.clone(); } }
        else if (s.s === 'pull') { const u = clamp(s.t / 1.5), e = ease(u); c1.set(s.from.x * 0.35, 2.6, -5.4); bez(s.from, c1, IN, e, P); Q2.setFromEuler(E.set(Math.PI / 2, 0, 0)); Q.copy(s.q).slerp(Q2, e); col = C.red; k = 2.2 * flick; if (u >= 1) { s.s = 'scan'; s.t = 0; fu.uHit.value = 0; fu.uHC.value.copy(C.accent); } }
        else if (s.s === 'scan') { const u = clamp(s.t / 1.1); P.lerpVectors(IN, OUT, u); Q.setFromEuler(E.set(Math.PI / 2, 0, 0)); const past = P.z > 0; col = past && !s.bad ? C.pale : past ? C.red : C.accent; k = past ? 4 : 1.2 + u * 4; if (u >= 0.5 && !s.said) { s.said = true; fu.uHit.value = 0; fu.uHC.value.copy(s.bad ? C.red : C.pale); }
          if (u >= 1) { s.said = false; s.t = 0; if (s.bad) { s.s = 'gone'; if (s.asked) say('Hardware fault. Taken out for repair.'); for (let c = 0; c < SH; c++) { const x = sh[sc++ % SN]; x.t = 0; x.p.set(((c % 4) - 1.5) * 0.2, 0.9 + ((c >> 2) - 0.5) * 0.26, 1.7); x.v.set(x.p.x * 5 + rand(-0.6, 0.6), rand(0.4, 2.6), rand(1.6, 4)); x.w.set(rand(-5, 5), rand(-5, 5), rand(-5, 5)); x.q.copy(Q); } } else { s.s = 'back'; if (s.asked) say('It was only stuck. Rebooted and back in the ring.'); } } }
        else if (s.s === 'back') { const u = clamp(s.t / 1.7), e = ease(u); c1.set(slot.x * 0.4, 3.2, 6.2); bez(OUT, c1, slot, e, P); Q2.setFromEuler(E.set(Math.PI / 2, 0, 0)); Q2.slerp(Q, e); Q.copy(Q2); col = C.pale; k = lerp(4, 1.4, e); if (u >= 1) { s.s = 'ok'; s.glow = 1; s.asked = false; } }
        else if (s.s === 'gone') { sc2 = 0; if (s.t > 3.2) { s.s = 'new'; s.t = 0; } }
        else if (s.s === 'new') { const u = clamp(s.t / 1.3), e = easeOut(u); P.y += (1 - e) * 5; sc2 *= e; col = C.pale; k = 3 * (1 - u) + 0.8; if (u >= 1) { s.s = 'ok'; s.glow = 0.7; s.asked = false; } }
        if (s.s === 'ok' || s.s === 'flag') P.multiplyScalar(1 + (1 - inn) * 1.4); M.compose(P, Q, S.setScalar(sc2 * Math.max(0.001, inn))); tiles.setMatrixAt(i, M); tiles.glow(i, col, k * V);
      }); tiles.commit();
      sh.forEach((x, i) => { x.t += dt; const u = x.t / 2.4; if (u < 1) { x.v.y -= 6.5 * dt; x.p.addScaledVector(x.v, dt); Q2.setFromEuler(E.set(x.w.x * dt, x.w.y * dt, x.w.z * dt)); x.q.multiply(Q2); } M.compose(x.p, x.q, S.setScalar(u < 1 ? SCALE * (1 - u * u) : 0)); shards.setMatrixAt(i, M); shards.glow(i, C.red, u < 1 ? 3.4 * (1 - u) * V : 0); }); shards.commit();
      dd.forEach((d, i) => { const a = d.a + time * d.v, tw = 1 + (1 - V) * 0.8; dust.set(i, Math.cos(a) * d.r * tw, d.y, Math.sin(a) * d.r * tw, C.accent, d.k * V * 1.5, 0.9); }); dust.commit();
    },
  };
}
