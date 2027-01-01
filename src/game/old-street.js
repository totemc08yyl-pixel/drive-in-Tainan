// 老街：神農街、信義街、鹽水橋南街、菁寮、新化中正路，還有藍晒圖。
// 巷子的路線來自 OpenStreetMap，房子的樣式、顏色和店名是示意，不是實景。
import * as THREE from 'three';
import { PANELS, SHOP_SIGNS, wideCell } from './facades.js';
import { gap2, SignBook, within } from './houses.js';
import { seeded } from './textures.js';

// kind：wood 是木造街屋，stone 是洗石子洋樓。walk 是汽車進不去的巷子，要自己鋪地、補房子；lots 是有路但兩邊缺房子，補房子時離路中央多遠
export const OLD_STREETS = [
  { name: '神農街', kind: 'wood', walk: 1.9, p: [[-3140, 8592], [-3127, 8596], [-3114, 8605], [-3106, 8607], [-3076, 8594], [-3048, 8580], [-3013, 8565], [-2997, 8558], [-2924, 8522], [-2912, 8517], [-2884, 8504], [-2877, 8501]] },
  { name: '信義街', kind: 'wood', walk: 1.9, p: [[-2935, 8735], [-2982, 8766], [-2995, 8772], [-3013, 8785], [-3028, 8796], [-3051, 8815], [-3066, 8829], [-3103, 8852], [-3129, 8871], [-3150, 8884]] },
  { name: '橋南街', kind: 'wood', lots: 3.4, p: [[4302, 44101], [4315, 44091], [4332, 44081], [4347, 44070], [4354, 44059], [4358, 44012], [4364, 43975], [4376, 43927], [4381, 43915], [4417, 43821]] },
  { name: '菁寮老街', kind: 'wood', p: [[11202, 50968], [11236, 50956], [11275, 50958], [11306, 50962], [11324, 50962], [11343, 50958], [11404, 50976]] },
  { name: '新化老街', kind: 'stone', p: [[8507, 12699], [8494, 12758], [8482, 12808], [8434, 12931], [8421, 12963]] },
];
export const BLUEPRINT = 'way/255792765';
const LOT = { deep: 11, back: 0.5 }; // 房子的深度、退離路面的距離
const WALK_TILE = 500;

const pairs = (f) => { const out = []; for (let i = 0; i < f.length; i += 2) out.push([f[i], f[i + 1]]); return out; };
const colors = (list) => list.map((c) => new THREE.Color(c));
const BRICK = colors([0xb07a66, 0xa06c5a, 0xbb8873]);
const LIME = colors([0xe8e1d0, 0xded5c0, 0xd6d3c8, 0xe4d8bd]);
const WOODS = colors([0x6b4a35, 0x5a4334, 0x7c5136, 0x3f5f5a, 0x7a3b30, 0x4d5d6b]);
const TILES = colors([0x9a6a58, 0x8a5f50, 0xa87866, 0x7d6a60]);
const PLASTER = colors([0xc9bca6, 0xb8ab98, 0xd4c9b4, 0xbfa88c, 0xb58a78]);
const [DARK, TRIM, RED, GOLD, STONE, FLOOR_C, BLUE, INK] = colors([0x35291f, 0xcdbfa9, 0xc23a30, 0xd9a93f, 0xbdb5a6, 0xa39c8f, 0x1f4fa8, 0xf2f6ff]);
// 燈籠借用玻璃店面那一格的亮處，晚上會自己發光
const GLOW = [[0.6885, 0.913], [0.6886, 0.913], [0.6886, 0.9131], [0.6885, 0.9131]];
const LAMP = { r: 1, g: 0.06, b: 0.03, a: 0 };
const UNIT = [[0, 0], [1, 0], [1, 1], [0, 1]];

// 離哪一條老街最近
export function oldAt([x, y], reach) {
  let best = null;
  for (const s of OLD_STREETS) for (let i = 1; i < s.p.length; i++) {
    const [a, b] = [s.p[i - 1], s.p[i]];
    if (x < Math.min(a[0], b[0]) - reach || x > Math.max(a[0], b[0]) + reach || y < Math.min(a[1], b[1]) - reach || y > Math.max(a[1], b[1]) + reach) continue;
    const g = Math.sqrt(gap2([x, y], a, b));
    if (g < reach && (!best || g < best.g)) best = { g, s, a, b };
  }
  return best;
}
export const onWalk = (x, y, more = 0.3) => { const o = oldAt([x, y], 4); return Boolean(o?.s.walk && o.g < o.s.walk + more); };
const inTile = (key, list) => list.filter((s) => s.p.some(([x, y]) => `${Math.floor(x / WALK_TILE)}_${Math.floor(y / WALK_TILE)}` === key));
export const walksAt = (key) => inTile(key, OLD_STREETS.filter((s) => s.walk));

