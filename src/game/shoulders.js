// 沒有人行道的鄉間小路：柏油邊緣不整齊，外面一條碎石泥土路肩。到路口、人行道和市區的水泥地就停。
import * as THREE from 'three';
import { shift, to3 } from './geometry.js';
import { pairs } from './tiles.js';

const IN = 0.5; // 泥土蓋到柏油上多寬
export const OUT = 1.2; // 路肩往外多寬
const PIECE = 4;
const CELL = 24;
export const halfOf = (r) => r.l * 1.5 + 0.5;
const roomOf = (half, c) => half + (c === 2 ? 3 : c ? 1.2 : 0);
const off = ([x, y], [ax, ay], [bx, by]) => { const [dx, dy] = [bx - ax, by - ay]; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(ax + dx * t - x, ay + dy * t - y); };

// 回傳一片一片的路肩 [內側起點, 外側起點, 內側終點, 外側終點]。wild(x, y) 是那裡有多空曠，0 到 1
export function* shoulders(data, wild) {
  const cells = new Map();
  const note = (a, b, room, n) => { const c = (v) => Math.floor(v / CELL); for (let i = c(Math.min(a[0], b[0]) - room); i <= c(Math.max(a[0], b[0]) + room); i++) for (let j = c(Math.min(a[1], b[1]) - room); j <= c(Math.max(a[1], b[1]) + room); j++) { const k = `${i}_${j}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push([a, b, room, n]); } };
  const roads = data.roads.map((r) => pairs(r.p));
  // 野外的路邊畫成草地，不是人行道（和 world.js 的判斷一樣）
  const walk = data.roads.map((r) => { const k = Math.floor(r.p.length / 4) * 2; return r.c && wild(r.p[k], r.p[k + 1]) <= 0.6 ? r.c : 0; });
  roads.forEach((p, n) => { const r = data.roads[n]; if (r.z === undefined) for (let i = 1; i < p.length; i++) note(p[i - 1], p[i], roomOf(halfOf(r), walk[n]), n); });
  for (const [ax, ay, bx, by, half, c] of data.near?.r ?? []) note([ax, ay], [bx, by], roomOf(half, wild(ax, ay) > 0.6 ? 0 : c), -1);
  const taken = (q, n) => (cells.get(`${Math.floor(q[0] / CELL)}_${Math.floor(q[1] / CELL)}`) ?? []).some(([a, b, room, m]) => m !== n && off(q, a, b) < room + 0.15);
  const out = [];
  for (const [n, r] of data.roads.entries()) {
    if (walk[n] || r.z !== undefined || roads[n].length < 2) continue;
    const half = halfOf(r);
    for (const side of [1, -1]) {
      const [a, e, b] = [half - IN, half, half + OUT].map((d) => shift(roads[n], side * d));
      for (let i = 1; i < a.length; i++) {
        const k = Math.max(1, Math.ceil(Math.hypot(a[i][0] - a[i - 1][0], a[i][1] - a[i - 1][1]) / PIECE));
        const at = (list, t) => [list[i - 1][0] + (list[i][0] - list[i - 1][0]) * t, list[i - 1][1] + (list[i][1] - list[i - 1][1]) * t];
        for (let m = 0; m < k; m++) {
          const mid = at(e, (m + 0.5) / k);
          if (wild(...mid) < 0.3 || taken(mid, n) || taken(at(e, m / k), n) || taken(at(e, (m + 1) / k), n)) continue;
          const piece = [at(a, m / k), at(b, m / k), at(a, (m + 1) / k), at(b, (m + 1) / k)];
          out.push(side > 0 ? piece : [piece[2], piece[3], piece[0], piece[1]]);
        }
      }
    }
    if (n % 20 === 19) yield;
  }
  return out;
}

export function shoulderMesh(list, origin, y, material) {
  if (!list.length) return null;
  const pos = new Float32Array(list.length * 12);
  const rim = new Float32Array(list.length * 4);
  const index = [];
  list.forEach((piece, n) => {
    piece.forEach((q, i) => { pos.set(to3(q[0] - origin[0], q[1] - origin[1], y), (n * 4 + i) * 3); rim[n * 4 + i] = i % 2; });
    const s = n * 4;
    index.push(s, s + 2, s + 1, s + 1, s + 2, s + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('rim', new THREE.BufferAttribute(rim, 1));
  g.setIndex(index);
  const m = new THREE.Mesh(g, material);
  m.position.set(...to3(...origin));
  m.receiveShadow = true;
  return m;
}
