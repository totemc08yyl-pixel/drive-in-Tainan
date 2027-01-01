// 特殊用途的房子：大棚頂、停車棚、溫室、畜舍、機堡、儲油槽、工地和警衛亭。
// 位置和外框來自 OpenStreetMap；高度、顏色和樣子是依照這類建築常見樣子的示意。
import * as THREE from 'three';
import { gap2 } from './houses.js';
import { masonry } from './museums.js';
import { pairs } from './tiles.js';

const c = (v) => new THREE.Color(v);
const T = { pane: c(0xffffff), steel: c(0xb9bcb8), dark: c(0x2b3236), glass: c(0x35515f), white: c(0xe9e7df), cement: c(0xa9a69c), film: [c(0xd3dfdc), c(0xc4d5d3), c(0xdde4df)], rust: c(0x8a5a3e), net: c(0x3f7d5a), slab: c(0xb3aea2), yellow: c(0xd8a82c), curtain: [c(0x3f6f9a), c(0x4f7f66), c(0xb9b6a8)], bunker: c(0x8f9180), red: c(0xb0402f) };
const ROOFS = [0x4f7f74, 0x4f7f74, 0x3f6c92, 0xa34f3f, 0x9aa09c, 0x9aa09c].map(c);
// 加油站、月台已經有自己的頂棚；蓋在別的房子上的也不畫
const SKIP = new Set(['way/1551675041', 'way/1290349500', 'way/1460785261', 'way/628809351', 'way/1387328318', 'way/643927927', 'way/643927928', 'way/1448565636', 'way/1549072209', 'way/1207401082', 'way/973986355', 'way/563392543', 'way/563392540', 'way/968122942', 'way/1448539046', 'way/499025857', 'way/499025858', 'way/366088007', 'way/1333283930', 'way/1194832817', 'way/1002109288', 'way/324947679', 'way/187896547', 'way/1389576206', 'way/563392545', 'way/563392547', 'way/563392549', 'way/967436760', 'way/1305615340', 'way/1571620815', 'way/1011066175', 'way/1149645475', 'way/563392553', 'way/377814603', 'way/727221038']);
const KINDS = { roof: 'canopy', carport: 'canopy', greenhouse: 'glass', livestock: 'barn', farm_auxiliary: 'barn', sty: 'barn', chicken_coop: 'barn', cowshed: 'barn', hangar: 'vault', storage_tank: 'tank', silo: 'tank', construction: 'site', guardhouse: 'booth' };
export const isCanopy = (b) => KINDS[b.k] === 'canopy';
export const SHEDS = [...new Set(Object.values(KINDS))];
const areaOf = (p) => Math.abs(p.reduce((s, a, i) => { const e = p[(i + 1) % p.length]; return s + a[0] * e[1] - e[0] * a[1]; }, 0)) / 2;
export function shedOf(b) {
  const make = KINDS[b.k];
  if (!make || SKIP.has(b.id)) return null;
  const size = areaOf(pairs(b.p));
  if (make === 'vault' && size > 1500) return null; // 飛機維修廠是大廠房，不是拱頂
  if (make === 'tank' && b.p.length < 12) return null;
  if (make === 'booth' && size > 90) return null;
  if (make === 'barn' && /[蘭花]/.test(b.n ?? '')) return 'glass';
  return make;
}

