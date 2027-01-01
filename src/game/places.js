// 公共設施的擺法：加油站、停車場、球場、跑道、遊戲場、泳池和校門。這裡只算位置和障礙物，不碰畫面。
import { Obstacles, rect } from './collision.js';

const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const CAR_BOX = [4.5, 1.8];

// 停車場裡停著的車，每次都一樣
export function parkedCars(lot) {
  const random = seeded(Math.round(Math.abs(lot.x * 13 + lot.y * 7)) + 5);
  random();
  const out = [];
  for (const [x, y, n, way] of lot.r) for (let i = 0; i < n; i++) {
    const [full, color, back, shift] = [random(), random(), random(), random()];
    if (full > 0.5) continue;
    out.push({ x: x + Math.cos(lot.a) * i * 2.6, y: y + Math.sin(lot.a) * i * 2.6, a: lot.a + (way * Math.PI) / 2 + (back < 0.35 ? Math.PI : 0) + (shift - 0.5) * 0.06, color: Math.floor(color * 8) });
  }
  return out;
}
const off = (p, u, v) => [p.x + Math.cos(p.a) * u - Math.sin(p.a) * v, p.y + Math.sin(p.a) * u + Math.cos(p.a) * v];
// 加油站：頂棚的縮放比例、柱子和加油機的位置（以 12 × 8 公尺為準）
export const FUEL = { size: [12, 8], columns: [[-3.6, 0], [3.6, 0]], island: [7.6, 1.1] };
export const fuelScale = (p) => [p.l / FUEL.size[0], p.w / FUEL.size[1]];

// 單點設施的長（沿著路）和寬。方向 a 是沿著路，正面朝右手邊（-90 度）
export const POINT_SIZE = { statue: [1.6, 1.6], stele: [1.8, 1], art0: [2, 2], art1: [2, 2], art2: [2, 2], post: [1.3, 0.7], mazu: [7, 7], lighthouse: [5, 5] };
const POINT_KIND = { bike: 'bike', stele: 'stele', post: 'post', lighthouse: 'lighthouse' };
// 公共自行車站：一個車位 0.72 公尺，一端是服務立柱
export const DOCK_M = 0.72;
export const bikeLength = (docks) => docks * DOCK_M + 1.4;
export const sizeOf = (p) => (p.k === 'bike' ? [bikeLength(p.c), 1.9] : POINT_SIZE[p.k]);
// 每個車位的位置，full 是有沒有停車。立柱在 -l/2 那一端
export function docks(p) {
  const random = seeded(Math.round(Math.abs(p.x * 17 + p.y * 11)) + 3);
  random();
  return Array.from({ length: p.c }, (_, i) => { const [x, y] = off(p, (i + 0.5) * DOCK_M - bikeLength(p.c) / 2 + 1.4, 0); return { x, y, full: random() < 0.62 }; });
}

// 公園和夜市的障礙物，[形狀, 說明]
export function parkObstacles(tile) {
  const out = [];
  for (const [x, y, a] of tile?.m ?? []) out.push([rect(x, y, a, 2.2, 3), { kind: 'stall' }]);
  for (const [x, y, a, size] of tile?.s ?? []) out.push([rect(x, y, a, size, size), { kind: 'building' }]);
  for (const [x, y, a] of tile?.e ?? []) out.push([rect(x, y, a, 5.6, 0.9), { kind: 'pole' }]);
  for (const [x, y, a] of tile?.n ?? []) out.push([rect(x, y, a, 1.1, 2.9), { kind: 'building' }]);
  for (const [x, y, , size] of tile?.w ?? []) out.push([rect(x, y, 0, size, size), { kind: 'building' }]);
  return out;
}
// rails 是過河橋的護欄，[x1, y1, x2, y2]
export function placeObstacles(list, rails = [], more = []) {
  const out = new Obstacles();
  for (const [shape, what] of more) out.add(shape, what);
  for (const [x1, y1, x2, y2] of rails) out.add([[x1, y1], [x2, y2]], { kind: 'bridge', z0: 0, z1: 0.9 });
  for (const p of list) {
    if (p.k === 'lot') for (const c of parkedCars(p)) out.add(rect(c.x, c.y, c.a, ...CAR_BOX), { kind: 'car' });
    else if (p.k === 'fuel') { const [sl] = fuelScale(p); out.add(rect(p.x, p.y, p.a, FUEL.island[0] * sl, FUEL.island[1]), { kind: 'pole' }); if (p.s) out.add(rect(...p.s, 0.3, 1.2), { kind: 'pole' }); }
    else if (p.k === 'gate') out.add(rect(p.x, p.y, p.a, 0.5, 13), { kind: 'building', name: p.n });
    else if (p.k === 'play') out.add(rect(p.x, p.y, p.a, 8, 3.4), { kind: 'pole' });
    else if (sizeOf(p)) out.add(rect(p.x, p.y, p.a, ...sizeOf(p)), { kind: POINT_KIND[p.k] ?? 'statue', z0: 0, z1: p.k === 'bike' ? 1.1 : 2 });
    else if (p.k === 'court') for (const s of courtPosts(p)) out.add(rect(...s, p.a, 0.2, 0.2), { kind: 'pole' });
  }
  return out;
}
// 籃球架、球門和球網柱子的位置
export function courtPosts(p) {
  const [l, w] = [p.l / 2, p.w / 2];
  if (p.t === 'basketball') return p.l < 19 ? [off(p, l - 0.3, 0)] : [off(p, l - 0.3, 0), off(p, -l + 0.3, 0)];
  if (p.t === 'soccer') return [[l - 1, 3.6], [l - 1, -3.6], [-l + 1, 3.6], [-l + 1, -3.6]].map(([u, v]) => off(p, u, v));
  return [off(p, 0, w - 0.6), off(p, 0, -w + 0.6)];
}
// 這個點在不在設施的範圍裡，路樹和機車要避開
// 場所占的地，每塊是 [x, y, 方向, 長, 寬]
export const pads = (list) => list.flatMap((p) => {
  if (p.k === 'lot') return p.r.map(([x, y, n]) => [x + Math.cos(p.a) * (n - 1) * 1.3, y + Math.sin(p.a) * (n - 1) * 1.3, p.a, n * 2.6, 5]);
  const [l, w] = p.k === 'gate' ? [0.9, 13] : p.k === 'play' ? [11, 8] : sizeOf(p) ?? (p.l ? [p.l, p.w] : [0, 0]);
  return [[p.x, p.y, p.a, l, w], ...(p.s ? [[p.s[0], p.s[1], 0, 2.6, 2.6]] : [])];
});
export function covers(list, [x, y], room = 1.2) {
  return list.some((p) => {
    const [l, w] = p.k === 'gate' ? [0.9, 13] : p.k === 'play' ? [11, 8] : sizeOf(p) ?? (p.l ? [p.l, p.w] : [0, 0]);
    const inBox = (cx, cy, a, bl, bw) => { const [dx, dy] = [x - cx, y - cy]; return Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) < bl / 2 + room && Math.abs(-dx * Math.sin(a) + dy * Math.cos(a)) < bw / 2 + room; };
    if (p.k === 'lot') return p.r.some(([rx, ry, n]) => inBox(rx + Math.cos(p.a) * (n - 1) * 1.3, ry + Math.sin(p.a) * (n - 1) * 1.3, p.a, n * 2.6, 5));
    return inBox(p.x, p.y, p.a, l, w) || (p.s && Math.hypot(p.s[0] - x, p.s[1] - y) < 2.5);
  });
}
