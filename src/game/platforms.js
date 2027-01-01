// 月台上的東西：雨棚、柱子、警示線、座椅，高架月台下面的柱子和橫樑。
// 月台的位置和外框是 OpenStreetMap 的資料；雨棚和座椅是示意，蓋到哪裡由 scripts/build-platforms.mjs 決定。
import * as THREE from 'three';
import { Obstacles } from './collision.js';

const c = (v) => new THREE.Color(v);
const T = { post: c(0x8fa3ab), roof: c(0xc3cbca), hsr: c(0xdfe3e2), under: c(0xe9e9e3), edge: c(0xd9b02f), seat: c(0x2f6f9c), leg: c(0x6c7375), concrete: c(0xaaa8a0), light: c(0xffffff), dark: c(0x50575a) };
export const STEP = 9;
const STEP_TOP = 0.95;

// 沿著月台每 9 公尺一個點：中心、方向、半寬。彎的月台也適用
export function spine(q) {
  const p = []; for (let i = 0; i < q.p.length; i += 2) p.push([q.p[i], q.p[i + 1]]);
  let [a, b, far] = [p[0], p[0], 0];
  for (const s of p) for (const t of p) { const d = Math.hypot(t[0] - s[0], t[1] - s[1]); if (d > far) [a, b, far] = [s, t, d]; }
  if (far < 55) return [];
  const u = [(b[0] - a[0]) / far, (b[1] - a[1]) / far];
  const v = [-u[1], u[0]];
  const line = q.line ? 1.6 : 0;
  const ring = line ? [...p.map((s) => [s[0] + v[0] * line, s[1] + v[1] * line]), ...[...p].reverse().map((s) => [s[0] - v[0] * line, s[1] - v[1] * line])] : p;
  const flat = ring.map((s) => [(s[0] - a[0]) * u[0] + (s[1] - a[1]) * u[1], (s[0] - a[0]) * v[0] + (s[1] - a[1]) * v[1]]);
  const out = [];
  const n = Math.floor((far - 6) / STEP);
  for (let k = 0; k <= n; k++) {
    const x = (far - n * STEP) / 2 + k * STEP;
    const hit = [];
    flat.forEach((s, i) => { const t = flat[(i + 1) % flat.length]; if ((s[0] <= x) !== (t[0] <= x)) hit.push(s[1] + ((t[1] - s[1]) * (x - s[0])) / (t[0] - s[0])); });
    if (hit.length < 2) continue;
    const [lo, hi] = [Math.min(...hit), Math.max(...hit)];
    if (hi - lo < 1.6) continue;
    const m = (lo + hi) / 2;
    out.push({ x: a[0] + u[0] * x + v[0] * m, y: a[1] + u[1] * x + v[1] * m, u, half: (hi - lo) / 2 });
  }
  // 方向改成沿著前後兩點
  return out.map((o, i) => { const [s, t] = [out[Math.max(0, i - 1)], out[Math.min(out.length - 1, i + 1)]]; const d = Math.hypot(t.x - s.x, t.y - s.y); return d > 1 ? { ...o, u: [(t.x - s.x) / d, (t.y - s.y) / d] } : o; });
}

