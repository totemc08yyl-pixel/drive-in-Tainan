// 幾座展示館：臺灣歷史博物館、水道博物館的紅磚廠房、黑面琵鷺展示館、四草候船室。
// 位置和外框來自 OpenStreetMap；高度、窗戶、屋頂和光電牆的樣子是示意。
import * as THREE from 'three';

const c = (v) => new THREE.Color(v);
const T = { pale: c(0xd9d3c4), sand: c(0xc2b193), glass: c(0x27404f), cell: [c(0x1d3658), c(0x24436b), c(0x2b4f7c), c(0x3b6288)], steel: c(0xc9cdce), wood: c(0x9a6b42), plank: c(0xb08a5e), roof: c(0x6b7478), clay: c(0x84503f), green: c(0x3f7a5a), white: c(0xf0ece2), brick: c(0x9b5b48), dark: c(0x23292c), raw: c(0xb4b1a9), seam: c(0x8d8a83), mango: c(0xe0a23c) };
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

export const MUSEUMS = {
  'way/306827116': 'history', // 國立臺灣歷史博物館
  'way/1547924419': 'works', 'way/1547924417': 'works', 'way/1547924414': 'works', 'way/1547924416': 'works', 'way/1547924420': 'works', 'way/1547924421': 'works', 'way/1547924422': 'works', // 水道博物館：快濾筒室、快濾池室、送出唧筒室、唧筒井
  'way/490410484': 'stilts', // 黑面琵鷺展示館
  'way/490343368': 'wharf', // 四草綠色隧道候船室
  'way/777895617': 'fossil', 'way/777895616': 'fossil', 'way/777895618': 'fossil', 'way/777895619': 'fossil', 'way/777895620': 'fossil', // 左鎮化石園區五個館
  'way/1053491727': 'grove', 'way/1053491726': 'grove', // 芒果故事館和旁邊的餐廳
};
// 資料沒有高度的展示館：樓高（公尺）
const TALL = { 'way/777895617': 9.2, 'way/777895619': 7.4, 'way/777895618': 7, 'way/777895620': 7.4, 'way/777895616': 5.6, 'way/1053491727': 5.4, 'way/1053491726': 5.4 };
export const museumHeight = (id) => TALL[id] ?? null;
// 廠房分成幾段長方形，各有自己的斜屋頂：[中心 x, y, 方向, 長, 寬, 牆高, 屋頂高]
const S = -0.457; // 廠房長邊的方向
const PARTS = {
  'way/1547924419': [[13914.6, 19985.8, S, 33.6, 13.6, 5.6, 2.9], [13951.5, 19969.2, S, 49.6, 18.6, 7.4, 4], [13959.5, 19948.4, S + Math.PI / 2, 14, 17, 6.2, 3.4]],
};
export const CLOUD = { along: 118, off: 5.5, low: 3.2, high: 17, lean: 3.6 }; // 光電牆：長、離牆、上下緣、上面往外斜多少

// 磚造建築共用的零件：柱子、拱窗、長方形的四面、多邊形的每一面
export function masonry({ out, block, quad, P }) {
  const post = (f, a, d, z, H, w, color) => block(f, a, d, z, w, w, H, color);
  // 紅磚牆上的拱窗：白色窗框、深色玻璃
  const arched = (f, s, d, z, wide, high, glass = T.dark) => {
    for (const [r, o, color] of [[wide / 2 + 0.22, 0.05, T.white], [wide / 2, 0.09, glass]]) {
      const [lo, mid] = [z - (o < 0.08 ? 0.2 : 0), z + high - wide / 2];
      quad(out.paint, [P(f, s - r, d + o, lo), P(f, s + r, d + o, lo), P(f, s + r, d + o, mid), P(f, s - r, d + o, mid)], color, [[0, 0], [1, 0], [1, 1], [0, 1]], [...f.v, 0]);
      for (let i = 0; i < 8; i++) { const [x, y] = [(i / 8) * Math.PI, ((i + 1) / 8) * Math.PI]; out.paint.add([P(f, s, d + o, mid), P(f, s + Math.cos(x) * r, d + o, mid + Math.sin(x) * r), P(f, s + Math.cos(y) * r, d + o, mid + Math.sin(y) * r)], [...f.v, 0], [[0, 0], [1, 0], [1, 1]], color); }
    }
    block(f, s, d + 0.1, z, 0.07, 0.05, high - 0.2, T.white); block(f, s, d + 0.1, z + high * 0.45, wide, 0.05, 0.07, T.white);
  };
  const faces = (f) => [[f, f.L, f.W], [{ ...f, u: f.u.map((v) => -v), v: f.v.map((v) => -v) }, f.L, f.W], [{ ...f, u: f.v.map((v) => -v), v: f.u }, f.W, f.L], [{ ...f, u: f.v, v: f.u.map((v) => -v) }, f.W, f.L]];
  const edges = (q) => q.map((a, i) => { const e = q[(i + 1) % q.length]; const len = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1; const u = [(e[0] - a[0]) / len, (e[1] - a[1]) / len]; return [{ c: [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], u, v: [u[1], -u[0]] }, len]; });
  const lengthwise = (f) => (f.L >= f.W ? f : { ...f, u: f.v, v: f.u.map((v) => -v), L: f.W, W: f.L });
  return { post, arched, faces, edges, lengthwise };
}

