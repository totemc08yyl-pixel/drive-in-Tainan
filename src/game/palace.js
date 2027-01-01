// 奇美博物館：白色宮殿的立面、圓頂，以及中軸線上的奧林帕斯橋和阿波羅噴泉。
// 博物館外框、橋和噴泉的位置來自 OpenStreetMap；柱子、窗戶、雕像的樣子和各部分高度是示意。
import * as THREE from 'three';
import { masonry } from './museums.js';
import { at, fuse, loft, oval, rod } from './shapes.js';

const c = (v) => new THREE.Color(v);
const T = { stone: c(0xfbf8f1), shade: c(0xe2dccf), base: c(0xd3ccbc), glass: c(0x2c3a44), relief: c(0xb9b1a0), slate: c(0x55606a), rib: c(0x6d7882), bronze: c(0x6f7a5c) };
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
const AXIS = 1517; // 大門、橋和噴泉在同一條東西向的線上
export const BRIDGE = { x0: -225.5, x1: -104.6, y: 1517.1, w: 7 };
export const DECK_M = 0.42; // 橋面抬高多少
export const BASIN = { x: -268.1, y: 1516.6, r: 9 };
// 中軸線上不種樹，從噴泉看得到圓頂
export const onAxis = (x, y) => x > -330 && x < 30 && Math.abs(y - AXIS) < (x < -95 ? 13 : 21);
export const DOME = { x: 78, y: AXIS, r: 13, low: 25, tip: 43 };

