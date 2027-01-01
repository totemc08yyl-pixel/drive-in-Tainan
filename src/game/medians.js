// 大路中間的分隔島：路緣石、草皮、矮樹籬、樹、雙臂路燈和靠右行駛標誌。
// 位置和寬度來自兩條反方向車道之間的空隙（data/net/medians.json）；種什麼是示意。
import * as THREE from 'three';
import { Obstacles } from './collision.js';
import { Flat, shift } from './geometry.js';
import { at, fuse } from './shapes.js';
import { seeded } from './textures.js';
import { treeSort } from './trees.js';

const c = (v) => new THREE.Color(v);
const KERB = c(0xc6c8c4);
const [YELLOW, BLACK] = [c(0xe0ae2c), c(0x2b2c2c)];
// 樹籬的顏色和頂端的顏色：七里香、黃金榕、仙丹
const HEDGES = [[0x4f7a38, 0x6b9347], [0x7f9a3c, 0xb7bf55], [0x4a7238, 0x7d8f4c]].map((v) => v.map(c));
export const TOP = 0.16;
const CELL = 40;

// 差值還原成 [[x, y, 半寬], …]。半寬是負的是快慢分隔島，side 是 true
export const decode = (flat) => { const v = flat.slice(); for (let i = 3; i < v.length; i++) v[i] += v[i - 3]; const out = []; for (let i = 0; i < v.length; i += 3) out.push([v[i] / 10, v[i + 1] / 10, Math.abs(v[i + 2]) / 10]); if (v[2] < 0) out.side = true; return out; };
const gap = (p, a, b) => { const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t) - (a[2] + (b[2] - a[2]) * t); };

export class Medians {
  constructor(data = {}) {
    this.tiles = new Map(Object.entries(data).map(([k, list]) => [k, list.map(decode)]));
    this.cells = new Map();
    this.ends = new Map(); // 接到隔壁分塊的那一頭不收邊
    const end = (p) => { const k = `${p[0].toFixed(1)},${p[1].toFixed(1)}`; this.ends.set(k, (this.ends.get(k) ?? 0) + 1); };
    for (const list of this.tiles.values()) for (const line of list) {
      end(line[0]); end(line.at(-1));
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]];
        const f = (v) => Math.floor(v / CELL);
        for (let x = f(Math.min(a[0], b[0]) - 8); x <= f(Math.max(a[0], b[0]) + 8); x++) for (let y = f(Math.min(a[1], b[1]) - 8); y <= f(Math.max(a[1], b[1]) + 8); y++) { const k = x * 65536 + y; if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push([a, b]); }
      }
    }
  }

  tip(p) { return this.ends.get(`${p[0].toFixed(1)},${p[1].toFixed(1)}`) === 1; }

  // 這一點在分隔島上（或距離不到 room）就回傳半寬，否則回傳 0
  at(x, y, room = 0) {
    for (const [a, b] of this.cells.get(Math.floor(x / CELL) * 65536 + Math.floor(y / CELL)) ?? []) if (gap([x, y], a, b) < room) return (a[2] + b[2]) / 2;
    return 0;
  }
}

// 樹籬的位置：窄的一排在中間，寬的靠兩邊各一排
export function hedgeRows(w) { return w < 0.5 ? [] : w < 2 ? [[0, Math.min(0.55, w - 0.3)]] : [[w - 0.95, 0.4], [0.95 - w, 0.4]]; }
const offset = (line, d) => shift(line.map(([x, y]) => [x, y]), 1).map((q, i) => { const p = line[i]; const k = typeof d === 'function' ? d(p[2]) : d; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; });
// 樹籬離兩頭三公尺半
function trim(line, m) {
  const cut = (pts) => { let left = m; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len > left) { const t = left / len; return [[0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t), ...pts.slice(i)]; } left -= len; } return []; };
  const once = cut(line);
  return once.length < 2 ? [] : cut([...once].reverse()).reverse();
}
const rowsOf = (line) => { const w = Math.min(...line.map((p) => p[2])); const body = trim(line, 3.5); return body.length < 2 ? [] : hedgeRows(w).map(([d, half]) => ({ half, line: body, d: d ? (v) => Math.sign(d) * (v - 0.95) : 0 })); };

