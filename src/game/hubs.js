// 車站、轉運站、航廈和遊客中心，還有臺灣鹽博物館、史前館南科考古館。位置、外框和名稱是 OpenStreetMap 的資料。
// 鹽博物館照公開介紹做成兩座白色金字塔；考古館做成方格交錯的立面（地上 4 層）；高鐵臺南站照公開介紹做成由西往東升高的斜屋頂和樹枝狀的柱子；車站的玻璃、屋頂和柱子是這類建築常見樣子的示意。
import * as THREE from 'three';
import { tradeCell } from './facades.js';
import { masonry } from './museums.js';
import { oldStation } from './station.js';
import { pairs } from './tiles.js';

const c = (v) => new THREE.Color(v);
const WALLS = [0xe4e2da, 0xd9dbd9, 0xe0d6c4].map(c);
const T = { glass: c(0x35525e), pale: c(0x5e828f), steel: c(0xc6cbcb), white: c(0xf2f1ec), salt: c(0xf4f3ee), salt2: c(0xe6e8e7), roof: c(0xb4b8b5), under: c(0xe3ddd0), base: c(0x8e9290), blue: c(0x1f5f93), dark: c(0x3d4143), stone: [c(0x6e675c), c(0x7c7468), c(0x8b8273)], gold: c(0xc79a4a), frame: c(0x4a5052) };
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
const LIT = { r: 1, g: 1, b: 1, a: 0.3 };
const NAMED = { 'way/307133096': 'salt', 'way/782263341': 'cube', 'relation/9351022#1': 'hsr', 'relation/6477070': 'tainan' };
const areaOf = (p) => Math.abs(p.reduce((s, a, i) => { const e = p[(i + 1) % p.length]; return s + a[0] * e[1] - e[0] * a[1]; }, 0)) / 2;

export const HUBS = ['hub', 'salt', 'cube', 'hsr', 'tainan'];
export function hubOf(b) {
  if (NAMED[b.id]) return NAMED[b.id];
  const n = b.n ?? '';
  if (b.v > 3 || ['roof', 'carport', 'construction', 'warehouse'].includes(b.k)) return null;
  if (!b.p) return null;
  const size = areaOf(pairs(b.p));
  if (b.k === 'train_station' && size > 380 && size < 5000 && !/原|出入口|^\d/.test(n)) return 'hub';
  return size > 380 && !/(原|停車|倉庫|碼頭|服務區|派出所|社會課|臨時)/.test(n) && /(車站|轉運站|客運.*站|航廈|遊客中心|旅客服務中心)$/.test(n) ? 'hub' : null;
}
export const hubHeight = (make, b) => (make === 'salt' ? 21 : make === 'cube' ? 21 : make === 'hsr' ? 15 : make === 'tainan' ? 12 : b.h ?? (b.v ? b.v * 4.4 + 1 : areaOf(pairs(b.p)) > 1400 ? 11 : 7.6));