const crosses = (p, q) => {
  // 兩個凸多邊形有沒有重疊
  for (const r of [p, q]) for (let i = 0; i < r.length; i++) {
    const [a, b] = [r[i], r[(i + 1) % r.length]];
    const n = [b[1] - a[1], a[0] - b[0]];
    const span = (s) => { const v = s.map((c) => c[0] * n[0] + c[1] * n[1]); return [Math.min(...v), Math.max(...v)]; };
    const [A, B] = [span(p), span(q)];
    if (A[1] <= B[0] || B[1] <= A[0]) return false;
  }
  return true;
};
const touches = (p, q) => p.some((c) => within(c, q)) || q.some((c) => within(c, p)) || p.some((a, i) => { const b = p[(i + 1) % p.length]; return q.some((c, j) => { const d = q[(j + 1) % q.length]; const o = (u, v, w) => Math.sign((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); }); });

// 巷子兩邊沒有資料的地方補上街屋，不壓到馬路和現有的房子。加在 filler 最後面，原本的編號才不會變
export function addOldHouses(key, data) {
  // 藍晒圖前面是廣場。示意的房子會把它擋住，挪到後面的倉庫裡藏起來，編號才不會變
  if (key === '-6_14') for (const b of data.filler) if (b.p[0] > -2868 && b.p[0] < -2855 && b.p[1] > 7344 && b.p[1] < 7372) Object.assign(b, { p: [-2876, 7337, -2875, 7337, -2875, 7338, -2876, 7338], v: 1 });
  const walks = inTile(key, OLD_STREETS.filter((s) => s.walk || s.lots));
  if (!walks.length) return 0;
  const solid = [...data.buildings, ...data.filler].map((b) => pairs(b.p)).concat((data.near?.h ?? []).map(pairs));
  const roads = [];
  for (const r of data.roads) { const p = pairs(r.p); for (let i = 1; i < p.length; i++) roads.push([p[i - 1], p[i], r.l * 1.5 + 0.5 + 1.4]); }
  for (const [ax, ay, bx, by, half] of data.near?.r ?? []) roads.push([[ax, ay], [bx, by], half + 1.4]);
  const lanes = OLD_STREETS.filter((s) => s.walk).flatMap((s) => s.p.slice(1).map((b, i) => [s.p[i], b, s.walk + LOT.back - 0.1]));
  const made = [];
  for (const s of walks) for (const side of [1, -1]) for (let i = 1; i < s.p.length; i++) {
    const [a, b] = [s.p[i - 1], s.p[i]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const n = [-u[1] * side, u[0] * side];
    const random = seeded(Math.round(Math.abs(a[0] * 7 + a[1] * 3)) + side + 9);
    for (let at = 0.2; at < len - 3.8;) {
      const wide = Math.min(4.4 + random() * 1.6, len - at);
      let done = false;
      for (const deep of [LOT.deep, 8, 6]) {
        const P = (t, d) => [a[0] + u[0] * t + n[0] * d, a[1] + u[1] * t + n[1] * d];
        const d0 = s.lots ?? s.walk + LOT.back;
        const p = [P(at, d0), P(at + wide, d0), P(at + wide, d0 + deep), P(at, d0 + deep)];
        const c = P(at + wide / 2, d0 + deep / 2);
        if (`${Math.floor(c[0] / WALK_TILE)}_${Math.floor(c[1] / WALK_TILE)}` !== key) break;
        const slim = [P(at + 0.1, d0), P(at + wide - 0.1, d0), P(at + wide - 0.1, d0 + deep), P(at + 0.1, d0 + deep)];
        const free = (e, f, g) => { const l = Math.hypot(f[0] - e[0], f[1] - e[1]) || 1; const m = [-(f[1] - e[1]) / l * g, (f[0] - e[0]) / l * g]; return !crosses(slim, [[e[0] + m[0], e[1] + m[1]], [f[0] + m[0], f[1] + m[1]], [f[0] - m[0], f[1] - m[1]], [e[0] - m[0], e[1] - m[1]]]); };
        if (solid.some((q) => Math.abs(q[0][0] - c[0]) < 120 && touches(slim, q)) || made.some((q) => crosses(slim, q)) || !roads.every((r) => free(...r)) || !lanes.every((r) => free(...r))) continue;
        made.push(slim);
        data.filler.push({ p: p.flat().map((v) => Math.round(v * 100) / 100), v: 2 });
        done = true;
        break;
      }
      at += done ? wide : 1.5;
    }
  }
  return made.length;
}

// 以某一面牆為準：s 沿著牆，d 往裡面，負的是往外
function frame(a, b, out) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const n = [u[1], -u[0]];
  const P = (s, d, h) => [a[0] + u[0] * s - n[0] * d, a[1] + u[1] * s - n[1] * d, h];
  const dir = (s, d, h = 0) => [u[0] * s - n[0] * d, u[1] * s - n[1] * d, h];
  const quad = (list, pts, to, c, uv = UNIT) => list.add(pts.map((q) => P(...q)), dir(...to), uv, c);
  // 平行牆面的一塊，和一個長方體（不畫背面和底）
  const plate = (s0, s1, d, h0, h1, c, list = out.paint, k = 0) => quad(list, [[s0, d, h0], [s1, d, h0], [s1, d, h1], [s0, d, h1]], [0, -1], c, k ? [[s0 / k, h0 / k], [s1 / k, h0 / k], [s1 / k, h1 / k], [s0 / k, h1 / k]] : UNIT);
  const sides = (s0, s1, d0, d1, h0, h1, c, list = out.paint, k = 0) => { for (const [s, t] of [[s0, -1], [s1, 1]]) quad(list, [[s, d0, h0], [s, d1, h0], [s, d1, h1], [s, d0, h1]], [t, 0], c, k ? [[d0 / k, h0 / k], [d1 / k, h0 / k], [d1 / k, h1 / k], [d0 / k, h1 / k]] : UNIT); };
  const box = (s0, s1, d0, d1, h0, h1, c, list, k) => { plate(s0, s1, d0, h0, h1, c, list, k); sides(s0, s1, d0, d1, h0, h1, c, list, k); quad(out.paint, [[s0, d0, h1], [s1, d0, h1], [s1, d1, h1], [s0, d1, h1]], [0, 0, 1], c); };
  const under = (s0, s1, d0, d1, h, c) => quad(out.paint, [[s0, d0, h], [s1, d0, h], [s1, d1, h], [s0, d1, h]], [0, 0, -1], c);
  return { len, n, P, dir, quad, plate, sides, box, under, heading: Math.atan2(n[1], n[0]) };
}

// 老街旁的房子做成老街屋；不適合就回傳 false，照原本的做
export function oldShop(b, { out, add, homes, small, book = new SignBook() }) {
  if (b.p.length !== 4 || b.make || b.duty || b.name || (b.floors > 4 && b.front === undefined) || ['plant', 'civic'].includes(b.style)) return false;
  if (!b.p.some((q, i) => { const e = b.p[(i + 1) % 4]; return oldAt([(q[0] + e[0]) / 2, (q[1] + e[1]) / 2], 15); })) return false;
  const size = b.p.reduce((s, p, i) => { const q = b.p[(i + 1) % 4]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const pts = size > 0 ? b.p : [...b.p].reverse();
  let face = null;
  pts.forEach((a, i) => {
    const q = pts[(i + 1) % 4];
    const len = Math.hypot(q[0] - a[0], q[1] - a[1]);
    if (len < 3.2 || len > 130) return;
    const mid = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2];
    const n = [(q[1] - a[1]) / len, (a[0] - q[0]) / len];
    const o = oldAt(mid, 15);
    if (!o) return;
    // 要和街道平行，而且房子在牆的另一邊
    const l = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]);
    if (Math.abs(n[0] * (o.b[0] - o.a[0]) + n[1] * (o.b[1] - o.a[1])) > l * 0.45 || oldAt([mid[0] - n[0] * 2.5, mid[1] - n[1] * 2.5], o.g + 1.5)) return;
    if ([1, 3, 5].some((d) => d < o.g - 3 && homes.at([mid[0] + n[0] * d, mid[1] + n[1] * d]).some((h) => h !== b.p && within([mid[0] + n[0] * d, mid[1] + n[1] * d], h)))) return;
    if (!face || o.g < face.g) face = { g: o.g, i, s: o.s, a, q };
  });
  if (!face) return false;
  const [l, r] = [pts[(face.i + 3) % 4], pts[(face.i + 2) % 4]];
  const f = frame(face.a, face.q, out);
  const local = (p) => [(p[0] - face.a[0]) * f.dir(1, 0)[0] + (p[1] - face.a[1]) * f.dir(1, 0)[1], -(p[0] - face.a[0]) * f.n[0] - (p[1] - face.a[1]) * f.n[1]];
  const [[ls, ld], [rs, rd]] = [local(l), local(r)];
  const D = Math.min(ld, rd);
  if (Math.abs(ls) > 1.2 || Math.abs(rs - f.len) > 1.2 || D < 4.5) return false;
  const random = seeded(Math.round(Math.abs(b.p[0][0] * 67 + b.p[0][1] * 141)) + 3);
  const late = seeded(Math.round(Math.abs(b.p[0][0] * 29 + b.p[0][1] * 83)) + 3);
  const kit = { ...f, b, D, random, late, out, add, small, book, pick: (list) => list[Math.floor(random() * list.length)] };
  const make = face.s.kind === 'stone' ? stoneHouse : woodHouse;
  // 整排連在一起的長屋切成一間一間，每間的顏色和門面都不一樣
  const n = f.len > 9 && face.s.kind === 'wood' ? Math.round(f.len / 5.2) : 1;
  for (let i = 0; i < n; i++) make(n === 1 ? kit : { ...kit, ...frame(f.P((i * f.len) / n, 0, 0), f.P(((i + 1) * f.len) / n, 0, 0), out) });
  return true;
}