export function medianObstacles(list) {
  const out = new Obstacles();
  for (const line of list) for (const r of rowsOf(line)) { const [a, b] = [r.half, -r.half].map((e) => offset(r.line, (v) => (r.d ? r.d(v) : 0) + e)); for (let i = 1; i < a.length; i++) out.add([a[i - 1], a[i], b[i], b[i - 1]], { kind: 'hedge' }); }
  return out;
}

// 畫路緣石、草皮和樹籬，回傳草皮的網格；樹、路燈和標誌交給 add
export function* drawMedians(medians, key, { cornerOf, add, clearOf, origin, turf }) {
  const list = medians?.tiles.get(key);
  if (!list) return null;
  const grass = new Flat(origin, TOP - 0.01, turf);
  for (const [n, line] of list.entries()) {
    if (n % 4 === 3) yield;
    const out = cornerOf(line[0]);
    const random = seeded(Math.round(Math.abs(line[0][0] * 17 + line[0][1] * 41)) + 5);
    const sort = treeSort(line);
    const look = HEDGES[sort === 'royal' ? 2 : sort === 'golden' || sort === 'tree' ? 1 : 0];
    const wide = Math.min(...line.map((p) => p[2]));
    // 路緣石：外面、頂面
    for (const side of [1, -1]) {
      const [edge, lip, inner] = [0, 0.02, 0.2].map((m, i) => offset(line, (w) => side * Math.max(0.02, w - m)).map((p) => [...p, i ? TOP : -0.02]));
      let s = 0;
      for (let i = 1; i < line.length; i++) {
        const len = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
        const d = [(line[i][0] - line[i - 1][0]) / len, (line[i][1] - line[i - 1][1]) / len];
        const uv = [[s, 0], [s + len, 0], [s + len, 0.2], [s, 0.2]];
        out.cement.add([edge[i - 1], edge[i], lip[i], lip[i - 1]], [-d[1] * side, d[0] * side, 0.05], uv, KERB);
        out.cement.add([lip[i - 1], lip[i], inner[i], inner[i - 1]], [0, 0, 1], uv, KERB);
        s += len;
      }
    }
    const [l, r] = [1, -1].map((side) => offset(line, (w) => side * Math.max(0.01, w - 0.2)));
    for (let i = 1; i < line.length; i++) {
      const q = [l[i - 1], r[i - 1], r[i], l[i]];
      if (wide < 0.5) out.cement.add(q.map((p) => [...p, TOP]), [0, 0, 1], [[0, 0], [1, 0], [1, 5], [0, 5]], KERB); else grass.polygon(q);
    }
    // 兩頭的半圓，漆黃黑相間，上面立靠右行駛標誌
    for (const [p, q] of [[line[0], line[1]], [line.at(-1), line.at(-2)]]) {
      if (!medians.tip(p)) continue;
      const away = Math.atan2(p[1] - q[1], p[0] - q[0]);
      const w = p[2];
      const k = 8;
      const arc = (i, rr, h) => { const a = away - Math.PI / 2 + (i / k) * Math.PI; return [p[0] + Math.cos(a) * rr, p[1] + Math.sin(a) * rr, h]; };
      const uv = [[0, 0], [0.4, 0], [0.4, 0.2], [0, 0.2]];
      for (let i = 0; i < k; i++) {
        const mid = away - Math.PI / 2 + ((i + 0.5) / k) * Math.PI;
        const tone = i % 2 ? BLACK : YELLOW;
        out.paint.add([arc(i, w, -0.02), arc(i + 1, w, -0.02), arc(i + 1, w, TOP), arc(i, w, TOP)], [Math.cos(mid), Math.sin(mid), 0], uv, tone);
        out.paint.add([arc(i, w, TOP), arc(i + 1, w, TOP), arc(i + 1, w * 0.72, TOP), arc(i, w * 0.72, TOP)], [0, 0, 1], uv, tone);
        out.cement.add([arc(i, w * 0.72, TOP), arc(i + 1, w * 0.72, TOP), [p[0], p[1], TOP], [p[0], p[1], TOP]], [0, 0, 1], uv, KERB);
      }
      if (w > 0.4 && !line.side) add('keepright', [p[0], p[1], TOP], away, { rank: 0 });
    }
    // 樹籬
    for (const row of rowsOf(line)) {
      const H = wide < 2 ? 0.78 : 0.55;
      const [a, b] = [1, -1].map((e) => offset(row.line, (v) => (row.d ? row.d(v) : 0) + e * row.half));
      let s = 0;
      const unit = 1.3;
      for (let i = 1; i < a.length; i++) {
        const len = Math.hypot(a[i][0] - a[i - 1][0], a[i][1] - a[i - 1][1]);
        const d = [(a[i][0] - a[i - 1][0]) / len, (a[i][1] - a[i - 1][1]) / len];
        const up = (p, h) => [p[0], p[1], h];
        for (const [e, side] of [[a, 1], [b, -1]]) out.hedge.add([up(e[i - 1], 0.1), up(e[i], 0.1), up(e[i], H), up(e[i - 1], H)], [-d[1] * side, d[0] * side, 0.15], [[s / unit, 0], [(s + len) / unit, 0], [(s + len) / unit, H / unit], [s / unit, H / unit]], look[0]);
        out.hedge.add([up(a[i - 1], H), up(a[i], H), up(b[i], H), up(b[i - 1], H)], [0, 0, 1], [[s / unit, 0], [(s + len) / unit, 0], [(s + len) / unit, (row.half * 2) / unit], [s / unit, (row.half * 2) / unit]], look[1]);
        if (i === 1 || i === a.length - 1) { const [p, q, v] = i === 1 ? [a[0], b[0], -1] : [a[i], b[i], 1]; out.hedge.add([up(p, 0.1), up(q, 0.1), up(q, H), up(p, H)], [d[0] * v, d[1] * v, 0], [[0, 0], [(row.half * 2) / unit, 0], [(row.half * 2) / unit, H / unit], [0, H / unit]], look[0]); }
        s += len;
      }
    }
    // 樹和雙臂路燈，沿著中線排
    let [from, next, step] = [0, 7, 0];
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      for (; next < from + len; next += 9) {
        const p = [a[0] + d[0] * (next - from), a[1] + d[1] * (next - from), TOP - 0.05];
        const w = a[2] + ((b[2] - a[2]) * (next - from)) / len;
        step++;
        if (step % 4 === 1 && w >= 0.4 && w < 2.5) { for (const e of [1, -1]) add('lamp', p, Math.atan2(d[1], d[0]) + (e * Math.PI) / 2, { rank: 0 }); } else if (w >= 0.85 && clearOf(p, 28)) add('tree', p, random() * 7, { rank: random(), size: (w < 1.3 ? 0.66 : 0.8) + random() * 0.2, sort });
      }
      from += len;
    }
  }
  return grass.mesh();
}

