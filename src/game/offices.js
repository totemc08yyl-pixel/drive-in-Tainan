// 醫院和區公所。位置、外框、名稱是 OpenStreetMap 的資料，外觀是這類建築常見樣子的示意：
// 醫院是淺色外牆、整排病房窗、大門車道雨棚和急診燈箱；區公所是貼磚外牆、直條柱、門廊和跑馬燈。
import * as THREE from 'three';
import { panelCell, PANELS, tradeCell } from './facades.js';
import { masonry } from './museums.js';
import { pairs } from './tiles.js';

const c = (v) => new THREE.Color(v);
const PALE = [0xeceae2, 0xe6e4da, 0xe2e6e6, 0xeae2d4].map(c);
const ACCENT = [0x4f8f9c, 0x4a76a0, 0x5f9a7c, 0x9a7a5c].map(c);
const TILES = [0xcdb795, 0xbfb9ab, 0xd8cdb8, 0xb98a6c, 0xc8c4ba].map(c);
const T = { glass: c(0x35525e), steel: c(0xc2c6c5), frame: c(0x4b5153), white: c(0xf1efe8), deck: c(0xa6a59d), stone: c(0xb9b4a8), dark: c(0x394043), unit: c(0xd4d7d3), red: c(0xc5322d), tank: c(0xc9cfd0) };
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
const LIT = { r: 1, g: 1, b: 1, a: 0.35 };
const DARK = { r: 1, g: 1, b: 1, a: 1 }; // 晚上不亮的窗
const areaOf = (p) => Math.abs(p.reduce((s, a, i) => { const e = p[(i + 1) % p.length]; return s + a[0] * e[1] - e[0] * a[1]; }, 0)) / 2;

export const OFFICES = ['ward', 'townhall'];
export function officeOf(duty, b) {
  if (!b.p || ['roof', 'carport', 'construction'].includes(b.k)) return null;
  const size = areaOf(pairs(b.p));
  if (size > 380 && (duty === 'hospital' || (!duty && b.k === 'hospital'))) return 'ward';
  return duty === 'hall' && size > 340 && !(b.v > 9) ? 'townhall' : null;
}
// 沒標樓高時，區公所照面積推定 3 或 4 層
export function officeSize(make, b, floors) {
  const n = make === 'ward' ? Math.max(2, floors) : b.v ?? (areaOf(pairs(b.p)) > 1100 ? 4 : 3);
  return [n, b.h ?? n * (make === 'ward' ? 3.7 : 3.8) + 0.8];
}