export function museums(kit) {
  const { b, p, whole, out, block, quad, prism, cap, openings, inset, roof, P, plaque } = kit;
  const { post, arched, faces, edges, lengthwise } = masonry(kit);
  return {
    history() {
      prism(p, -0.3, 13.3, T.pale, out.cement, T.roof);
      prism(inset(p, -0.25), 0, 1.1, T.sand, out.paint, null);
      // 石材和紅磚輪流的牆面，中間是直條的深色玻璃
      for (const [n, [f, len]] of edges(p).entries()) {
        if (len < 9) continue;
        const bays = Math.round(len / 9);
        for (let k = 0; k < bays; k++) {
          const s = ((k + 0.5) / bays - 0.5) * len;
          const w = len / bays;
          if ((k + n) % 3 !== 2) block(f, s, 0.06, 1.1, w - 2.2, 0.3, 11.4, (k + n) % 3 ? T.sand : T.clay, (k + n) % 3 ? out.cement : out.tile, (k + n) % 3 ? 3 : 1.2);
          else for (let i = 0; i < 3; i++) { block(f, s + (i - 1) * 2.1, 0.05, 1.3, 1.5, 0.12, 10.8, T.glass); for (const z of [4.6, 8.2]) block(f, s + (i - 1) * 2.1, 0.13, z, 1.5, 0.08, 0.16, T.steel); }
        }
      }
      prism(inset(p, -0.2), 12.6, 0.7, T.white, out.paint, null);
      
      // 雲牆：最長那一面前方，一大片往外斜的光電玻璃
      const longest = p.map((a, i) => { const e = p[(i + 1) % p.length]; return [Math.hypot(e[0] - a[0], e[1] - a[1]), a, e]; }).sort((m, n) => n[0] - m[0]);
      const [len, a, e] = longest[0];
      const u = [(e[0] - a[0]) / len, (e[1] - a[1]) / len];
      const f = { c: [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], u, v: [u[1], -u[0]], L: len, W: 0 };
      const { along, off, low, high, lean } = CLOUD;
      const [nx, nz] = [30, 7];
      const D = (t) => off + lean * t;
      const Z = (t) => low + (high - low) * t;
      for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
        const [x0, x1] = [-along / 2 + (i * along) / nx + 0.1, -along / 2 + ((i + 1) * along) / nx - 0.1];
        const [t0, t1] = [k / nz + 0.008, (k + 1) / nz - 0.008];
        const tone = T.cell[(i * 5 + k * 3 + ((i * k) % 4)) % 4];
        const pane = [P(f, x0, D(t0), Z(t0)), P(f, x1, D(t0), Z(t0)), P(f, x1, D(t1), Z(t1)), P(f, x0, D(t1), Z(t1))];
        quad(out.paint, pane, tone, [[0, 0], [1, 0], [1, 1], [0, 1]], [...f.v, 0]);
        quad(out.paint, [...pane].reverse(), T.steel, [[0, 0], [1, 0], [1, 1], [0, 1]], [-f.v[0], -f.v[1], 0]);
      }
      for (let i = 0; i <= 10; i++) { const s = (i / 10 - 0.5) * along; post(f, s, off - 0.6, -0.3, high + 0.1, 0.34, T.steel); block(f, s, off / 2, 9.5, 0.2, off, 0.2, T.steel); block(f, s, off + lean / 2, high - 0.9, 0.2, lean, 0.2, T.steel); }
      if (b.name) plaque(f, 0, off + 0.1, 2.6, 9, 'plain0', Math.atan2(f.v[1], f.v[0]));
    },
    // 紅磚牆、拱窗、斜瓦頂的老廠房
    works() {
      const parts = PARTS[b.id]?.map(([x, y, t, L, W, H, h]) => ({ c: [x, y], u: [Math.cos(t), Math.sin(t)], v: [-Math.sin(t), Math.cos(t)], L, W, H, h })) ?? [lengthwise(whole)].map((f) => ({ ...f, H: f.L > 30 ? 7 : f.L > 12 ? 5.4 : 4, h: Math.min(3.6, f.W * 0.24) }));
      for (const f of parts) {
        block(f, 0, 0, -0.3, f.L, f.W, f.H + 0.3, T.brick, out.tile, 1.2);
        block(f, 0, 0, -0.3, f.L + 0.25, f.W + 0.25, 0.9, T.sand);
        block(f, 0, 0, f.H - 0.5, f.L + 0.3, f.W + 0.3, 0.35, T.white);
        roof(f, { L: f.L + 0.9, W: f.W + 1.2, z: f.H, h: f.h, ridge: f.L + 0.9, lift: 0, color: T.clay, gable: T.brick });
        for (const [g, wide, deep] of faces(f)) { const n = Math.floor(wide / 4.2); for (let i = 0; i < n; i++) arched(g, ((i + 0.5) / n - 0.5) * wide, deep / 2, 1.3, 1.5, f.H - 2.4); }
      }
      const f = parts[0];
      if (b.name) plaque(f, 0, f.W / 2 + 0.2, f.H - 0.9, Math.min(5, f.L * 0.5), 'plain0', Math.atan2(f.v[1], f.v[0]));
    },
    // 化石園區：清水模牆、直條木格柵、大片玻璃，上面一片薄薄的挑簷
    fossil() {
      const H = b.height;
      const turn = (b.id.charCodeAt(b.id.length - 1) % 3);
      prism(p, -0.3, H, T.raw, out.cement, null);
      const walls = edges(p).filter(([, len]) => len > 5);
      for (const [i, [f, len]] of walls.entries()) {
        const pane = (s0, s1, z0, z1, o, color) => quad(out.paint, [P(f, s0, o, z0), P(f, s1, o, z0), P(f, s1, o, z1), P(f, s0, o, z1)], color, UV, [...f.v, 0]);
        const n = Math.max(1, Math.round(len / 7));
        for (let k = 0; k < n; k++) {
          const [s0, s1] = [-len / 2 + (k * len) / n + 0.5, -len / 2 + ((k + 1) * len) / n - 0.5];
          const sort = (k + i + turn) % 3;
          if (sort === 0) { // 整面玻璃
            pane(s0, s1, 0.3, H - 1, 0.05, T.glass);
            for (let m = 0; m <= 3; m++) { const s = s0 + ((s1 - s0) * m) / 3; pane(s - 0.04, s + 0.04, 0.3, H - 1, 0.09, T.steel); }
            pane(s0, s1, H * 0.52, H * 0.52 + 0.1, 0.09, T.steel);
          } else if (sort === 1) { // 木格柵，後面透一點光
            pane(s0, s1, 0.6, H - 0.8, 0.05, T.dark);
            const m = Math.round((s1 - s0) / 0.42);
            for (let q = 0; q < m; q++) block(f, s0 + ((q + 0.5) * (s1 - s0)) / m, 0.2, 0.5, 0.13, 0.22, H - 1.2, q % 4 ? T.wood : T.plank);
          } else { // 清水模：模板縫，高處一條長窗
            for (let z = 1.2; z < H - 1.4; z += 1.2) pane(s0 - 0.4, s1 + 0.4, z, z + 0.035, 0.03, T.seam);
            pane((s0 + s1) / 2 - 0.02, (s0 + s1) / 2 + 0.02, 0, H - 1, 0.03, T.seam);
            pane(s0 + 0.3, s1 - 0.3, H - 2, H - 1.2, 0.05, T.glass);
          }
        }
      }
      prism(inset(p, -1.3), H, 0.32, T.pale, out.paint, T.raw); cap(inset(p, -1.3), H, T.plank, -1);
      prism(inset(p, 2.2), H + 0.3, 1.1, T.raw, out.cement, T.roof); // 採光的高窗
      prism(inset(p, 2.12), H + 0.55, 0.6, T.glass, out.paint, null);
      const [f, len] = walls.map(([g, l]) => [g, l, (g.v[0] * whole.v[0] + g.v[1] * whole.v[1]) * 30 + l]).sort((m, n) => n[2] - m[2])[0];
      block(f, 0, 1.6, 3, Math.min(6, len * 0.5), 3.2, 0.25, T.pale);
      for (const s of [-1, 1]) post(f, s * Math.min(2.6, len * 0.22), 2.9, 0, 3, 0.18, T.wood);
      quad(out.paint, [P(f, -2, 0.24, 0), P(f, 2, 0.24, 0), P(f, 2, 0.24, 2.8), P(f, -2, 0.24, 2.8)], T.glass, UV, [...f.v, 0]);
      if (b.name) plaque(f, 0, 3.3, 3.9, Math.min(5, len * 0.6), 'plain0', Math.atan2(f.v[1], f.v[0]));
    },
    // 果園裡的長屋：綠色斜屋頂、一整排木框玻璃門、前面有木頭遮棚
    grove() {
      const f = lengthwise(whole);
      const H = b.height - 1;
      block(f, 0, 0, -0.3, f.L, f.W, H + 0.3, T.white);
      for (const [g, wide, deep] of faces(f)) {
        block(g, 0, deep / 2, -0.3, wide + 0.1, 0.12, 1.1, T.sand);
        const n = Math.floor(wide / 3.6);
        for (let i = 0; i < n; i++) { const s = ((i + 0.5) / n - 0.5) * wide; block(g, s, deep / 2, 0.1, 2.7, 0.18, H - 1, T.wood); block(g, s, deep / 2 + 0.06, 0.25, 2.4, 0.14, H - 1.3, T.glass); block(g, s, deep / 2 + 0.1, 0.25, 0.08, 0.14, H - 1.3, T.wood); }
      }
      roof(f, { L: f.L + 1.6, W: f.W + 1.8, z: H, h: Math.min(4.2, f.W * 0.2), ridge: f.L + 1.6, lift: 0, color: T.green, gable: T.white });
      const side = f.v[0] * whole.v[0] + f.v[1] * whole.v[1];
      const g = side > -0.5 ? f : { ...f, u: f.u.map((v) => -v), v: f.v.map((v) => -v) };
      const n = Math.round(f.L / 5);
      for (let i = 0; i <= n; i++) post(g, (i / n - 0.5) * (f.L - 0.6), f.W / 2 + 2.6, -0.1, 2.9, 0.18, T.wood);
      block(g, 0, f.W / 2 + 1.5, 2.8, f.L, 2.9, 0.14, T.mango);
      if (b.name) plaque(g, 0, f.W / 2 + 3.05, 3.5, 5, 'plain3', Math.atan2(g.v[1], g.v[0]));
    },
    // 架高在魚塭上的木頭展示館
    stilts() {
      prism(p, 2.2, 0.4, T.plank, out.paint, T.plank);
      cap(p, 2.2, T.wood, -1);
      p.forEach((a, i) => { const e = p[(i + 1) % p.length]; const len = Math.hypot(e[0] - a[0], e[1] - a[1]); const n = Math.max(1, Math.round(len / 5)); const u = [(e[0] - a[0]) / len, (e[1] - a[1]) / len]; for (let k = 0; k < n; k++) post({ c: [a[0] + (e[0] - a[0]) * (k / n) - u[1] * 0.3, a[1] + (e[1] - a[1]) * (k / n) + u[0] * 0.3], u, v: [u[1], -u[0]] }, 0, 0, -0.5, 2.8, 0.34, T.steel); });
      const q = inset(p, 0.7);
      prism(q, 2.6, 4.2, T.wood, out.paint, null);
      for (const z of [3.4, 4.3, 5.2, 6.1]) prism(inset(p, 0.64), z, 0.07, T.plank, out.paint, null);
      openings(q, 3.5, 2, 1.7, 3.6, null, T.white);
      prism(inset(p, -0.5), 6.8, 0.45, T.roof, out.paint, T.roof);
      plaque(whole, 0, whole.W / 2 + 0.3, 5.9, 5, 'plain0');
    },
    // 沒有牆的棚子，一邊靠水
    wharf() {
      const f = lengthwise(whole);
      block(f, 0, 0, -0.3, f.L, f.W, 0.45, T.plank);
      const n = Math.max(2, Math.round(f.L / 4.5));
      for (let i = 0; i <= n; i++) for (const s of [1, -1]) post(f, (i / n - 0.5) * (f.L - 0.8), s * (f.W / 2 - 0.5), 0, 3.5, 0.28, T.wood);
      for (let i = 0; i < n; i++) { block(f, ((i + 0.5) / n - 0.5) * f.L, 0, 0.55, 2.6, 0.5, 0.08, T.plank); for (const s of [1, -1]) block(f, ((i + 0.5) / n - 0.5) * f.L + s, 0, 0.1, 0.12, 0.4, 0.46, T.wood); }
      roof(f, { L: f.L + 1.8, W: f.W + 1.8, z: 3.4, h: 2, ridge: Math.max(2, f.L - f.W * 0.5), lift: 0.05, color: T.green });
      plaque(f, 0, f.W / 2 + 0.95, 3.1, 4.2, 'plain0', Math.atan2(f.v[1], f.v[0]));
    },
  };
}
