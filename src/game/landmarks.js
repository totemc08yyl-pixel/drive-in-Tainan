// 嘉藥校門和台南火車站旁的頂棚。校門外觀是示意。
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

export function addLandmarks(group, { gate, canopy }) {
  addGate(group, gateAt(gate));
  if (canopy) addCanopy(group, canopy);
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

// 車站旁邊候車走廊的平頂棚，車站本身在 station.js
function addCanopy(group, canopy) {
  const roof = new Solid(canopy[0], grounded(new THREE.MeshLambertMaterial({ vertexColors: true })));
  roof.prism(canopy, 4.2, 4.5, new THREE.Color(0xc9cdcb), { roof: 1 });
  group.add(roof.mesh());
}
