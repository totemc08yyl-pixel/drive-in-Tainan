// 把鐵路畫出來：道碴和鐵軌、高架橋、電桿電線、平交道柵欄、月台和火車。火車外觀是簡化的，沒有商標。
import * as THREE from 'three';
import { canvasTexture, Flat, to3 } from './geometry.js';
import { at, fuse, rod, roundBox } from './shapes.js';
import { platformMesh } from './platforms.js';
import { pairs } from './tiles.js';
import { TRAINS } from './trains.js';

const CELL = 250;
const TOP = { stone: 0.012, rail: 0.17, flush: 0.05 };
const GAUGE = { tra: 0.55, hsr: 0.74, sugar: 0.4 };

const sleepers = () => canvasTexture(256, 256, (g) => {
  g.fillStyle = '#7d766c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const v = 84 + Math.random() * 78; g.fillStyle = `rgb(${v},${v * 0.95},${v * 0.87})`; g.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 4, 3 + Math.random() * 4); }
  for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(40,36,32,.5)'; g.fillRect(36, i * 64 + 17, 184, 32); g.fillStyle = '#a9a69c'; g.fillRect(40, i * 64 + 20, 176, 24); }
});

// ---------- 車廂 ----------
// 斷面繞一圈：v 從左下經過車頂到右下。貼圖上半是中間車廂，下半是車頭
function paintTrain(kind, glow) {
  const hsr = kind === 'hsr';
  return canvasTexture(1024, 640, (g) => {
    g.fillStyle = glow ? '#000' : '#8d9497'; g.fillRect(0, 0, 1024, 640);
    // 車頭正面
    if (hsr) { if (!glow) { g.fillStyle = '#f1f0ec'; g.fillRect(0, 512, 128, 128); } } else {
      if (!glow) { g.fillStyle = '#e8b93a'; g.fillRect(0, 512, 128, 128); g.fillStyle = '#2c5f9e'; g.fillRect(0, 606, 128, 12); g.fillStyle = '#3a3e41'; g.fillRect(0, 618, 128, 22); g.fillStyle = '#14181a'; g.beginPath(); g.roundRect(14, 522, 100, 46, 8); g.fill(); }
      g.fillStyle = glow ? '#fff6dd' : '#fbf8ee'; for (const x of [14, 92]) { g.beginPath(); g.roundRect(x, 582, 22, 14, 4); g.fill(); }
    }
    const band = (y0, v, h, color) => { g.fillStyle = color; for (const f of [v, 1 - v - h]) g.fillRect(0, y0 + f * 256, 1024, h * 256); };
    for (const [y0, nose] of [[0, false], [256, true]]) {
      if (!glow) {
        g.fillStyle = hsr ? '#f1f0ec' : '#eceeee'; g.fillRect(0, y0, 1024, 256);
        g.fillStyle = hsr ? '#dcdcd8' : '#b9bfc2'; g.fillRect(0, y0 + 256 * 0.36, 1024, 256 * 0.28); // 車頂
        band(y0, 0, 0.05, '#4a4e51');
        if (hsr) { band(y0, 0.13, 0.022, '#d9662b'); band(y0, 0.152, 0.008, '#2a2b2d'); } else { band(y0, 0.05, 0.075, '#2c5f9e'); band(y0, 0.125, 0.015, '#e8b93a'); }
      }
      // 窗戶和車門
      const last = nose ? (hsr ? 560 : 800) : 1010;
      const win = (x, w, h0, h1, color) => { g.fillStyle = color; for (const f of [h0, 1 - h1]) g.fillRect(x, y0 + f * 256, w, (h1 - h0) * 256); };
      const doors = hsr ? [20] : [150, 490, 830];
      for (let x = 20; x < last; x += hsr ? 42 : 56) {
        if (doors.some((d) => x + 46 > d && x < d + 62)) continue;
        win(x, hsr ? 26 : 46, 0.19, hsr ? 0.255 : 0.275, glow ? '#ffdf9e' : '#2b3338');
      }
      for (const d of doors) if (d < last - 40) { if (!glow) { win(d, 56, 0.06, 0.3, '#c9cecf'); win(d + 27, 2, 0.06, 0.3, '#6d7477'); } win(d + 6, 18, 0.18, 0.27, glow ? '#ffdf9e' : '#2b3338'); win(d + 32, 18, 0.18, 0.27, glow ? '#ffdf9e' : '#2b3338'); }
      if (nose) {
        // 擋風玻璃和車頭燈
        if (!glow) {
          if (!hsr) { g.fillStyle = '#e8b93a'; g.fillRect(974, y0, 50, 256); }
          g.fillStyle = '#16191b'; if (hsr) { g.beginPath(); g.ellipse(868, y0 + 128, 50, 27, 0, 0, 7); g.fill(); }
        }
        g.fillStyle = glow ? '#fff6dd' : '#f7f4e8';
        if (hsr) for (const v of [0.24, 0.76]) g.fillRect(940, y0 + v * 256 - 5, 42, 10);
      }
    }
  }, false);
}
function carShape(kind, head) {
  const { length, width } = TRAINS[kind];
  const L = length - 0.5;
  const hsr = kind === 'hsr';
  const [w, low, tall] = [width / 2, 0.55, hsr ? 3.65 : 3.75];
  const side = [[-w * 0.9, low], [-w, low + 0.35], [-w, low + 1.2], [-w * 0.985, low + 2.1], [-w * 0.9, tall - 0.45], [-w * 0.62, tall - 0.08], [-w * 0.3, tall]];
  const ring = [...side, [0, tall + 0.03], ...side.map(([z, y]) => [-z, y]).reverse()];
  const cut = [[-L / 2, 1, 1]];
  if (!head) cut.push([L / 2, 1, 1]);
  else if (hsr) for (const [s, a, b] of [[0.28, 1, 1], [0.34, 0.985, 0.95], [0.39, 0.95, 0.8], [0.43, 0.88, 0.6], [0.465, 0.74, 0.42], [0.49, 0.5, 0.27], [0.5, 0.26, 0.16]]) cut.push([s * L, a, b]);
  else cut.push([L / 2 - 0.75, 1, 1], [L / 2 - 0.35, 0.96, 0.96], [L / 2 - 0.08, 0.88, 0.88], [L / 2, 0.8, 0.8]);
  const [pos, uv, index] = [[], [], []];
  const m = ring.length;
  let sum = [0];
  for (let j = 1; j < m; j++) sum.push(sum[j - 1] + Math.hypot(ring[j][0] - ring[j - 1][0], ring[j][1] - ring[j - 1][1]));
  sum = sum.map((v) => v / sum.at(-1));
  for (const [x, a, b] of cut) ring.forEach(([z, y], j) => { pos.push(x, low + (y - low) * b, z * a); uv.push(0.003 + (x / L + 0.5) * 0.994, 1 - ((head ? 0.5 : 0) + 0.004 + sum[j] * 0.492) * 0.8); });
  for (let i = 0; i + 1 < cut.length; i++) for (let j = 0; j + 1 < m; j++) { const [a, b, c, d] = [i * m + j, i * m + j + 1, (i + 1) * m + j, (i + 1) * m + j + 1]; index.push(a, d, c, a, b, d); }
  // 兩端封起來
  for (const [i, flip] of [[0, true], [cut.length - 1, false]]) {
    const face = head && !flip;
    const mid = pos.length / 3;
    const point = (z, y) => { pos.push(cut[i][0], low + (y - low) * cut[i][2], z * cut[i][1]); if (face) uv.push(((z / w + 1) / 2) * 0.125, 1 - (512 + (1 - (y - low) / (tall - low)) * 126) / 640); else uv.push(0.5, 1 - 560 / 640); };
    point(0, (tall + low) / 2);
    for (const [z, y] of ring) point(z, y);
    for (let j = 0; j < m; j++) { const [a, b] = [mid + 1 + j, mid + 1 + ((j + 1) % m)]; index.push(...(flip ? [mid, b, a] : [mid, a, b])); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const bogie = () => {
  const parts = [[at(roundBox(2.6, 0.45, 2.2, 0.1, 1), 0, 0.62, 0), 0x2a2d2f]];
  for (const x of [-0.95, 0.95]) for (const z of [-0.62, 0.62]) parts.push([at(new THREE.CylinderGeometry(0.43, 0.43, 0.13, 14).rotateX(Math.PI / 2), x, 0.6, z), 0x45494b]);
  return fuse(parts);
};

// ---------- 平交道 ----------
const postShape = () => {
  const parts = [[rod([0, 0, 0], [0, 3.1, 0], 0.06, 8), 0xd9d9d2], [at(roundBox(0.5, 1, 0.5, 0.06, 1), 0, 0.5, 0.45), 0xcfd2cf]];
  // 紅白交叉的警示牌
  for (const a of [0.7, -0.7]) { parts.push([at(new THREE.BoxGeometry(0.04, 0.17, 1.25), -0.08, 2.75, 0, { rx: a }), 0xf2f2ee]); for (const k of [-0.42, 0, 0.42]) parts.push([at(new THREE.BoxGeometry(0.05, 0.172, 0.2), -0.08, 2.75 + k * -Math.sin(a), k * Math.cos(a), { rx: a }), 0xc4302b]); }
  parts.push([at(new THREE.BoxGeometry(0.06, 0.34, 0.95), -0.06, 2.05, 0), 0x1d1f20]);
  return fuse(parts);
};
const armShape = () => fuse(Array.from({ length: 10 }, (_, i) => [at(new THREE.BoxGeometry(0.05, 0.09, 0.1), 0, 0, i * 0.1 + 0.05), i % 2 ? 0xf4f4f0 : 0xd0332c]));

export class RailScene {
  constructor(parent, rail, looks, { small = false, sight = 600 } = {}) {
    Object.assign(this, { parent, rail, looks, small, sight, cells: new Map(), at: null });
    this.stone = new THREE.MeshLambertMaterial({ map: sleepers(), polygonOffset: true, polygonOffsetFactor: -3.5, polygonOffsetUnits: -14 });
    this.steel = new THREE.MeshStandardMaterial({ color: 0x8d8f92, roughness: 0.35, metalness: 0.7 });
    this.wire = new THREE.LineBasicMaterial({ color: 0x3a3d40, transparent: true, opacity: 0.75 });
    this.#sort();
    const inst = (geometry, material, cap, cast = true) => { const m = new THREE.InstancedMesh(geometry, material, cap); Object.assign(m, { count: 0, frustumCulled: false, castShadow: cast && !small, receiveShadow: !small }); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(m); return m; };
    const vertex = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.masts = inst(fuse([[rod([0, 0, 0], [0, 7.3, 0], 0.11, 7), 0x8f9698], [rod([0, 6.6, 0], [2.75, 6.6, 0], 0.035, 5), 0x6c7275], [rod([0, 5.7, 0], [2.75, 5.35, 0], 0.03, 5), 0x6c7275], [rod([0, 5.7, 0], [1.9, 6.6, 0], 0.025, 5), 0x6c7275]]), vertex, small ? 50 : 110);
    this.piers = inst(fuse([[at(new THREE.BoxGeometry(1, 1, 1), 0, -0.5, 0), 0xb0b0a9]]), vertex, small ? 50 : 110);
    this.posts = inst(postShape(), vertex, 16);
    this.arms = inst(armShape(), vertex, 16);
    this.lamps = inst(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 14).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false }), 32, false);
    this.lamps.setColorAt(0, new THREE.Color());
    this.bogies = inst(bogie(), vertex, 48);
    this.trains = Object.fromEntries(['tra', 'hsr'].map((kind) => {
      const material = new THREE.MeshStandardMaterial({ map: paintTrain(kind, false), emissiveMap: paintTrain(kind, true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.32, metalness: 0.25 });
      return [kind, { material, head: inst(carShape(kind, true), material, 8), mid: inst(carShape(kind, false), material, 30) }];
    }));
  }

  setNight(k) { for (const t of Object.values(this.trains)) t.material.emissiveIntensity = 0.08 + k * 1.1; }

  // 先把軌道、月台分到 250 公尺的方格，開到附近才建模型
  #sort() {
    this.parts = new Map();
    const cell = (x, y) => { const k = `${Math.floor(x / CELL)}_${Math.floor(y / CELL)}`; if (!this.parts.has(k)) this.parts.set(k, { lines: [], platforms: [], portals: [], gates: [] }); return this.parts.get(k); };
    for (const l of this.rail.data.lines) {
      let run = null;
      for (let i = 3; i < l.p.length; i += 3) {
        const home = cell((l.p[i] + l.p[i - 3]) / 2, (l.p[i + 1] + l.p[i - 2]) / 2);
        if (run?.home !== home) { run = { home, k: l.k, main: l.m, from: Math.max(0, i - 6), pts: [] }; for (let j = i - 3; j < i; j += 3) run.pts.push(l.p.slice(j, j + 3)); run.before = i >= 6 ? l.p.slice(i - 6, i - 3) : null; home.lines.push(run); }
        run.pts.push(l.p.slice(i, i + 3));
        run.after = i + 3 < l.p.length ? l.p.slice(i + 3, i + 6) : null;
      }
    }
    for (const p of this.rail.data.platforms) cell(p.p[0], p.p[1]).platforms.push(p);
    for (const p of this.rail.data.portals) cell(p[0], p[1]).portals.push(p);
    for (const g of this.rail.gates) cell(g.x, g.y).gates.push(g);
  }

  #build(key, part) {
    const [i, j] = key.split('_').map(Number);
    const origin = [(i + 0.5) * CELL, (j + 0.5) * CELL];
    const group = new THREE.Group();
    const [stone, steel, deck, wires] = [{ pos: [], uv: [] }, [], [], []];
    const v = (x, y, h) => to3(x - origin[0], y - origin[1], h);
    const quad = (list, a, b, c, d) => list.push(...a, ...b, ...c, ...a, ...c, ...d);
    const gates = this.rail.gates.filter((g) => Math.abs(g.x - origin[0]) + Math.abs(g.y - origin[1]) < CELL * 2);
    for (const l of part.lines) {
      const pts = l.pts;
      const n = pts.length;
      // 每一點的橫向方向取前後平均，轉彎才接得起來
      const norm = pts.map((_, k) => { const a = pts[k - 1] ?? l.before ?? pts[k]; const b = pts[k + 1] ?? l.after ?? pts[k]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]; });
      const off = (k, w, h) => v(pts[k][0] + norm[k][0] * w, pts[k][1] + norm[k][1] * w, pts[k][2] + h);
      const gauge = GAUGE[l.k];
      let s = 0;
      for (let k = 1; k < n; k++) {
        const d = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
        const high = Math.max(pts[k][2], pts[k - 1][2]) > 0.3;
        const W = l.k === 'sugar' ? 1.1 : 1.65;
        const lift = high ? 0.06 : TOP.stone;
        const [a, b, c, e] = [off(k - 1, W, lift), off(k - 1, -W, lift), off(k, -W, lift), off(k, W, lift)];
        quad(stone.pos, a, b, c, e);
        const [t0, t1] = [s / 2.4, (s + d) / 2.4];
        stone.uv.push(0, t0, 1, t0, 1, t1, 0, t0, 1, t1, 0, t1);
        s += d;
        const mid = [(pts[k][0] + pts[k - 1][0]) / 2, (pts[k][1] + pts[k - 1][1]) / 2];
        const flush = !high && gates.some((g) => Math.hypot(g.x - mid[0], g.y - mid[1]) < g.r + 4);
        const top = high ? 0.22 : flush ? TOP.flush : TOP.rail;
        for (const side of [gauge, -gauge]) {
          quad(steel, off(k - 1, side + 0.045, top), off(k - 1, side - 0.045, top), off(k, side - 0.045, top), off(k, side + 0.045, top));
          if (!flush && !this.small) for (const w of [0.045, -0.045]) { const q = [off(k - 1, side + w, top), off(k - 1, side + w, 0.02), off(k, side + w, 0.02), off(k, side + w, top)]; quad(steel, ...(w > 0 ? q.reverse() : q)); }
        }
        if (high) {
          // 橋面、側牆；高度低的地方一路做到地面
          const half = l.k === 'hsr' ? 2.5 : 2.3;
          const low = (m) => (pts[m][2] < 3.4 ? -pts[m][2] : -1.5);
          for (const w of [1, -1]) {
            quad(deck, off(k - 1, half * w, 0.75), off(k - 1, half * w, low(k - 1)), off(k, half * w, low(k)), off(k, half * w, 0.75));
            quad(deck, off(k - 1, (half - 0.18) * w, 0.75), off(k - 1, (half - 0.18) * w, 0), off(k, (half - 0.18) * w, 0), off(k, (half - 0.18) * w, 0.75));
            quad(deck, off(k - 1, half * w, 0.75), off(k - 1, (half - 0.18) * w, 0.75), off(k, (half - 0.18) * w, 0.75), off(k, half * w, 0.75));
          }
          quad(deck, off(k - 1, half, 0.02), off(k - 1, -half, 0.02), off(k, -half, 0.02), off(k, half, 0.02));
          quad(deck, off(k - 1, half, -1.5), off(k - 1, -half, -1.5), off(k, -half, -1.5), off(k, half, -1.5));
        }
        if (l.main && l.k !== 'sugar') { wires.push(...off(k - 1, 0, 5.35), ...off(k, 0, 5.35), ...off(k - 1, 0, 6.6), ...off(k, 0, 6.6)); }
      }
    }
    for (const p of part.platforms) {
      let q = pairs(p.p);
      if (p.line) { const u = Math.atan2(q.at(-1)[1] - q[0][1], q.at(-1)[0] - q[0][0]); const o = [-Math.sin(u) * 1.6, Math.cos(u) * 1.6]; q = [...q.map((a) => [a[0] + o[0], a[1] + o[1]]), ...[...q].reverse().map((a) => [a[0] - o[0], a[1] - o[1]])]; }
      const flat = new Flat(origin, p.z + 0.95, this.looks.pavement);
      flat.polygon(q);
      const top = flat.mesh();
      if (top) group.add(top);
      q.forEach((a, k) => { const b = q[(k + 1) % q.length]; quad(deck, v(...a, p.z + 0.95), v(...a, p.z), v(...b, p.z), v(...b, p.z + 0.95)); });
    }
    // 雨棚、座椅、警示線和高架月台的柱子
    const extra = { pos: [], color: [] };
    for (const p of part.platforms) { const m = platformMesh(p, v); for (const a of m.pos) extra.pos.push(a); for (const a of m.color) extra.color.push(a); }
    if (extra.pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(extra.pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(extra.color, 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, (this.fittings ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 })));
      m.castShadow = !this.small;
      m.receiveShadow = true;
      group.add(m);
    }
    for (const [x, y, a] of part.portals) {
      // 隧道口：水泥框和黑色的洞
      const m = new THREE.Mesh(fuse([[at(new THREE.BoxGeometry(9, 1.2, 6.6), 3.9, 6.4, 0), 0xa5a59e], [at(new THREE.BoxGeometry(9, 6, 0.7), 3.9, 3, 2.95), 0xa5a59e], [at(new THREE.BoxGeometry(9, 6, 0.7), 3.9, 3, -2.95), 0xa5a59e], [at(new THREE.BoxGeometry(0.4, 5.9, 5.4), 8, 2.95, 0), 0x0c0d0e]]), this.masts.material);
      m.position.set(...v(x, y, 0));
      m.rotation.y = a;
      group.add(m);
    }
    const add = (list, material, line) => {
      if (!list.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
      if (!line) g.computeVertexNormals();
      const m = line ? new THREE.LineSegments(g, material) : new THREE.Mesh(g, material);
      m.receiveShadow = !line && list !== deck;
      m.castShadow = list === deck && !this.small;
      group.add(m);
      return g;
    };
    add(stone.pos, this.stone)?.setAttribute('uv', new THREE.Float32BufferAttribute(stone.uv, 2));
    add(steel, this.steel);
    add(deck, this.looks.concrete);
    add(wires, this.wire, true);
    // 平交道前的停止線
    const white = new Flat(origin, 0.055, this.looks.white);
    for (const g of part.gates) if (g.live) for (const w of [1, -1]) {
      const c = [g.x - Math.cos(g.a) * (g.r + 0.6) * w, g.y - Math.sin(g.a) * (g.r + 0.6) * w];
      const r = [Math.sin(g.a) * w, -Math.cos(g.a) * w];
      const from = g.h > 2.5 ? 0.15 : -g.h + 0.5;
      white.ribbon([[c[0] + r[0] * from, c[1] + r[1] * from], [c[0] + r[0] * (g.h - 0.5), c[1] + r[1] * (g.h - 0.5)]], 0.2);
    }
    const line = white.mesh();
    if (line) { line.position.set(0, 0, 0); group.add(line); }
    group.position.set(...to3(...origin));
    for (const m of group.children) if (m.material === this.looks.pavement || m.material === this.looks.white) m.position.set(0, 0, 0);
    this.parent.add(group);
    return group;
  }

  update(x, y, t) {
    if (!this.at || Math.hypot(x - this.at[0], y - this.at[1]) > 20) {
      this.at = [x, y];
      const reach = this.sight + 120;
      const far = (k) => { const [i, j] = k.split('_').map(Number); return Math.hypot(Math.max(i * CELL - x, 0, x - (i + 1) * CELL), Math.max(j * CELL - y, 0, y - (j + 1) * CELL)); };
      this.todo = [];
      for (const [k, part] of this.parts) { const d = far(k); if (d < reach && !this.cells.has(k)) this.todo.push([d, k, part]); }
      this.todo.sort((a, b) => b[0] - a[0]);
      for (const [k, g] of this.cells) if (far(k) > reach + 250) { g.removeFromParent(); g.traverse((m) => m.geometry?.dispose()); this.cells.delete(k); }
      this.#place(x, y);
    }
    // 一幀最多建一格，開車時才不會停頓
    const next = this.todo.pop();
    if (next && !this.cells.has(next[1])) this.cells.set(next[1], this.#build(next[1], next[2]));
    this.#gates(x, y, t);
    this.#trains();
  }
  get settled() { return !this.todo?.length; }

  #place(x, y) {
    const pose = new THREE.Object3D();
    const pick = (list, cap, far) => { const out = []; for (const m of list) { const d = Math.abs(m[0] - x) + Math.abs(m[1] - y); if (d < far) out.push([d, m]); } return out.sort((a, b) => a[0] - b[0]).slice(0, cap).map((o) => o[1]); };
    const far = this.sight * 1.1;
    const masts = pick(this.rail.data.masts, this.masts.instanceMatrix.count, far);
    masts.forEach(([mx, my, z, a], i) => { pose.position.set(...to3(mx, my, z)); pose.rotation.set(0, a, 0); pose.scale.setScalar(1); pose.updateMatrix(); this.masts.setMatrixAt(i, pose.matrix); });
    this.masts.count = masts.length;
    const piers = pick(this.rail.data.piers, this.piers.instanceMatrix.count, far);
    piers.forEach(([px, py, z, a], i) => { pose.position.set(...to3(px, py, z - 1.45)); pose.rotation.set(0, a, 0); pose.scale.set(1.7, z - 1.4, 2.5); pose.updateMatrix(); this.piers.setMatrixAt(i, pose.matrix); });
    this.piers.count = piers.length;
    for (const m of [this.masts, this.piers]) m.instanceMatrix.needsUpdate = true;
    this.nearGates = this.rail.gates.filter((g) => Math.hypot(g.x - x, g.y - y) < 320).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, 8);
  }

  #gates(x, y, t) {
    const pose = new THREE.Object3D();
    pose.rotation.order = 'YXZ';
    const color = new THREE.Color();
    let [n, lamp, arm] = [0, 0, 0];
    for (const g of this.nearGates ?? []) for (const w of [1, -1]) {
      const a = w > 0 ? g.a : g.a + Math.PI;
      const side = g.h + 0.75;
      const [px, py] = [g.x - Math.cos(a) * g.r + Math.sin(a) * side, g.y - Math.sin(a) * g.r - Math.cos(a) * side];
      // 立在路的右側，正面朝來車
      pose.position.set(...to3(px, py, 0)); pose.rotation.set(0, a, 0); pose.scale.setScalar(1); pose.updateMatrix();
      this.posts.setMatrixAt(n++, pose.matrix);
      for (const k of [0, 1]) {
        const on = g.closed && Math.floor(t * 2.4) % 2 === k;
        const z = (k ? 0.3 : -0.3);
        const q = to3(px - Math.cos(a) * 0.1 - Math.sin(a) * z * -1, py - Math.sin(a) * 0.1 + Math.cos(a) * z * -1, 2.05);
        pose.position.set(...q); pose.updateMatrix();
        this.lamps.setMatrixAt(lamp, pose.matrix);
        this.lamps.setColorAt(lamp++, color.setRGB(on ? 2.2 : 0.16, on ? 0.12 : 0.02, on ? 0.08 : 0.02));
      }
      if (!g.live) continue;
      const long = g.h > 2.5 ? g.h + 0.5 : g.h * 2 + 0.3;
      pose.position.set(...to3(px, py, 1.05));
      pose.rotation.set((1 - g.shut) * 1.35, a + Math.PI, 0);
      pose.scale.set(1, 1, long); pose.updateMatrix();
      this.arms.setMatrixAt(arm++, pose.matrix);
    }
    this.posts.count = n; this.lamps.count = lamp; this.arms.count = arm;
    for (const m of [this.posts, this.lamps, this.arms]) m.instanceMatrix.needsUpdate = true;
    if (lamp) this.lamps.instanceColor.needsUpdate = true;
  }

  #trains() {
    const pose = new THREE.Object3D();
    pose.rotation.order = 'YXZ';
    const n = { tra: [0, 0], hsr: [0, 0] };
    let b = 0;
    for (const t of this.rail.trains) for (const c of t.cars) {
      const set = this.trains[t.kind];
      const flip = c.end < 0 ? Math.PI : 0;
      pose.position.set(...to3(c.x, c.y, c.z + 0.1));
      pose.rotation.set(0, c.heading + flip, c.tilt * (flip ? -1 : 1));
      pose.scale.setScalar(1); pose.updateMatrix();
      const mesh = c.end ? set.head : set.mid;
      const i = n[t.kind][c.end ? 0 : 1]++;
      if (i < mesh.instanceMatrix.count) mesh.setMatrixAt(i, pose.matrix);
      for (const s of [0.34, -0.34]) { if (b >= this.bogies.instanceMatrix.count) break; const d = s * t.spec.length; pose.position.set(...to3(c.x + Math.cos(c.heading) * d, c.y + Math.sin(c.heading) * d, c.z + 0.1 + Math.sin(c.tilt) * d)); pose.updateMatrix(); this.bogies.setMatrixAt(b++, pose.matrix); }
    }
    this.bogies.count = b;
    this.bogies.instanceMatrix.needsUpdate = true;
    for (const k of ['tra', 'hsr']) { const s = this.trains[k]; s.head.count = Math.min(8, n[k][0]); s.mid.count = Math.min(30, n[k][1]); s.head.instanceMatrix.needsUpdate = s.mid.instanceMatrix.needsUpdate = true; }
  }

  // 開場先畫一次所有材質
  sample(group) {
    const g = new THREE.PlaneGeometry(0.01, 0.01);
    const line = new THREE.LineSegments(g, this.wire);
    const list = [this.stone, this.steel].map((m) => new THREE.Mesh(g, m));
    for (const m of [line, ...list]) { m.frustumCulled = false; m.receiveShadow = !m.isLineSegments; group.add(m); }
    const all = [this.masts, this.piers, this.posts, this.arms, this.lamps, this.bogies, ...Object.values(this.trains).flatMap((t) => [t.head, t.mid])];
    for (const m of all) { m.count = 1; m.setMatrixAt(0, new THREE.Matrix4().makeScale(0.001, 0.001, 0.001)); m.instanceMatrix.needsUpdate = true; }
    this.at = null;
    return () => { for (const m of all) m.count = 0; };
  }
}
