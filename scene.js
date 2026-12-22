// 3D cheezein: bade cards ka stack aur dabbon ka gol chart.
// Dono sirf tab draw karte hain jab kuch hil raha ho, taake phone garam na ho.
import * as THREE from "three";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (from, to, dt, speed) => from + (to - from) * (1 - Math.exp(-dt * speed));

function stage(canvas, { distance, height, rest }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 40);
  const group = new THREE.Group();
  scene.add(group);
  const s = { scene, group, tick: () => false, wake, tilt: { x: rest.x, y: rest.y } };
  let raf = 0, last = 0, drag = null;
  group.rotation.set(rest.x, rest.y, 0);

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    let moving = s.tick(dt, now);
    const r = group.rotation;
    r.x = calm ? s.tilt.x : ease(r.x, s.tilt.x, dt, 9);
    r.y = calm ? s.tilt.y : ease(r.y, s.tilt.y, dt, 9);
    if (Math.abs(r.x - s.tilt.x) + Math.abs(r.y - s.tilt.y) > 0.001) moving = true;
    renderer.render(scene, camera);
    if (moving && !document.hidden) wake(); else last = 0;
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }

  // Ungli se jhukao, chhorne par wapas apni jagah.
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    s.tilt.y = Math.max(-0.75, Math.min(0.75, rest.y + (e.clientX - drag.x) * 0.006));
    s.tilt.x = Math.max(-0.9, Math.min(0.5, rest.x + (e.clientY - drag.y) * 0.005));
    wake();
  });
  const end = () => { drag = null; s.tilt.x = rest.x; s.tilt.y = rest.y; wake(); };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  document.addEventListener("visibilitychange", () => { last = 0; if (!document.hidden) wake(); });
  new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, height, distance * Math.max(1, 1.02 / camera.aspect));
    camera.lookAt(0, height, 0);
    camera.updateProjectionMatrix(); wake();
  }).observe(canvas);
  return s;
}