export function hubs(kit) {
  const { b, p, whole, out, block, quad, prism, cap, inset, P, plaque } = kit;
  const { edges, lengthwise } = masonry(kit);
  const luck = (n) => { const v = Math.sin(p[0][0] * 12.9 + p[0][1] * 78.2 + n * 37.7) * 43758.5; return v - Math.floor(v); };
  const walls = edges(p).filter(([, len]) => len > 1.5);
  const turnOf = (f) => Math.atan2(f.v[1], f.v[0]);
  const panel = (f, s0, s1, z0, z1, color, o = 0.06) => quad(out.paint, [P(f, s0, o, z0), P(f, s1, o, z0), P(f, s1, o, z1), P(f, s0, o, z1)], color, UV, [...f.v, 0]);
  const scene = (f, s0, s1, z0, z1, trade) => out.panel.picture([P(f, s0, 0.08, z0), P(f, s1, 0.08, z0), P(f, s1, 0.08, z1), P(f, s0, 0.08, z1)], [...f.v, 0], tradeCell(trade), LIT);
  const [front, wide] = walls.map(([f, len]) => [f, len, (f.v[0] * whole.v[0] + f.v[1] * whole.v[1]) * 60 + Math.min(len, 60)]).sort((a, e) => e[2] - a[2])[0];

  return {
    tainan: () => oldStation(kit),
    // 車站：正面大片玻璃、細柱，薄薄的屋頂往外挑，簷口一條藍色
    hub() {
      const H = b.height;
      const wall = WALLS[Math.floor(luck(1) * WALLS.length)];
      prism(p, -0.3, H + 0.3, wall, out.paint, null);
      prism(inset(p, -0.06), -0.3, 0.9, T.base, out.paint, null);
      for (const [f, len] of walls) {
        if (len < 5) continue;
        const half = len / 2;
        const k = Math.max(1, Math.round(len / 3.6));
        const at = (i) => -half + 0.5 + (i * (len - 1)) / k;
        const main = f.v[0] * front.v[0] + f.v[1] * front.v[1] > 0.7;
        if (main) {
          panel(f, at(0), at(k), 3.5, H - 1, T.glass);
          for (let i = 0; i < k; i++) { scene(f, at(i) + 0.08, at(i + 1) - 0.08, 0.1, 3.2, luck(i) > 0.6 ? 'store' : 'show'); if (luck(i + 40) > 0.6) panel(f, at(i), at(i + 1), 3.5 + (H - 4.5) / 2, H - 1, T.pale, 0.075); }
          for (let i = 0; i <= k; i++) block(f, at(i), 0.1, 0, 0.14, 0.18, H - 1, T.steel);
          for (const z of [3.2, 3.5 + (H - 4.5) / 2]) panel(f, at(0), at(k), z, z + 0.25, T.steel, 0.2);
          for (let s = -half + 2; s < half - 1; s += 7.2) block(f, s, 1.7, -0.1, 0.34, 0.34, H - 0.1, T.white);
        } else for (let i = 0; i < k; i++) { panel(f, at(i) + 0.5, at(i + 1) - 0.5, 1.2, 2.9, T.glass); if (H > 8) panel(f, at(i) + 0.5, at(i + 1) - 0.5, 5.2, H - 2.2, T.glass); panel(f, at(i) + 0.4, at(i + 1) - 0.4, 1.06, 1.2, T.white, 0.12); }
      }
      const q = inset(p, -2.1);
      prism(q, H - 0.05, 0.75, T.white, out.paint, null);
      prism(inset(p, -2.16), H + 0.12, 0.28, T.blue, out.paint, null);
      q.forEach((a, i) => { const j = (i + 1) % q.length; quad(out.paint, [[...a, H - 0.05], [...q[j], H - 0.05], [...p[j], H - 0.05], [...p[i], H - 0.05]], T.under, UV, [0, 0, -1]); });
      cap(q, H + 0.7, T.roof);
      const name = b.name ?? null;
      if (name) { const w = Math.min(wide * 0.5, 9); block(front, 0, 1.9, H - 0.4 - w / 8, w + 0.3, 0.16, w / 8 + 0.2, T.frame); plaque(front, 0, 2.05, H - 0.3 - w / 16, w, 'plain1', turnOf(front)); }
      const f = lengthwise(whole);
      // 屋頂高起來的採光天窗
      const [L, W] = [f.L * 0.5, Math.min(f.W * 0.3, 7)];
      if (L > 7 && f.W > 9) { block(f, 0, 0, H + 0.6, L, W, 1.5, T.pale); block(f, 0, 0, H + 2.1, L + 1.2, W + 1.2, 0.25, T.white); }
    },
    // 高鐵臺南站：整片斜屋頂從西邊往東升高，屋簷挑得很遠，外面一排樹枝狀的柱子，牆面是玻璃和百葉
    hsr() {
      // 軌道在東邊：沿著短邊量，越往東屋頂越高
      const f = lengthwise(whole);
      const east = f.v[0] > 0 ? f.v : f.v.map((v) => -v);
      const along = (q) => (q[0] - f.c[0]) * east[0] + (q[1] - f.c[1]) * east[1];
      const top = (q) => 7.4 + ((along(q) + f.W / 2) / f.W) * (b.height - 7.4);
      for (const [w, len] of walls) {
        const k = Math.max(1, Math.round(len / 3));
        const at = (i) => -len / 2 + (i * len) / k;
        for (let i = 0; i < k; i++) {
          const [s0, s1] = [at(i), at(i + 1)];
          const [h0, h1] = [s0, s1].map((s) => top(P(w, s, 0, 0)));
          const tone = luck(i * 3.3 + len) > 0.7 ? T.pale : T.glass;
          quad(out.paint, [P(w, s0, 0, -0.3), P(w, s1, 0, -0.3), P(w, s1, 0, h1), P(w, s0, 0, h0)], tone, UV, [...w.v, 0]);
          if (luck(i + 11) > 0.25) scene(w, s0 + 0.1, s1 - 0.1, 0.1, 3.3, luck(i * 2.7) > 0.5 ? 'store' : 'show');
          block(w, s0, 0.08, 0, 0.14, 0.16, h0 - 0.1, T.steel);
          // 上段的百葉
          for (let z = 7.6; z < Math.min(h0, h1) - 0.5; z += 0.7) panel(w, s0, s1, z, z + 0.12, T.steel, 0.14);
        }
        for (const z of [3.5, 6.6]) panel(w, -len / 2, len / 2, z, z + 0.3, T.steel, 0.12);
      }
      const q = inset(p, -5);
      const z = (a, o) => top(a) + o;
      for (const [o, tone, up] of [[0.9, T.roof, 1], [0, T.under, -1]]) for (const t of THREE.ShapeUtils.triangulateShape(q.map((a) => new THREE.Vector2(...a)), [])) { const r = [...t, t[2]].map((i) => q[i]); quad(out.paint, r.map((a) => [...a, z(a, o)]), tone, UV, [0, 0, up]); }
      q.forEach((a, i) => { const e = q[(i + 1) % q.length]; quad(out.paint, [[...a, z(a, 0)], [...e, z(e, 0)], [...e, z(e, 0.9)], [...a, z(a, 0.9)]], T.white, UV, [e[1] - a[1], a[0] - e[0], 0]); });
      // 樹枝狀的柱子：一根主幹，上面分四枝撐住屋簷
      for (const [w, len] of walls) {
        if (len < 9) continue;
        const k = Math.max(1, Math.round(len / 11));
        for (let i = 0; i < k; i++) {
          const s = -len / 2 + ((i + 0.5) * len) / k;
          const foot = P(w, s, 2.6, 0);
          const fork = top(foot) * 0.58;
          block(w, s, 2.6, -0.1, 0.36, 0.36, fork + 0.1, T.white);
          for (const [x, y] of [[-2.4, -1.5], [2.4, -1.5], [-2.4, 1.7], [2.4, 1.7]]) {
            const tip = P(w, s + x, 2.6 + y, 0);
            const h = top(tip) + 0.02;
            for (const [dx, dy] of [[0.13, 0], [0, 0.13]]) { const off = (o, e, hh) => { const g = P(w, s + o[0] + dx * e, 2.6 + o[1] + dy * e, hh); return g; }; for (const n of [1, -1]) quad(out.paint, [off([0, 0], -1, fork - 0.1), off([0, 0], 1, fork - 0.1), off([x, y], 1, h), off([x, y], -1, h)], T.white, UV, dx ? [w.v[0] * n, w.v[1] * n, 0.2 * n] : [w.u[0] * n, w.u[1] * n, 0.2 * n]); }
          }
        }
      }
      // 站名掛在比較長的西面和北面
      const side = walls.filter(([, len]) => len > 14).map(([w, len]) => [w, len, -(w.v[0] * east[0] + w.v[1] * east[1]) + len / 200]).sort((a, e) => e[2] - a[2])[0];
      plaque(side[0], 0, 0.35, 5.3, 10, 'plain1', turnOf(side[0]));
    },
    // 鹽博物館：兩座白色金字塔，斜面上有玻璃縫
    salt() {
      const f = lengthwise(whole);
      prism(p, -0.3, 3.9, T.white, out.paint, T.roof);
      for (const [f2, len] of walls) for (let s = -len / 2 + 2.5; s < len / 2 - 2; s += 3.6) panel(f2, s - 1.2, s + 1.2, 0.4, 2.8, T.glass);
      for (const [n, side] of [[0, -1], [1, 1]]) {
        const [cx, half, deep, top] = [side * f.L * 0.235, f.L * 0.25, f.W * 0.46, b.height - n * 3];
        const at = (x, y, t) => P(f, cx + x * half * (1 - t), y * deep * (1 - t), 0.3 + (top - 0.3) * t);
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        corners.forEach((a, i) => {
          const e = corners[(i + 1) % 4];
          const m = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2];
          const n3 = [f.u[0] * m[0] * top + f.v[0] * m[1] * top, f.u[1] * m[0] * top + f.v[1] * m[1] * top, half * 0.9];
          for (let k = 0; k < 9; k++) {
            const [t0, t1] = [k / 9, (k + 1) / 9];
            out.paint.add([at(...a, t0), at(...e, t0), at(...e, t1), at(...a, t1)], n3, UV, k % 2 ? T.salt : T.salt2);
          }
          // 正中間一條往上收的玻璃
          const mix = (s, t) => at(a[0] + (e[0] - a[0]) * s, a[1] + (e[1] - a[1]) * s, t).map((v, j) => v + (n3[j] / Math.hypot(...n3)) * 0.08);
          out.paint.add([mix(0.42, 0.1), mix(0.58, 0.1), mix(0.5, 0.86), mix(0.5, 0.86)], n3, UV, T.glass);
        });
      }
      plaque(front, 0, 0.3, 3.1, Math.min(wide * 0.5, 7), 'plain0', turnOf(front));
    },
    // 考古館：大方盒，立面是深淺交錯、有凹有凸的方格
    cube() {
      const H = b.height;
      prism(p, -0.3, H + 0.3, T.stone[0], out.paint, T.roof);
      for (const [n, [f, len]] of walls.entries()) {
        const k = Math.max(1, Math.round(len / 3.4));
        const w = len / k;
        const rows = Math.round(H / 3.4);
        const h = H / rows;
        for (let i = 0; i < k; i++) for (let j = 0; j < rows; j++) {
          const dice = luck(i * 13.3 + j * 7.7 + n * 101);
          const s = -len / 2 + (i + 0.5) * w;
          if (j === 0 && f === front && Math.abs(s) < 9) scene(f, s - w / 2 + 0.1, s + w / 2 - 0.1, 0.05, h - 0.2, 'show');
          else if (dice > 0.8) panel(f, s - w / 2 + 0.15, s + w / 2 - 0.15, j * h + 0.15, (j + 1) * h - 0.15, dice > 0.95 ? T.gold : T.glass, 0.03);
          else block(f, s, 0.04 + dice * 0.25, j * h + 0.06, w - 0.12, 0.1 + dice * 0.5, h - 0.12, T.stone[Math.floor(dice * 3.7) % 3]);
        }
      }
      block(front, 0, 1.6, 3.5, 20, 3.2, 0.4, T.white);
      plaque(front, 0, 0.75, 5.4, Math.min(wide * 0.4, 13), 'plain0', turnOf(front));
    },
  };
}
