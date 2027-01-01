// 校園圍牆：外框來自 scripts/build-campus.mjs 整理的地圖資料，樣式是示意。
// 四種：貼磁磚的矮牆加欄杆、洗石子牆、矮牆後面種綠籬、幼兒園的彩色矮牆。
import * as THREE from 'three';
import { Obstacles } from './collision.js';
import { gap2, Grid, within } from './houses.js';
import { pairs } from './tiles.js';

const color = (v) => new THREE.Color(v);
const [BRICK, CREAM, CAP, WASHED, STONE, BASE, LEAF, TIP, STEEL] = [0xa9573f, 0xd9cfb8, 0xe6e1d4, 0xb9b2a3, 0x8f8a7f, 0xa7a49a, 0x4f7a38, 0x6b9347, 0x77b0a0].map(color);
const CANDY = [0xe8a33d, 0x5aa7c7, 0xd9696b, 0x7bb661].map(color);
export const WALL_H = [1.75, 1.6, 1.45, 1.25];
const HALF = 0.11;
const POST_M = 3.2;

// 折線往左平移 d，轉角取平均方向，牆面才接得起來
function beside(p, d) {
  return p.map((q, i) => {
    const dir = (a, b) => { const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / n, (b[0] - a[0]) / n]; };
    const [m, n] = [i ? dir(p[i - 1], q) : null, i < p.length - 1 ? dir(q, p[i + 1]) : null];
    const [x, y] = m && n ? [m[0] + n[0], m[1] + n[1]] : m ?? n;
    const k = m && n ? Math.min(2, 2 / Math.max(0.2, x * x + y * y)) : 1;
    return [q[0] + x * d * k, q[1] + y * d * k];
  });
}

export function* campusWalls(tile, cornerOf) {
  for (const [count, [style, ...flatPts]] of (tile?.w ?? []).entries()) {
    const line = pairs(flatPts);
    const out = cornerOf(line[0]);
    // 一道牆：前、後、上三面
    const slab = (list, half, h0, h1, c, unit = 1.1, top = c) => {
      const [l, r] = [beside(line, half), beside(line, -half)];
      let s = 0;
      for (let i = 1; i < line.length; i++) {
        const len = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) || 1;
        const n = [-(line[i][1] - line[i - 1][1]) / len, (line[i][0] - line[i - 1][0]) / len, 0];
        const uv = [[s / unit, h0 / unit], [(s + len) / unit, h0 / unit], [(s + len) / unit, h1 / unit], [s / unit, h1 / unit]];
        for (const [e, k] of [[l, 1], [r, -1]]) list.add([[...e[i - 1], h0], [...e[i], h0], [...e[i], h1], [...e[i - 1], h1]], n.map((v) => v * k), uv, c);
        list.add([[...l[i - 1], h1], [...l[i], h1], [...r[i], h1], [...r[i - 1], h1]], [0, 0, 1], [[s / unit, 0], [(s + len) / unit, 0], [(s + len) / unit, 0.2], [s / unit, 0.2]], top);
        s += len;
      }
      for (const [i, k] of [[0, -1], [line.length - 1, 1]]) { const [a, b] = k < 0 ? [line[0], line[1]] : [line.at(-2), line.at(-1)]; list.add([[...l[i], h0], [...r[i], h0], [...r[i], h1], [...l[i], h1]], [(b[0] - a[0]) * k, (b[1] - a[1]) * k, 0], [[0, 0], [0.2, 0], [0.2, h1 / unit], [0, h1 / unit]], c); }
    };
    const rail = (h0, h1, c) => {
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        out.rail.add([[...a, h0], [...b, h0], [...b, h1], [...a, h1]], [(b[1] - a[1]) / len, -(b[0] - a[0]) / len, 0], [[0, 0.02], [len / 0.95, 0.02], [len / 0.95, 0.98], [0, 0.98]], c);
      }
    };
    // 柱子
    const posts = (w, h, pick, top = CAP) => {
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 1) continue;
        const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
        const n = Math.max(1, Math.round(len / POST_M));
        for (let k = i === 1 ? 0 : 1; k <= n; k++) {
          const s = Math.min(len - w, Math.max(w, (len * k) / n));
          const at = (x, y, z) => [a[0] + u[0] * (s + x) - u[1] * y, a[1] + u[1] * (s + x) + u[0] * y, z];
          const uv = [[0, 0], [0.3, 0], [0.3, 1.4], [0, 1.4]];
          const c = pick(k);
          for (const e of [1, -1]) { out.tile.add([at(-w, e * w, 0), at(w, e * w, 0), at(w, e * w, h), at(-w, e * w, h)], [-u[1] * e, u[0] * e, 0], uv, c); out.tile.add([at(e * w, -w, 0), at(e * w, w, 0), at(e * w, w, h), at(e * w, -w, h)], [u[0] * e, u[1] * e, 0], uv, c); }
          out.paint.add([at(-w, -w, h), at(w, -w, h), at(w, w, h), at(-w, w, h)], [0, 0, 1], uv, top);
        }
      }
    };
    if (style === 0) { const c = Math.abs(Math.round(line[0][0])) % 2 ? BRICK : CREAM; slab(out.tile, HALF, 0, 0.78, c); slab(out.paint, HALF + 0.04, 0.78, 0.85, CAP); rail(0.85, 1.6, STEEL); posts(0.17, WALL_H[0], () => c); }
    else if (style === 1) { slab(out.cement, HALF, 0, 1.5, WASHED, 2); slab(out.paint, HALF + 0.05, 1.5, WALL_H[1], STONE); posts(0.19, 1.64, () => STONE, WASHED); }
    else if (style === 2) { slab(out.cement, HALF + 0.03, 0, 0.5, BASE, 2); slab(out.hedge, 0.34, 0.5, WALL_H[2], LEAF, 1.3, TIP); }
    else { slab(out.paint, HALF, 0, 0.6, CAP); rail(0.6, 1.15, CANDY[count % 4]); posts(0.13, WALL_H[3], (k) => CANDY[(k + count) % 4]); }
    if (count % 3 === 2) yield;
  }
}

export function campusObstacles(tile) {
  const out = new Obstacles();
  for (const [style, ...p] of tile?.w ?? []) { const line = pairs(p); for (let i = 1; i < line.length; i++) out.add([line[i - 1], line[i]], { kind: 'campus', z0: 0, z1: WALL_H[style] }); }
  return out;
}

// 這個點在不在校園裡，或離圍牆太近
export class Campus {
  constructor(tile) {
    this.rings = (tile?.g ?? []).map(pairs);
    this.walls = new Grid();
    for (const [, ...p] of tile?.w ?? []) { const line = pairs(p); for (let i = 1; i < line.length; i++) this.walls.add([line[i - 1], line[i]], [line[i - 1], line[i]], 4); }
  }

  inside(p) { return this.rings.some((r) => within(p, r)); }
  near(p, room) { return this.walls.at(p).some(([a, b]) => gap2(p, a, b) < room ** 2); }
}
