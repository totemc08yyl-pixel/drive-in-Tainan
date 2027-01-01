// 量販店、百貨公司和展覽館。位置、外框、名稱和部分樓層是 OpenStreetMap 的資料；
// 牆面、顏色、大門和屋頂設備是依照這類建築常見樣子的示意，不是照各家店的實際外觀。
import * as THREE from 'three';
import { tradeCell } from './facades.js';
import { within } from './houses.js';
import { masonry } from './museums.js';
import { TRADES } from './shopfronts.js';
import { pairs } from './tiles.js';

const c = (v) => new THREE.Color(v);
const WALLS = [0xe6e5df, 0xdcdedc, 0xe2dccd, 0xced4d6].map(c);
const SILVER = [0xd9dcdc, 0xe4e2dc, 0xcfd3d2].map(c);
const ROOFS = [0xb9bfbf, 0x9fb0b6, 0xc2c0b6, 0x8fa79a].map(c);
const BANDS = [0xb8392f, 0x22639c, 0x2f8455, 0xd9822b, 0x3d4a54, 0x7a2b4c].map(c);
const POSTERS = [0xd05a46, 0x3f86a8, 0xe0a83c, 0x6a5a92, 0x4c9a72, 0xc86b8e].map(c);
const T = { joint: c(0xb9bdba), base: c(0x7f8583), glass: c(0x34505c), pale: c(0x5f8594), steel: c(0xc4c9c9), frame: c(0x4a5256), roof: c(0xa9aaa3), deck: c(0x8b8d89), unit: c(0xd5d8d4), dark: c(0x394044), white: c(0xf1efe8), door: c(0x79858b), ink: c(0xece9df) };
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
const LIT = { r: 1, g: 1, b: 1, a: 0.3 };
const LEVEL = { mall: 4.8, store: 4.6, expo: 5 };
const areaOf = (p) => Math.abs(p.reduce((s, a, i) => { const e = p[(i + 1) % p.length]; return s + a[0] * e[1] - e[0] * a[1]; }, 0)) / 2;

// 只認名稱和用途都清楚的；市場、餐廳和小店不算
export function storeOf(b) {
  const n = b.n ?? '';
  if (!n || !['retail', 'supermarket', 'commercial', 'yes'].includes(b.k)) return null;
  const size = areaOf(pairs(b.p));
  if (size < 550) return null;
  if (/(世貿展覽|會展中心|展覽中心)/.test(n)) return 'expo';
  if (size > 1400 && /(新光三越|遠東百貨|購物中心|OUTLET|誠品生活|南紡置地|FOCUS|商場$)/i.test(n)) return 'mall';
  if (b.v > 3 || b.h > 16) return null;
  return /(家樂福|大全聯|全聯|愛買|好市多|大潤發|萬家福|特力屋|HOLA|宜得利|燦坤|順發|小北百貨|五金|寶雅|Uniqlo|^NET$|超市|量販|傢[俱具]|家具|迪卡儂|BMW|賓士|HYUNDAI|展示中心|東東宴會|健身|WorldGym|思夢樂|隆美|輕鬆購)/i.test(n) ? 'store' : null;
}
export const STORES = ['mall', 'store', 'expo'];
export const floorsOf = (make, b) => (b.v && b.v < 20 ? b.v : b.h ? Math.max(1, Math.round(b.h / LEVEL[make])) : make === 'mall' ? 4 : make === 'expo' ? 3 : areaOf(pairs(b.p)) > 2500 ? 2 : 1);
export const storeHeight = (make, b) => b.h ?? floorsOf(make, b) * LEVEL[make] + 1.6;
const insideOf = (n) => (/Uniqlo|NET|思夢樂/i.test(n) ? 'clothes' : /BMW|賓士|HYUNDAI|展示/.test(n) ? 'show' : /特力|HOLA|宜得利|傢|家具|隆美/i.test(n) ? 'home' : /五金|燦坤|順發/.test(n) ? 'ware' : /寶雅/.test(n) ? 'drug' : 'store');