const W = 3.5, H = 2.16, PX = 1024, PY = Math.round(PX * H / W);
function roundRect(r = 0.17) {
  const x = -W / 2, y = -H / 2, s = new THREE.Shape();
  s.moveTo(x + r, y); s.lineTo(x + W - r, y); s.quadraticCurveTo(x + W, y, x + W, y + r);
  s.lineTo(x + W, y + H - r); s.quadraticCurveTo(x + W, y + H, x + W - r, y + H);
  s.lineTo(x + r, y + H); s.quadraticCurveTo(x, y + H, x, y + H - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
const FONT = "Saira, sans-serif";

// Saamne bada card: kitna paisa baaki hai. Peeche har dabbe ka apna card.
export function createDeck(canvas) {
  const s = stage(canvas, { distance: 9.5, height: -0.12, rest: { x: 0.06, y: -0.24 } });
  s.scene.environmentIntensity = 0.4;
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-4, 5, 6);
  const blue = new THREE.PointLight(0x2f86ff, 40, 14); blue.position.set(3.4, -1.5, 3);
  s.scene.add(key, blue);

  const slab = new THREE.ExtrudeGeometry(roundRect(), { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 14 });
  const sheet = new THREE.ShapeGeometry(roundRect(), 14), pos = sheet.attributes.position, uv = sheet.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / W + 0.5, pos.getY(i) / H + 0.5);
  const rim = new THREE.MeshStandardMaterial({ color: 0x9fb2d0, metalness: 1, roughness: 0.25 });

  function makeCard(shine) {
    const ink = document.createElement("canvas"); ink.width = PX; ink.height = PY;
    const tex = new THREE.CanvasTexture(ink); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const g = new THREE.Group();
    const face = new THREE.Mesh(sheet, new THREE.MeshPhysicalMaterial({
      color: 0x060b18, metalness: 0.5, roughness: shine ? 0.36 : 0.75, clearcoat: shine ? 1 : 0, clearcoatRoughness: 0.12,
      iridescence: shine, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 520], emissive: 0xffffff, emissiveMap: tex,
    }));
    face.position.z = 0.064;
    g.add(new THREE.Mesh(slab, rim), face);
    return { g, c: ink.getContext("2d"), tex };
  }

  const front = makeCard(0.3);
  s.group.add(front.g);
  let back = [], data = { left: 0, income: 0, items: [], format: String, title: "", note: "" }, shown = 0, from = 0, count = 1, open = 0, spin = 1, sign = "";

  function paintFront() {
    const { c, tex } = front, d = data, f = d.income > 0 ? Math.max(0, Math.min(1, shown / d.income)) : 0;
    const tint = shown < 0 || f < 0.15 ? "#ff5a62" : f < 0.3 ? "#ffb02e" : "#3d8fff";
    const bg = c.createLinearGradient(0, 0, PX, PY);
    bg.addColorStop(0, "#173a86"); bg.addColorStop(0.45, "#0a1838"); bg.addColorStop(1, "#050a18");
    c.fillStyle = bg; c.fillRect(0, 0, PX, PY);
    // Halki lehrein, asli card ki chhapai ki tarah.
    c.lineWidth = 2;
    for (let i = 0; i < 15; i++) {
      c.strokeStyle = `rgba(110,170,255,${0.05 + i * 0.008})`; c.beginPath();
      for (let x = 0; x <= PX; x += 32) c.lineTo(x, 330 + i * 21 + Math.sin(x / 170 + i * 0.27) * (46 + i * 3));
      c.stroke();
    }
    c.textBaseline = "alphabetic"; c.textAlign = "left";
    const chip = c.createLinearGradient(64, 60, 170, 140);
    chip.addColorStop(0, "#ffe6a3"); chip.addColorStop(1, "#c98e2c");
    c.fillStyle = chip; c.beginPath(); c.roundRect(64, 62, 104, 78, 16); c.fill();
    c.strokeStyle = "#8a5d14"; c.lineWidth = 3; c.beginPath();
    c.moveTo(64, 101); c.lineTo(100, 101); c.moveTo(132, 101); c.lineTo(168, 101); c.roundRect(100, 80, 32, 42, 8); c.stroke();
    c.textAlign = "right"; c.fillStyle = "#c4d6f7"; c.font = `600 38px ${FONT}`; c.fillText(d.title, PX - 64, 114);
    c.textAlign = "left"; c.font = `500 38px ${FONT}`; c.fillText("Money left", 64, 292);
    const text = d.format(count === 1 ? shown : Math.round(shown));
    let size = 132; c.font = `700 ${size}px ${FONT}`;
    while (c.measureText(text).width > PX - 128 && size > 50) c.font = `700 ${size -= 6}px ${FONT}`;
    c.fillStyle = shown < 0 ? "#ff7a80" : "#ffffff"; c.fillText(text, 60, 418);
    c.fillStyle = "#1d2d52"; c.beginPath(); c.roundRect(64, 482, PX - 128, 22, 11); c.fill();
    if (f > 0) { c.fillStyle = tint; c.beginPath(); c.roundRect(64, 482, Math.max(22, (PX - 128) * f), 22, 11); c.fill(); }
    c.fillStyle = "#c4d6f7"; c.font = `500 34px ${FONT}`; c.fillText(d.note, 64, 562);
    tex.needsUpdate = true;
  }
  function paintBack(card, item) {
    const { c, tex } = card, bg = c.createLinearGradient(0, 0, PX, 0);
    bg.addColorStop(0, item.color); bg.addColorStop(1, item.dark);
    c.fillStyle = bg; c.fillRect(0, 0, PX, PY);
    c.fillStyle = "#fff"; c.textBaseline = "middle"; c.font = `650 46px ${FONT}`; c.textAlign = "right";
    c.fillText(item.text, PX - 52, 62);
    const room = PX - 140 - c.measureText(item.text).width; c.textAlign = "left";
    let name = item.name; while (c.measureText(name).width > room && name.length > 3) name = name.slice(0, -2) + "…";
    c.fillText(name, 52, 62);
    tex.needsUpdate = true;
  }
  const paintAll = () => { paintFront(); back.forEach((b, i) => paintBack(b, data.items[i])); s.wake(); };
  document.fonts?.load(`700 60px Saira`).then(paintAll).catch(() => {});

  s.tick = (dt) => {
    if (calm) { count = open = spin = 1; shown = data.left; }
    if (count < 1) { count = Math.min(1, count + dt / 0.9); shown = from + (data.left - from) * (1 - (1 - count) ** 3); if (count === 1) shown = data.left; paintFront(); }
    open = Math.min(1, open + dt / 1.1); spin = Math.min(1, spin + dt / 1.25);
    const n = back.length, lift = 0.42, drop = -(n * lift) / 2;
    front.g.position.y = drop;
    const e = 1 - (1 - spin) ** 4;
    front.g.rotation.y = (e - 1) * Math.PI * 2;
    front.g.position.z = 0.35 + Math.sin(e * Math.PI) * 1.2; // ghoomte waqt aage aata hai
    back.forEach(({ g }, i) => {
      const t = Math.max(0, Math.min(1, open * 1.5 - i * 0.13)), k = t === 0 ? 0 : 1 + 1.9 * (t - 1) ** 3 + 0.9 * (t - 1) ** 2;
      g.position.set(0, drop + (i + 1) * lift * k, -(i + 1) * 0.3);
      g.rotation.x = -0.05 * (i + 1) * k;
    });
    return count < 1 || open < 1 || spin < 1;
  };
  return {
    set(next) {
      const now = JSON.stringify([next.left, next.income, next.items, next.title, next.note]);
      if (now === sign) return;
      const first = !sign; sign = now;
      if (first || next.left !== data.left) { from = shown; count = 0; spin = 0; }
      if (first || next.items.length !== back.length) open = 0;
      data = next;
      while (back.length < next.items.length) { const card = makeCard(0); s.group.add(card.g); back.push(card); }
      while (back.length > next.items.length) { const { g, tex } = back.pop(); s.group.remove(g); g.children[1].material.dispose(); tex.dispose(); }
      paintAll();
    },
  };
}