function helpers({ P, n, out, late, book, random, b }) {
  const picture = (col, row, s0, s1, d, h0, h1, color) => {
    const [x, y, m] = [col / PANELS.cols, 1 - (row + 1) / 2, 0.003];
    out.panel.picture([P(s0, d, h0), P(s1, d, h0), P(s1, d, h1), P(s0, d, h1)], [...n, 0], [x + m, y + m, x + 1 / PANELS.cols - m, y + 0.5 - m], color ?? { r: 1, g: 1, b: 1, a: late() < 0.5 ? 0 : 1 });
  };
  const kinds = (b.shops ?? []).map((s) => s[2]).filter((k) => SHOP_SIGNS[k]?.some((v) => v[1] >= 0));
  const sign = (s, wide, d, h0, h1) => {
    const kind = kinds.shift();
    const cell = kind ? wideCell(SHOP_SIGNS[kind].find((v) => v[1] >= 0)[1]) : book.common(false, random, P(s, 0, 0));
    out.sign.picture([P(s - wide / 2, d, h0), P(s + wide / 2, d, h0), P(s + wide / 2, d, h1), P(s - wide / 2, d, h1)], [...n, 0], [cell[0] + 0.004, cell[1] + 0.002, cell[2] - 0.004, cell[3] - 0.002]);
  };
  return { picture, sign };
}

