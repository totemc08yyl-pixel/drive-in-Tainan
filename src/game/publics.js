// 臺南市立圖書館新總館、公有市場和體育館。位置、外框和名稱是 OpenStreetMap 的資料。
// 圖書館照公開介紹做成越往上越大的倒階梯、四根一組的細柱和直條鋁格柵（地上 6 層）；市場和體育館是這類建築常見樣子的示意。
import * as THREE from 'three';
import { tradeCell } from './facades.js';
import { within } from './houses.js';
import { masonry } from './museums.js';
import { pairs } from './tiles.js';

const c = (v) => new THREE.Color(v);
const CREAM = [0xe3dccb, 0xdcd6c8, 0xd9cdb8, 0xe2e0d8].map(c);
const ROOFS = [0x5f8f86, 0x4a7596, 0xa35a48, 0x9fa8a6, 0x6f8f6a].map(c);
const SEATS = [0x3d6f96, 0xa5503f, 0x4f8468, 0xc08a3a].map(c);
const T = { glass: c(0x2f4954), pale: c(0x54727c), steel: c(0xc2c6c5), frame: c(0x4b5153), white: c(0xefece3), slat: c(0xd9c9b4), slat2: c(0xc9b59c), under: c(0xb8946a), deck: c(0xa6a59d), base: c(0x8c8a82), brick: c(0xa8644c), unit: c(0xd4d7d3), dark: c(0x394043) };
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
const LIT = { r: 1, g: 1, b: 1, a: 0.35 };
const LIBRARY = 'way/571733081';
const areaOf = (p) => Math.abs(p.reduce((s, a, i) => { const e = p[(i + 1) % p.length]; return s + a[0] * e[1] - e[0] * a[1]; }, 0)) / 2;

export const PUBLICS = ['library', 'bazaar', 'gym'];
export function publicOf(b) {
  const n = b.n ?? '';
  if (b.id === LIBRARY) return 'library';
  if (b.v > 4 || (!n && b.k !== 'sports_hall') || ['roof', 'carport', 'construction', 'apartments', 'house'].includes(b.k)) return null;
  if (!b.p) return null;
  const size = areaOf(pairs(b.p));
  // 西市場是古蹟，樣子不同
  if (size > 340 && /市場/.test(n) && !/^西市場|外賣店|超級市場/.test(n)) return 'bazaar';
  if (size > 500 && (b.k === 'sports_hall' || /(體育館|運動中心|羽球館|球類館|禮堂)/.test(n) || (size > 600 && /活動中心/.test(n) && !/里|社區|老人|學生|行政/.test(n))) && !/停車/.test(n)) return 'gym';
  return null;
}
const floorsIn = (make, b) => (make === 'library' ? 6 : b.v ?? (make === 'bazaar' ? (areaOf(pairs(b.p)) > 1100 ? 2 : 1) : 2));
export const publicSize = (make, b) => { const floors = floorsIn(make, b); return [floors, make === 'library' ? 29 : b.h ?? (make === 'bazaar' ? floors * 3.7 + 1.4 : Math.max(9.5, floors * 4))]; };