export function createDonut(canvas) {
  const s = stage(canvas, { distance: 7.4, height: 0, rest: { x: -0.62, y: 0 } });
  s.scene.environmentIntensity = 0.28;
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-5, 6, 3);
  s.scene.add(key);
  let parts = [], t = 1;
  function arc(a0, a1) {
    const sh = new THREE.Shape(), R = 1.6, r = 1.02;
    sh.absarc(0, 0, R, a0, a1, false); sh.absarc(0, 0, r, a1, a0, true); sh.closePath();
    return new THREE.ExtrudeGeometry(sh, { depth: 0.42, curveSegments: 48, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 3 });
  }
  s.tick = (dt) => {
    t = calm ? 1 : Math.min(1, t + dt / 0.9);
    const k = 1 - (1 - t) ** 3;
    s.group.children.forEach((g, i) => {
      const own = Math.max(0, Math.min(1, k * 1.6 - i * 0.12));
      g.scale.z = 0.05 + own * 0.95; // hissay baari baari upar uthte hain
    });
    s.group.rotation.z = (1 - k) * -1.6;
    return t < 1;
  };
  return {
    set(list) { // [{ value, color }]
      const sign = JSON.stringify(list);
      if (sign === parts) return s.wake();
      parts = sign; t = 0;
      for (const g of [...s.group.children]) { g.geometry.dispose(); g.material.dispose(); s.group.remove(g); }
      const total = list.reduce((a, x) => a + x.value, 0), gap = list.length > 1 ? 0.05 : 0;
      let a = Math.PI / 2;
      for (const x of list) {
        const w = x.value / total * Math.PI * 2, d = Math.min(gap, w * 0.3);
        s.group.add(new THREE.Mesh(arc(a - w + d / 2, a - d / 2 - (list.length > 1 ? 0 : 0.0001)), new THREE.MeshPhysicalMaterial({ color: x.color, roughness: 0.45, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.3 })));
        a -= w;
      }
      s.wake();
    },
  };
}