// 紅燈籠：八角形的桶子，上下各一圈金邊
function lantern({ P, dir, out }, s, d, h) {
  const ring = [[0.1, 0.5], [0.21, 0.36], [0.21, 0.16], [0.1, 0]];
  for (let k = 0; k < 8; k++) {
    const [a, z] = [(k / 8) * Math.PI * 2, ((k + 1) / 8) * Math.PI * 2];
    for (let i = 1; i < ring.length; i++) { const [[r0, h0], [r1, h1]] = [ring[i - 1], ring[i]]; const at = (t, r, y) => P(s + Math.cos(t) * r, d + Math.sin(t) * r, h + y); const m = (a + z) / 2; (i === 2 ? out.panel : out.paint).add([at(a, r0, h0), at(z, r0, h0), at(z, r1, h1), at(a, r1, h1)], dir(Math.cos(m), Math.sin(m), i === 1 ? 0.8 : i === 3 ? -0.8 : 0), i === 2 ? GLOW : UNIT, i === 2 ? LAMP : GOLD); }
  }
}

// 木造街屋：一樓往內縮，木板門和磚柱；二樓木窗、木欄杆；斜瓦屋頂，屋脊和街道平行
function woodHouse(k) {
  const { len, D, quad, plate, sides, box, under, random, pick, out, add, heading, P, b, small } = k;
  const { picture, sign } = helpers(k);
  const two = b.v !== 1 && (b.floors ?? 2) > 1 && random() < 0.88;
  const E = two ? 5.7 + random() * 0.4 : 3.3;
  const units = Math.max(1, Math.round(len / 5.4));
  const w = len / units;
  const tile = pick(TILES);
  const brick = pick(BRICK);
  const wall = random() < 0.35 ? [brick, out.tile, 1.2] : [pick(LIME), out.cement, 6];
  const IN = 1.1;
  // 側牆、後牆和屋頂。房子很深的話分成前後幾落
  sides(0, len, 0, D, -0.3, E, wall[0], wall[1], wall[2]);
  quad(wall[1], [[0, D, -0.3], [len, D, -0.3], [len, D, E], [0, D, E]], [0, 1], wall[0], [[0, 0], [len / wall[2], 0], [len / wall[2], E / wall[2]], [0, E / wall[2]]]);
  const halls = Math.max(1, Math.round(D / 8));
  for (let i = 0; i < halls; i++) {
    const [d0, d1] = [(i * D) / halls, ((i + 1) * D) / halls];
    const [mid, span] = [(d0 + d1) / 2, d1 - d0];
    const rise = Math.min(2.2, span * 0.27);
    const over = i === 0 ? 0.65 : 0;
    const low = E - (over * rise) / (span / 2);
    for (const [d, h, t] of [[d0 - over, low, -1], [d1, E, 1]]) {
      const slope = Math.hypot(mid - d, rise + E - h);
      quad(out.roof, [[-0.08, d, h + 0.1], [len + 0.08, d, h + 0.1], [len + 0.08, mid, E + rise + 0.1], [-0.08, mid, E + rise + 0.1]], [0, t * rise, span / 2], tile, [[0, 0], [len / 0.9, 0], [len / 0.9, slope / 0.9], [0, slope / 0.9]]);
    }
    for (const [s, t] of [[0, -1], [len, 1]]) wall[1].add([P(s, d0, E), P(s, d1, E), P(s, mid, E + rise)], k.dir(t, 0), [[0, 0], [span / wall[2], 0], [span / 2 / wall[2], rise / wall[2]]], wall[0]);
    box(-0.12, len + 0.12, mid - 0.13, mid + 0.13, E + rise, E + rise + 0.28, TRIM);
    if (!i) { plate(-0.08, len + 0.08, -over, low - 0.04, low + 0.1, DARK); under(-0.08, len + 0.08, -over, 0, low, DARK); }
  }
  quad(out.cement, [[0, -0.5, 0.06], [len, -0.5, 0.06], [len, IN, 0.06], [0, IN, 0.06]], [0, 0, 1], FLOOR_C, [[0, 0], [len / 3, 0], [len / 3, 0.5], [0, 0.5]]);
  const H = 2.85; // 一樓天花板
  under(0, len, 0, IN, H, DARK);
  for (let i = 0; i < units; i++) {
    const [s0, s1] = [i * w, (i + 1) * w];
    const mid = (s0 + s1) / 2;
    const wood = pick(WOODS);
    for (const [a, z] of [[s0, s0 + 0.34], [s1 - 0.34, s1]]) box(a, z, 0, IN, -0.3, H, brick, out.tile, 1.2);
    // 木板門：中間兩扇，兩邊是一片一片的門板，或是開著做生意的店
    const [a, z] = [s0 + 0.34, s1 - 0.34];
    plate(a, z, IN, -0.3, H, wood);
    const half = Math.min(0.8, (z - a) / 4);
    for (const [x0, x1] of [[a, mid - half - 0.1], [mid + half + 0.1, z]]) {
      if (random() < 0.45 && x1 - x0 > 0.9) { plate(x0 + 0.06, x1 - 0.06, IN - 0.03, 0.7, 2.35, DARK); picture(pick(PANELS.ground.shop), 0, x0 + 0.12, x1 - 0.12, IN - 0.05, 0.76, 2.28); } else for (let x = x0 + 0.28; x < x1 - 0.1; x += 0.34) plate(x, x + 0.035, IN - 0.02, 0.1, 2.35, DARK);
    }
    plate(mid - half - 0.1, mid + half + 0.1, IN - 0.03, 0.06, 2.3, TRIM);
    plate(mid - half, mid + half, IN - 0.05, 0.06, 2.2, wood);
    plate(mid - 0.02, mid + 0.02, IN - 0.06, 0.06, 2.2, DARK);
    for (const q of [-0.5, 0.5]) plate(mid + half * q - 0.22, mid + half * q + 0.22, IN - 0.06, 1.15, 2.05, DARK);
    for (const q of [-1, 1]) plate(mid + q * (half + 0.3) - 0.11, mid + q * (half + 0.3) + 0.11, IN - 0.07, 0.8, 2.1, RED);
    plate(a, z, IN - 0.04, 2.35, H, DARK);
    if (random() < 0.7 || b.shops) sign(mid, Math.min(2.1, z - a - 0.3), IN - 0.08, 2.36, 2.36 + Math.min(2.1, z - a - 0.3) / 4.6);
    plate(s0, s1, 0, H, H + 0.3, wood);
    if (two) {
      // 一樓上面的小瓦簷
      quad(out.roof, [[s0, -0.6, 3], [s1, -0.6, 3], [s1, 0, 3.36], [s0, 0, 3.36]], [0, -0.36, 0.6], tile, [[0, 0], [w / 0.9, 0], [w / 0.9, 0.8], [0, 0.8]]);
      plate(s0, s1, -0.6, 2.92, 3.02, DARK);
      under(s0, s1, -0.6, 0, 3, DARK);
      plate(s0, s1, 0, H + 0.3, E, wall[0], wall[1], wall[2]);
      // 二樓：一整排木格窗，下面是欄杆
      const [x0, x1] = [s0 + 0.55, s1 - 0.55];
      plate(x0 - 0.1, x1 + 0.1, -0.02, 3.55, 5.3, wood);
      const n = Math.max(2, Math.round((x1 - x0) / 0.95));
      const step = (x1 - x0) / n;
      const glow = { r: 1, g: 1, b: 1, a: k.late() < 0.5 ? 0 : 1 };
      for (let j = 0; j < n; j++) {
        picture(PANELS.upper[2], 1, x0 + j * step + 0.06, x0 + (j + 1) * step - 0.06, -0.04, 4.05, 5.2, glow);
        if (small) continue;
        plate(x0 + (j + 0.5) * step - 0.02, x0 + (j + 0.5) * step + 0.02, -0.06, 4.05, 5.2, wood);
        for (const h of [4.42, 4.8]) plate(x0 + j * step, x0 + (j + 1) * step, -0.06, h, h + 0.035, wood);
      }
      for (const h of [3.62, 3.95]) plate(x0 - 0.1, x1 + 0.1, -0.1, h, h + 0.07, DARK);
      for (let x = x0; x < x1; x += small ? 0.5 : 0.25) plate(x, x + 0.05, -0.08, 3.62, 3.98, DARK);
    }
    const hang = two ? 2.38 : 2.42;
    if (random() < 0.75) for (const q of [-1, 1]) lantern(k, mid + q * w * 0.3, two ? -0.35 : -0.3, hang);
    if (random() < 0.55) add('pots', P(s0 + 0.75, -0.15, 0.06), heading, { rank: random() });
  }
}

