// 教堂：斜屋頂的會堂、鐘塔和十字架。位置、外框和名字來自 OpenStreetMap，樣子是示意。
// 高跟鞋教堂、水晶教堂、中式外觀的天主堂和清真寺有自己的造型。
import * as THREE from 'three';
import { masonry } from './museums.js';

const c = (v) => new THREE.Color(v);
const T = { white: c(0xf0ece2), cream: c(0xe3d6b8), brick: c(0x9b5b48), grey: c(0xb7b2a6), pink: c(0xdcc0ab), slate: c(0x565f65), red: c(0x9a4a38), teal: c(0x4f7d7c), stone: c(0xa9a294), door: c(0x5b3526), glass: c(0x35556e), stain: [c(0x2c4a6a), c(0x6e3b33), c(0x7d6534), c(0x2f5a4a)], blue: [c(0x2e78b4), c(0x3b8cc8), c(0x59a3d6), c(0x2a6ba6)], pale: [c(0xa9cddd), c(0xbddbe6), c(0x93bdd0)], gold: c(0xd8a83c), green: c(0x3f8a67), glow: { r: 1, g: 0.06, b: 0.03, a: 0 } };
const LIT = [[0.6885, 0.913], [0.6886, 0.913], [0.6886, 0.9131], [0.6885, 0.9131]]; // 面板貼圖裡會發亮的那一點

const SHAPES = { 'way/1352427633': 'heel', 'way/308548623': 'crystal', 'relation/8046850': 'palace', 'way/552339644': 'palace', 'way/310746976': 'mosque' };
export function churchOf(b) {
  if (SHAPES[b.id]) return SHAPES[b.id];
  if (b.v > 4 || /[宮廟寺]$|公報社|團契|教室|會所$/.test(b.n ?? '')) return null;
  return ['church', 'cathedral', 'chapel'].includes(b.k) || (/教會$|教堂$|天主堂$/.test(b.n ?? '') && ['yes', 'religious', 'house'].includes(b.k)) ? 'church' : null;
}