export function offices(kit) {
  const { b, p, whole, gap, out, block, quad, prism, cap, inset, P, plaque, add } = kit;
  const { edges, lengthwise } = masonry(kit);
  const luck = (n) => { const v = Math.sin(p[0][0] * 12.9 + p[0][1] * 78.2 + n * 37.7) * 43758.5; return v - Math.floor(v); };
  const pick = (list, n) => list[Math.floor(luck(n) * list.length)];
  const walls = edges(p).filter(([, len]) => len > 1.5);
  const turnOf = (f) => Math.atan2(f.v[1], f.v[0]);
  const panel = (f, s0, s1, z0, z1, color, o = 0.06) => quad(out.paint, [P(f, s0, o, z0), P(f, s1, o, z0), P(f, s1, o, z1), P(f, s0, o, z1)], color, UV, [...f.v, 0]);
  const picture = (f, s0, s1, z0, z1, cell, o = 0.07, on = true) => out.panel.picture([P(f, s0, o, z0), P(f, s1, o, z0), P(f, s1, o, z1), P(f, s0, o, z1)], [...f.v, 0], cell, on ? LIT : DARK);
  const sign = (f, a, d, h, wide, text) => add('plaque', P(f, a, d, h), turnOf(f), { text, wide, rank: 0 });
  const [front, wide] = walls.map(([f, len]) => [f, len, (f.v[0] * whole.v[0] + f.v[1] * whole.v[1]) * 60 + Math.min(len, 60)]).sort((a, e) => e[2] - a[2])[0];
  const room = Number.isFinite(gap) ? gap - 0.5 : 5; // 門口到人行道之間有多少空間
  const rows = PANELS.upper;
  // 每面牆一格一格的窗戶
  const windows = (fh, every, w, h, from, sill, H, lit) => {
    for (const [n, [f, len]] of walls.entries()) {
      const k = Math.floor(len / every);
      for (let i = 0; i < k; i++) {
        const s = -len / 2 + ((i + 0.5) * len) / k;
        for (let z = from * fh, r = from; z + sill + h < H - 0.5; z += fh, r++) picture(f, s - w / 2, s + w / 2, z + sill, z + sill + h, panelCell(1, rows[Math.floor(luck(i * 3.1 + r * 7.7 + n * 13) * rows.length)]), 0.07, luck(i * 5.3 + r * 2.9 + n) < lit);
      }
    }
  };
  const roofTop = (H) => {
    cap(p, H - 0.5, T.deck);
    const f = lengthwise(whole);
    block(f, f.L * 0.16, 0, H - 0.5, Math.min(8, f.L * 0.3), Math.min(6, f.W * 0.4), 3.4, T.white);
    for (let i = 0; i < 4; i++) block(f, -f.L * 0.22 + i * 2.6, 0, H - 0.5, 1.9, 1.7, 1.7, i % 3 ? T.unit : T.tank);
  };
  // 玻璃大門
  const gate = (f, w, h, trade = 'home') => { picture(f, -w / 2, w / 2, 0, h, tradeCell(trade), 0.12); for (let i = 0; i <= 4; i++) panel(f, -w / 2 + (i * w) / 4 - 0.05, -w / 2 + (i * w) / 4 + 0.05, 0, h, T.steel, 0.15); panel(f, -w / 2, w / 2, h, h + 0.25, T.steel, 0.15); };

  return {
    ward() {
      const H = b.height;
      const fh = (H - 0.8) / b.floors;
      const [wall, tone] = [pick(PALE, 1), pick(ACCENT, 2)];
      prism(p, -0.3, H + 0.3, wall, out.tile, null);
      prism(inset(p, -0.1), H - 0.75, 0.85, T.white, out.paint, null); prism(inset(p, 0.25), H - 0.6, 0.7, T.white, out.paint, null);
      prism(inset(p, -0.07), fh - 0.35, 0.5, tone, out.paint, null);
      for (const [f, len] of walls) {
        for (let r = 2; r < b.floors; r++) panel(f, -len / 2, len / 2, r * fh - 0.05, r * fh + 0.2, T.white, 0.05);
        // 一樓的玻璃窗
        const k = Math.floor(len / 4.2);
        for (let i = 0; i < k; i++) { const s = -len / 2 + ((i + 0.5) * len) / k; panel(f, s - 1.7, s + 1.7, 0.5, fh - 0.75, T.glass); panel(f, s - 0.04, s + 0.04, 0.5, fh - 0.75, T.steel, 0.09); }
        // 長的那幾面，中間有一道突出的電梯間
        if (len > 34) { const s = len * 0.27; block(f, s, 0.3, -0.1, 5.4, 0.7, H + 0.6, tone); for (let r = 1; r < b.floors; r++) panel(f, s - 0.9, s + 0.9, r * fh + 0.3, (r + 1) * fh - 0.2, T.glass, 0.7); }
      }
      windows(fh, 3.3, 2.1, Math.min(1.7, fh - 1.5), 1, 0.95, H, 0.6);
      if (b.duty && wide > 9) {
        const [w, d] = [Math.min(wide * 0.5, 15), Math.min(7, room)];
        gate(front, Math.min(w * 0.6, 7), 2.9);
        if (d > 1.4) {
          const z = Math.min(4, fh + 0.3);
          block(front, 0, d / 2, z, w, d, 0.55, T.white);
          panel(front, -w / 2, w / 2, z + 0.02, z + 0.53, tone, d + 0.02);
          quad(out.paint, [P(front, -w / 2, 0, z - 0.01), P(front, w / 2, 0, z - 0.01), P(front, w / 2, d, z - 0.01), P(front, -w / 2, d, z - 0.01)], T.white, UV, [0, 0, -1]);
          if (d > 3) for (const s of [-1, -0.34, 0.34, 1]) block(front, s * (w / 2 - 0.5), d - 0.5, -0.1, 0.45, 0.45, z + 0.1, T.stone);
          block(front, w / 2 - 1.9, d - 0.15, z + 0.55, 3.2, 0.3, 0.85, T.red); sign(front, w / 2 - 1.9, d + 0.06, z + 0.97, 3, 'fire:急診');
        }
        // 門口太窄、沒有雨棚時，急診燈箱直接掛在牆上
        if (d <= 1.4) { block(front, w * 0.3 + 2, 0.2, fh - 0.9, 3.2, 0.3, 0.85, T.red); sign(front, w * 0.3 + 2, 0.42, fh - 0.48, 3, 'fire:急診'); }
        const size = Math.min(wide * 0.5, 14);
        block(front, 0, 0.14, H - 2.7, size + 0.4, 0.24, size / 8 + 0.3, T.white); plaque(front, 0, 0.34, H - 2.55 + size / 16, size, 'hospital', turnOf(front));
        // 樓頂的紅十字
        const s = Math.min(wide / 2 - 1.8, size / 2 + 2.2);
        block(front, s, 0.1, H - 2.9, 2.6, 0.24, 2.6, T.white);
        panel(front, s - 0.95, s + 0.95, H - 1.9, H - 1.3, T.red, 0.26); panel(front, s - 0.3, s + 0.3, H - 2.55, H - 0.65, T.red, 0.27);
      }
      roofTop(H);
    },
    townhall() {
      const H = b.height;
      const fh = (H - 0.8) / b.floors;
      const wall = pick(TILES, 1);
      prism(p, -0.3, H + 0.3, wall, out.tile, null);
      prism(inset(p, -0.05), -0.3, 1.1, T.stone, out.paint, null);
      prism(inset(p, -0.35), H - 0.8, 0.5, T.white, out.paint, T.white); prism(inset(p, 0.1), H - 0.4, 0.9, wall, out.paint, null);
      for (const [f, len] of walls) {
        if (len < 4) continue;
        const k = Math.max(1, Math.round(len / 3.4));
        for (let i = 0; i <= k; i++) block(f, -len / 2 + (i * len) / k, 0.14, -0.1, 0.42, 0.36, H - 0.6, T.white);
        for (let r = 1; r < b.floors; r++) panel(f, -len / 2, len / 2, r * fh - 0.1, r * fh + 0.35, T.stone, 0.05);
      }
      windows(fh, 3.4, 2.2, Math.min(1.7, fh - 1.6), 0, 1.1, H, 0.14);
      if (wide > 7) {
        const tall = b.floors > 2;
        const [w, d, z] = [Math.min(wide * 0.5, 15), Math.min(4.6, room), tall ? fh * 2 - 0.3 : fh + 0.1];
        panel(front, -w / 2, w / 2, 0, z, T.stone, 0.34);
        block(front, 0, 0.3, 0, Math.min(w * 0.7, 7) + 0.6, 0.3, 3.1, T.frame);
        const f = { ...front, c: P(front, 0, 0.42, 0).slice(0, 2) };
        gate(f, Math.min(w * 0.7, 7), 2.8);
        if (tall) for (let i = 0; i < 3; i++) picture(f, (i - 1) * 2.6 - 1.05, (i - 1) * 2.6 + 1.05, fh + 0.9, fh + 2.6, panelCell(1, rows[i % rows.length]));
        // 跑馬燈
        if (/公所|市政|行政|區政|地政/.test(b.name ?? '')) { block(f, 0, 0.06, 3.2, 5.2, 0.16, 0.72, T.dark); sign(f, 0, 0.17, 3.56, 5, 'led:歡迎洽公　為民服務'); }
        const size = Math.min(w * 0.85, 11);
        if (d > 1.5) {
          block(front, 0, d / 2, z, w + 0.8, d + 0.4, 1.5, T.white);
          quad(out.paint, [P(front, -w / 2, 0, z - 0.01), P(front, w / 2, 0, z - 0.01), P(front, w / 2, d, z - 0.01), P(front, -w / 2, d, z - 0.01)], T.white, UV, [0, 0, -1]);
          const n = Math.max(2, Math.round(w / 4));
          for (let i = 0; i <= n; i++) block(front, -w / 2 + 0.3 + (i * (w - 0.6)) / n, d - 0.45, -0.1, 0.62, 0.62, z + 0.1, T.white);
          plaque(front, 0, d + 0.28, z + 0.75, size, 'hall', turnOf(front));
          if (d > 2.6) for (const s of [-1, 1]) add('flag', P(front, s * (w / 2 + 1.6), d - 0.4, 0), turnOf(front), { rank: 0 });
        } else plaque(front, 0, 0.46, z + 0.5, size, 'hall', turnOf(front));
      } else { gate(front, Math.min(wide * 0.7, 3), 2.7); plaque(front, 0, 0.4, 3.6, Math.max(2.4, wide * 0.85), 'hall', turnOf(front)); }
      roofTop(H);
    },
  };
}