// 靠右行駛標誌：藍底白箭頭，底下是黃黑相間的桿子。正面朝物件的 +x
export function medianShapes() {
  const arrow = new THREE.Shape([[-0.17, 0.11], [-0.11, 0.17], [0.08, -0.02], [0.17, 0.07], [0.17, -0.17], [-0.07, -0.17], [0.02, -0.08]].map(([x, y]) => new THREE.Vector2(x, y)));
  const face = (g, x) => g.rotateY(Math.PI / 2).translate(x, 1.45, 0);
  const parts = [[at(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 8), 0, 0.62, 0), 0xb9bdbb], [face(new THREE.CircleGeometry(0.3, 24), 0.05), 0xe9ebe8], [face(new THREE.CircleGeometry(0.275, 24), 0.055), 0x1f58a6], [face(new THREE.ShapeGeometry(arrow), 0.062), 0xf2f3ef], [new THREE.CylinderGeometry(0.3, 0.3, 0.04, 24).rotateZ(Math.PI / 2).translate(0.025, 1.45, 0), 0x8d9290]];
  for (let i = 0; i < 4; i++) parts.push([at(new THREE.BoxGeometry(0.04, 0.16, 0.42), 0.04, 0.38 + i * 0.16, 0), i % 2 ? 0x26282a : 0xe3b02e]);
  return [{ kind: 'keepright', cap: 50, near: 1.2, cast: 2, material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1 }), geometry: fuse(parts) }];
}
