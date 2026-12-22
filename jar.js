// 3D bachat ka jar. Sirf tab draw karta hai jab kuch hil raha ho, taake phone garam na ho.
import * as THREE from "three";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

const MAX = 77, PER_LAYER = 7;

export function createJar(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  camera.position.set(0, 2.5, 6.6);
  camera.lookAt(0, 1.12, 0);
  const key = new THREE.DirectionalLight(0xffe2ae, 2.2);
  key.position.set(3, 5, 4);
  scene.add(key);

  const jar = new THREE.Group();
  scene.add(jar);

  const profile = [[0, 0], [0.98, 0], [1.1, 0.08], [1.14, 0.25], [1.14, 1.65], [1.06, 1.9], [0.86, 2.06], [0.84, 2.2], [0.93, 2.24], [0.93, 2.32], [0.85, 2.34]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const glassGeo = new THREE.LatheGeometry(profile, 72);
  const glass = (side, opacity) => new THREE.MeshPhysicalMaterial({
    color: 0xbfeee6, roughness: 0.04, metalness: 0, transparent: true, opacity,
    envMapIntensity: 1.5, clearcoat: 1, side, depthWrite: false,
  });
  // Kinaron par roshni: asli sheesha beech mein saaf aur kinare par chamakta hai.
  const rim = new THREE.Mesh(glassGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
    vertexShader: "varying vec3 n; varying vec3 v; void main(){ vec4 p = modelViewMatrix * vec4(position,1.); n = normalize(normalMatrix*normal); v = normalize(-p.xyz); gl_Position = projectionMatrix*p; }",
    fragmentShader: "varying vec3 n; varying vec3 v; void main(){ float r = pow(1. - abs(dot(normalize(n), normalize(v))), 2.6); float s = smoothstep(.965, .99, dot(normalize(n), normalize(vec3(-.62, .12, .78)))) * .32; gl_FragColor = vec4(vec3(.72,.95,.92) * (r*.75 + s), (r*.75 + s) * .6); }",
  }));
  rim.renderOrder = 3;
  const back = new THREE.Mesh(glassGeo, glass(THREE.BackSide, 0.07));
  const front = new THREE.Mesh(glassGeo, glass(THREE.FrontSide, 0.06));
  back.renderOrder = 0; front.renderOrder = 2;
  jar.add(back, front, rim);

  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.89, 0.045, 12, 72),
    new THREE.MeshStandardMaterial({ color: 0xe9b44c, metalness: 0.9, roughness: 0.25 }));
  band.rotation.x = Math.PI / 2; band.position.y = 2.13;
  jar.add(band);

  const coinGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.075, 36);
  const coins = new THREE.InstancedMesh(coinGeo,
    new THREE.MeshStandardMaterial({ color: 0xf0b63f, metalness: 0.95, roughness: 0.27 }), MAX);
  coins.renderOrder = 1; coins.frustumCulled = false;
  jar.add(coins);

  // Har sikke ki jagah pehle se tay hai, lekin thori be-tarteeb taake asli lage.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const slots = Array.from({ length: MAX }, (_, i) => {
    const layer = Math.floor(i / PER_LAYER), n = i % PER_LAYER;
    const a = (n / 6) * Math.PI * 2 + layer * 0.52 + rnd() * 0.25, r = n === 6 ? rnd() * 0.12 : 0.67 + rnd() * 0.06;
    return {
      x: Math.cos(a) * r, z: Math.sin(a) * r, y: 0.09 + layer * 0.142 + rnd() * 0.05,
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.5, rnd() * 6, (rnd() - 0.5) * 0.5)),
      spin: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
      tint: 0.86 + rnd() * 0.2,
    };
  });
  slots.forEach((s, i) => coins.setColorAt(i, new THREE.Color(s.tint, s.tint * 0.99, s.tint * 0.95)));

  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DROP = 620, GAP = 38;
  let shown = 0, drops = new Map(), vel = 0, raf = 0, last = 0, dragging = false;
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);

  function frame(now) {
    raf = 0;
    const dt = Math.min(50, now - (last || now)); last = now;
    let moving = false;
    for (let i = 0; i < shown; i++) {
      const s = slots[i], t0 = drops.get(i);
      let y = s.y; q.copy(s.q);
      if (t0 !== undefined) {
        const t = (now - t0) / DROP;
        if (t >= 1) drops.delete(i);
        else {
          moving = true;
          const k = Math.max(0, t);
          const fall = k < 0.72 ? 1 - (k / 0.72) ** 2 : 0.07 * Math.sin(((k - 0.72) / 0.28) * Math.PI);
          y = s.y + fall * (3.5 - s.y);
          q.multiply(new THREE.Quaternion().setFromAxisAngle(s.spin, (1 - k) * 7));
        }
      }
      // Jar ke munh se guzarte waqt sikka beech mein rahe.
      const squeeze = y > 1.7 ? Math.max(0.3, 1 - (y - 1.7) * 1.4) : 1;
      p.set(s.x * squeeze, y, s.z * squeeze);
      coins.setMatrixAt(i, m.compose(p, q, one));
    }
    coins.count = shown;
    coins.instanceMatrix.needsUpdate = true;
    if (!dragging && Math.abs(vel) > 0.00002) { jar.rotation.y += vel * dt; vel *= 0.95 ** (dt / 16); moving = true; }
    renderer.render(scene, camera);
    if (moving && !document.hidden) wake();
  }
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };

  let x0 = 0, tPrev = 0;
  canvas.addEventListener("pointerdown", (e) => { dragging = true; x0 = e.clientX; tPrev = e.timeStamp; vel = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const d = (e.clientX - x0) * 0.011, dt = Math.max(8, e.timeStamp - tPrev);
    jar.rotation.y += d; vel = d / dt; x0 = e.clientX; tPrev = e.timeStamp; wake();
  });
  const end = () => { dragging = false; last = 0; if (calm) vel = 0; wake(); };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);

  new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); wake();
  }).observe(canvas);
  document.addEventListener("visibilitychange", () => { last = 0; if (!document.hidden) wake(); });

  return {
    // fraction: 0 se 1 tak, jar kitna bhara ho
    fill(fraction) {
      const f = Math.max(0, Math.min(1, fraction || 0));
      const want = f > 0 ? Math.max(1, Math.round(f * MAX)) : 0;
      if (want === shown) return;
      const now = performance.now();
      if (!calm) for (let i = shown; i < want; i++) drops.set(i, now + (i - shown) * GAP);
      if (!calm && want > shown) vel = 0.0011;
      shown = want; last = 0; wake();
    },
  };
}
