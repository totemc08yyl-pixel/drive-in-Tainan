// 地圖分塊：哪些東西會擋車，以及目前載入了哪些分塊。畫面和自動測試共用。
import { Obstacles } from './collision.js';
import { box } from './journey.js';

export const pairs = (flat) => { const out = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; };
export const tileKey = (x, y, size) => `${Math.floor(x / size)}_${Math.floor(y / size)}`;

// 一個分塊裡的障礙物；罩棚（roof）下方是空的，不擋車
export function tileObstacles(tile) {
  const out = new Obstacles();
  for (const b of tile.buildings) if (b.k !== 'roof' && b.k !== 'carport') out.add(pairs(b.p), { kind: 'building', name: b.n ?? null });
  for (const b of tile.filler) out.add(pairs(b.p), { kind: 'filler' });
  for (const g of tile.signals) out.add(box(g.pole, [1, 0], 0.13, 0.13), { kind: 'pole' });
  for (const [a, b] of tile.sides) {
    const h = Math.min(a[2], b[2]);
    out.add([[a[0], a[1]], [b[0], b[1]]], { kind: 'bridge', z0: h < 3.5 ? 0 : h - 1, z1: Math.max(a[2], b[2]) + 0.9 });
  }
  for (const [x, y, z] of tile.piers) out.add(box([x, y], [1, 0], 0.6, 0.6), { kind: 'bridge', z0: 0, z1: z - 1 });
  return out;
}

// 目前載入的所有分塊；介面和 Obstacles 相同
export class City {
  constructor() { this.parts = new Map(); }
  set(key, obstacles) { this.parts.set(key, obstacles); }
  remove(key) { this.parts.delete(key); }
  hitBox(pose, length, width) {
    for (const p of this.parts.values()) { const hit = p.hitBox(pose, length, width); if (hit) return hit; }
    return null;
  }
  castRay(from, to, z) {
    let best = 1;
    for (const p of this.parts.values()) best = Math.min(best, p.castRay(from, to, z));
    return best;
  }
}

// 範圍內該載入的分塊
export function tilesAround(x, y, reach, size, known) {
  const c = (v) => Math.floor(v / size);
  const out = [];
  for (let i = c(x - reach); i <= c(x + reach); i++) for (let j = c(y - reach); j <= c(y + reach); j++) {
    const d = Math.hypot(Math.max(i * size - x, 0, x - (i + 1) * size), Math.max(j * size - y, 0, y - (j + 1) * size));
    if (d <= reach && known.has(`${i}_${j}`)) out.push({ key: `${i}_${j}`, d });
  }
  return out.sort((a, b) => a.d - b.d).map((t) => t.key);
}