// 回傳三角形的頂點和顏色；put 把平面座標和高度換成場景座標
export function platformMesh(q, put) {
  const [pos, color] = [[], []];
  const quad = (a, b, d, e, tone) => { for (const s of [a, b, d, a, d, e]) { pos.push(...put(...s)); color.push(tone.r, tone.g, tone.b); } };
  const nodes = spine(q);
  const at = (n, s, d, h) => [n.x + n.u[0] * s - n.u[1] * d, n.y + n.u[1] * s + n.u[0] * d, h];
  const box = (n, s, d, z, L, W, H, tone) => {
    const [x0, x1, y0, y1, z1] = [s - L / 2, s + L / 2, d - W / 2, d + W / 2, z + H];
    const g = (x, y, h) => at(n, x, y, h);
    quad(g(x0, y0, z), g(x1, y0, z), g(x1, y0, z1), g(x0, y0, z1), tone); quad(g(x1, y1, z), g(x0, y1, z), g(x0, y1, z1), g(x1, y1, z1), tone);
    quad(g(x1, y0, z), g(x1, y1, z), g(x1, y1, z1), g(x1, y0, z1), tone); quad(g(x0, y1, z), g(x0, y0, z), g(x0, y0, z1), g(x0, y1, z1), tone);
    quad(g(x0, y0, z1), g(x1, y0, z1), g(x1, y1, z1), g(x0, y1, z1), tone); quad(g(x0, y1, z), g(x1, y1, z), g(x1, y0, z), g(x0, y0, z), tone);
  };
  const top = q.z + STEP_TOP;
  const big = q.z > 9.5; // 高鐵
  const H = big ? 5.6 : 3.5;
  nodes.forEach((n, i) => {
    const m = nodes[i + 1];
    const roofed = q.r?.[i] === '1';
    // 月台邊的黃色警示線
    if (m && n.half > 1.5) for (const e of [1, -1]) quad(at(n, 0, e * (n.half - 0.75), top + 0.04), at(m, 0, e * (m.half - 0.75), top + 0.04), at(m, 0, e * (m.half - 1.05), top + 0.04), at(n, 0, e * (n.half - 1.05), top + 0.04), T.edge);
    if (roofed) {
      const reach = big ? n.half + 0.6 : Math.min(n.half - 0.1, 3.6);
      for (const d of n.half > 4.2 ? [1, -1] : [0]) {
        const o = d * n.half * 0.42;
        box(n, 0, o, top, 0.26, 0.26, H, T.post);
        for (const e of [1, -1]) quad(at(n, -0.08, o, top + H - 1), at(n, 0.08, o, top + H - 1), at(n, 0.08, o + e * 1.4, top + H + 0.1), at(n, -0.08, o + e * 1.4, top + H + 0.1), T.post);
      }
      if (m && q.r[i + 1] === '1') {
        // 臺鐵的棚頂兩邊微微往上，高鐵是弧形
        const shape = big ? [-1, -0.6, -0.2, 0.2, 0.6, 1].map((t) => [t * reach, H + 1.5 * (1 - t * t)]) : [[-reach, H + 0.45], [0, H + 0.1], [reach, H + 0.45]];
        for (let k = 1; k < shape.length; k++) {
          const [[d0, h0], [d1, h1]] = [shape[k - 1], shape[k]];
          quad(at(n, 0, d0, top + h0 + 0.14), at(n, 0, d1, top + h1 + 0.14), at(m, 0, d1, top + h1 + 0.14), at(m, 0, d0, top + h0 + 0.14), big ? T.hsr : T.roof);
          quad(at(m, 0, d0, top + h0), at(m, 0, d1, top + h1), at(n, 0, d1, top + h1), at(n, 0, d0, top + h0), T.under);
        }
        for (const e of [1, -1]) { const h = shape[0][1]; quad(at(n, 0, e * reach, top + h - 0.06), at(m, 0, e * reach, top + h - 0.06), at(m, 0, e * reach, top + h + 0.2), at(n, 0, e * reach, top + h + 0.2), big ? T.post : T.leg); }
        // 日光燈和座椅
        const o = n.half > 4.2 ? 0 : 0.6;
        box(n, STEP / 2, o, top + H + (big ? 1.1 : 0.02) - 0.1, 2.4, 0.14, 0.07, T.light);
        if (i % 2 === 0) { box(n, STEP / 2, 0, top + 0.38, 2.2, 0.42, 0.07, T.seat); box(n, STEP / 2, n.half > 2 ? 0 : 0.18, top + 0.45, 2.2, 0.05, 0.42, T.seat); for (const s of [-0.9, 0.9]) box(n, STEP / 2 + s, 0, top, 0.08, 0.34, 0.38, T.leg); }
      }
    }
    // 高架月台的底面和橫樑
    if (q.z > 3 && m) { quad(at(m, 0, -m.half, q.z), at(m, 0, m.half, q.z), at(n, 0, n.half, q.z), at(n, 0, -n.half, q.z), T.concrete); if (i % 2 === 0) box(n, 0, 0, q.z - 1, 1.3, n.half * 2 - 0.4, 1, T.concrete); }
  });
  for (const [x, y] of q.s ?? []) box({ x, y, u: nodes[0].u }, 0, 0, -0.2, 1.1, 1.1, q.z - 0.7, T.concrete);
  return { pos, color };
}

// 鐵路橋墩和高架月台的柱子也撞得到。[x, y, 方向, 長, 寬, 高]
export function legsByTile(rail, size) {
  const out = new Map();
  const put = (x, y, ...rest) => { const k = `${Math.floor(x / size)}_${Math.floor(y / size)}`; if (!out.has(k)) out.set(k, []); out.get(k).push([x, y, ...rest]); };
  for (const [x, y, z, a] of rail.piers) put(x, y, a, 1.7, 2.5, z - 1.4);
  for (const q of rail.platforms) if (q.s?.length) { const { u } = spine(q)[0]; for (const [x, y] of q.s) put(x, y, Math.atan2(u[1], u[0]), 1.1, 1.1, q.z - 1); }
  return out;
}
export function legObstacles(list) {
  const out = new Obstacles();
  for (const [x, y, a, L, W, H] of list) { const [c0, s0] = [Math.cos(a), Math.sin(a)]; out.add([[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => [x + (c0 * i * L - s0 * j * W) / 2, y + (s0 * i * L + c0 * j * W) / 2]), { kind: 'bridge', z0: 0, z1: H }); }
  return out;
}
