// 兩個地標：嘉藥校門與台南火車站。火車站的平面外框來自 OSM，立面是簡化的示意；校門外觀是示意。
import * as THREE from 'three';
import { canvasTexture, Solid, to3 } from './geometry.js';
import { gateAt } from './journey.js';
import { grounded } from './textures.js';

const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
function sign(text, width, height, { ink, paper }) {
  const map = canvasTexture(1024, Math.round((1024 * height) / width), (g) => {
    const { width: w, height: h } = g.canvas;
    g.fillStyle = paper; g.fillRect(0, 0, w, h);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${Math.min(h * 0.72, (w * 0.86) / text.length)}px ${FONT}`;
    g.fillText(text, w / 2, h * 0.53);
  }, false);
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshLambertMaterial({ map }));
}

export function addLandmarks(group, { gate, station, canopy }) {
  addGate(group, gateAt(gate));
  if (station) addStation(group, station, canopy);
}

function addGate(group, gate) {
  const origin = [gate.x, gate.y];
  const solid = new Solid(origin, grounded(new THREE.MeshLambertMaterial({ vertexColors: true })));
  const stone = new THREE.Color(0xd9d2c3);
  for (const p of gate.pillars) solid.prism(p, 0, 5.4, stone);
  for (const p of gate.walls) solid.prism(p, 0, 1.6, stone);
  // 橫樑橫跨兩支門柱
  const c = (p) => p.reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4], [0, 0]);
  const [a, b] = gate.pillars.map(c);
  const u = [Math.cos(gate.heading) * 0.55, Math.sin(gate.heading) * 0.55];
  const w = [(a[0] - b[0]) * 0.09, (a[1] - b[1]) * 0.09];
  solid.prism([[a[0] + w[0] + u[0], a[1] + w[1] + u[1]], [b[0] - w[0] + u[0], b[1] - w[1] + u[1]], [b[0] - w[0] - u[0], b[1] - w[1] - u[1]], [a[0] + w[0] - u[0], a[1] + w[1] - u[1]]], 5.4, 6.8, stone);
  group.add(solid.mesh());
  // 校名朝兩面都看得到
  for (const face of [1, -1]) {
    const s = sign('嘉南藥理大學', 7.4, 1.1, { ink: '#f6f1e2', paper: '#1f5a45' });
    s.position.set(...to3(gate.x + u[0] * 1.04 * face, gate.y + u[1] * 1.04 * face, 6.1));
    s.rotation.y = gate.heading + (face * Math.PI) / 2;
    group.add(s);
  }
}

function addStation(group, station, canopy) {
  const points = station;
  const origin = points[0];
  const cream = new THREE.Color(0xeadfc6);
  const facade = canvasTexture(256, 512, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 512);
    g.fillStyle = '#dcd6ca'; g.fillRect(0, 0, 256, 22); g.fillRect(0, 300, 256, 12);
    // 二樓的拱形高窗
    g.fillStyle = '#50636c';
    g.beginPath(); g.moveTo(70, 270); g.lineTo(70, 120); g.arc(128, 120, 58, Math.PI, 0); g.lineTo(186, 270); g.fill();
    g.fillStyle = '#e8e3d8'; g.fillRect(124, 62, 8, 208); g.fillRect(70, 118, 116, 7); g.fillRect(70, 192, 116, 6);
    g.fillStyle = '#50636c'; g.fillRect(76, 352, 104, 160); // 一樓開口
    g.fillStyle = '#e8e3d8'; g.fillRect(124, 352, 8, 160);
  });
  const walls = new Solid(origin, grounded(new THREE.MeshLambertMaterial({ map: facade, vertexColors: true })));
  walls.prism(points, 0, 10.5, cream, { cell: 5, rows: 1 });
  group.add(walls.mesh());

  // 屋簷往外凸 0.5 公尺
  const c = points.reduce((s, p) => [s[0] + p[0] / points.length, s[1] + p[1] / points.length], [0, 0]);
  const plain = new Solid(origin, grounded(new THREE.MeshLambertMaterial({ vertexColors: true })));
  plain.prism(points.map((p) => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1; return [p[0] + ((p[0] - c[0]) / d) * 0.5, p[1] + ((p[1] - c[1]) / d) * 0.5]; }), 10.5, 11.1, cream);

  // 正面是最靠近廣場（最西側）的那道牆：加車寄與站名
  const edges = points.map((p, i) => [p, points[(i + 1) % points.length]]).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 10);
  const [a, b] = edges.reduce((m, e) => (e[0][0] + e[1][0] < m[0][0] + m[1][0] ? e : m));
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const along = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let out = [along[1], -along[0]];
  if (out[0] > 0) out = [-out[0], -out[1]]; // 朝西，也就是朝廣場
  const at = (s, o) => [mid[0] + along[0] * s + out[0] * o, mid[1] + along[1] * s + out[1] * o];
  plain.prism([at(-6, 0), at(6, 0), at(6, 5), at(-6, 5)], 4, 4.6, cream);
  for (const s of [-5.4, 5.4]) plain.prism([at(s - 0.35, 4), at(s + 0.35, 4), at(s + 0.35, 4.7), at(s - 0.35, 4.7)], 0, 4, cream);
  if (canopy) plain.prism(canopy, 4.2, 4.5, new THREE.Color(0xc9cdcb), { roof: 1 });
  group.add(plain.mesh());

  const name = sign('臺南車站', 7, 1.4, { ink: '#3a3226', paper: '#eadfc6' });
  name.position.set(...to3(...at(0, 0.12), 9.4));
  name.rotation.y = Math.atan2(out[1], out[0]) + Math.PI / 2;
  group.add(name);
}