// 棚子的柱子：沿著外框每隔幾公尺一根，不立在馬路上。畫面和碰撞用同一份
export function canopyPosts(p, roads) {
  const out = [];
  const size = areaOf(p);
  const step = size < 60 ? 3.2 : size < 800 ? 5.5 : 8;
  const ok = (q) => !roads.some((r) => { if (r.z) return false; const half = r.l * 1.5 + 1.1; const f = r.p; for (let i = 2; i + 1 < f.length; i += 2) if (gap2(q, [f[i - 2], f[i - 1]], [f[i], f[i + 1]]) < half * half) return true; return false; });
  const mid = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
  p.forEach((a, i) => {
    const e = p[(i + 1) % p.length];
    const len = Math.hypot(e[0] - a[0], e[1] - a[1]);
    const n = Math.max(1, Math.round(len / step));
    for (let k = 0; k < n; k++) {
      const q = [a[0] + ((e[0] - a[0]) * k) / n, a[1] + ((e[1] - a[1]) * k) / n];
      const d = Math.hypot(mid[0] - q[0], mid[1] - q[1]) || 1;
      const at = [q[0] + ((mid[0] - q[0]) / d) * 0.35, q[1] + ((mid[1] - q[1]) / d) * 0.35];
      if (ok(at) && out.every((o) => Math.hypot(o[0] - at[0], o[1] - at[1]) > step * 0.45)) out.push(at);
    }
  });
  return out;
}
// 柱子的碰撞：{kind, 方形}，給分塊的障礙物用
export const postBoxes = (data) => data.buildings.filter((b) => isCanopy(b) && !SKIP.has(b.id)).flatMap((b) => canopyPosts(pairs(b.p), data.roads).map(([x, y]) => [[x - 0.12, y - 0.12], [x + 0.12, y - 0.12], [x + 0.12, y + 0.12], [x - 0.12, y + 0.12]]));
const canopyHeight = (size) => (size < 60 ? 2.9 : size < 400 ? 4.3 : size < 1500 ? 5.4 : 6.8);