export function churches(kit) {
  const { b, p, whole, fill, out, block, quad, prism, inset, turned, roof, hall, P, plaque } = kit;
  const { arched, faces, lengthwise } = masonry(kit);
  const key = [...b.id].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) % 9973, 7); // 同一座教堂每次都長一樣
  // 十字架兩面都看得到，晚上會亮紅光
  const cross = (f, a, d, z, s = 1) => {
    block(f, a, d, z, 0.24 * s, 0.24 * s, 2.3 * s, T.white); block(f, a, d, z + 1.35 * s, 1.4 * s, 0.24 * s, 0.24 * s, T.white);
    for (const k of [1, -1]) for (const [w, h, lo] of [[0.16, 2.2, 0.05], [1.3, 0.16, 1.39]]) { const y = d + k * (0.12 * s + 0.02); quad(out.panel, [P(f, a - (w * s) / 2, y, z + lo * s), P(f, a + (w * s) / 2, y, z + lo * s), P(f, a + (w * s) / 2, y, z + (lo + h) * s), P(f, a - (w * s) / 2, y, z + (lo + h) * s)], T.glow, LIT, [f.v[0] * k, f.v[1] * k, 0]); }
  };
  const turnOf = (f) => Math.atan2(f.v[1], f.v[0]);
  return {
    church() {
      const tone = [T.white, T.cream, T.brick, T.grey, T.pink][key % 5];
      const top = [T.slate, T.red, T.teal, T.slate][(key >> 2) % 4];
      const list = tone === T.brick ? [out.tile, 1.2] : [out.paint, 3];
      const f = lengthwise(whole);
      const H = Math.max(4.4, Math.min(8, 3.4 + f.W * 0.25));
      const rise = Math.min(6, f.W * 0.42);
      if (fill < 0.72) { prism(p, -0.3, 3.9, tone, list[0], T.stone); prism(inset(p, -0.12), 3.3, 0.35, T.white, out.paint, null); }
      block(f, 0, 0, -0.3, f.L, f.W, H + 0.3, tone, ...list);
      block(f, 0, 0, -0.3, f.L + 0.2, f.W + 0.2, 0.9, T.stone);
      roof(f, { L: f.L + 0.7, W: f.W + 0.9, z: H, h: rise, ridge: f.L + 0.7, lift: 0, color: top, gable: tone });
      for (const [g, wide, deep] of faces(f).slice(0, 2)) { const n = Math.max(1, Math.floor(wide / 3.6)); for (let i = 0; i < n; i++) { const s = ((i + 0.5) / n - 0.5) * wide; arched(g, s, deep / 2, 1.5, 1.2, H - 2.3, T.stain[(i + key) % 4]); if (n > 2 && i) block(g, (i / n - 0.5) * wide, deep / 2 + 0.2, -0.2, 0.45, 0.45, H - 0.6, T.white); } }
      // 山牆那一端是正面：鐘塔、大門、玫瑰窗
      const end = { ...f, u: f.v, v: f.u.map((v) => -v), L: f.W, W: f.L };
      const face = end.v[0] * whole.v[0] + end.v[1] * whole.v[1] < -0.5 ? { ...end, u: end.u.map((v) => -v), v: end.v.map((v) => -v) } : end;
      const d = f.L / 2;
      const w = Math.max(2.2, Math.min(4.2, f.W * 0.3));
      const side = f.W > 11 ? [0, -1, 1][key % 3] * (f.W / 2 - w / 2) : 0;
      const tall = H + rise + 2.6;
      block(face, side, d - w / 2 + 0.5, -0.3, w, w, tall + 0.3, tone, ...list);
      for (const z of [H - 0.2, tall - 0.3]) block(face, side, d - w / 2 + 0.5, z, w + 0.3, w + 0.3, 0.3, T.white);
      const q = P(face, side, d - w / 2 + 0.5, 0).slice(0, 2);
      for (const [g, , deep] of faces({ ...face, c: q, L: w, W: w })) arched(g, 0, deep / 2, tall - 2.5, w * 0.36, 1.9);
      const corner = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => P(face, side + (x * (w + 0.4)) / 2, d - w / 2 + 0.5 + (y * (w + 0.4)) / 2, tall));
      const peak = [...q, tall + w * 1.05];
      corner.forEach((a, i) => { const e = corner[(i + 1) % 4]; quad(out.roof, [a, e, peak, peak], top, [[0, 0], [w, 0], [w / 2, w], [w / 2, w]], [(a[0] + e[0]) / 2 - q[0], (a[1] + e[1]) / 2 - q[1], 1]); });
      cross({ ...face, c: q }, 0, 0, tall + w * 1.05 - 0.15, 1.15);
      const gate = side ? 0 : side;
      const at = side ? d : d + 0.5;
      for (const [r, o, col] of [[1.25, 0.05, T.white], [1, 0.1, T.door]]) { block(face, gate, at, 0, r * 2, o * 2, 2.6 + (r - 1), col); turned(P(face, gate, at, 0).slice(0, 2), [[0.01, 2.6]], 4, col); }
      if (side) arched(face, 0, d, 3.9, 1.5, Math.max(1.8, H - 3.6), T.stain[key % 4]);
      plaque(face, gate, at + 0.16, 3.2, Math.min(4, f.W * 0.5), 'plain0', turnOf(face));
    },
    // 中式外觀的天主堂：宮殿式的大屋頂，上面立十字架
    palace() {
      prism(p, -0.3, 4.4, T.white, out.paint, T.stone);
      prism(inset(p, -0.15), 3.8, 0.4, T.gold, out.paint, null);
      const top = hall({ ...whole, L: whole.L * 0.86, W: whole.W * 0.86 }, { base: 1.1, eave: 7.2, tiers: 2, wall: T.white, porch: false, hipped: true });
      cross(whole, 0, 0, top + 0.5, 1.5);
      plaque(whole, 0, whole.W / 2 + 0.3, 3, 4, 'plain0');
    },
    // 清真寺：綠色圓頂和宣禮塔
    mosque() {
      const f = whole;
      block(f, 0, 0, -0.3, f.L, f.W, 5.3, T.white);
      block(f, 0, 0, 4.6, f.L + 0.4, f.W + 0.4, 0.4, T.green);
      for (const [g, wide, deep] of faces(f)) { const n = Math.max(1, Math.floor(wide / 3)); for (let i = 0; i < n; i++) arched(g, ((i + 0.5) / n - 0.5) * wide, deep / 2, 1, 1.3, 2.9, T.green); }
      const r = Math.min(f.L, f.W) * 0.34;
      turned(f.c, [[r, 5], [r, 6]], 20, T.white); turned(f.c, [[r * 1.08, 6], [r * 1.12, 6 + r * 0.4], [r * 0.85, 6 + r * 0.95], [r * 0.4, 6 + r * 1.35], [0.08, 6 + r * 1.65], [0.06, 7.2 + r * 1.65], [0.01, 7.3 + r * 1.65]], 20, T.green);
      const q = P(f, f.L / 2 - 0.9, f.W / 2 - 0.9, 0).slice(0, 2);
      turned(q, [[0.8, 4.5], [0.7, 10.5], [1.05, 10.7], [1.05, 11.3]], 12, T.white); turned(q, [[0.75, 11.3], [0.7, 12.6], [0.35, 13.5], [0.02, 14.6]], 12, T.green);
      plaque(f, 0, f.W / 2 + 0.25, 4.1, Math.min(4, f.L * 0.6), 'plain0');
    },
    // 一隻藍色玻璃的高跟鞋
    heel() {
      const f = lengthwise(whole);
      const [N, L] = [22, f.L];
      const ease = (t) => t * t * (3 - 2 * t);
      const X = (t) => (t - 0.5) * L;
      const half = (t) => (t < 0.3 ? 1.1 + 3.3 * Math.sin((t / 0.3) * 1.571) ** 0.7 : t < 0.62 ? 4.4 - 1.9 * ease((t - 0.3) / 0.32) : 2.5 + 0.5 * ease((t - 0.62) / 0.38));
      const sole = (t) => (t < 0.28 ? 0.2 : 0.2 + 8.3 * ease((t - 0.28) / 0.72));
      const rim = (t) => (t < 0.34 ? sole(t) + 0.8 + 3.8 * Math.sin((t / 0.34) * 1.571) : sole(t) + 4.6 - 3 * ease(Math.min(1, (t - 0.34) / 0.25)) + 7 * ease(Math.max(0, (t - 0.66) / 0.34)));
      const strip = (pts, n, i) => { quad(out.paint, pts, T.blue[i % 4], [[0, 0], [1, 0], [1, 1], [0, 1]], n); };
      for (let i = 0; i < N; i++) {
        const [a, e] = [i / N, (i + 1) / N];
        for (const s of [1, -1]) {
          for (let k = 0; k < 3; k++) {
            const H = (t, m) => sole(t) + (rim(t) - sole(t)) * m;
            const D = (t, m) => s * half(t) * (t < 0.34 ? Math.cos(m * 1.2) : 1 + m * 0.06);
            const [lo, hi] = [k / 3, (k + 1) / 3];
            strip([P(f, X(a), D(a, lo), H(a, lo)), P(f, X(e), D(e, lo), H(e, lo)), P(f, X(e), D(e, hi), H(e, hi)), P(f, X(a), D(a, hi), H(a, hi))], [f.v[0] * s, f.v[1] * s, 0.3], i * 3 + k * 5);
            if (i % 2 === 0) { const g = [P(f, X(a), D(a, lo) + s * 0.05, H(a, lo)), P(f, X(a) + 0.14, D(a, lo) + s * 0.05, H(a, lo)), P(f, X(a) + 0.14, D(a, hi) + s * 0.05, H(a, hi)), P(f, X(a), D(a, hi) + s * 0.05, H(a, hi))]; quad(out.paint, g, T.white, [[0, 0], [1, 0], [1, 1], [0, 1]], [f.v[0] * s, f.v[1] * s, 0.3]); }
          }
        }
        // 鞋頭蓋住，後面是鞋口；鞋底一路往上
        if (e <= 0.36) strip([P(f, X(a), half(a) * 0.37, rim(a)), P(f, X(e), half(e) * 0.37, rim(e)), P(f, X(e), -half(e) * 0.37, rim(e)), P(f, X(a), -half(a) * 0.37, rim(a))], [0, 0, 1], i * 7);
        for (const n of [1, -1]) quad(out.paint, [P(f, X(a), half(a), sole(a) + n * 0.05), P(f, X(e), half(e), sole(e) + n * 0.05), P(f, X(e), -half(e), sole(e) + n * 0.05), P(f, X(a), -half(a), sole(a) + n * 0.05)], T.blue[3], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, n]);
      }
      for (let k = 0; k < 4; k++) { const z = (m) => sole(1) + (rim(1) - sole(1)) * m; strip([P(f, X(1), half(1) * (1 - k / 2), z(0)), P(f, X(1), half(1) * (1 - (k + 1) / 2), z(0)), P(f, X(1), half(1) * (1 - (k + 1) / 2), z(1)), P(f, X(1), half(1) * (1 - k / 2), z(1))], [...f.u, 0], k); if (k > 0) break; }
      turned(P(f, X(0.965), 0, 0).slice(0, 2), [[0.75, -0.2], [0.6, 3], [0.9, 6], [2, 8.4]], 12, T.blue[1]);
      plaque(f, 0, 5.2, 1.4, 4, 'plain0', turnOf(f));
    },
    // 白色骨架和玻璃做的尖頂小教堂
    crystal() {
      const f = lengthwise(whole);
      const [L, W, H, n] = [f.L, f.W, 10.5, 8];
      block(f, 0, 0, -0.3, L + 2, W + 2, 0.6, T.white);
      for (let i = 0; i < n; i++) for (const s of [1, -1]) for (let k = 0; k < 3; k++) {
        const [x0, x1] = [(i / n - 0.5) * L, ((i + 1) / n - 0.5) * L];
        const at = (x, m) => P(f, x, s * (W / 2) * (1 - m), 0.3 + H * m);
        quad(out.paint, [at(x0, k / 3), at(x1, k / 3), at(x1, (k + 1) / 3), at(x0, (k + 1) / 3)], T.pale[(i + k * 2) % 3], [[0, 0], [1, 0], [1, 1], [0, 1]], [f.v[0] * s, f.v[1] * s, 0.5]);
      }
      for (const s of [1, -1]) out.paint.add([P(f, (s * L) / 2, W / 2, 0.3), P(f, (s * L) / 2, -W / 2, 0.3), P(f, (s * L) / 2, 0, H + 0.3)], [f.u[0] * s, f.u[1] * s, 0], [[0, 0], [1, 0], [0.5, 1]], T.pale[1]);
      for (let i = 0; i <= n; i++) for (const s of [1, -1]) { const x = (i / n - 0.5) * (L + 0.3); quad(out.paint, [P(f, x - 0.1, s * (W / 2 + 0.12), 0.2), P(f, x + 0.1, s * (W / 2 + 0.12), 0.2), P(f, x + 0.1, s * 0.05, H + 0.6), P(f, x - 0.1, s * 0.05, H + 0.6)], T.white, [[0, 0], [1, 0], [1, 1], [0, 1]], [f.v[0] * s, f.v[1] * s, 0.5]); }
      const end = { ...f, u: f.v, v: f.u.map((v) => -v), L: W, W: L };
      for (const s of [1, -1]) { block(end, 0, (s * L) / 2, 0.3, 1.8, 0.16, 2.5, T.white); block(end, 0, (s * L) / 2, 3.4, 0.16, 0.2, 5, T.white); block(end, 0, (s * L) / 2, 6, 1.5, 0.2, 0.16, T.white); }
      cross(end, 0, L / 2, H + 0.3, 0.9);
      plaque(end, 0, L / 2 + 0.2, 2.95, 2.4, 'plain0', turnOf(end));
    },
  };
}
