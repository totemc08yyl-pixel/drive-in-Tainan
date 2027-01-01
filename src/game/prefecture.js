// 國立臺灣文學館（原臺南州廳）：兩層磚造樓房、馬薩式屋頂、正門兩側的圓柱衛塔，門前是四角各三根柱子的車寄。
// 外框、衛塔和車寄的位置是地圖資料；樓高、窗戶數量和顏色是示意。
import * as THREE from 'three';
import { panelCell, PANELS } from './facades.js';
import { masonry } from './museums.js';

const c = (v) => new THREE.Color(v);
const T = { brick: c(0xa9533c), pale: c(0xe2d9c6), base: c(0xa8a092), slate: c(0x8a949b), copper: c(0x86a093), deck: c(0x8b918f), glass: c(0x2f3b40), dark: c(0x24292b), door: c(0x4f3526) };
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
export const EAVE = 10.2;
// 外框上屬於衛塔和車寄的角點
export const TOWERS = [[-2146.7, 7927.6], [-2116.9, 7904]];
export const TOWER_R = 3.6;
export const PORCH = [[-2129.53, 7920.88], [-2123.8, 7915.46]];
const BOW = [[-2150.1, 7929.58], [-2147.08, 7931.3], [-2144.09, 7930.31], [-2116.92, 7907.56], [-2114.3, 7906.33], [-2113.31, 7903.05]]; // 衛塔凸出去的弧線
const near = (a, list, d) => list.some((q) => Math.hypot(a[0] - q[0], a[1] - q[1]) < d);