export function sheds(kit) {
  const { b, p, whole, fill, out, block, quad, prism, inset, turned, P } = kit;
  const { faces, edges, lengthwise } = masonry(kit);
  const size = areaOf(p);
  const luck = (n) => { const v = Math.sin(p[0][0] * 12.9 + p[0][1] * 78.2 + n * 37.7) * 43758.5; return v - Math.floor(v); };
  const pick = (list, n = 1) => list[Math.floor(luck(n) * list.length)];
  // 浪板，上下兩面都看得到
  const sheet = (pts, color, L, W, up = [0, 0, 1]) => { const uv = [[0, 0], [L, 0], [L, W], [0, W]]; quad(out.sheet, pts, color, uv, up); quad(out.sheet, pts.map((q) => [q[0] - up[0] * 0.05, q[1] - up[1] * 0.05, q[2] - 0.05]), color, uv, up.map((v) => -v)); };
  // 一根細桿：兩片交叉的長條，四面都看得到
  const bar = (a, e, w, color = T.yellow) => {
    const d = new THREE.Vector3(...e).sub(new THREE.Vector3(...a)).normalize();
    const s = new THREE.Vector3().crossVectors(d, Math.abs(d.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1)).normalize();
    const t = new THREE.Vector3().crossVectors(d, s);
    for (const [o, n] of [[s, t], [t, s]]) for (const k of [1, -1]) quad(out.paint, [[a, -1], [a, 1], [e, 1], [e, -1]].map(([q, m]) => [q[0] + (o.x * m * w) / 2, q[1] + (o.y * m * w) / 2, q[2] + (o.z * m * w) / 2]), color, [[0, 0], [0.1, 0], [0.1, 1], [0, 1]], [n.x * k, n.y * k, n.z * k]);
  };
  // 兩坡的浪板屋頂，太寬就分成好幾棟並排
  const gables = (f, { L, W, z, pitch = 0.2, span = 16, color, ends = true, low = 0, solar = false }) => {
    const n = Math.max(1, Math.ceil(W / span));
    const w = W / n;
    const h = (w / 2) * pitch;
    for (let i = 0; i < n; i++) {
      const d = -W / 2 + (i + 0.5) * w;
      for (const s of [1, -1]) {
        const up = [f.v[0] * s * pitch, f.v[1] * s * pitch, 1];
        sheet([P(f, -L / 2, d + (s * w) / 2, z), P(f, L / 2, d + (s * w) / 2, z), P(f, L / 2, d, z + h), P(f, -L / 2, d, z + h)], color, L, w / 2, up);
        // 棚頂的光電板，貼著浪板上面一點
        if (solar) { const [a0, a1, d0, d1] = [-L / 2 + 0.6, L / 2 - 0.6, d + s * (w / 2 - 0.5), d + s * 0.5]; const Z = (q) => z + 0.14 + (w / 2 - Math.abs(q - d)) * pitch; quad(out.solar, [P(f, a0, d0, Z(d0)), P(f, a1, d0, Z(d0)), P(f, a1, d1, Z(d1)), P(f, a0, d1, Z(d1))], T.pane, [[0, 0], [(a1 - a0) / 4, 0], [(a1 - a0) / 4, w / 8], [0, w / 8]], up); }
        if (ends) for (const e of [1, -1]) { const to = [f.u[0] * e, f.u[1] * e, 0]; const x = (e * (L - low)) / 2; const tri = [P(f, x, d, z), P(f, x, d + (s * w) / 2, z), P(f, x, d, z + h)]; quad(out.sheet, [...tri, tri[2]], color, [[0, 0], [w / 2, 0], [0, h], [0, h]], to); }
      }
      block(f, 0, d, z + h - 0.03, L, 0.5, 0.1, T.steel);
    }
    return { h, n, w };
  };
  return {
    // 大棚頂：果菜市場、停車棚、廟埕和風雨球場。只有柱子和屋頂，底下是空的
    canopy() {
      const H = canopyHeight(size);
      const color = pick(ROOFS);
      for (const q of b.posts ?? []) { const f = { ...whole, c: q }; block(f, 0, 0, -0.1, 0.2, 0.2, H + 0.1, T.steel); block(f, 0, 0, -0.1, 0.42, 0.42, 0.45, T.cement); }
      if (fill > 0.8) {
        const f = lengthwise(whole);
        gables(f, { L: f.L + 0.6, W: f.W + 0.6, z: H, span: 22, color, solar: b.solar });
        // 屋簷下的橫樑
        for (const [g, wide, deep] of faces(f)) block(g, 0, deep / 2 - 0.25, H - 0.3, wide, 0.16, 0.28, T.steel);
        const n = Math.round(f.L / 9);
        for (let i = 1; i < n; i++) block(f, (i / n - 0.5) * f.L, 0, H - 0.3, 0.16, f.W - 0.5, 0.26, T.steel);
      } else {
        prism(p, H, 0.35, color, out.sheet, color, 1);
        for (const t of THREE.ShapeUtils.triangulateShape(p.map((a) => new THREE.Vector2(...a)), [])) out.paint.add([t[0], t[2], t[1]].map((k) => [...p[k], H]), [0, 0, -1], [[0, 0], [1, 0], [1, 1]], T.steel);
      }
    },
    // 溫室：一棟棟並排的圓拱，白色骨架加塑膠膜
    glass() {
      const f = lengthwise(whole);
      const n = Math.max(1, Math.round(f.W / 7.5));
      const w = f.W / n;
      const E = 2.5;
      for (const [g, wide, deep] of faces(f)) {
        block(g, 0, deep / 2 - 0.1, -0.2, wide, 0.2, 0.65, T.cement);
        quad(out.paint, [P(g, -wide / 2, deep / 2 - 0.05, 0.45), P(g, wide / 2, deep / 2 - 0.05, 0.45), P(g, wide / 2, deep / 2 - 0.05, E), P(g, -wide / 2, deep / 2 - 0.05, E)], T.film[1], [[0, 0], [wide / 3, 0], [wide / 3, 1], [0, 1]], [...g.v, 0]);
        const m = Math.min(40, Math.round(wide / 3));
        for (let i = 0; i <= m; i++) block(g, (i / Math.max(1, m) - 0.5) * (wide - 0.1), deep / 2, 0.4, 0.08, 0.08, E - 0.4, T.white);
      }
      const arc = (k) => { const a = (k / 6) * Math.PI; return [(-Math.cos(a) * w) / 2, E + Math.sin(a) * w * 0.27]; };
      const ribs = Math.min(36, Math.round(f.L / 4));
      for (let i = 0; i < n; i++) {
        const d = -f.W / 2 + (i + 0.5) * w;
        for (let k = 0; k < 6; k++) {
          const [[d0, z0], [d1, z1]] = [arc(k), arc(k + 1)];
          const a = ((k + 0.5) / 6) * Math.PI;
          const up = [-f.v[0] * Math.cos(a), -f.v[1] * Math.cos(a), Math.sin(a)];
          quad(out.paint, [P(f, -f.L / 2, d + d0, z0), P(f, f.L / 2, d + d0, z0), P(f, f.L / 2, d + d1, z1), P(f, -f.L / 2, d + d1, z1)], T.film[(k + i) % 3], [[0, 0], [f.L / 3, 0], [f.L / 3, 1], [0, 1]], up);
          for (let r = 0; r <= ribs; r++) { const x = (r / ribs - 0.5) * (f.L - 0.1); quad(out.paint, [P(f, x - 0.05, d + d0, z0 + 0.04), P(f, x + 0.05, d + d0, z0 + 0.04), P(f, x + 0.05, d + d1, z1 + 0.04), P(f, x - 0.05, d + d1, z1 + 0.04)], T.white, [[0, 0], [0.1, 0], [0.1, 1], [0, 1]], up); }
          for (const e of [1, -1]) { const q = [P(f, (e * f.L) / 2, d, E), P(f, (e * f.L) / 2, d + d0, z0), P(f, (e * f.L) / 2, d + d1, z1)]; quad(out.paint, [...q, q[2]], T.film[1], [[0, 0], [1, 0], [1, 1], [1, 1]], [f.u[0] * e, f.u[1] * e, 0]); }
        }
        for (const e of [1, -1]) block({ ...f, c: P(f, e * (f.L / 2 + 0.02), d, 0).slice(0, 2) }, 0, 0, 0, 0.08, 1.8, 2.2, T.steel);
      }
    },
    // 畜舍：矮牆、半開的帆布簾、屋頂中間的通風脊，旁邊一座飼料桶
    barn() {
      const f = lengthwise(whole);
      const E = 3;
      block(f, 0, 0, -0.3, f.L - 0.7, f.W - 0.7, E + 0.3, T.dark);
      for (const [g, wide, deep] of faces(f)) {
        const n = Math.max(1, Math.min(60, Math.round(wide / 4.5)));
        block(g, 0, deep / 2 - 0.2, -0.3, wide, 0.24, 1.25, T.cement, out.cement);
        quad(out.sheet, [P(g, -wide / 2, deep / 2 - 0.12, 0.95), P(g, wide / 2, deep / 2 - 0.12, 0.95), P(g, wide / 2, deep / 2 - 0.12, 2.05), P(g, -wide / 2, deep / 2 - 0.12, 2.05)], pick(T.curtain, 3), [[0, 0], [wide / 2, 0], [wide / 2, 1], [0, 1]], [...g.v, 0]);
        for (let i = 0; i <= n; i++) block(g, (i / n - 0.5) * (wide - 0.2), deep / 2 - 0.08, -0.3, 0.16, 0.16, E + 0.3, T.steel);
      }
      const color = pick([...ROOFS, T.rust]);
      const { h, n, w } = gables(f, { L: f.L + 0.9, W: f.W + 1, z: E, pitch: 0.34, span: 15, color, low: 0.9 });
      for (let i = 0; i < n; i++) { const d = -(f.W + 1) / 2 + (i + 0.5) * w; block(f, 0, d, E + h - 0.1, f.L * 0.94, 1.1, 0.5, T.dark); block(f, 0, d, E + h + 0.4, f.L * 0.95, 1.9, 0.1, color, out.sheet, 1); }
      if (size > 300) { const q = P(f, f.L / 2 - 2, f.W / 2 - 1.6, 0).slice(0, 2); turned(q, [[0.15, E + 0.3], [1.15, E + 1.6], [1.15, E + 4], [0.1, E + 4.8]], 12, T.white); }
    },
    // 機堡和機棚：半圓的拱頂，一頭是大門
    vault() {
      const f = whole.L > whole.W * 1.6 ? lengthwise(whole) : { ...whole, u: whole.v, v: whole.u.map((v) => -v), L: whole.W, W: whole.L };
      const H = Math.min(9, f.W * 0.42);
      const N = 12;
      const arc = (k) => { const a = (k / N) * Math.PI; return [(-Math.cos(a) * f.W) / 2, Math.sin(a) * H]; };
      for (let k = 0; k < N; k++) {
        const [[d0, z0], [d1, z1]] = [arc(k), arc(k + 1)];
        const a = ((k + 0.5) / N) * Math.PI;
        const up = [-f.v[0] * Math.cos(a), -f.v[1] * Math.cos(a), Math.sin(a)];
        quad(out.cement, [P(f, -f.L / 2, d0, z0), P(f, f.L / 2, d0, z0), P(f, f.L / 2, d1, z1), P(f, -f.L / 2, d1, z1)], T.bunker, [[0, k / 2], [f.L / 4, k / 2], [f.L / 4, (k + 1) / 2], [0, (k + 1) / 2]], up);
        for (const e of [1, -1]) for (const [s, o, color] of [[1, 0, T.bunker], [0.84, 0.04, T.dark]]) { const x = e * (f.L / 2 + o); const q = [P(f, x, 0, 0), P(f, x, d0 * s, z0 * s), P(f, x, d1 * s, z1 * s)]; quad(out.paint, [...q, q[2]], color, [[0, 0], [1, 0], [1, 1], [1, 1]], [f.u[0] * e, f.u[1] * e, 0]); }
      }
      for (const e of [1, -1]) for (let i = -2; i <= 2; i++) block({ ...f, c: P(f, e * (f.L / 2 + 0.08), 0, 0).slice(0, 2) }, 0, i * f.W * 0.15, 0, 0.08, 0.12, Math.sqrt(1 - (i * 0.3) ** 2) * H * 0.82, T.steel);
    },
    // 圓筒形的油槽或筒倉：白色鋼板、螺旋梯、欄杆
    tank() {
      const mid = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
      const r = Math.sqrt(size / Math.PI);
      const H = b.k === 'silo' ? Math.max(9, Math.min(18, r * 2.4)) : Math.max(4.5, Math.min(14, 4 + r * 0.75));
      const n = r > 6 ? 28 : 18;
      turned(mid, [[r + 0.3, -0.3], [r + 0.3, 0.25]], n, T.cement, out.cement);
      turned(mid, [[r, 0.2], [r, H]], n, T.white);
      for (let z = 2.2; z < H - 0.5; z += 2.2) turned(mid, [[r + 0.03, z], [r + 0.03, z + 0.07]], n, T.steel);
      turned(mid, b.k === 'silo' ? [[r + 0.05, H], [0.3, H + r * 0.6]] : [[r + 0.1, H], [r * 0.5, H + r * 0.1], [0.01, H + r * 0.14]], n, T.white);
      const steps = Math.round(H / 0.45);
      for (let i = 0; i < steps; i++) { const a = luck(4) * 6.28 + ((i * 0.45) / Math.max(2, r)) * 1.25; block({ c: [mid[0] + Math.cos(a) * (r + 0.4), mid[1] + Math.sin(a) * (r + 0.4)], u: [Math.cos(a), Math.sin(a)], v: [-Math.sin(a), Math.cos(a)] }, 0, 0, 0.3 + i * 0.45, 0.8, 0.5, 0.07, T.steel); }
      const posts = Math.round(r * 2.5);
      for (let i = 0; i < posts; i++) { const a = (i / posts) * 6.28; block({ c: [mid[0] + Math.cos(a) * (r - 0.1), mid[1] + Math.sin(a) * (r - 0.1)], u: [1, 0], v: [0, 1] }, 0, 0, H, 0.05, 0.05, 1, T.steel); }
      turned(mid, [[r - 0.08, H + 0.95], [r - 0.08, H + 1.02]], n, T.steel);
    },
    // 工地：水泥骨架、樓板、鋼筋頭，外面搭綠色防塵網，四周圍籬；高的有塔吊
    site() {
      const floors = size > 6000 ? 3 : Math.max(2, b.v || Math.round(size < 1500 ? 3 + luck(5) * 6 : 5 + luck(5) * 9));
      const q = inset(p, 1.6);
      const S = 3.3;
      const top = floors * S;
      for (let k = 0; k <= floors; k++) prism(q, k * S - 0.25, 0.25, T.slab, out.cement, T.slab);
      // 電梯井
      if (fill > 0.8) block(whole, whole.L * 0.1, 0, 0, Math.min(9, whole.L * 0.3), Math.min(7, whole.W * 0.3), top + 2.4, T.cement, out.cement);
      for (const [f, len] of edges(q)) {
        const n = Math.max(1, Math.round(len / 5.5));
        for (let i = 0; i < n; i++) { const s = (i / n - 0.5) * len; block(f, s + 0.35, -0.35, -0.2, 0.55, 0.55, top + 0.1, T.cement, out.cement); for (const [x, y] of [[0.2, -0.2], [0.5, -0.5], [0.2, -0.5], [0.5, -0.2]]) block(f, s + x, y, top, 0.05, 0.05, 1.3, T.rust); }
        // 防塵網：有的面包到頂，有的只包一半
        const up = Math.round(floors * (0.45 + luck(Math.round(len * 10)) * 0.5)) * S;
        if (len > 4) { for (const d of [0.9, 0.86]) quad(out.sheet, [P(f, -len / 2, d, 2), P(f, len / 2, d, 2), P(f, len / 2, d, up), P(f, -len / 2, d, up)], T.net, [[0, 0], [len * 2, 0], [len * 2, up * 2], [0, up * 2]], [f.v[0] * (d > 0.88 ? 1 : -1), f.v[1] * (d > 0.88 ? 1 : -1), 0]); const m = Math.round(len / 2.5); for (let i = 0; i <= m; i++) block(f, (i / Math.max(1, m) - 0.5) * len, 0.95, 0, 0.06, 0.06, up + 1, T.steel); }
      }
      for (const [f, len] of edges(p)) { quad(out.sheet, [P(f, -len / 2, 0, -0.1), P(f, len / 2, 0, -0.1), P(f, len / 2, 0, 2.3), P(f, -len / 2, 0, 2.3)], T.white, [[0, 0], [len, 0], [len, 2.3], [0, 2.3]], [...f.v, 0]); block(f, 0, 0.03, 1.85, len, 0.05, 0.3, T.net); }
      if (floors > 5 && size > 500 && luck(6) < 0.55) {
        const at = { ...whole, c: P(whole, whole.L * 0.2, 0, 0).slice(0, 2) };
        const Z = top + 15;
        // 塔身和吊臂是桁架：幾根主桿加斜撐
        const legs = [[-0.7, -0.7], [0.7, -0.7], [0.7, 0.7], [-0.7, 0.7]];
        legs.forEach((g, i) => { const e = legs[(i + 1) % 4]; bar(P(at, ...g, top - 1), P(at, ...g, Z), 0.16); for (let k = 0; k < 8; k++) bar(P(at, ...(k % 2 ? g : e), top - 1 + k * 2), P(at, ...(k % 2 ? e : g), top + 1 + k * 2), 0.09); });
        block(at, 0, 0, Z, 1.7, 1.7, 0.5, T.yellow); block(at, 1.3, 1.2, Z + 0.2, 1.3, 1.1, 1.8, T.white); block(at, 1.4, 1.25, Z + 0.9, 1.35, 1.15, 0.8, T.glass);
        const boom = [[-0.6, 2.2], [0.6, 2.2], [0, 3.3]];
        boom.forEach((g, i) => { const e = boom[(i + 1) % 3]; bar(P(at, -11, g[0], Z + g[1]), P(at, 34, g[0], Z + g[1]), 0.15); for (let k = 0; k < 22; k++) bar(P(at, -10 + k * 2, (k % 2 ? g : e)[0], Z + (k % 2 ? g : e)[1]), P(at, -8 + k * 2, (k % 2 ? e : g)[0], Z + (k % 2 ? e : g)[1]), 0.07); });
        for (const s of [-1, 1]) bar(P(at, 0, s * 0.6, Z + 0.5), P(at, 0, 0, Z + 8), 0.16);
        bar(P(at, 0, 0, Z + 8), P(at, 24, 0, Z + 3.3), 0.06); bar(P(at, 0, 0, Z + 8), P(at, -10, 0, Z + 3.3), 0.06); block(at, -10, 0, Z + 0.6, 2.2, 1.5, 1.9, T.cement);
        block(at, 22, 0, Z - 9, 0.08, 0.08, 11, T.dark); block(at, 22, 0, Z - 9.8, 0.5, 0.5, 0.8, T.red);
      }
    },
    // 警衛亭：四面都是窗
    booth() {
      prism(p, -0.3, 1.25, T.white, out.paint);
      prism(inset(p, 0.08), 0.95, 1.25, T.glass, out.paint, null);
      for (const [f, len] of edges(p)) { const n = Math.max(1, Math.round(len / 1.6)); for (let i = 0; i <= n; i++) block(f, (i / n - 0.5) * (len - 0.1), -0.05, 0.9, 0.12, 0.12, 1.35, T.white); }
      prism(inset(p, -0.45), 2.2, 0.32, T.cement, out.paint);
    },
  };
}
