// 臺南火車站：1936 年的兩層樓車站。外框是地圖資料；樓高、拱窗、車寄和時鐘的樣子是示意。
import * as THREE from 'three';
import { panelCell } from './facades.js';
import { masonry } from './museums.js';

const c = (v) => new THREE.Color(v);
const T = { wall: c(0xe6d6b0), trim: c(0xf1ead8), base: c(0xa89c86), green: c(0x3f5a50), glass: c(0x33464a), roof: c(0x9f9a8e), dark: c(0x2a2d2c), gold: c(0xc9a24e), white: c(0xf5f2e8) };
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
export const TOP = 11.4;

export function oldStation(kit) {
  const { b, p, out, block, quad, prism, cap, inset, add, P, whole } = kit;
  const { arched, edges } = masonry(kit);
  const panel = (f, s0, s1, z0, z1, color, o = 0.06) => quad(out.paint, [P(f, s0, o, z0), P(f, s1, o, z0), P(f, s1, o, z1), P(f, s0, o, z1)], color, UV, [...f.v, 0]);
  const disc = (f, s, z, r, o, color, n = 20) => { for (let i = 0; i < n; i++) { const [a, e] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2]; out.paint.add([P(f, s, o, z), P(f, s + Math.cos(a) * r, o, z + Math.sin(a) * r), P(f, s + Math.cos(e) * r, o, z + Math.sin(e) * r)], [...f.v, 0], [[0.5, 0.5], [0, 0], [1, 0]], color); } };

  prism(p, -0.3, TOP + 0.3, T.wall, out.tile, null);
  prism(inset(p, -0.1), -0.3, 1.1, T.base, out.paint, null);
  const band = (z, h, o) => { prism(inset(p, -o), z, h, T.trim, out.paint, T.trim); cap(inset(p, -o), z, T.trim, -1); };
  band(5.1, 0.32, 0.16);
  band(TOP - 0.55, 0.28, 0.3);
  band(TOP - 0.27, 0.34, 0.55);
  prism(inset(p, 0.05), TOP, 0.95, T.wall, out.tile, null);
  cap(p, TOP + 0.3, T.roof);
  // 女兒牆壓頂
  { const [o, i] = [inset(p, -0.05), inset(p, 0.45)]; o.forEach((a, k) => { const j = (k + 1) % o.length; quad(out.paint, [[...a, TOP + 1.02], [...o[j], TOP + 1.02], [...i[j], TOP + 1.02], [...i[k], TOP + 1.02]], T.trim, UV, [0, 0, 1]); }); prism(o, TOP + 0.9, 0.12, T.trim, out.paint, null);
    i.forEach((a, k) => { const e = i[(k + 1) % i.length]; quad(out.paint, [[...a, TOP + 0.2], [...e, TOP + 0.2], [...e, TOP + 1.02], [...a, TOP + 1.02]], T.wall, UV, [a[1] - e[1], e[0] - a[0], 0]); }); }

  // 正面朝西，對著站前廣場
  const walls = edges(p).filter(([, len]) => len > 2.6);
  const [front, wide] = walls.filter(([, len]) => len > 12).sort((m, n) => m[0].c[0] - n[0].c[0])[0];
  for (const [f, len] of walls) {
    const n = Math.max(1, Math.round(len / 3.5));
    const w = len / n;
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) / n - 0.5) * len;
      const size = Math.min(1.9, w * 0.56);
      arched(f, s, 0.02, 6.0, size, 3.6, T.glass);
      block(f, s, 0.14, 9.55, 0.3, 0.22, 0.42, T.trim); // 拱心石
      block(f, s, 0.16, 5.72, size + 0.6, 0.3, 0.16, T.trim); // 窗台
      if (f === front) continue;
      panel(f, s - size / 2 - 0.18, s + size / 2 + 0.18, 1.3, 4.35, T.trim);
      out.panel.picture([P(f, s - size / 2, 0.1, 1.5), P(f, s + size / 2, 0.1, 1.5), P(f, s + size / 2, 0.1, 4.15), P(f, s - size / 2, 0.1, 4.15)], [...f.v, 0], panelCell(1, 2), { r: 1, g: 1, b: 1, a: i % 3 ? 0.3 : 0.8 });
    }
    // 壁柱
    if (len > 6) for (let i = 0; i <= n; i++) block(f, (i / n - 0.5) * (len - 0.5), 0.08, 1.1, 0.45, 0.2, TOP - 1.7, T.wall, out.tile, 1.2);
  }
  // 大門：一排玻璃門，門框深綠色
  const doors = 5;
  const bay = (wide - 1.2) / doors;
  for (let i = 0; i < doors; i++) {
    const s = (i - (doors - 1) / 2) * bay;
    panel(front, s - bay / 2 + 0.3, s + bay / 2 - 0.3, 0.05, 4.2, T.green, 0.07);
    out.panel.picture([P(front, s - bay / 2 + 0.42, 0.11, 2.75), P(front, s + bay / 2 - 0.42, 0.11, 2.75), P(front, s + bay / 2 - 0.42, 0.11, 4.08), P(front, s - bay / 2 + 0.42, 0.11, 4.08)], [...front.v, 0], panelCell(1, 2), { r: 1, g: 1, b: 1, a: 0.9 });
    for (const k of [-1, 1]) panel(front, s + k * (bay / 4 - 0.1) - bay / 4 + 0.2, s + k * (bay / 4 - 0.1) + bay / 4 - 0.2, 0.15, 2.6, T.glass, 0.11);
  }
  // 車寄：平頂、方柱，正面一條飾帶
  const [porch, deep] = [Math.min(wide + 1, 17), 3.2]; // 柱子不能站到門前的車道上
  block(front, 0, deep / 2, 4.55, porch, deep, 0.25, T.trim);
  block(front, 0, deep / 2, 4.8, porch + 0.5, deep + 0.5, 0.4, T.trim);
  block(front, 0, deep / 2, 5.2, porch + 0.1, deep + 0.1, 0.35, T.wall, out.tile, 1.2);
  block(front, 0, deep / 2, -0.3, porch, deep, 0.42, T.base);
  for (const s of [-1, -0.36, 0.36, 1]) { const a = s * (porch / 2 - 0.6); block(front, a, deep - 0.7, 0, 0.72, 0.72, 4.6, T.wall, out.tile, 1.2); block(front, a, deep - 0.7, 0, 0.95, 0.95, 0.8, T.base); block(front, a, deep - 0.7, 4.2, 0.95, 0.95, 0.35, T.trim); }
  // 正面屋頂中央的時鐘和兩側的圓飾
  block(front, 0, -0.3, TOP + 0.3, 4.6, 0.8, 2.2, T.wall, out.tile, 1.2);
  block(front, 0, -0.3, TOP + 2.5, 5.1, 1.1, 0.22, T.trim);
  disc(front, 0, TOP + 1.35, 0.95, 0.13, T.dark); disc(front, 0, TOP + 1.35, 0.85, 0.15, T.white);
  const hand = (a, len, w) => { const [x, y] = [Math.sin(a), Math.cos(a)]; const z = TOP + 1.35; quad(out.paint, [P(front, -y * w - x * 0.1, 0.17, z + x * w - y * 0.1), P(front, y * w - x * 0.1, 0.17, z - x * w - y * 0.1), P(front, x * len + y * w * 0.5, 0.17, z + y * len - x * w * 0.5), P(front, x * len - y * w * 0.5, 0.17, z + y * len + x * w * 0.5)], T.dark, UV, [...front.v, 0]); };
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; disc(front, Math.sin(a) * 0.7, TOP + 1.35 + Math.cos(a) * 0.7, i % 3 ? 0.035 : 0.065, 0.16, T.dark, 6); }
  hand(-0.95, 0.48, 0.05); hand(0.95, 0.68, 0.035);
  for (const k of [-1, 1]) { disc(front, k * 5.6, TOP + 0.55, 0.34, 0.1, T.trim, 14); disc(front, k * 5.6, TOP + 0.55, 0.2, 0.12, T.gold, 12); }
  // 大廳上方的採光層
  const hall = { ...front, c: P(front, 0, -11, 0).slice(0, 2) };
  block(hall, 0, 0, TOP, 11, 9, 1.9, T.wall, out.tile, 1.2); block(hall, 0, 0, TOP + 1.9, 11.8, 9.8, 0.25, T.trim);
  for (const k of [1, -1]) for (let i = -2; i <= 2; i++) { const d = { ...hall, c: P(hall, 0, k * 4.5, 0).slice(0, 2), v: front.v.map((v) => v * k) }; panel(d, i * 2 - 0.7, i * 2 + 0.7, TOP + 0.6, TOP + 1.5, T.glass); }
  const turn = Math.atan2(front.v[1], front.v[0]);
  add('plaque', P(front, 0, deep + 0.3, 5.0), turn, { text: 'plain1:臺南車站', wide: 6, rank: 0 });
  for (const a of [-5, 5]) add('flood', P(front, a, deep + 2, 0), 0, { rank: 0 });
  return { front, whole, b };
}