// 洗石子洋樓：一樓騎樓，二樓三扇長窗，屋頂前面立著山牆
function stoneHouse(k) {
  const { len, D, quad, plate, sides, box, under, random, pick, out, add, heading, P, small } = k;
  const { picture, sign } = helpers(k);
  const units = Math.max(1, Math.round(len / 5.6));
  const w = len / units;
  const IN = Math.min(3, D * 0.4);
  const [H, T] = [3.5, 7.2];
  const tone = pick(PLASTER);
  const c = out.cement;
  sides(0, len, IN, D, -0.3, H, tone, c, 6);
  sides(0, len, 0, D, H, T, tone, c, 6);
  quad(c, [[0, D, -0.3], [len, D, -0.3], [len, D, T], [0, D, T]], [0, 1], tone, [[0, 0], [len / 6, 0], [len / 6, 1.25], [0, 1.25]]);
  quad(c, [[0, 0, T], [len, 0, T], [len, D, T], [0, D, T]], [0, 0, 1], FLOOR_C, [[0, 0], [len / 6, 0], [len / 6, D / 6], [0, D / 6]]);
  quad(c, [[0, 0, 0.1], [len, 0, 0.1], [len, IN, 0.1], [0, IN, 0.1]], [0, 0, 1], FLOOR_C, [[0, 0], [len / 3, 0], [len / 3, IN / 3], [0, IN / 3]]);
  plate(0, len, 0, -0.3, 0.1, FLOOR_C);
  under(0, len, 0, IN, H, STONE);
  for (let i = 0; i < units; i++) {
    const [s0, s1] = [i * w, (i + 1) * w];
    const mid = (s0 + s1) / 2;
    const own = units > 1 ? pick(PLASTER) : tone;
    const trim = own.clone().lerp(new THREE.Color(0xffffff), 0.3);
    for (const [a, z] of [[s0, s0 + 0.5], [s1 - 0.5, s1]]) { box(a, z, 0, 0.55, 0.1, H, own, c, 6); quad(c, [[a, 0.55, 0.1], [z, 0.55, 0.1], [z, 0.55, H], [a, 0.55, H]], [0, 1], own); }
    plate(s0, s1, IN, 0, H, own, c, 6);
    const bays = w > 4.4 ? 2 : 1;
    for (let j = 0; j < bays; j++) { const [a, z] = [s0 + 0.3 + (j * (w - 0.6)) / bays + 0.12, s0 + 0.3 + ((j + 1) * (w - 0.6)) / bays - 0.12]; const shop = random() < 0.6; picture(pick(shop ? PANELS.ground.shop : PANELS.ground.shutter), 0, a, z, IN - 0.05, 0.12, 2.9, shop ? undefined : { r: 1, g: 1, b: 1, a: 1 }); }
    // 二樓正面
    plate(s0, s1, 0, H - 0.35, T, own, c, 6);
    for (const [h, t, o] of [[H - 0.35, 0.2, 0.14], [H + 0.75, 0.14, 0.1], [T - 0.3, 0.32, 0.26]]) { box(s0, s1, -o, 0, h, h + t, trim); under(s0, s1, -o, 0, h, trim); }
    sign(mid, Math.min(3.4, w - 1.4), -0.06, H - 0.08, H - 0.08 + Math.min(3.4, w - 1.4) / 4.4);
    for (const s of [s0, s1 - 0.42]) { box(s, s + 0.42, -0.12, 0, H + 0.9, T - 0.3, trim); box(s - 0.02, s + 0.44, -0.18, 0, T - 0.55, T - 0.3, trim); }
    const n = w > 4.2 ? 3 : 2;
    const step = (w - 1.3) / n;
    for (let j = 0; j < n; j++) {
      const x = s0 + 0.65 + (j + 0.5) * step;
      const q = Math.min(0.5, step * 0.36);
      plate(x - q - 0.12, x + q + 0.12, -0.03, H + 1.05, T - 0.75, trim);
      picture(PANELS.upper[j % 2], 1, x - q, x + q, -0.05, H + 1.15, T - 0.95);
      box(x - q - 0.2, x + q + 0.2, -0.16, 0, T - 0.8, T - 0.68, trim);
      box(x - q - 0.16, x + q + 0.16, -0.14, 0, H + 0.97, H + 1.07, trim);
    }
    // 山牆：弧形、階梯形或三角形，中間一塊圓徽
    const both = (list, color) => { for (const [d, t] of [[-0.02, -1], [0.3, 1]]) for (let j = 1; j < list.length - 1; j++) c.add([list[0], list[j], list[j + 1]].map(([s, h]) => P(s, d, h)), k.dir(0, t), [list[0], list[j], list[j + 1]].map(([s, h]) => [s / 6, h / 6]), color); };
    box(s0, s1, -0.02, 0.3, T, T + 0.75, own, c, 6);
    quad(c, [[s0, 0.3, T], [s1, 0.3, T], [s1, 0.3, T + 0.75], [s0, 0.3, T + 0.75]], [0, 1], own);
    for (const s of [s0, s1 - 0.42]) { box(s, s + 0.42, -0.1, 0.36, T, T + 1.1, trim); box(s + 0.08, s + 0.34, -0.02, 0.28, T + 1.1, T + 1.35, trim); }
    const [wide, up, base] = [w * 0.3, 1.15, T + 0.75];
    const shape = Math.floor(random() * 3);
    const top = shape === 0 ? Array.from({ length: 11 }, (_, j) => { const t = (j / 10) * Math.PI; return [mid + Math.cos(t) * wide, base + Math.sin(t) * up]; }) : shape === 1 ? [[mid + wide, base], [mid + wide, base + 0.5], [mid + wide * 0.55, base + 0.5], [mid + wide * 0.55, base + up], [mid - wide * 0.55, base + up], [mid - wide * 0.55, base + 0.5], [mid - wide, base + 0.5], [mid - wide, base]] : [[mid + wide * 1.2, base], [mid, base + up], [mid - wide * 1.2, base]];
    if (shape === 1) { both([[mid + wide, base], [mid + wide, base + 0.5], [mid - wide, base + 0.5], [mid - wide, base]], own); both([[mid + wide * 0.55, base + 0.5], [mid + wide * 0.55, base + up], [mid - wide * 0.55, base + up], [mid - wide * 0.55, base + 0.5]], own); } else both(top, own);
    for (let j = 1; j < top.length; j++) { const [[x0, h0], [x1, h1]] = [top[j - 1], top[j]]; const l = Math.hypot(x1 - x0, h1 - h0) || 1; quad(out.paint, [[x0, -0.1, h0 + 0.03], [x1, -0.1, h1 + 0.03], [x1, 0.36, h1 + 0.03], [x0, 0.36, h0 + 0.03]], [(h1 - h0) / l, 0, Math.max(0.05, -(x1 - x0) / l)], trim); quad(out.paint, [[x0, -0.1, h0 + 0.03], [x1, -0.1, h1 + 0.03], [x1, -0.1, h1 - 0.1], [x0, -0.1, h0 - 0.1]], [0, -1], trim); }
    if (!small) for (const [r, d, color] of [[0.4, -0.05, trim], [0.28, -0.07, pick([RED, GOLD, STONE])]]) for (let j = 0; j < 10; j++) { const [a, z] = [(j / 10) * Math.PI * 2, ((j + 1) / 10) * Math.PI * 2]; const at = (t, q) => P(mid + Math.cos(t) * q, d, base + 0.3 + Math.sin(t) * q); out.paint.add([at(0, 0), at(a, r), at(z, r)], k.dir(0, -1), [[0, 0], [1, 0], [1, 1]], color); }
    if (random() < 0.4) add('pots', P(s0 + 0.9, 0.3, 0.1), heading, { rank: random() });
  }
}