export function palace({ p, out, quad, block, prism, inset, turned, cap, P, plaque }) {
  const { arched, edges } = masonry({ out, block, quad, P });
  const H = 15;
  prism(p, -0.3, H + 0.3, T.stone, out.paint, T.shade);
  prism(inset(p, -0.18), -0.3, 1.9, T.base, out.cement, T.base);
  for (const [z, h, d] of [[7.3, 0.35, 0.3], [H - 1.5, 0.3, 0.25], [H - 0.5, 0.35, 0.55], [H - 0.15, 0.25, 0.8]]) prism(inset(p, -d), z, h, T.stone, out.paint, T.stone);
  for (const d of [-0.55, -0.8]) cap(inset(p, d), d < -0.6 ? H - 0.15 : H - 0.5, T.shade, -1);
  // 屋頂邊的欄杆
  prism(inset(p, 0.1), H, 0.3, T.stone, out.paint, null); prism(inset(p, 0.1), H + 1.15, 0.22, T.stone, out.paint, T.stone); prism(inset(p, 0.3), H + 0.3, 0.9, T.shade, out.paint, null);
  const pane = (f, s0, s1, z0, z1, o, color) => quad(out.paint, [P(f, s0, o, z0), P(f, s1, o, z0), P(f, s1, o, z1), P(f, s0, o, z1)], color, UV, [...f.v, 0]);
  for (const [f, len] of edges(p)) {
    if (len < 2) continue;
    const n = Math.max(1, Math.round(len / 5.4));
    for (let i = 0; i <= n; i++) {
      const s = (i / n - 0.5) * (len - 0.9);
      block(f, s, 0.14, 1.6, 0.8, 0.34, 11.9, T.stone); block(f, s, 0.2, 12.9, 1.1, 0.5, 0.6, T.shade); block(f, s, 0.2, 1.6, 1.05, 0.5, 0.45, T.shade);
      block(f, s, -0.25, H, 0.7, 0.55, 1.5, T.stone);
    }
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) / n - 0.5) * (len - 0.9);
      const room = (len - 0.9) / n;
      if (room < 3) continue;
      // 一樓是長窗加三角楣，二樓是拱窗
      pane(f, s - 1.15, s + 1.15, 2.2, 5.9, 0.04, T.shade); pane(f, s - 0.9, s + 0.9, 2.4, 5.7, 0.07, T.glass);
      pane(f, s - 0.04, s + 0.04, 2.4, 5.7, 0.1, T.stone); pane(f, s - 0.9, s + 0.9, 4.3, 4.4, 0.1, T.stone);
      block(f, s, 0.14, 5.95, 2.6, 0.3, 0.16, T.stone);
      out.paint.add([P(f, s - 1.35, 0.2, 6.1), P(f, s + 1.35, 0.2, 6.1), P(f, s, 0.2, 6.85)], [...f.v, 0], [[0, 0], [1, 0], [0.5, 1]], T.stone);
      arched(f, s, 0, 8.6, 1.9, 4, T.glass);
      // 圍欄的小柱子，近看是一根一根
      const k = Math.floor((room - 0.9) / 0.55);
      for (let m = 0; m < k; m++) pane(f, s + (m - (k - 1) / 2) * 0.55 - 0.13, s + (m - (k - 1) / 2) * 0.55 + 0.13, H + 0.3, H + 1.15, -0.1, T.stone);
    }
  }
  // 正門在西側，面對廣場、橋和噴泉
  const f = { c: [115, AXIS - 1], v: [-1, 0], u: [0, -1] };
  const front = 88;
  const gable = (wide, d, z, h, deep) => {
    for (const s of [1, -1]) out.paint.add([P(f, -wide / 2, d + (s * deep) / 2, z), P(f, wide / 2, d + (s * deep) / 2, z), P(f, 0, d + (s * deep) / 2, z + h)], [f.v[0] * s, f.v[1] * s, 0], [[0, 0], [3, 0], [1.5, 1]], T.stone);
    for (const s of [1, -1]) quad(out.paint, [P(f, (s * wide) / 2 + s * 0.5, d + deep / 2 + 0.5, z - 0.15), P(f, (s * wide) / 2 + s * 0.5, d - deep / 2, z - 0.15), P(f, 0, d - deep / 2, z + h + 0.25), P(f, 0, d + deep / 2 + 0.5, z + h + 0.25)], T.shade, UV, [f.u[0] * s * 0.5, f.u[1] * s * 0.5, 1]);
  };
  for (let i = 0; i < 5; i++) block(f, 0, front + 6 + i * 0.45, -0.3, 30 - i * 0.5, 0.95, 1.7 - i * 0.3, T.base); // 台階
  block(f, 0, front, -0.3, 28, 12, 1.7, T.base);
  for (const [row, inner] of [[4.7, 0], [1.2, 1]]) for (let i = 0; i < 8; i++) if (!inner || i === 0 || i === 7) {
    const q = P(f, -12 + (i * 24) / 7, front + row, 0);
    turned(q, [[1.15, 1.4], [1.15, 1.7], [0.85, 2], [0.88, 6], [0.72, 12], [0.8, 12.15], [1.2, 13.2]], 14, T.stone);
    block(f, -12 + (i * 24) / 7, front + row, 13, 2.3, 2.3, 0.3, T.stone);
  }
  block(f, 0, front, 13.3, 27, 11.8, 2, T.stone); block(f, 0, front, 15.2, 28.2, 12.8, 0.35, T.stone);
  gable(27.4, front, 15.5, 5.4, 11.8);
  const slab = (x0, z0, x1, z1, o, color) => quad(out.paint, [P(f, x0, front + 5.9 + o, z0), P(f, x1, front + 5.9 + o, z1), P(f, x1, front + 5.9 + o, z1 - 0.55), P(f, x0, front + 5.9 + o, z0 - 0.55)], color, UV, [...f.v, 0]);
  out.paint.add([P(f, -11.4, front + 5.94, 16.1), P(f, 11.4, front + 5.94, 16.1), P(f, 0, front + 5.94, 20.3)], [...f.v, 0], [[0, 0], [3, 0], [1.5, 1]], T.relief);
  for (const s of [1, -1]) slab(s * 13.7, 15.95, 0, 21.3, 0.3, T.stone);
  for (let i = -4; i <= 4; i++) turned(P(f, i * 1.5, front + 6, 0), [[0.34, 16.2], [0.3, 17.2], [0.36, 17.8 + (4 - Math.abs(i)) * 0.35], [0.14, 18 + (4 - Math.abs(i)) * 0.35], [0.2, 18.25 + (4 - Math.abs(i)) * 0.35], [0.02, 18.5 + (4 - Math.abs(i)) * 0.35]], 7, T.stone);
  // 三扇大門，在柱子後面
  for (const s of [-1, 0, 1]) { const d = front - 1.45; pane(f, s * 3.43 - 1.35, s * 3.43 + 1.35, 1.4, 7.2, d, T.shade); pane(f, s * 3.43 - 1.1, s * 3.43 + 1.1, 1.4, 6.9, d + 0.05, T.glass); for (const o of [-1.05, 0, 1.05]) pane(f, s * 3.43 + o - 0.05, s * 3.43 + o + 0.05, 1.4, 6.9, d + 0.09, T.bronze); }
  plaque(f, 0, front + 6.05, 14.25, 8, 'plain0', Math.PI);
  // 圓頂：一圈柱子、直肋、頂樓和吹號角的銅像
  const o = [DOME.x, DOME.y];
  turned(o, [[14.5, H], [14.5, 17], [13, 17.2], [13, 23.6], [14, 24], [14.2, 24.6], [13.2, 25]], 32, T.stone);
  const skin = [[13, 25], [12.6, 28], [11.3, 31], [9, 33.8], [5.8, 36], [2.4, 37]];
  turned(o, skin, 32, T.slate);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const g = { c: o, u: [-Math.sin(a), Math.cos(a)], v: [Math.cos(a), Math.sin(a)] };
    turned(P(g, 1.1, 13.5, 0), [[0.34, 17.2], [0.34, 23.6]], 7, T.stone); turned(P(g, -1.1, 13.5, 0), [[0.34, 17.2], [0.34, 23.6]], 7, T.stone);
    const b = a + Math.PI / 16;
    arched({ c: o, u: [-Math.sin(b), Math.cos(b)], v: [Math.cos(b), Math.sin(b)] }, 0, 13, 18, 1.7, 4.6, T.glass);
    for (let k = 1; k < skin.length; k++) { const [[r0, z0], [r1, z1]] = [skin[k - 1], skin[k]]; quad(out.paint, [P(g, -0.28, r0 + 0.14, z0), P(g, 0.28, r0 + 0.14, z0), P(g, 0.2, r1 + 0.14, z1), P(g, -0.2, r1 + 0.14, z1)], T.rib, UV, [...g.v, 0.6]); }
  }
  turned(o, [[2.6, 36.9], [2.6, 37.4], [1.9, 37.5], [1.9, 40.6], [2.4, 40.9], [1.8, 41.8], [0.7, 42.6], [0.7, DOME.tip]], 14, T.stone);
  turned(o, [[0.55, 43], [0.8, 43.3], [0.4, 44.6], [0.5, 45.5], [0.2, 46], [0.28, 46.5], [0.05, 46.9]], 9, T.bronze);
  for (const s of [1, -1]) for (const n of [1, -1]) out.paint.add([P(f, s * 0.2, 115 - DOME.x, 45.4), P(f, s * 2.1, 115 - DOME.x - 0.5, 46.9), P(f, s * 1.3, 115 - DOME.x - 0.3, 44.5)], [f.v[0] * n, f.v[1] * n, 0], [[0, 0], [1, 0], [0.5, 1]], T.bronze); // 翅膀
  block(f, 1, 115 - DOME.x + 0.6, 45.9, 1.5, 0.12, 0.14, T.bronze);
}