export function publics(kit) {
  const { b, p, whole, fill, out, block, quad, prism, cap, inset, P, plaque } = kit;
  const { edges, lengthwise } = masonry(kit);
  const luck = (n) => { const v = Math.sin(p[0][0] * 12.9 + p[0][1] * 78.2 + n * 37.7) * 43758.5; return v - Math.floor(v); };
  const pick = (list, n) => list[Math.floor(luck(n) * list.length)];
  const walls = edges(p).filter(([, len]) => len > 1.5);
  const turnOf = (f) => Math.atan2(f.v[1], f.v[0]);
  const panel = (f, s0, s1, z0, z1, color, o = 0.06) => quad(out.paint, [P(f, s0, o, z0), P(f, s1, o, z0), P(f, s1, o, z1), P(f, s0, o, z1)], color, UV, [...f.v, 0]);
  const shop = (f, s0, s1, z0, z1, trade, o = 0.07) => out.panel.picture([P(f, s0, o, z0), P(f, s1, o, z0), P(f, s1, o, z1), P(f, s0, o, z1)], [...f.v, 0], tradeCell(trade), LIT);
  const [front, wide] = walls.map(([f, len]) => [f, len, (f.v[0] * whole.v[0] + f.v[1] * whole.v[1]) * 60 + Math.min(len, 60)]).sort((a, e) => e[2] - a[2])[0];
  const soffit = (q, d, z, color) => { const r = inset(q, d); q.forEach((a, i) => { const j = (i + 1) % q.length; quad(out.paint, [[...a, z], [...q[j], z], [...r[j], z], [...r[i], z]], color, UV, [0, 0, -1]); }); };
  const sheetTop = (q, z, color) => { const [u, v] = [whole.u, whole.v]; for (const t of THREE.ShapeUtils.triangulateShape(q.map((a) => new THREE.Vector2(...a)), [])) { const r = [...t, t[2]].map((k) => q[k]); out.sheet.add(r.map((a) => [...a, z]), [0, 0, 1], r.map((a) => [(a[0] * u[0] + a[1] * u[1]) / 2, (a[0] * v[0] + a[1] * v[1]) / 2]), color); } };

  return {
    library() {
      const H = b.height;
      // 下面三層一層比一層大，最上面三層外面包著格柵
      const tiers = [[13, 0, 5], [8.5, 5, 10], [4.2, 10, 15]];
      for (const [d, z0, z1] of tiers) {
        const q = inset(p, d);
        prism(q, z0 - (z0 ? 0 : 0.3), z1 - z0 + (z0 ? 0 : 0.3), T.glass, out.paint, null);
        for (const [f, len] of edges(q)) {
          if (len < 2) continue;
          const n = Math.max(1, Math.round(len / 2.4));
          for (let i = 0; i < n; i++) if (luck(i * 7 + d) > 0.62) { const [s0, s1] = [-len / 2 + (i * len) / n, -len / 2 + ((i + 1) * len) / n]; if (i % 2) panel(f, s0, s1, z0 + 0.1, z1 - 0.9, T.pale, 0.03); else shop(f, s0, s1, z0 + 0.5, z1 - 1, 'home', 0.03); } // 有人在的閱覽區，晚上亮著燈
          for (let i = 0; i <= n; i++) panel(f, -len / 2 + (i * len) / n - 0.05, -len / 2 + (i * len) / n + 0.05, z0, z1, T.steel, 0.05);
          panel(f, -len / 2, len / 2, z1 - 0.9, z1, T.under, 0.06);
        }
      }
      soffit(inset(p, 8.5), 4.5, 5, T.under); soffit(inset(p, 4.2), 4.3, 10, T.under); soffit(p, 4.2, 15, T.under);
      prism(p, 15, H - 15, T.glass, out.paint, null);
      prism(inset(p, -0.3), 15, 0.5, T.white, out.paint, null); prism(inset(p, -0.3), H - 0.5, 0.6, T.white, out.paint, null);
      cap(p, H - 0.4, T.deck);
      for (const [n, [f, len]] of walls.entries()) {
        for (const z of [19.3, 23.8]) panel(f, -len / 2, len / 2, z, z + 0.5, T.under, 0.05);
        const k = Math.max(1, Math.round(len / 0.85));
        // 格柵的深淺排成一大片一大片的花紋
        for (let i = 0; i <= k; i++) { const s = -len / 2 + (i * len) / k; const wave = Math.sin(i * 0.37 + n) + Math.sin(i * 0.11); block(f, s, 0.18, 15.5, 0.22, 0.32, H - 16, wave > 0 ? T.slat : T.slat2); }
        // 四根一組的細柱
        const m = Math.max(1, Math.round(len / 13));
        for (let i = 0; i < m; i++) for (const [a, d] of [[-0.9, -1.6], [0.9, -1.6], [-0.9, -3], [0.9, -3]]) block(f, -len / 2 + ((i + 0.5) * len) / m + a, d, -0.1, 0.2, 0.2, 15.1, T.white);
      }
      const inner = edges(inset(p, 13)).map(([f, len]) => [f, len, f.v[0] * whole.v[0] + f.v[1] * whole.v[1] + len / 200]).sort((a, e) => e[2] - a[2])[0];
      panel(inner[0], -5, 5, 0, 3.4, T.pale, 0.09);
      plaque(front, 0, 0.5, 16.8, Math.min(wide * 0.5, 13), 'plain0', turnOf(front));
      const f = lengthwise(whole);
      block(f, f.L * 0.2, 0, H - 0.4, 16, 12, 3.2, T.white); for (let i = 0; i < 6; i++) block(f, -f.L * 0.3 + i * 5, 0, H - 0.4, 3.2, 2.2, 1.8, T.unit);
    },
    // 公有市場：一樓整圈攤位，鐵皮雨遮，樓上一排窗，屋頂有高起來的通風天窗
    bazaar() {
      const H = b.height;
      const [wall, roof] = [pick(CREAM, 1), pick(ROOFS, 2)];
      prism(p, -0.3, H + 0.3, wall, out.paint, null);
      prism(inset(p, -0.08), H - 0.5, 0.55, T.white, out.paint, null);
      prism(inset(p, 0.25), H - 0.7, 0.7, T.steel, out.paint, null);
      sheetTop(p, H - 0.65, roof);
      const goods = ['fruit', 'fry', 'noodle', 'dry', 'clothes', 'fruit', 'ware', 'drinks'];
      for (const [n, [f, len]] of walls.entries()) {
        if (len < 5) continue;
        const half = len / 2;
        const k = Math.max(1, Math.round(len / 4.2));
        for (let i = 0; i < k; i++) {
          const [s0, s1] = [-half + (i * len) / k, -half + ((i + 1) * len) / k];
          shop(f, s0 + 0.22, s1 - 0.22, 0.05, 2.85, goods[Math.floor(luck(i * 3 + n * 17) * goods.length)]);
          block(f, s0, 0.06, -0.1, 0.36, 0.2, 3.3, T.white);
          if (H > 6.5) { panel(f, s0 + 0.7, s1 - 0.7, 4.7, 6.2, T.glass); panel(f, (s0 + s1) / 2 - 0.04, (s0 + s1) / 2 + 0.04, 4.7, 6.2, T.steel, 0.09); panel(f, s0 + 0.6, s1 - 0.6, 4.58, 4.7, T.white, 0.1); }
        }
        // 往外斜的鐵皮雨遮
        out.sheet.add([P(f, -half + 0.1, 1.5, 2.95), P(f, half - 0.1, 1.5, 2.95), P(f, half - 0.1, 0.02, 3.45), P(f, -half + 0.1, 0.02, 3.45)], [f.v[0] * 0.3, f.v[1] * 0.3, 0.95], [[0, 0], [len / 2, 0], [len / 2, 0.8], [0, 0.8]], roof);
        quad(out.paint, [P(f, -half + 0.1, 1.48, 2.93), P(f, half - 0.1, 1.48, 2.93), P(f, half - 0.1, 0.02, 3.42), P(f, -half + 0.1, 0.02, 3.42)], T.steel, UV, [0, 0, -1]);
      }
      const size = Math.min(wide * 0.6, 9);
      // 平房的店名架在屋簷上
      const z = H > 6.5 ? H - 0.1 : H + size / 16 + 0.1;
      if (size > 1.5) { block(front, 0, 0.1, z - size / 16 - 0.1, size + 0.3, 0.16, size / 8 + 0.2, T.frame); plaque(front, 0, 0.26, z, size, 'plain2', turnOf(front)); }
      const f = lengthwise(whole);
      const [L, W] = [f.L * 0.7, Math.min(f.W * 0.24, 6)];
      if (L > 8 && f.W > 12 && [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([s, t]) => within(P(f, (s * L) / 2, (t * W) / 2, 0).slice(0, 2), p))) {
        block(f, 0, 0, H - 0.65, L, W, 1.5, T.dark);
        for (const s of [1, -1]) out.sheet.add([P(f, -L / 2 - 0.4, s * (W / 2 + 0.5), H + 0.75), P(f, L / 2 + 0.4, s * (W / 2 + 0.5), H + 0.75), P(f, L / 2 + 0.4, 0, H + 1.7), P(f, -L / 2 - 0.4, 0, H + 1.7)], [f.v[0] * s * 0.3, f.v[1] * s * 0.3, 0.95], [[0, 0], [L / 2, 0], [L / 2, W / 4], [0, W / 4]], roof);
        for (const e of [1, -1]) quad(out.paint, [P(f, e * (L / 2), -W / 2, H + 0.8), P(f, e * (L / 2), W / 2, H + 0.8), P(f, e * (L / 2), 0, H + 1.65), P(f, e * (L / 2), 0, H + 1.65)], T.white, UV, [f.u[0] * e, f.u[1] * e, 0]);
      }
    },
    // 體育館、學校的活動中心：高高的牆，上面一排窗，方正的蓋弧形屋頂
    gym() {
      const H = b.height;
      const [wall, band, roof] = [pick(CREAM, 1), pick(SEATS, 2), pick(ROOFS, 3)];
      prism(p, -0.3, H + 0.3, wall, out.paint, null);
      prism(inset(p, -0.06), -0.3, 1.5, T.brick, out.paint, null);
      prism(inset(p, -0.09), H - 0.9, 0.5, band, out.paint, null);
      for (const [f, len] of walls) {
        if (len < 6) continue;
        const k = Math.max(1, Math.round(len / 5));
        const at = (i) => -len / 2 + (i * len) / k;
        for (let i = 0; i <= k; i++) block(f, at(i), 0.12, -0.1, 0.55, 0.28, H - 0.7, T.white);
        for (let i = 0; i < k; i++) {
          panel(f, at(i) + 0.6, at(i + 1) - 0.6, H - 3.2, H - 1.5, T.glass); panel(f, (at(i) + at(i + 1)) / 2 - 0.05, (at(i) + at(i + 1)) / 2 + 0.05, H - 3.2, H - 1.5, T.steel, 0.09);
          if (f !== front && luck(i + len) > 0.45) { panel(f, at(i) + 1, at(i + 1) - 1, 1.9, 3.2, T.glass); panel(f, at(i) + 0.9, at(i + 1) - 0.9, 1.78, 1.9, T.white, 0.1); }
        }
      }
      const gate = Math.min(wide * 0.5, 9);
      if (gate > 2.5) { panel(front, -gate / 2, gate / 2, 0, 3, T.glass, 0.3); for (let s = -gate / 2; s <= gate / 2 + 0.01; s += gate / 4) panel(front, s - 0.05, s + 0.05, 0, 3, T.steel, 0.33); block(front, 0, 1.1, 3.1, gate + 1.6, 2.2, 0.35, T.white); }
      if (b.name) plaque(front, 0, 0.35, Math.min(5.2, H - 4.2), Math.min(wide * 0.5, 8), 'plain0', turnOf(front));
      const f = lengthwise(whole);
      if (fill > 0.93 && f.W > 13 && f.W < 70) {
        const [L, W, rise, N] = [f.L + 1.2, f.W + 1.4, Math.min(7, f.W * 0.17), 12];
        const arc = (k) => { const t = -1 + (2 * k) / N; return [(t * W) / 2, H - 0.25 + rise * (1 - t * t)]; };
        for (let k = 0; k < N; k++) {
          const [[d0, z0], [d1, z1]] = [arc(k), arc(k + 1)];
          const slope = (z1 - z0) / (d1 - d0);
          out.sheet.add([P(f, -L / 2, d0, z0), P(f, L / 2, d0, z0), P(f, L / 2, d1, z1), P(f, -L / 2, d1, z1)], [-f.v[0] * slope, -f.v[1] * slope, 1], [[0, (k * W) / N / 2], [L / 2, (k * W) / N / 2], [L / 2, ((k + 1) * W) / N / 2], [0, ((k + 1) * W) / N / 2]], roof);
          for (const e of [1, -1]) {
            const g = (s, d, z) => P(f, (e * s) / 2, d, z);
            quad(out.paint, [g(f.L, d0, H - 0.3), g(f.L, d1, H - 0.3), g(f.L, d1, z1 - 0.02), g(f.L, d0, z0 - 0.02)], wall, UV, [f.u[0] * e, f.u[1] * e, 0]);
            quad(out.paint, [g(L, d0, z0 - 0.35), g(L, d1, z1 - 0.35), g(L, d1, z1), g(L, d0, z0)], T.white, UV, [f.u[0] * e, f.u[1] * e, 0]);
          }
        }
        for (const e of [1, -1]) { const [d, z] = arc(e > 0 ? N : 0); quad(out.paint, [P(f, -L / 2, d, z - 0.35), P(f, L / 2, d, z - 0.35), P(f, L / 2, d, z), P(f, -L / 2, d, z)], T.white, UV, [f.v[0] * e, f.v[1] * e, 0]); quad(out.paint, [P(f, -L / 2, d, z - 0.3), P(f, L / 2, d, z - 0.3), P(f, L / 2, e * (f.W / 2 - 0.1), z - 0.3), P(f, -L / 2, e * (f.W / 2 - 0.1), z - 0.3)], T.white, UV, [0, 0, -1]); }
      } else { const q = inset(p, -0.8); prism(q, H - 0.35, 0.6, T.white, out.paint, null); soffit(q, 0.8, H - 0.35, T.white); sheetTop(q, H + 0.22, roof); }
    },
  };
}
