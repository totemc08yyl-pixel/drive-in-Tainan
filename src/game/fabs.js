// 科學園區的大廠房：平整的金屬牆板、一條長窗、百葉，屋頂有冷卻塔、風管和排氣管。
// 位置、外框和部分高度是 OpenStreetMap 的資料；牆面顏色、窗戶和屋頂設備是示意。
import * as THREE from 'three';
import { within } from './houses.js';
import { masonry } from './museums.js';

const c = (v) => new THREE.Color(v);
const WALLS = [0xdde0df, 0xd3d8da, 0xe3e1d9, 0xc9d0d4].map(c);
const BANDS = [0x3f6f94, 0x4d8a86, 0x7c8b95, 0xa85448, 0x5b7f9e].map(c);
const T = { glass: c(0x2f4650), joint: c(0xb4babb), base: c(0x8d928f), louver: c(0x8b9698), dark: c(0x3a4246), roof: c(0xa7aaa5), steel: c(0xbcc2c3), tower: c(0xd9dbd5), fan: c(0x4a5154), pipe: c(0xc9ccc8), door: c(0x74828a), white: c(0xe8e8e2) };
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

export function fabs(kit) {
  const { b, p, whole, out, block, quad, prism, cap, inset, turned, P, plaque } = kit;
  const { edges, lengthwise } = masonry(kit);
  const luck = (n) => { const v = Math.sin(p[0][0] * 12.9 + p[0][1] * 78.2 + n * 37.7) * 43758.5; return v - Math.floor(v); };
  const pick = (list, n) => list[Math.floor(luck(n) * list.length)];
  return {
    fab() {
      const size = Math.abs(p.reduce((s, a, i) => { const e = p[(i + 1) % p.length]; return s + a[0] * e[1] - e[0] * a[1]; }, 0)) / 2;
      const H = Math.max(b.height, size > 8000 ? 20 : 12);
      const [wall, band] = [pick(WALLS, 1), pick(BANDS, 2)];
      prism(p, -0.3, H + 0.3, wall, out.paint, null);
      prism(inset(p, -0.12), -0.3, 1.3, T.base, out.paint, null);
      prism(inset(p, -0.1), H - 2.6, 1.3, band, out.paint, null);
      prism(inset(p, -0.25), H - 0.35, 0.55, T.steel, out.paint, null);
      prism(inset(p, 0.3), H - 1, 1, T.steel, out.paint, null);
      cap(p, H - 0.9, T.roof);
      let sign = null;
      for (const [f, len] of edges(p)) {
        if (len < 9) continue;
        if (!sign || len > sign[1]) sign = [f, len];
        const face = (s0, s1, z0, z1, color, o = 0.06) => quad(out.paint, [P(f, s0, o, z0), P(f, s1, o, z0), P(f, s1, o, z1), P(f, s0, o, z1)], color, UV, [...f.v, 0]);
        const n = Math.max(1, Math.round(len / 9));
        const w = len / n;
        const at = (i) => -len / 2 + i * w;
        // 牆板的接縫
        for (let i = 1; i < n; i++) face(at(i) - 0.07, at(i) + 0.07, 1.1, H - 2.6, T.joint, 0.04);
        for (let z = 7.6; z < H - 4; z += 5) face(-len / 2, len / 2, z, z + 0.1, T.joint, 0.045);
        // 一條長窗，中間隔著細框
        if (len > 24) { face(at(0) + 1.5, at(n) - 1.5, 4.3, 5.9, T.glass); for (let i = 0; i < n * 2; i++) face(at(i / 2) - 0.06, at(i / 2) + 0.06, 4.3, 5.9, T.steel, 0.09); }
        // 百葉窗和卸貨門
        for (let i = 0; i < n; i++) {
          const k = luck(i * 3.1 + f.c[0]);
          if (k < 0.3 && H > 15) { const z = 9 + Math.floor(luck(i + 9) * 2) * 4; if (z + 2.4 < H - 3) { face(at(i) + 1, at(i + 1) - 1, z, z + 2.4, T.louver); for (let q = 0.3; q < 2.3; q += 0.5) face(at(i) + 1, at(i + 1) - 1, z + q, z + q + 0.12, T.dark, 0.09); } } else if (k > 0.86) { const m = (at(i) + at(i + 1)) / 2; face(m - 2.1, m + 2.1, -0.1, 3.7, T.door, 0.16); for (let q = 0.5; q < 3.6; q += 0.6) face(m - 2.1, m + 2.1, q, q + 0.07, T.dark, 0.18); block(f, m, 0.95, 3.85, 5, 1.9, 0.18, band); }
        }
      }
      if (b.name && sign) plaque(sign[0], 0, 0.2, Math.min(H - 4.6, 11), Math.min(12, sign[1] * 0.3), 'plain0', Math.atan2(sign[0].v[1], sign[0].v[0]));
      // ---------- 屋頂設備：只放在外框裡面 ----------
      const f = lengthwise(whole);
      const ok = (a, d, L, W) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([s, t]) => within(P(f, a + (s * L) / 2, d + (t * W) / 2, 0).slice(0, 2), p));
      const top = H - 0.9;
      const Lm = Math.min(f.L - 16, 150), Wm = f.W - 12;
      if (Lm < 14 || Wm < 12) return;
      // 一排冷卻塔，上面有風扇
      const towers = Math.min(10, Math.floor((Lm * 0.6) / 8));
      for (let i = 0; i < towers; i++) {
        const [a, d] = [-Lm / 2 + 5 + i * 8, -Wm * 0.3];
        if (!ok(a, d, 9, 9)) continue;
        block(f, a, d, top, 6.6, 6.6, 4.4, T.tower); block(f, a, d, top + 0.5, 6.7, 6.7, 1.7, T.louver);
        turned(P(f, a, d, 0).slice(0, 2), [[2.4, top + 4.4], [2.1, top + 5.5], [1.9, top + 5.5], [1.9, top + 5.1], [0.01, top + 5.1]], 10, T.fan);
      }
      // 機房和粗風管
      if (ok(Lm * 0.3, Wm * 0.18, Lm * 0.26, Wm * 0.3)) block(f, Lm * 0.3, Wm * 0.18, top, Lm * 0.26, Wm * 0.3, 5.2, wall);
      for (const k of [0, 1, 2]) { const d = Wm * (0.02 + k * 0.07); if (ok(-Lm * 0.12, d, Lm * 0.56, 2)) { block(f, -Lm * 0.12, d, top + 1, Lm * 0.56, 1.3, 1.3, T.pipe); for (let a = -Lm * 0.38; a < Lm * 0.15; a += 9) block(f, a, d, top, 0.25, 1.2, 1, T.dark); } }
      // 排氣管
      const stacks = size > 8000 ? 5 : 2;
      for (let i = 0; i < stacks; i++) { const [a, d] = [-Lm * 0.3 + i * 5.5, Wm * 0.36]; if (ok(a, d, 4, 4)) turned(P(f, a, d, 0).slice(0, 2), [[1.1, top], [0.8, top + 1.4], [0.8, top + 7.5], [0.95, top + 7.5], [0.95, top + 8], [0.7, top + 8], [0.7, top + 7.4]], 10, i % 2 ? T.white : T.steel); }
    },
  };
}