// 披長袍的石像，面向 +x，高約 2.6 公尺。kind 決定手的姿勢
const MARBLE = 0xf0ede4;
export function god(kind = 0) {
  const robe = loft([[0, 0.02, 0.34, 0.36], [0.02, 0.35, 0.29, 0.31], [0, 0.9, 0.23, 0.27], [0.03, 1.35, 0.2, 0.27], [0, 1.6, 0.19, 0.25], [0.02, 1.9, 0.2, 0.31], [0, 2.08, 0.13, 0.27], [0, 2.17, 0.07, 0.1]].map(([x, y, thick, wide]) => oval(x, y, thick, wide, 12, 2.2).map(([, a, b]) => [x + a - y, y, b])));
  const parts = [[robe, MARBLE], [at(new THREE.SphereGeometry(0.14, 12, 10), 0.02, 2.34, 0, { s: [1, 1.2, 0.92] }), MARBLE], [rod([0, 2.1, 0], [0.01, 2.26, 0], 0.07, 9), MARBLE]];
  const arm = (s, elbow, hand) => parts.push([rod([0, 2.02, s * 0.27], elbow, 0.075, 8), MARBLE], [rod(elbow, hand, 0.06, 8), MARBLE], [at(new THREE.SphereGeometry(0.07, 8, 6), ...hand), MARBLE]);
  const poses = [
    () => { arm(1, [0.1, 1.72, 0.45], [0.28, 2.1, 0.55]); arm(-1, [0.02, 1.68, -0.4], [0.2, 1.45, -0.3]); parts.push([rod([0.28, 0.05, 0.56], [0.28, 2.75, 0.56], 0.03, 7), MARBLE], [at(new THREE.ConeGeometry(0.08, 0.25, 8), 0.28, 2.85, 0.56), MARBLE]); },
    () => { arm(1, [0.05, 2.25, 0.5], [0.15, 2.7, 0.42]); arm(-1, [0.05, 1.68, -0.4], [0.28, 1.55, -0.22]); parts.push([at(new THREE.TorusGeometry(0.15, 0.03, 6, 14), 0.15, 2.88, 0.42), MARBLE]); },
    () => { arm(1, [0.02, 1.68, 0.42], [0.25, 1.75, 0.25]); arm(-1, [0.05, 1.66, -0.44], [0.12, 1.3, -0.42]); parts.push([at(new THREE.SphereGeometry(0.15, 10, 8), 0.34, 1.82, 0.2), MARBLE], [at(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 18).rotateZ(Math.PI / 2), 0.18, 0.95, -0.52), MARBLE]); },
  ];
  poses[kind % 3]();
  return fuse(parts);
}