export function prefecture(kit) {
  const { b, p, out, block, quad, prism, cap, inset, slopes, turned, add, P } = kit;
  const { edges } = masonry(kit);
  // 主樓的外框：拿掉車寄，衛塔凸出去的弧線拉直
  const body = p.filter((a) => !near(a, [...PORCH, ...BOW], 0.5));
  const band = (q, z, h, o, color = T.pale) => { const r = inset(q, -o); prism(r, z, h, color, out.paint, color); cap(r, z, color, -1); };
  const disc = (f, s, o, z, rx, ry, color, n = 16) => { for (let i = 0; i < n; i++) { const [a, e] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2]; out.paint.add([P(f, s, o, z), P(f, s + Math.cos(a) * rx, o, z + Math.sin(a) * ry), P(f, s + Math.cos(e) * rx, o, z + Math.sin(e) * ry)], [...f.v, 0], [[0.5, 0.5], [1, 0.5], [0.5, 1]], color); } };
  const window = (f, s, z, w, h, lit) => {
    block(f, s, 0.04, z - 0.18, w + 0.5, 0.14, h + 0.5, T.pale);
    block(f, s, 0.14, z - 0.3, w + 0.7, 0.34, 0.16, T.pale);
    block(f, s, 0.1, z + h + 0.1, 0.34, 0.22, 0.5, T.pale);
    out.panel.picture([P(f, s - w / 2, 0.13, z), P(f, s + w / 2, 0.13, z), P(f, s + w / 2, 0.13, z + h), P(f, s - w / 2, 0.13, z + h)], [...f.v, 0], panelCell(1, PANELS.upper[0]), { r: 1, g: 1, b: 1, a: lit });
  };

  prism(body, -0.3, EAVE + 0.3, T.brick, out.tile, null);
  band(body, -0.3, 1.25, 0.16, T.base);
  for (let z = 1.6; z < 4.6; z += 0.72) band(body, z, 0.24, 0.05); // 一樓的水平石帶
  band(body, 5.0, 0.42, 0.22);
  band(body, EAVE - 0.95, 0.3, 0.14);
  band(body, EAVE - 0.3, 0.42, 0.55);
  // 馬薩式屋頂：下段很陡，上段平緩
  const rim = inset(body, -0.25);
  slopes(rim, EAVE + 0.1, 1.9, 3.7, T.slate);
  const upper = inset(rim, 1.8);
  band(upper, EAVE + 3.75, 0.2, 0.06, T.copper);
  slopes(upper, EAVE + 3.95, 3, 0.75, T.slate);
  cap(inset(upper, 3), EAVE + 4.72, T.deck);

  for (const [f, len] of edges(body)) {
    if (len < 3.4) continue;
    const n = Math.max(1, Math.round(len / 3.5));
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) / n - 0.5) * len;
      const q = P(f, s, 0, 0);
      if (near(q, TOWERS, TOWER_R + 0.9) || near(q, [[(PORCH[0][0] + PORCH[1][0]) / 2 - 2.7, (PORCH[0][1] + PORCH[1][1]) / 2 - 2.9]], 4.4)) continue;
      const lit = (i * 7 + Math.round(len)) % 4 ? 0.35 : 0.85;
      window(f, s, 1.75, 1.35, 2.5, lit);
      window(f, s, 6.1, 1.35, 2.45, 1.2 - lit);
      // 屋簷上輪流開老虎窗和牛眼窗
      if (i % 2 || n < 2) continue;
      const k = i % 4 ? 1 : 0;
      if (k) { block(f, s, -0.55, EAVE + 0.6, 1.5, 1.5, 1.9, T.pale); block(f, s, -0.5, EAVE + 2.5, 1.9, 1.9, 0.2, T.copper); block(f, s, 0.22, EAVE + 0.85, 1, 0.06, 1.4, T.glass); block(f, s, 0.26, EAVE + 0.85, 0.07, 0.05, 1.4, T.pale); }
      else { block(f, s, -0.6, EAVE + 0.7, 1.5, 1.3, 1.5, T.pale); disc(f, s, 0.08, EAVE + 1.5, 0.68, 0.68, T.copper); disc(f, s, 0.11, EAVE + 1.5, 0.5, 0.5, T.glass); }
    }
  }

  // ---------- 衛塔 ----------
  const [e0, e1] = PORCH;
  const wide = Math.hypot(e1[0] - e0[0], e1[1] - e0[1]);
  const u = [(e1[0] - e0[0]) / wide, (e1[1] - e0[1]) / wide];
  const v = [-u[1], u[0]];
  const top = EAVE + 2.6;
  for (const t of TOWERS) {
    const [r, n] = [TOWER_R, 24];
    turned(t, [[r, -0.3], [r, top]], n, T.brick, out.tile);
    turned(t, [[r + 0.18, -0.3], [r + 0.18, 0.95]], n, T.base);
    for (let z = 1.6; z < 4.6; z += 0.72) turned(t, [[r + 0.06, z], [r + 0.06, z + 0.24]], n, T.pale);
    for (const [z, h, o] of [[5, 0.42, 0.22], [EAVE - 0.3, 0.42, 0.25], [top - 0.5, 0.3, 0.25], [top - 0.2, 0.4, 0.5]]) { turned(t, [[r, z], [r + o, z], [r + o, z + h], [r, z + h]], n, T.pale); }
    // 圓頂和頂上的小燈籠
    turned(t, [[r + 0.15, top + 0.2], [r, top + 1.3], [r * 0.86, top + 2.7], [r * 0.62, top + 3.9], [r * 0.34, top + 4.7], [0.7, top + 5]], n, T.copper, out.roof);
    turned(t, [[0.7, top + 5], [0.7, top + 5.9]], 12, T.pale); turned(t, [[0.95, top + 5.9], [0.5, top + 6.6], [0.08, top + 6.9], [0.05, top + 8.1]], 12, T.copper);
    for (const a of [-1.1, -0.38, 0.38, 1.1]) {
      const d = [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[1] * Math.cos(a) + v[0] * Math.sin(a)];
      const f = { c: [t[0] + d[0] * (r - 0.03), t[1] + d[1] * (r - 0.03)], u: [d[1], -d[0]], v: d };
      window(f, 0, 1.75, 0.95, 2.5, 0.5); window(f, 0, 6.1, 0.95, 2.45, 0.7);
      disc(f, 0, 0.1, EAVE + 1.15, 0.5, 0.5, T.pale); disc(f, 0, 0.13, EAVE + 1.15, 0.36, 0.36, T.glass);
    }
  }

  // ---------- 正面：大門、車寄和山牆 ----------
  const back = body.map((a) => [a, (a[0] - e0[0]) * v[0] + (a[1] - e0[1]) * v[1], (a[0] - e0[0]) * u[0] + (a[1] - e0[1]) * u[1]]).filter(([, d, s]) => s > -4 && s < wide + 4 && d > -8);
  const deep = -back.reduce((m, [, d]) => m + d / back.length, 0); // 車寄凸出來多深
  const f = { c: [(e0[0] + e1[0]) / 2 - v[0] * deep, (e0[1] + e1[1]) / 2 - v[1] * deep], u, v };
  const mid = deep / 2;
  block(f, 0, mid, -0.3, wide, deep, 0.5, T.base);
  block(f, 0, mid, 4.75, wide, deep, 0.5, T.pale);
  block(f, 0, mid, 5.25, wide - 0.2, deep, 0.5, T.brick, out.tile, 1.2);
  block(f, 0, mid, 5.75, wide + 0.5, deep + 0.3, 0.28, T.pale);
  const foot = (s, d) => {
    block(f, s, d, 0.2, 0.62, 0.62, 0.9, T.pale); block(f, s, d, 4.5, 0.6, 0.6, 0.26, T.pale);
    turned(P(f, s, d, 0).slice(0, 2), [[0.25, 1.1], [0.24, 2.4], [0.2, 4.5]], 12, T.pale);
  };
  for (const k of [-1, 1]) for (const [d, w] of [[deep - 0.45, -1], [0.45, 1]]) { const s = k * (wide / 2 - 0.45); foot(s, d); foot(s - k * 0.72, d); foot(s, d + w * 0.72); }
  // 露台欄杆
  for (const k of [-1, 1]) block(f, k * (wide / 2 - 0.1), mid, 6.03, 0.2, deep, 0.75, T.pale);
  block(f, 0, deep, 6.03, wide, 0.2, 0.75, T.pale);
  for (const k of [-1, 0, 1]) { block(f, k * 2.15, 0.06, 0.2, 1.7, 0.16, 3.6, T.pale); block(f, k * 2.15, 0.15, 0.2, 1.3, 0.08, 3.2, k ? T.glass : T.door); window(f, k * 2.15, 6.5, 1.25, 2.1, 0.8); }
  // 山牆立在屋簷上，中間一個圓窗
  const [half, z0, rise] = [wide / 2 + 0.6, EAVE + 0.1, 2.9];
  block(f, 0, -0.2, EAVE - 0.3, half * 2 + 0.4, 1.3, 0.45, T.pale);
  for (const [o, color, grow] of [[0.28, T.pale, 0], [0.34, T.brick, 0.42]]) out.paint.add([P(f, -half + grow * 2, o, z0 + grow * 0.5), P(f, half - grow * 2, o, z0 + grow * 0.5), P(f, 0, o, z0 + rise - grow)], [...v, 0], [[0, 0], [1, 0], [0.5, 1]], color);
  for (const k of [-1, 1]) quad(out.paint, [P(f, k * (half + 0.15), 0.5, z0), P(f, 0, 0.5, z0 + rise + 0.15), P(f, 0, -3.4, z0 + rise + 0.15), P(f, k * (half + 0.15), -3.4, z0)], T.copper, UV, [u[0] * k * 0.5, u[1] * k * 0.5, 1]);
  disc(f, 0, 0.38, z0 + 1.15, 0.72, 0.72, T.pale); disc(f, 0, 0.41, z0 + 1.15, 0.54, 0.54, T.glass);

  // ---------- 西側翼樓末端的次要入口：圓弧山牆和牛眼窗 ----------
  const g = { c: [-2184, 7910.6], u: [0, 1], v: [-1, 0] };
  block(g, 0, 0.35, 0, 4.6, 0.9, 4.5, T.pale); block(g, 0, 0.85, 0, 2, 0.06, 3.1, T.door); block(g, 0, 0.5, 4.5, 5.2, 1.3, 0.3, T.pale);
  out.paint.add([P(g, -2.5, 1, 4.8), P(g, 2.5, 1, 4.8), P(g, 0, 1, 6)], [...g.v, 0], [[0, 0], [1, 0], [0.5, 1]], T.pale);
  for (const s of [-1.85, 1.85]) turned(P(g, s, 0.95, 0).slice(0, 2), [[0.27, 0], [0.22, 4.5]], 12, T.pale);
  disc(g, 0, 0.1, EAVE + 0.1, 2.6, 2.3, T.pale, 28); disc(g, 0, 0.14, EAVE + 1.1, 0.72, 0.72, T.brick); disc(g, 0, 0.18, EAVE + 1.1, 0.55, 0.55, T.glass);

  const turn = Math.atan2(v[1], v[0]);
  if (b.name) add('plaque', P(f, 0, deep + 0.05, 5.0), turn, { text: `plain0:${b.name}`, wide: 4.2, rank: 0 });
  for (const s of [-9, 9]) add('flood', P(f, s, deep + 4, 0), 0, { rank: 0 });
  return { body, deep };
}