export function stores(kit) {
  const { b, p, whole, out, block, quad, prism, cap, inset, P, plaque } = kit;
  const { edges, lengthwise } = masonry(kit);
  const luck = (n) => { const v = Math.sin(p[0][0] * 12.9 + p[0][1] * 78.2 + n * 37.7) * 43758.5; return v - Math.floor(v); };
  const pick = (list, n) => list[Math.floor(luck(n) * list.length)];
  const walls = edges(p).filter(([, len]) => len > 1.5);
  const turnOf = (f) => Math.atan2(f.v[1], f.v[0]);
  const fill = (f, s0, s1, z0, z1, color, o = 0.06) => quad(out.paint, [P(f, s0, o, z0), P(f, s1, o, z0), P(f, s1, o, z1), P(f, s0, o, z1)], color, UV, [...f.v, 0]);
  // 大門開在朝馬路、最長的那一面
  const [front, wide] = walls.map(([f, len]) => [f, len, (f.v[0] * whole.v[0] + f.v[1] * whole.v[1]) * 60 + Math.min(len, 60)]).sort((a, e) => e[2] - a[2])[0];
  const shopCell = tradeCell(TRADES.includes(insideOf(b.name ?? '')) ? insideOf(b.name ?? '') : 'store');
  // 一排亮著燈的玻璃櫥窗
  const windows = (f, s0, s1, z0, z1, each = 4, cell = shopCell) => {
    const n = Math.max(1, Math.round((s1 - s0) / each));
    const w = (s1 - s0) / n;
    for (let i = 0; i < n; i++) { const [a, e] = [s0 + i * w + 0.06, s0 + (i + 1) * w - 0.06]; out.panel.picture([P(f, a, 0.08, z0), P(f, e, 0.08, z0), P(f, e, 0.08, z1), P(f, a, 0.08, z1)], [...f.v, 0], cell, LIT); }
    for (let i = 0; i <= n; i++) block(f, s0 + i * w, 0.1, z0, 0.12, 0.14, z1 - z0, T.frame);
    block(f, (s0 + s1) / 2, 0.1, z1, s1 - s0 + 0.12, 0.16, 0.18, T.frame);
  };
  // 玻璃帷幕：淺一點和深一點的玻璃交錯，外面是細框
  const curtain = (f, s0, s1, z0, z1, each = 2.6, high = 2.4) => {
    const [n, m] = [Math.max(1, Math.round((s1 - s0) / each)), Math.max(1, Math.round((z1 - z0) / high))];
    const [w, h] = [(s1 - s0) / n, (z1 - z0) / m];
    fill(f, s0, s1, z0, z1, T.glass, 0.07);
    for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) if (luck(i * 7 + k * 13 + s0) > 0.72) fill(f, s0 + i * w, s0 + (i + 1) * w, z0 + k * h, z0 + (k + 1) * h, T.pale, 0.085);
    for (let i = 0; i <= n; i++) fill(f, s0 + i * w - 0.05, s0 + i * w + 0.05, z0, z1, T.steel, 0.12);
    for (let k = 0; k <= m; k++) fill(f, s0, s1, z0 + k * h - 0.05, z0 + k * h + 0.05, T.steel, 0.11);
  };
  // 屋頂的冷氣主機、風管和機房，只放在外框裡面
  const plant = (top) => {
    const f = lengthwise(whole);
    const ok = (a, d, L, W) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([s, t]) => within(P(f, a + (s * L) / 2, d + (t * W) / 2, 0).slice(0, 2), p));
    const [L, W] = [Math.min(f.L - 10, 120), Math.min(f.W - 8, 70)];
    if (L < 8 || W < 5) return;
    if (ok(L * 0.32, W * 0.2, 6, 5)) { block(f, L * 0.32, W * 0.2, top, 5.4, 4.4, 2.9, pick(WALLS, 8)); block(f, L * 0.32, W * 0.2 + 2.22, top, 1, 0.06, 2.1, T.door); }
    for (let i = 0; i < Math.min(9, Math.floor(L / 6)); i++) {
      const [a, d] = [-L * 0.42 + i * 4.6, -W * 0.22];
      if (!ok(a, d, 3.4, 2.6)) continue;
      block(f, a, d, top + 0.25, 2.9, 1.9, 1.5, T.unit); block(f, a, d, top + 1.75, 2.2, 1.3, 0.12, T.dark);
      for (const s of [1, -1]) block(f, a + s, d, top, 0.16, 1.9, 0.25, T.dark);
    }
    if (ok(-L * 0.1, W * 0.02, L * 0.5, 1)) block(f, -L * 0.1, W * 0.02, top + 0.45, L * 0.5, 0.8, 0.7, T.steel);
  };
  const shell = (H, wall, roof) => { prism(p, -0.3, H + 0.3, wall, out.paint, null); prism(inset(p, 0.3), H - 1, 1, T.steel, out.paint, null); prism(inset(p, -0.06), H - 0.2, 0.25, T.steel, out.paint, null); if (roof) cap(p, H - 0.95, roof); };
  // 雨遮：從牆面伸出去，不落柱，也不伸到馬路上
  const awning = (f, s, z, L, color) => { block(f, s, 0.85, z, L, 1.7, 0.35, color); for (const k of [-0.4, 0, 0.4]) block(f, s + k * L, 0.8, z - 0.05, 0.5, 0.5, 0.06, T.white); };

  return {
    // 量販店、家具店：鐵皮方盒，一條色帶，大門有玻璃和雨遮
    store() {
      const H = b.height;
      const [wall, band] = [pick(WALLS, 1), pick(BANDS, 2)];
      shell(H, wall, null);
      // 鐵皮浪板屋頂
      const [u, v] = [whole.u, whole.v];
      const uv = (q) => [(q[0] * u[0] + q[1] * u[1]) / 2, (q[0] * v[0] + q[1] * v[1]) / 2];
      const tone = pick(ROOFS, 4);
      for (const t of THREE.ShapeUtils.triangulateShape(p.map((q) => new THREE.Vector2(...q)), [])) { const q = [...t, t[2]].map((k) => p[k]); out.sheet.add(q.map((a) => [...a, H - 0.95]), [0, 0, 1], q.map(uv), tone); }
      prism(inset(p, -0.07), -0.3, 0.9, T.base, out.paint, null);
      const strip = Math.min(1.5, H * 0.18);
      prism(inset(p, -0.1), H - strip - 0.35, strip, band, out.paint, null);
      for (const [f, len] of walls) {
        const n = Math.max(1, Math.round(len / 4));
        for (let i = 1; i < n; i++) { const s = -len / 2 + (i * len) / n; fill(f, s - 0.04, s + 0.04, 0.6, H - strip - 0.4, T.joint, 0.03); }
        if (f === front || len < 14) continue;
        // 側面高處一排窄窗，後面有卸貨門
        if (H > 6) for (let i = 0; i < n; i += 2) { const s = -len / 2 + ((i + 0.5) * len) / n; fill(f, s - 1.3, s + 1.3, H - strip - 1.9, H - strip - 0.9, T.glass); }
        if (f.v[0] * front.v[0] + f.v[1] * front.v[1] < -0.5) for (const k of [-1, 0, 1]) { fill(f, k * 4.4 - 1.6, k * 4.4 + 1.6, 0.1, 3.6, T.door, 0.1); for (let z = 0.5; z < 3.5; z += 0.5) fill(f, k * 4.4 - 1.6, k * 4.4 + 1.6, z, z + 0.05, T.dark, 0.12); }
      }
      const gate = Math.min(wide * 0.7, H > 7 ? 22 : 16);
      windows(front, -gate / 2, gate / 2, 0.1, 3.3, 3.4);
      awning(front, 0, 3.55, gate + 1.2, band);
      // 門上方一塊色板，掛店名
      const [z0, z1] = [4.1, H - 0.1];
      const sign = Math.min(gate * 0.9, (z1 - z0) * 6, 14);
      if (z1 - z0 > 1.2) fill(front, -gate / 2 - 0.3, gate / 2 + 0.3, z0, z1, band, 0.16);
      if (sign > 2) plaque(front, 0, 0.3, z1 - z0 > 1.2 ? (z0 + z1) / 2 : H - 0.8, sign, 'plain0', turnOf(front));
      plant(H - 0.95);
    },
    // 百貨公司、購物中心：一樓整圈櫥窗，上面分層的金屬飾板，正面一塊玻璃帷幕和幾幅大海報
    mall() {
      const H = b.height;
      const floors = Math.max(2, Math.round((H - 1.6) / LEVEL.mall));
      const each = (H - 1.6) / floors;
      const wall = pick(SILVER, 1);
      shell(H, wall, T.deck);
      for (const [n, [f, len]] of walls.entries()) {
        const half = len / 2;
        if (len > 7) { windows(f, -half + 0.8, half - 0.8, 0.15, 3.7, 4.5, tradeCell(['clothes', 'show', 'bake', 'home'][n % 4])); if (len > 12) block(f, 0, 0.55, 4, len - 1.6, 1.1, 0.3, T.steel); }
        for (let k = 1; k < floors; k++) { const z = k * each; fill(f, -half, half, z + 0.15, z + 0.4, T.joint, 0.05); }
        if (len < 10) continue;
        const main = f === front;
        const [g0, g1] = main ? [-Math.min(9, len * 0.18), Math.min(9, len * 0.18)] : [0, 0];
        if (main) { curtain(f, g0, g1, 4.5, H - 2.6); block(f, 0, 1.1, 4.05, g1 - g0 + 2, 2.2, 0.45, T.white); }
        // 直的飾條，間隔有疏有密
        for (let s = -half + 1.2, i = 0; s < half - 1; s += luck(i + n * 31) < 0.5 ? 1.5 : 2.6, i++) if (s < g0 - 0.6 || s > g1 + 0.6) block(f, s, 0.12, 4.8, 0.14, 0.24, H - 6.2, T.ink);
        // 海報：只放在比較長的面
        if (len > 26 && H > 11) for (const k of [-1, 1]) {
          const s = main ? k * (g1 + (half - g1) / 2) : k * len * 0.24;
          const [w, h] = [Math.min(4.2, (half - g1) * 0.32), Math.min(H - 8, 10)];
          const tone = pick(POSTERS, n * 5 + k + 9);
          block(f, s, 0.25, 6, w * 2 + 0.3, 0.3, h + 0.3, T.frame);
          fill(f, s - w, s + w, 6.15, 6.15 + h, tone, 0.43);
          // 簡單的圖形：一個大圓、一條斜帶和底下的白框
          const [cz, r] = [6.15 + h * 0.62, Math.min(w * 0.6, h * 0.26)];
          for (let i = 0; i < 16; i++) { const [x, y] = [(i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2]; quad(out.paint, [P(f, s, 0.46, cz), P(f, s + Math.cos(x) * r, 0.46, cz + Math.sin(x) * r), P(f, s + Math.cos(y) * r, 0.46, cz + Math.sin(y) * r), P(f, s, 0.46, cz)], T.ink, UV, [...f.v, 0]); }
          fill(f, s - w * 0.75, s + w * 0.75, 6.15 + h * 0.1, 6.15 + h * 0.2, T.ink, 0.46); fill(f, s - w * 0.5, s + w * 0.5, 6.15 + h * 0.24, 6.15 + h * 0.28, T.ink, 0.46);
        }
      }
      plaque(front, 0, 0.4, H - 1.5, Math.min(wide * 0.45, 13), 'plain0', turnOf(front));
      plant(H - 0.95);
    },
    // 展覽館：大面玻璃，薄薄的大屋頂往外挑，下面一排細柱
    expo() {
      const H = b.height;
      const wall = WALLS[0];
      prism(p, -0.3, H - 1, wall, out.paint, null);
      prism(inset(p, -1.4), H - 1.3, 1, T.white, out.paint, null);
      cap(inset(p, -1.4), H - 0.3, T.roof);
      // 屋頂底面（從下面看得到）
      p.forEach((a, i) => { const q = inset(p, -1.4); const j = (i + 1) % p.length; quad(out.paint, [[...a, H - 1.3], [...p[j], H - 1.3], [...q[j], H - 1.3], [...q[i], H - 1.3]], T.ink, UV, [0, 0, -1]); });
      for (const [f, len] of walls) {
        if (len < 12) continue;
        const half = len / 2;
        if (f === front) { curtain(f, -half + 1, half - 1, 0.1, H - 1.6, 3, 2.6); block(f, 0, 1, 4.2, 18, 2, 0.5, T.white); windows(f, -6, 6, 0.1, 3.3, 3, tradeCell('show')); } else {
          for (let s = -half + 6; s < half - 1; s += 6) fill(f, s - 0.05, s + 0.05, 0.4, H - 1.6, T.joint, 0.03);
          curtain(f, -half + 2, half - 2, H - 5, H - 2, 3, 3);
          for (let s = -half + 9; s < half - 6; s += 18) { fill(f, s - 2.2, s + 2.2, 0, 4.4, T.door, 0.08); for (let z = 0.6; z < 4.2; z += 0.6) fill(f, s - 2.2, s + 2.2, z, z + 0.05, T.dark, 0.1); }
        }
        for (let s = -half + 1.5; s < half; s += 9) block(f, s, 0.9, -0.1, 0.32, 0.32, H - 1.2, T.steel);
      }
      plaque(front, 0, 0.5, Math.min(7.2, H - 3.2), Math.min(wide * 0.3, 14), 'plain0', turnOf(front));
      // 屋頂的長條天窗
      const f = lengthwise(whole);
      for (let a = -f.L / 2 + 10; a < f.L / 2 - 8; a += 12) { const w = f.W * 0.62; if ([[-2, -0.5], [2, -0.5], [2, 0.5], [-2, 0.5]].every(([s, t]) => within(P(f, a + s, t * w, 0).slice(0, 2), p))) { block(f, a, 0, H - 0.35, 3, w, 0.7, T.steel); block(f, a, 0, H + 0.35, 2.6, w - 0.5, 0.06, T.pale); } }
    },
  };
}