// 十二座神像，橋的兩邊各六座，面對面站在橋墩上
export function gods() {
  const step = (BRIDGE.x1 - BRIDGE.x0 - 14) / 5;
  return Array.from({ length: 12 }, (_, i) => ({ x: BRIDGE.x0 + 7 + (i % 6) * step, y: BRIDGE.y + (i < 6 ? 1 : -1) * (BRIDGE.w / 2 + 0.75), face: i < 6 ? -Math.PI / 2 : Math.PI / 2, kind: (i * 5 + (i >> 2)) % 3 }));
}

// 橋：原點在橋的中央，+x 朝博物館。兩邊石欄杆，每座神像下面一個突出去的墩座
export function bridge() {
  const L = BRIDGE.x1 - BRIDGE.x0;
  const box = (l, h, w, x, y, z) => at(new THREE.BoxGeometry(l, h, w), x, y, z);
  const parts = [[box(L, 1.4, BRIDGE.w, 0, -0.48, 0), 0xc9c2b2], [box(L, 0.04, BRIDGE.w - 2.6, 0, 0.235, 0), 0xb3a892], [box(L, 0.05, 0.16, 0, 0.24, 2.2), 0x8f8674], [box(L, 0.05, 0.16, 0, 0.24, -2.2), 0x8f8674]];
  for (const s of [1, -1]) {
    const z = (s * BRIDGE.w) / 2;
    parts.push([box(L, 0.16, 0.36, 0, 1.02, z), 0xe9e4d8], [box(L, 0.18, 0.4, 0, 0.17, z), 0xe9e4d8]);
    const n = Math.round(L / 1.1);
    for (let i = 0; i < n; i++) parts.push([at(new THREE.CylinderGeometry(0.07, 0.11, 0.7, 6), ((i + 0.5) / n - 0.5) * L, 0.6, z), 0xe3dccd]);
    for (let i = 0; i <= 10; i++) parts.push([box(0.5, 1.15, 0.5, (i / 10 - 0.5) * (L - 0.5), 0.62, z), 0xeee9de]);
  }
  // 兩端各三階，橋面比岸邊的土堤高一點
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) parts.push([box(0.5, 1, BRIDGE.w - 0.6, s * (L / 2 + 0.25 + i * 0.5), -0.42 - i * 0.16, 0), i % 2 ? 0xd6cfbf : 0xc9c2b2]);
  const middle = (BRIDGE.x0 + BRIDGE.x1) / 2;
  for (const g of gods()) { const [x, z] = [g.x - middle, BRIDGE.y - g.y]; parts.push([box(2, 2, 2, x, -0.9, z), 0xc9c2b2], [box(1.35, 1.5, 1.35, x, 0.85, z), 0xe9e4d8], [box(1.55, 0.16, 1.55, x, 1.62, z), 0xf1ece0]); }
  return fuse(parts);
}