// 藍晒圖：整棟漆成藍色，用白線畫出房子的骨架和家具
export function blueprint(b, { out }) {
  const size = b.p.reduce((s, p, i) => { const q = b.p[(i + 1) % b.p.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const pts = size > 0 ? b.p : [...b.p].reverse();
  const H = 7.6;
  const faces = pts.map((a, i) => frame(a, pts[(i + 1) % pts.length], out));
  const east = faces.reduce((m, f) => (f.n[0] > m.n[0] ? f : m));
  out.paint.add([pts[0], pts[1], pts[2], pts[3]].map((p) => [...p, H]), [0, 0, 1], UNIT, BLUE);
  for (const f of faces) {
    f.plate(0, f.len, 0, -0.3, H, BLUE);
    const line = (x0, h0, x1, h1, t = 0.045) => { const l = Math.hypot(x1 - x0, h1 - h0) || 1; const [a, c] = [(-(h1 - h0) / l) * t, ((x1 - x0) / l) * t]; f.quad(out.paint, [[x0 - a, -0.03, h0 - c], [x1 - a, -0.03, h1 - c], [x1 + a, -0.03, h1 + c], [x0 + a, -0.03, h0 + c]], [0, -1], INK); };
    const path = (list, shut = false, t) => { for (let i = 1; i < list.length + (shut ? 1 : 0); i++) line(...list[i - 1], ...list[i % list.length], t); };
    const rect = (x, h, w, t, k) => path([[x, h], [x + w, h], [x + w, h + t], [x, h + t]], true, k);
    const W = f.len;
    rect(0.25, 0.25, W - 0.5, H - 0.5, 0.07);
    for (const h of [3.7, 3.95]) line(0.25, h, W - 0.25, h);
    if (f !== east) { for (let x = 1.2; x < W - 2.4; x += 3.3) for (const h of [1.1, 4.7]) { rect(x, h, 1.7, 1.7); line(x + 0.85, h, x + 0.85, h + 1.7); line(x, h + 0.85, x + 1.7, h + 0.85); } continue; }
    // 正面：斜屋頂的骨架、樓梯、門、窗、桌椅和吊燈，加上尺寸線
    path([[0.5, 5.9], [W / 2, 7.2], [W - 0.5, 5.9]], true, 0.06);
    for (let i = 1; i < 6; i++) { const x = 0.5 + ((W - 1) * i) / 6; line(x, 5.9, x, 5.9 + 1.3 * (1 - Math.abs(x - W / 2) / (W / 2 - 0.5))); }
    const step = 0.36;
    for (let i = 0; i < 9; i++) path([[0.7 + i * step, 0.5 + i * 0.36], [0.7 + i * step, 0.86 + i * 0.36], [0.7 + (i + 1) * step, 0.86 + i * 0.36]]);
    line(0.7, 1.7, 0.7 + 9 * step, 1.7 + 9 * 0.36);
    rect(W - 2, 0.5, 1.3, 2.5); rect(W - 1.8, 0.7, 0.9, 1.2); rect(W - 1.8, 2.05, 0.9, 0.75);
    for (const x of [0.9, W / 2 - 0.8, W - 2.5]) { rect(x, 4.3, 1.6, 1.3); line(x + 0.8, 4.3, x + 0.8, 5.6); line(x, 4.95, x + 1.6, 4.95); }
    const q = W / 2 + 0.25;
    path([[q - 0.5, 0.5], [q - 0.5, 1.2], [q + 1, 1.2], [q + 1, 0.5]]); line(q - 0.7, 1.2, q + 1.2, 1.2, 0.06);
    line(q + 0.25, 3.7, q + 0.25, 2.7); path([[q - 0.15, 2.3], [q + 0.05, 2.7], [q + 0.45, 2.7], [q + 0.65, 2.3]], true);
  }
}