// 阿波羅噴泉：駕著四匹馬的戰車從水裡衝出來，朝向博物館（+x）
export function apollo() {
  const parts = [];
  const r = BASIN.r;
  parts.push([new THREE.LatheGeometry([[r, -0.1], [r + 0.7, -0.1], [r + 0.7, 0.35], [r + 0.55, 0.62], [r + 0.1, 0.62], [r, 0.4], [r, 0.3]].map((q) => new THREE.Vector2(...q)), 48), 0xd9d3c5]);
  parts.push([at(new THREE.SphereGeometry(2.6, 14, 8), -0.6, -0.1, 0, { s: [1.35, 0.4, 1] }), 0xa9a294]);
  // 馬：前半身衝出水面
  for (const [x, z, a, up] of [[2.2, -0.65, -0.12, 0.12], [2.2, 0.65, 0.12, 0], [1.7, -1.9, -0.4, 0], [1.7, 1.9, 0.4, 0.15]]) {
    const body = loft([[-1.5, 0.1, 0.3, 0.3], [-0.9, 0.45, 0.42, 0.38], [-0.1, 0.85, 0.44, 0.4], [0.5, 1.2, 0.42, 0.36], [0.85, 1.55, 0.32, 0.24], [1, 1.95, 0.24, 0.17], [1.1, 2.25, 0.18, 0.13]].map(([bx, by, h, w]) => oval(bx, by, h, w, 10, 2)));
    const head = loft([[0.98, 2.42, 0.1, 0.09], [1.2, 2.36, 0.17, 0.12], [1.5, 2.18, 0.12, 0.09], [1.72, 2.06, 0.08, 0.07]].map(([bx, by, h, w]) => oval(bx, by, h, w, 8, 2)));
    const legs = [[0.45, 0.9, 0.22, 1.15, 1.25, 0.24, 1.35, 0.8, 0.24], [0.45, 0.85, -0.22, 1.1, 0.85, -0.25, 1.2, 0.35, -0.25]].flatMap(([a0, b0, c0, a1, b1, c1, a2, b2, c2]) => [rod([a0, b0, c0], [a1, b1, c1], 0.1, 7), rod([a1, b1, c1], [a2, b2, c2], 0.07, 7)]);
    const mane = at(new THREE.BoxGeometry(0.12, 1, 0.07), 0.78, 2, 0, { rz: -0.3 });
    for (const g of [body, head, mane, ...legs]) parts.push([at(g, x, up, z, { ry: -a }), MARBLE]);
  }
  // 戰車和阿波羅
  parts.push([at(new THREE.CylinderGeometry(0.95, 0.7, 1, 16, 1, false), -0.9, 1, 0, { s: [1.2, 1, 1] }), 0xe6e0d2], [at(new THREE.TorusGeometry(0.95, 0.07, 6, 20).rotateX(Math.PI / 2), -0.9, 1.5, 0, { s: [1.2, 1, 1] }), MARBLE]);
  for (const s of [1, -1]) parts.push([at(new THREE.TorusGeometry(0.55, 0.07, 6, 16), -1, 0.65, s * 1.05), MARBLE]);
  parts.push([at(god(1), -1, 1, 0), MARBLE]);
  // 水裡的海神和海豚
  for (let i = 0; i < 4; i++) { const a = 0.8 + i * 1.57; parts.push([at(new THREE.CapsuleGeometry(0.3, 0.9, 4, 9), Math.cos(a) * 5, 0.35, Math.sin(a) * 5, { rz: 0.5, ry: -a }), MARBLE], [at(new THREE.SphereGeometry(0.2, 9, 7), Math.cos(a) * 5.25, 1.1, Math.sin(a) * 5.25), MARBLE]); }
  return fuse(parts);
}

// 水柱：一顆顆水珠照拋物線飛，位置在顯示卡上算
export function jets(time, small) {
  const spouts = [[3.4, 2.2, 0, 1.2, 0, 7.5], ...Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return [Math.cos(a) * 7.8, 0.3, Math.sin(a) * 7.8, -Math.cos(a) * 2.6, -Math.sin(a) * 2.6, 6.2]; })];
  const each = small ? 26 : 46;
  const [from, speed, phase] = [[], [], []];
  for (const [n, [x, y, z, vx, vz, vy]] of spouts.entries()) for (let i = 0; i < each; i++) {
    const wide = ((i * 37 + n * 11) % 17) / 17 - 0.5;
    from.push(x, y, z); speed.push(vx + wide * 0.5, vy * (0.94 + ((i * 29) % 13) / 110), vz + (((i * 53) % 19) / 19 - 0.5) * 0.5); phase.push(i / each + n * 0.13);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(from, 3));
  g.setAttribute('speed', new THREE.Float32BufferAttribute(speed, 3));
  g.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
  const material = new THREE.PointsMaterial({ color: 0xf4f9fb, size: 0.3, transparent: true, opacity: 0.75, depthWrite: false });
  material.onBeforeCompile = (s) => {
    s.uniforms.time = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 speed; attribute float phase; uniform float time;')
      .replace('#include <begin_vertex>', `float fall = 2.0 * speed.y / 9.8;
        float t = fract(time / fall + phase) * fall;
        vec3 transformed = position + vec3(speed.x * t, speed.y * t - 4.9 * t * t, speed.z * t);`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_particle_fragment>', 'float edge = length(gl_PointCoord - 0.5); if (edge > 0.5) discard; diffuseColor.a *= 1.0 - edge * 1.6;');
  };
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  return points;
}
