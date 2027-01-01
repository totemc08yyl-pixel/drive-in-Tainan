// 廟宇、城門、赤崁樓這些有特色的建築。外框用地圖資料，外觀是簡化的示意。只改外觀；碰撞仍照原本的外框。
import * as THREE from 'three';
import { panelCell, PANELS } from './facades.js';
import { FRONT_M, gap2 } from './houses.js';
import { churches, churchOf } from './churches.js';
import { heirloomOf, heirlooms } from './heirlooms.js';
import { MUSEUMS, museums } from './museums.js';
import { palace } from './palace.js';
import { fabs } from './fabs.js';
import { shedOf, sheds } from './sheds.js';
import { STORES, storeOf, stores } from './stores.js';
import { HUBS, hubOf, hubs } from './hubs.js';
import { OFFICES, offices } from './offices.js';
import { PUBLICS, publicOf, publics } from './publics.js';
import { seeded } from './textures.js';

const C = Object.fromEntries(Object.entries({
  brick: 0xb9654a, red: 0xa8402f, door: 0x6f1c18, gold: 0xd8a83c, white: 0xf0ece2, stone: 0xb9b2a2, dark: 0x3c4146, slate: 0x59636a, grass: 0x7c9458, tan: 0xbfa37c, lantern: 0xd3241c, wood: 0x5b3526, black: 0x17191a, column: 0x8d2a20,
}).map(([k, v]) => [k, new THREE.Color(v)]));
const ROOFS = [0xc4602f, 0xc4602f, 0xb8522a, 0x2f7f63, 0xcf9a34].map((c) => new THREE.Color(c));
const BEADS = [0x2c8a68, 0xe0b23c, 0xc23a2a, 0x3a6fa8, 0xe9e2cf].map((c) => new THREE.Color(c));

// 有專屬外觀的建物
const SPECIAL = {
  'way/183052614': 'pavilion', 'way/561994807': 'pavilion', // 赤崁樓：文昌閣、海神廟
  'way/278521260': 'hall', // 孔廟大成殿
  'relation/3705175': 'court', 'relation/3643237': 'shrine', 'way/147303082': 'shrine', 'relation/20828471': 'shrine',
  'way/360091680': 'gate', 'way/203964308': 'gate', // 大東門、大南門
  'way/303616608': 'platform', 'way/303616611': 'terrace', 'way/159557431': 'onfort', 'way/302596156': 'lookout', // 安平古堡
  'relation/2138696': 'fort', // 億載金城
  'way/161025892': 'mansard', // 國立臺灣文學館（原臺南州廳）
  'way/203987696': 'hayashi', // 林百貨
  'way/273394749': 'museum', // 奇美博物館
  'way/203997455': 'pepper', // 原臺南測候所
  'relation/9272690': 'gallery', // 臺南市美術館 2 館
};
const TEMPLE = /(宮|廟|殿|祠|寺|壇|府|堂|庵|書院)$/;
const NOT_TEMPLE = /(學堂|禮堂|教堂|食堂|講堂|懷恩堂|天主堂|公會堂|武德殿|中山堂|紀念堂)$/;
export function heritageOf(b) {
  if (MUSEUMS[b.id]) return MUSEUMS[b.id];
  const old = heirloomOf(b) ?? churchOf(b) ?? shedOf(b);
  if (old) return old;
  if (SPECIAL[b.id]) return SPECIAL[b.id];
  if (['temple', 'religious', 'gatehouse', 'yes'].includes(b.k) && /(牌坊|牌樓|山門|大成門|大成坊|禮門|義路|泮宮)$/.test(b.n ?? '')) return 'arch';
  const sect = ['temple', 'religious', 'shrine'].includes(b.k) || (b.k === 'church' && /[宮廟寺]$/.test(b.n ?? '')); // 有的廟在地圖上被標成教堂
  const shop = storeOf(b) ?? publicOf(b) ?? hubOf(b);
  if (shop) return shop;
  if (b.v > 4) return null;
  if (NOT_TEMPLE.test(b.n ?? '')) return null;
  return sect || (b.k === 'yes' && TEMPLE.test(b.n ?? '') && !/里|政|社區/.test(b.n)) ? 'temple' : null;
}

// 最小的外接長方形
function around(p) {
  let best = null;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.5) return;
    const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const s = p.map((q) => q[0] * u[0] + q[1] * u[1]);
    const t = p.map((q) => -q[0] * u[1] + q[1] * u[0]);
    const [s0, s1, t0, t1] = [Math.min(...s), Math.max(...s), Math.min(...t), Math.max(...t)];
    if (best && (s1 - s0) * (t1 - t0) >= best.L * best.W) return;
    const [m, n] = [(s0 + s1) / 2, (t0 + t1) / 2];
    best = { u, c: [m * u[0] - n * u[1], m * u[1] + n * u[0]], L: s1 - s0, W: t1 - t0 };
  });
  return best;
}
const signed = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

export function build(b, { roads, out, add }) {
  const clean = b.p.filter((a, i) => { const e = b.p[(i + 1) % b.p.length]; return Math.hypot(a[0] - e[0], a[1] - e[1]) > 0.05; });
  const p = signed(clean) > 0 ? clean : clean.reverse();
  const area = Math.abs(signed(p));
  const box = around(p);
  const fill = area / (box.L * box.W);
  const random = seeded(Math.round(Math.abs(p[0][0] * 91 + p[0][1] * 37)) + 5);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const tiles = b.make === 'temple' ? pick(ROOFS) : ROOFS[0];

  // 正面朝最近的馬路：v 是正面的方向，u 是屋脊的方向
  const sides = [[box.u, box.W, box.L], [[-box.u[1], box.u[0]], box.L, box.W]].flatMap(([d, across, deep]) => [1, -1].map((s) => ({ v: [d[0] * s, d[1] * s], L: across, W: deep })));
  for (const s of sides) {
    const at = [box.c[0] + s.v[0] * s.W / 2, box.c[1] + s.v[1] * s.W / 2];
    s.gap = Infinity;
    for (const r of roads.at(at)) { const g = Math.sqrt(gap2(at, r.a, r.b)) - r.half - r.c * 2; if (g < s.gap && g < FRONT_M[r.c]) s.gap = g; }
    // 沒有臨路時，朝南最常見
    s.score = Number.isFinite(s.gap) ? s.gap - 100 : s.v[1] * 10 - (s.L > s.W ? 3 : 0);
  }
  const side = sides.sort((a, c) => a.score - c.score)[0];
  const shrink = fill < 0.72 ? Math.sqrt(fill) : 1;
  const whole = { c: box.c, v: side.v, u: [-side.v[1], side.v[0]], L: side.L * shrink, W: side.W * shrink };
  const heading = Math.atan2(side.v[1], side.v[0]);
  const part = (f, a, d, L, W) => ({ ...f, c: [f.c[0] + f.u[0] * a + f.v[0] * d, f.c[1] + f.u[1] * a + f.v[1] * d], L, W });

  // ---------- 基本零件 ----------
  const P = (f, a, d, h) => [f.c[0] + f.u[0] * a + f.v[0] * d, f.c[1] + f.u[1] * a + f.v[1] * d, h];
  const quad = (list, pts, color, uv, toward) => {
    if (list === out.paint && color === C.stone) list = out.cement;
    const [e, g] = [pts[1].map((v, i) => v - pts[0][i]), pts.at(-1).map((v, i) => v - pts[0][i])];
    let n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
    if (Math.hypot(...n) < 1e-7) { const k = pts[2].map((v, i) => v - pts[0][i]); n = [e[1] * k[2] - e[2] * k[1], e[2] * k[0] - e[0] * k[2], e[0] * k[1] - e[1] * k[0]]; }
    if (n[0] * toward[0] + n[1] * toward[1] + n[2] * toward[2] < 0) n = n.map((v) => -v);
    list.add(pts, n, uv, color);
  };
  // 長方體：中心 a、d，底高 z
  const block = (f, a, d, z, L, W, H, color, list = out.paint, unit = 3) => {
    const [x0, x1, y0, y1, z1] = [a - L / 2, a + L / 2, d - W / 2, d + W / 2, z + H];
    const neg = (v) => v.map((x) => -x);
    const wall = (q0, q1, n, len) => quad(list, [P(f, ...q0, z), P(f, ...q1, z), P(f, ...q1, z1), P(f, ...q0, z1)], color, [[0, z / unit], [len / unit, z / unit], [len / unit, z1 / unit], [0, z1 / unit]], [...n, 0]);
    wall([x0, y1], [x1, y1], f.v, L); wall([x0, y0], [x1, y0], neg(f.v), L); wall([x1, y0], [x1, y1], f.u, W); wall([x0, y0], [x0, y1], neg(f.u), W);
    quad(list, [P(f, x0, y0, z1), P(f, x1, y0, z1), P(f, x1, y1, z1), P(f, x0, y1, z1)], color, [[0, 0], [L / unit, 0], [L / unit, W / unit], [0, W / unit]], [0, 0, 1]);
  };
  // 多邊形的牆與頂
  const prism = (q, z, H, color, list = out.paint, top = color, unit = list === out.tile ? 1.2 : 4) => {
    q.forEach((a, i) => {
      const e = q[(i + 1) % q.length];
      const len = Math.hypot(e[0] - a[0], e[1] - a[1]);
      if (len < 0.02) return;
      quad(list, [[...a, z], [...e, z], [...e, z + H], [...a, z + H]], color, [[0, z / unit], [len / unit, z / unit], [len / unit, (z + H) / unit], [0, (z + H) / unit]], [e[1] - a[1], a[0] - e[0], 0]);
    });
    if (top) cap(q, z + H, top);
  };
  const cap = (q, z, color, up = 1) => { for (const t of THREE.ShapeUtils.triangulateShape(q.map((a) => new THREE.Vector2(...a)), [])) (color === C.stone ? out.cement : out.paint).add(t.map((k) => [...q[k], z]), [0, 0, up], t.map((k) => [(q[k][0] - q[0][0]) / 6, (q[k][1] - q[0][1]) / 6]), color); };
  const ring = (c, r, n, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; });
  // 圓錐或圓頂：profile 是 [半徑, 高度] 由下往上
  const turned = (c, profile, n, color, list = out.paint) => {
    for (let k = 1; k < profile.length; k++) {
      const [[r0, z0], [r1, z1]] = [profile[k - 1], profile[k]];
      const [a, e] = [ring(c, Math.max(r0, 0.001), n), ring(c, Math.max(r1, 0.001), n)];
      a.forEach((q, i) => { const j = (i + 1) % n; quad(list, [[...q, z0], [...a[j], z0], [...e[j], z1], [...e[i], z1]], color, [[i / 2, z0 / 2], [(i + 1) / 2, z0 / 2], [(i + 1) / 2, z1 / 2], [i / 2, z1 / 2]], [q[0] - c[0], q[1] - c[1], r1 < r0 ? 0.3 : 0.01]); });
    }
  };
  // 中式屋頂：t 從屋簷到屋脊，越上面越陡，四角往上翹。ridge 和 L 一樣長時是兩坡
  const roof = (f, { L, W, z, h, ridge, t1 = 1, lift = 0.5, color = tiles, gable = C.red }) => {
    const A = (t) => (L / 2) * (1 - t) + (ridge / 2) * t;
    const B = (t) => (W / 2) * (1 - t);
    const Y = (t, s) => z + h * (0.45 * t + 0.55 * t * t) + lift * (1 - t) ** 2 * Math.abs(s) ** 4;
    const flat = Math.abs(ridge - L) < 0.01;
    const face = [(s, t) => P(f, A(t) * s, B(t), Y(t, s)), (s, t) => P(f, A(t) * s, -B(t), Y(t, s)), (s, t) => P(f, A(t), B(t) * s, Y(t, s)), (s, t) => P(f, -A(t), B(t) * s, Y(t, s))];
    const [nt, ns] = [4, 8];
    const slope = Math.hypot(W / 2, h);
    face.forEach((at, k) => {
      const ends = flat && k > 1;
      const half = k < 2 ? L / 2 : W / 2;
      for (let i = 0; i < nt; i++) for (let j = 0; j < ns; j++) {
        const [ta, tb] = [(i / nt) * t1, ((i + 1) / nt) * t1];
        const [sa, sb] = [-1 + (2 * j) / ns, -1 + (2 * (j + 1)) / ns];
        const uv = [[sa, ta], [sb, ta], [sb, tb], [sa, tb]].map(([s, t]) => [(s * half) / 0.9, (t * slope) / 0.9]);
        quad(ends ? out.paint : out.roof, [at(sa, ta), at(sb, ta), at(sb, tb), at(sa, tb)], ends ? gable : color, uv, k === 0 ? [...f.v, 1] : k === 1 ? [-f.v[0], -f.v[1], 1] : k === 2 ? [...f.u, 1] : [-f.u[0], -f.u[1], 1]);
      }
      // 屋簷下緣一條深色封邊
      if (!ends) for (let j = 0; j < ns; j++) { const [q, r] = [at(-1 + (2 * j) / ns, 0), at(-1 + (2 * (j + 1)) / ns, 0)]; quad(out.paint, [[q[0], q[1], q[2] - 0.22], [r[0], r[1], r[2] - 0.22], r, q], C.wood, [[0, 0], [1, 0], [1, 0.1], [0, 0.1]], k < 2 ? [f.v[0] * (k ? -1 : 1), f.v[1] * (k ? -1 : 1), 0] : [f.u[0] * (k === 3 ? -1 : 1), f.u[1] * (k === 3 ? -1 : 1), 0]); }
    });
    return Y(t1, 0);
  };
  // 屋脊：兩端翹起的燕尾，上面有彩色剪黏
  const ridgeLine = (f, L, z, size = 1) => {
    const n = 12;
    const at = (s) => z + 0.95 * size * Math.abs(s) ** 3.2;
    for (let i = 0; i < n; i++) {
      const [s0, s1] = [-1 + (2 * i) / n, -1 + (2 * (i + 1)) / n];
      const [a0, a1] = [(s0 * L) / 2, (s1 * L) / 2];
      const thick = (s) => 0.15 * size * (1 - Math.abs(s) * 0.5);
      for (const d of [1, -1]) {
        const strip = (lo, hi, c) => quad(out.paint, [P(f, a0, d * thick(s0), at(s0) + lo), P(f, a1, d * thick(s1), at(s1) + lo), P(f, a1, d * thick(s1), at(s1) + hi), P(f, a0, d * thick(s0), at(s0) + hi)], c, [[0, 0], [0.3, 0], [0.3, 0.1], [0, 0.1]], [f.v[0] * d, f.v[1] * d, 0]);
        strip(-0.15 * size, 0.18 * size, C.white); strip(0.18 * size, 0.42 * size, BEADS[i % 5]);
      }
      quad(out.paint, [P(f, a0, thick(s0), at(s0) + 0.42 * size), P(f, a1, thick(s1), at(s1) + 0.42 * size), P(f, a1, -thick(s1), at(s1) + 0.42 * size), P(f, a0, -thick(s0), at(s0) + 0.42 * size)], tiles, [[0, 0], [0.3, 0], [0.3, 0.1], [0, 0.1]], [0, 0, 1]);
    }
  };
  const plaque = (f, a, d, h, wide, tone = 'temple', turn = heading) => { if (b.name) add('plaque', P(f, a, d, h), turn, { text: `${tone}:${b.name}`, wide, rank: 0 }); };
  const apron = () => { if (side.gap < 30 && side.gap > 0.6) quad(out.paint, [P(whole, -side.L / 2, side.W / 2, -0.02), P(whole, side.L / 2, side.W / 2, -0.02), P(whole, side.L / 2, side.W / 2 + side.gap, -0.02), P(whole, -side.L / 2, side.W / 2 + side.gap, -0.02)], C.stone, [[0, 0], [side.L / 3, 0], [side.L / 3, side.gap / 3], [0, side.gap / 3]], [0, 0, 1]); };

  // ---------- 一座殿 ----------
  // f 的正面是 +v；eave 是屋簷高度，tiers 是幾重簷
  // 廟的側牆和後牆：石裙牆、柱子，中間輪流開圓窗和竹節窗。f 的原點在牆面上，v 朝外
  function temperWall(f, len, z0, z1) {
    if (len < 3.2 || z1 - z0 < 2) return;
    const pane = (s0, s1, a, e, o, color) => quad(out.paint, [P(f, s0, o, a), P(f, s1, o, a), P(f, s1, o, e), P(f, s0, o, e)], color, [[0, 0], [1, 0], [1, 1], [0, 1]], [...f.v, 0]);
    const foot = Math.min(1, (z1 - z0) * 0.28);
    block(f, 0, 0.03, z0, len, 0.14, foot, C.stone, out.paint, 2);
    pane(-len / 2, len / 2, z0 + foot, z0 + foot + 0.1, 0.11, C.gold);
    pane(-len / 2, len / 2, z1 - 0.55, z1 - 0.42, 0.06, C.gold);
    const n = Math.max(1, Math.round(len / 5));
    for (let i = 0; i <= n; i++) block(f, (i / n - 0.5) * (len - 0.3), 0.06, z0 + foot, 0.3, 0.16, z1 - z0 - foot, C.column);
    const [y, r] = [z0 + foot + (z1 - z0 - foot) * 0.5 - 0.1, Math.min(0.85, (z1 - z0 - foot) * 0.3)];
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) / n - 0.5) * (len - 0.3);
      if (i % 2) {
        pane(s - r * 1.35 - 0.16, s + r * 1.35 + 0.16, y - r - 0.16, y + r + 0.16, 0.05, C.stone); pane(s - r * 1.35, s + r * 1.35, y - r, y + r, 0.07, C.black);
        for (let k = -3; k <= 3; k++) pane(s + k * r * 0.38 - 0.06, s + k * r * 0.38 + 0.06, y - r, y + r, 0.1, BEADS[0]);
      } else {
        // 花格：直條和橫條，長度剛好到圓框
        for (let k = -2; k <= 2; k++) { const [o, reach] = [k * r * 0.36, r * Math.sqrt(1 - (k * 0.36) ** 2)]; pane(s + o - 0.045, s + o + 0.045, y - reach, y + reach, 0.1, BEADS[0]); pane(s - reach, s + reach, y + o - 0.045, y + o + 0.045, 0.1, BEADS[0]); }
        pane(s - r * 0.24, s + r * 0.24, y - r * 0.24, y + r * 0.24, 0.12, C.gold);
        for (const [rr, o, color] of [[r + 0.2, 0.05, C.stone], [r, 0.07, C.black]]) for (let k = 0; k < 14; k++) {
        const [a, e] = [(k / 14) * Math.PI * 2, ((k + 1) / 14) * Math.PI * 2];
        out.paint.add([P(f, s, o, y), P(f, s + Math.cos(a) * rr, o, y + Math.sin(a) * rr), P(f, s + Math.cos(e) * rr, o, y + Math.sin(e) * rr)], [...f.v, 0], [[0.5, 0.5], [0, 0], [1, 0]], color);
        }
      }
    }
  }
  function hall(f, { base = 0.35, eave = 4, tiers = 1, wall = C.red, name = false, porch = true, out: reach = 1.1, hipped = false }) {
    const [L, W] = [f.L, f.W];
    block(f, 0, 0, -0.3, L, W, base + 0.3, C.stone);
    const inner = porch ? Math.min(1.6, W * 0.2) : 0;
    // 牆頂只能伸進屋頂一點點，大殿的屋簷很平，伸太高會從瓦片穿出來
    const slip = reach / (W / 2 + reach);
    const into = Math.min(0.3, Math.min(4.2, W * 0.3 + 0.5) * (0.45 * slip + 0.55 * slip * slip) - 0.06);
    block(f, 0, -inner / 2, base, L - 0.5, W - inner - 0.3, eave - base + into, wall, out.paint, 5);
    const d = W / 2 - inner - 0.1; // 正面的牆
    if (wall === C.red && L * W > 30) {
      const neg = (v) => v.map((x) => -x);
      for (const s of [1, -1]) { const c = P(f, (s * (L - 0.5)) / 2, -inner / 2, 0); temperWall({ c: [c[0], c[1]], v: s > 0 ? f.u : neg(f.u), u: s > 0 ? neg(f.v) : f.v }, W - inner - 0.3, base, eave - 0.1); }
      const c = P(f, 0, -W / 2 + 0.15, 0); temperWall({ c: [c[0], c[1]], v: neg(f.v), u: neg(f.u) }, L - 0.5, base, eave - 0.1);
    }
    const doors = L > 14 ? 5 : L > 6 ? 3 : 1;
    const bay = (L - 0.8) / doors;
    const high = Math.min(3.1, eave - base - 0.7);
    for (let i = 0; i < doors; i++) {
      const a = -((doors - 1) / 2) * bay + i * bay;
      const w = Math.min(2.6, bay * 0.66);
      block(f, a, d, base, w + 0.24, 0.1, high + 0.14, C.gold);
      block(f, a, d + 0.05, base, w, 0.08, high, C.door);
      for (const s of [-0.25, 0.25]) block(f, a + s * w, d + 0.1, base + high * 0.52, 0.16, 0.05, 0.16, C.gold);
    }
    if (porch && L > 3.5) for (let i = 0; i <= doors; i++) { const a = -((doors * bay) / 2) + i * bay; block(f, Math.max(-L / 2 + 0.25, Math.min(L / 2 - 0.25, a)), W / 2 - 0.25, base, 0.34, 0.34, eave - base, C.column); block(f, Math.max(-L / 2 + 0.25, Math.min(L / 2 - 0.25, a)), W / 2 - 0.25, base, 0.5, 0.5, 0.3, C.stone); }
    if (porch && L > 5) for (const s of [-1, 1]) { const a = s * bay * (doors > 1 ? 0.5 : 0.35); for (const [w, z] of [[0.42, 0.1], [0.6, 0.24], [0.42, 0.62]]) block(f, a, W / 2 + 0.1, eave - 1.25 + z, w, w, 0.2 + (w > 0.5 ? 0.2 : 0), C.lantern); }
    if (name) plaque(f, 0, porch ? W / 2 + 0.05 : d + 0.12, eave - 0.45, Math.min(3.4, L * 0.55));
    const span = { L: L + reach * 2, W: W + reach * 2 };
    const h = Math.min(4.2, W * 0.3 + 0.5);
    if (tiers === 1) {
      const ridge = hipped ? Math.max(1, L - W * 0.6) : span.L - 0.6;
      const top = hipped ? roof(f, { ...span, z: eave, h, ridge, lift: 0.6 }) : roof(f, { ...span, z: eave, h, ridge: span.L, lift: 0.45, gable: wall });
      ridgeLine(f, hipped ? ridge + 1 : ridge + 0.6, top, Math.min(1, 0.45 + L / 22));
      return top;
    }
    // 下重簷只到一半高，上面再立一層牆
    const t1 = 0.42;
    const low = roof(f, { ...span, z: eave, h: h * 1.05, ridge: Math.max(1, L - W * 0.6), t1, lift: 0.6 });
    const upL = span.L * (1 - t1) + Math.max(1, L - W * 0.6) * t1 - 0.8;
    const upW = span.W * (1 - t1) - 0.8;
    const rise = tiers > 2 ? 3 : 1.5;
    block(f, 0, 0, low - 0.6, upL, upW, rise + 0.6, wall, out.paint, 5);
    if (tiers > 2) { const n = Math.max(2, Math.round(upL / 2.6)); for (const s of [1, -1]) for (let i = 0; i < n; i++) block(f, -upL / 2 + ((i + 0.5) * upL) / n, (s * upW) / 2, low + 0.5, 1.3, 0.08, 1.7, C.door); }
    const z2 = low + rise;
    const upper = { L: upL + 2, W: upW + 2 };
    const r2 = Math.max(1, upper.L - upper.W * 0.55);
    const top = roof(f, { ...upper, z: z2, h: Math.min(4, upper.W * 0.34), ridge: r2, lift: 0.7 });
    ridgeLine(f, r2 + 1.2, top, Math.min(1.1, 0.5 + L / 24));
    return top;
  }

  // 圍成院子的矮牆，牆頂有瓦
  const fence = (q, H, color) => q.forEach((a, i) => {
    const e = q[(i + 1) % q.length];
    const len = Math.hypot(e[0] - a[0], e[1] - a[1]);
    if (len < 0.6) return;
    const u = [(e[0] - a[0]) / len, (e[1] - a[1]) / len];
    const f = { c: [(a[0] + e[0]) / 2 - u[1] * 0.25, (a[1] + e[1]) / 2 + u[0] * 0.25], u, v: [u[1], -u[0]] };
    block(f, 0, 0, -0.3, len, 0.5, H + 0.3, color, out.paint, 5);
    roof(f, { L: len + 0.3, W: 1.3, z: H, h: 0.45, ridge: len + 0.3, lift: 0, gable: color });
  });
  // 長方形的窗，貼在多邊形每一面
  const openings = (q, z, wide, high, every, color, trim) => q.forEach((a, i) => {
    const e = q[(i + 1) % q.length];
    const len = Math.hypot(e[0] - a[0], e[1] - a[1]);
    const n = Math.floor(len / every);
    if (!n) return;
    const u = [(e[0] - a[0]) / len, (e[1] - a[1]) / len];
    const f = { c: [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], u, v: [u[1], -u[0]] };
    for (let k = 0; k < n; k++) { const s = ((k + 0.5) / n - 0.5) * len; if (trim) block(f, s, 0.03, z - 0.15, wide + 0.35, 0.1, high + 0.35, trim); if (color) block(f, s, 0.08, z, wide, 0.06, high, color); else { out.panel.picture([P(f, s - wide / 2, 0.1, z), P(f, s + wide / 2, 0.1, z), P(f, s + wide / 2, 0.1, z + high), P(f, s - wide / 2, 0.1, z + high)], [...f.v, 0], panelCell(1, PANELS.upper[0])); } }
  });
  // 往內縮的外框
  const inset = (q, d) => q.map((a, i) => {
    const [o, e] = [q[(i + q.length - 1) % q.length], q[(i + 1) % q.length]];
    const n = (s, t) => { const l = Math.hypot(t[0] - s[0], t[1] - s[1]) || 1; return [-(t[1] - s[1]) / l, (t[0] - s[0]) / l]; };
    const [m, k] = [n(o, a), n(a, e)];
    const sum = [m[0] + k[0], m[1] + k[1]];
    const s = Math.max(0.5, 1 + m[0] * k[0] + m[1] * k[1]);
    return [a[0] + (sum[0] / s) * d, a[1] + (sum[1] / s) * d];
  });
  const slopes = (q, z, d, h, color) => { const r = inset(q, d); q.forEach((a, i) => { const j = (i + 1) % q.length; const len = Math.hypot(q[j][0] - a[0], q[j][1] - a[1]); if (len > 0.3) quad(out.roof, [[...a, z], [...q[j], z], [...r[j], z + h], [...r[i], z + h]], color, [[0, 0], [len / 0.9, 0], [len / 0.9, h / 0.9], [0, h / 0.9]], [q[j][1] - a[1], a[0] - q[j][0], 1]); }); cap(r, z + h, color); };

  const make = {
    temple() {
      apron();
      const small = Math.min(whole.L, whole.W);
      const eave = Math.max(2.2, Math.min(5, 1.6 + small * 0.25));
      if (fill < 0.72 || p.length > 9) {
        prism(p, -0.3, eave * 0.86 + 0.3, C.red);
        p.forEach((a, i) => { const e = p[(i + 1) % p.length]; const len = Math.hypot(e[0] - a[0], e[1] - a[1]); if (len < 3.2) return; const u = [(e[0] - a[0]) / len, (e[1] - a[1]) / len]; temperWall({ c: [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], u, v: [u[1], -u[0]] }, len, 0, eave * 0.86); });
      }
      // 大廟是好幾進，越後面越高
      const n = Math.max(1, Math.min(3, Math.round(whole.W / Math.max(9, whole.L * 0.8))));
      const deep = whole.W / n;
      for (let i = 0; i < n; i++) hall(part(whole, 0, whole.W / 2 - (i + 0.5) * deep, whole.L, n > 1 ? deep * 0.9 : deep), { eave: eave + i * 0.7, name: i === 0, porch: i === 0 && whole.W > 3, tiers: i === n - 1 && whole.L > 13 && deep > 9 ? 2 : 1 });
      if (n > 1) cap(p, 0.05, C.stone);
    },
    hall() { apron(); hall(part(whole, 0, 0, whole.L - 1.5, whole.W - 1.5), { base: 1.1, eave: 5.6, tiers: 2, name: true, hipped: true }); },
    pavilion() { block(whole, 0, 0, -0.3, whole.L, whole.W, 2.3, C.brick, out.tile, 1.2); hall(part(whole, 0, 0, whole.L - 4.5, whole.W - 4.5), { base: 2.1, eave: 5.9, tiers: 3, name: true, hipped: true }); const s = { L: whole.L / 2 - 0.15, W: whole.W / 2 - 0.15 }; for (const k of [1, -1]) { block(whole, 0, k * s.W, 2, whole.L, 0.25, 0.75, C.white); block(whole, k * s.L, 0, 2, 0.25, whole.W, 0.75, C.white); } },
    // 有圍牆的大院落
    court() { fence(p, 3, C.red); cap(p, 0.03, C.stone); plaque(whole, 0, whole.W / 2 + 0.1, 2.3, 3.4); },
    shrine() {
      apron(); cap(p, 0.03, C.stone);
      fence(p, 3.2, C.red);
      const [L, W] = [whole.L, whole.W];
      hall(part(whole, 0, W / 2 - 4.2, Math.min(30, L * 0.5), 8), { eave: 4.6, name: true });
      hall(part(whole, 0, -W * 0.08, Math.min(28, L * 0.46), Math.min(18, W * 0.34)), { base: 1, eave: 5.8, tiers: 2 });
      if (W > 50) hall(part(whole, 0, -W * 0.36, Math.min(34, L * 0.5), Math.min(16, W * 0.2)), { base: 1, eave: 6.4, tiers: 2 });
      for (const s of [1, -1]) hall({ ...part(whole, s * (L / 2 - 4), -W * 0.05, Math.min(W * 0.6, 50), 6.5), u: whole.v.map((v) => -v * s), v: whole.u.map((v) => -v * s) }, { eave: 3.8 });
    },
    // 城門：石砌城座、拱門、上面一座城樓
    gate() {
      const f = whole.L >= whole.W ? whole : { ...whole, u: whole.v, v: [-whole.u[0], -whole.u[1]], L: whole.W, W: whole.L };
      const H = 6.2;
      block(f, 0, 0, -0.3, f.L, f.W, 2.3, C.stone, out.tile, 1.2);
      block(f, 0, 0, 2, f.L - 0.3, f.W - 0.3, H - 2, C.brick, out.tile, 1.2);
      for (const s of [1, -1]) {
        const d = s * (f.W / 2 + 0.02);
        const arch = (r, top, c, o) => { const q = [P(f, -r, d + s * o, 0), P(f, r, d + s * o, 0), P(f, r, d + s * o, top)]; quad(out.paint, [q[0], q[1], q[2], P(f, -r, d + s * o, top)], c, [[0, 0], [1, 0], [1, 1], [0, 1]], [f.v[0] * s, f.v[1] * s, 0]); for (let i = 0; i < 10; i++) { const [a, e] = [(i / 10) * Math.PI, ((i + 1) / 10) * Math.PI]; out.paint.add([P(f, 0, d + s * o, top), P(f, Math.cos(a) * r, d + s * o, top + Math.sin(a) * r), P(f, Math.cos(e) * r, d + s * o, top + Math.sin(e) * r)], [f.v[0] * s, f.v[1] * s, 0], [[0, 0], [1, 0], [0, 1]], c); } };
        arch(2.15, 2.5, C.stone, 0); arch(1.75, 2.5, C.black, 0.03);
      }
      for (let a = -f.L / 2 + 0.5; a < f.L / 2; a += 1.5) for (const s of [1, -1]) block(f, a, s * (f.W / 2 - 0.35), H, 0.85, 0.4, 0.9, C.brick, out.tile, 1.2);
      for (let d = -f.W / 2 + 1.4; d < f.W / 2 - 1; d += 1.5) for (const s of [1, -1]) block(f, s * (f.L / 2 - 0.35), d, H, 0.4, 0.85, 0.9, C.brick, out.tile, 1.2);
      hall(part(f, 0, 0, f.L * 0.62, f.W * 0.6), { base: H + 0.2, eave: H + 3.4, tiers: 2, wall: C.red, porch: false, out: 0.8 });
      if (b.name) for (const s of [1, -1]) add('plaque', P(f, 0, s * (f.W / 2 + 0.1), 5.35), Math.atan2(f.v[1] * s, f.v[0] * s), { text: `temple:${b.name}`, wide: 3.2, rank: 0 });
    },
    platform() { prism(p, -0.3, 2.8, C.brick, out.tile, C.stone); },
    terrace() { prism(p, 2.4, 2.6, C.brick, out.tile, C.stone); const q = inset(p, 0.3); q.forEach((a, i) => { const e = q[(i + 1) % q.length]; const len = Math.hypot(e[0] - a[0], e[1] - a[1]); const u = [(e[0] - a[0]) / len, (e[1] - a[1]) / len]; block({ c: [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], u, v: [u[1], -u[0]] }, 0, 0, 5, len, 0.3, 0.8, C.brick, out.tile, 1.2); }); },
    // 牌坊、山門：幾根柱子撐起高低三片屋頂，人可以從中間走過
    arch() {
      const f = whole.L >= whole.W ? whole : { ...whole, u: whole.v, v: [-whole.u[0], -whole.u[1]], L: whole.W, W: whole.L };
      const [L, W] = [f.L, Math.min(f.W, 5)];
      const wide = L > 9;
      const mid = wide ? L * 0.44 : L - 0.8;
      const high = Math.min(5.6, 3.1 + mid * 0.3);
      const posts = wide ? [-L / 2 + 0.4, -mid / 2, mid / 2, L / 2 - 0.4] : [-mid / 2, mid / 2];
      for (const a of posts) for (const d of W > 2.4 ? [-W / 2 + 0.4, W / 2 - 0.4] : [0]) { block(f, a, d, -0.3, 0.9, 0.9, 0.9, C.stone); block(f, a, d, 0.5, 0.5, 0.5, high - 0.5, C.column); }
      block(f, 0, 0, high - 1, mid + 0.5, Math.min(W, 0.7), 1.1, C.red);
      const y = roof(f, { L: mid + 2, W: W + 1.4, z: high + 0.1, h: 1.1 + W * 0.12, ridge: mid + 2, lift: 0.4 });
      ridgeLine(f, mid + 2.4, y, 0.6);
      if (wide) for (const s of [-1, 1]) { const w = (L - mid) / 2; const g = part(f, s * (mid / 2 + w / 2), 0, w, W); block(g, 0, 0, high - 1.9, w, Math.min(W, 0.6), 0.8, C.red); const k = roof(g, { L: w + 0.9, W: W + 1.1, z: high - 1.1, h: 0.9 + W * 0.1, ridge: w + 0.9, lift: 0.3 }); ridgeLine(g, w + 1, k, 0.5); }
      if (b.name) for (const s of [1, -1]) add('plaque', P(f, 0, s * (Math.min(W, 0.7) / 2 + 0.06), high - 0.45), Math.atan2(f.v[1] * s, f.v[0] * s), { text: `temple:${b.name}`, wide: Math.min(3, mid * 0.7), rank: 0 });
    },
    // 林百貨：五層的褐色磚樓，一層一排直窗，樓頂往內縮
    hayashi() {
      const c = C.tan;
      prism(p, -0.3, 17.3, c, out.tile, C.stone);
      for (const z of [0, 4, 16.4]) prism(inset(p, -0.18), z, z ? 0.5 : 0.9, C.white, out.paint, null);
      openings(p, 1, 2.2, 2.6, 4, C.black, C.white);
      for (let k = 0; k < 4; k++) openings(p, 5.1 + k * 2.9, 1.3, 1.8, 2.7, null, C.white);
      const q = inset(p, 4.5);
      prism(q, 17, 3.4, c, out.tile, C.stone); openings(q, 18, 1.2, 1.6, 2.7, null, C.white); prism(inset(q, -0.2), 20, 0.5, C.white, out.paint, C.stone);
      p.forEach((a, i) => { const e = p[(i + 1) % p.length]; const len = Math.hypot(e[0] - a[0], e[1] - a[1]); if (len < 8) return; const n = [(e[1] - a[1]) / len, (a[0] - e[0]) / len]; add('plaque', [(a[0] + e[0]) / 2 + n[0] * 0.25, (a[1] + e[1]) / 2 + n[1] * 0.25, 4.7], Math.atan2(n[1], n[0]), { text: `plain2:${b.name}`, wide: 4.4, rank: 0 }); });
    },
    onfort() { prism(p, 4.9, 3.6, C.white, out.paint); openings(p, 6, 1.3, 1.5, 3.6, null, C.stone); const f = part(whole, 0, 0, whole.L, whole.W); roof(f, { L: f.L + 1, W: f.W + 1, z: 8.5, h: 3.4, ridge: f.L * 0.5, lift: 0, color: ROOFS[2] }); },
    // 安平古堡的瞭望臺：白色方塔，紅色尖頂
    lookout() {
      const c = whole.c;
      prism(p, 4.9, 3.2, C.white);
      const f = { ...whole };
      block(f, 0, 0, 8, 4.4, 4.4, 9, C.white);
      for (const z of [10, 13]) for (const s of [1, -1]) { block(f, 0, s * 2.2, z, 0.9, 0.08, 1.5, C.slate); block(f, s * 2.2, 0, z, 0.08, 0.9, 1.5, C.slate); }
      block(f, 0, 0, 17, 5.6, 5.6, 0.35, C.white);
      turned(c, [[2, 17.3], [2, 19.6]], 16, C.white); turned(c, [[2.5, 19.5], [1.3, 21.1], [0.05, 23]], 16, ROOFS[2]);
    },
    fort() { const q = inset(p, 3.2); p.forEach((a, i) => { const j = (i + 1) % p.length; const len = Math.hypot(p[j][0] - a[0], p[j][1] - a[1]); if (len < 0.3) return; quad(out.tile, [[...a, -0.3], [...p[j], -0.3], [...q[j], 4.6], [...q[i], 4.6]], C.brick, [[0, 0], [len / 1.2, 0], [len / 1.2, 4], [0, 4]], [p[j][1] - a[1], a[0] - p[j][0], 0.6]); }); cap(q, 4.6, C.grass); const f = whole; block(f, 0, f.W / 2 - 2, -0.3, 9, 6, 6.6, C.brick, out.tile, 1.2); block(f, 0, f.W / 2 + 1, 0, 3.2, 0.1, 3.6, C.black); plaque(f, 0, f.W / 2 + 1.1, 5, 4); },
    // 磚紅色的兩層洋樓，斜屋頂加圓頂塔樓
    mansard() {
      prism(p, -0.3, 9.3, C.brick, out.tile, null);
      for (const z of [0.5, 4.3, 8.5]) { const q = inset(p, -0.08); prism(q, z, 0.45, C.white, out.paint, null); }
      openings(p, 1.4, 1.4, 2.3, 3.4, null, C.white); openings(p, 5.3, 1.4, 2.3, 3.4, null, C.white);
      slopes(inset(p, -0.5), 9, 2.6, 3.8, C.slate);
      const town = [-2086, 7932]; // 塔樓朝圓環
      const near = [...p].sort((a, e) => Math.hypot(a[0] - town[0], a[1] - town[1]) - Math.hypot(e[0] - town[0], e[1] - town[1]));
      const spots = [near[0], near.find((a) => Math.hypot(a[0] - near[0][0], a[1] - near[0][1]) > 9)].filter(Boolean);
      for (const s of spots) { turned(s, [[3, -0.3], [3, 11.5]], 16, C.brick, out.tile); for (const z of [4.3, 8.6, 11.2]) turned(s, [[3.15, z], [3.15, z + 0.5]], 16, C.white); turned(s, [[3.5, 11.6], [3.2, 13.2], [2.3, 14.8], [1, 15.8], [0.35, 16], [0.3, 17.4], [0.02, 18.2]], 16, C.slate); }
      const m = spots.length > 1 ? [(spots[0][0] + spots[1][0]) / 2, (spots[0][1] + spots[1][1]) / 2] : spots[0];
      const d = [town[0] - m[0], town[1] - m[1]]; const l = Math.hypot(...d);
      if (b.name) add('plaque', [m[0] + (d[0] / l) * 3.4, m[1] + (d[1] / l) * 3.4, 7.6], Math.atan2(d[1], d[0]), { text: `plain0:${b.name}`, wide: 5, rank: 0 });
    },
    // 白色古典外觀：柱廊、山牆和圓頂
    museum: () => palace(kit),
    // 原臺南測候所：十八角形的平房，中間一支白色圓塔
    pepper() {
      prism(p, -0.3, 4.2, C.tan, out.paint, null);
      openings(p, 1.2, 1, 1.7, 2.6, null, C.white);
      const c = p.reduce((s, a) => [s[0] + a[0] / p.length, s[1] + a[1] / p.length], [0, 0]);
      const eave = inset(p, -0.7);
      eave.forEach((a, i) => { const j = (i + 1) % eave.length; const e = eave[j]; const t = (q) => [q[0] * 0.2 + c[0] * 0.8, q[1] * 0.2 + c[1] * 0.8]; quad(out.roof, [[...a, 3.9], [...e, 3.9], [...t(e), 7], [...t(a), 7]], C.slate, [[0, 0], [3, 0], [0.6, 8], [0, 8]], [a[0] - c[0], a[1] - c[1], 6]); });
      turned(c, [[1.9, 6.4], [1.75, 13.6], [2.2, 13.9], [2.2, 14.8], [1.9, 14.8]], 20, C.white);
      plaque(whole, 0, whole.W / 2 + 0.3, 3, 4, 'plain0');
    },
    // 一疊白色方盒，上面罩一片五角形的格柵屋頂
    gallery() {
      prism(p, -0.3, 5.3, C.white);
      const f = whole;
      for (const [a, d, L, W, z, H] of [[-0.2, 0.15, 0.42, 0.4, 5, 5], [0.22, -0.1, 0.4, 0.5, 5, 6], [0, 0.05, 0.36, 0.36, 10, 6], [-0.25, -0.25, 0.3, 0.26, 5, 8]]) { block(f, a * f.L, d * f.W, z, L * f.L, W * f.W, H, C.white); block(f, a * f.L, d * f.W, z + 1, L * f.L + 0.1, W * f.W * 0.5, 2.2, C.slate); }
      const lid = ring(f.c, Math.min(f.L, f.W) * 0.56, 5, heading);
      prism(lid, 20, 0.5, C.white, out.paint, C.stone);
      for (const a of ring(f.c, Math.min(f.L, f.W) * 0.42, 5, heading)) turned(a, [[0.35, 0], [0.35, 20]], 8, C.white);
      plaque(f, 0, f.W / 2 + 0.2, 3.6, 6, 'plain0');
    },
  };
  const kit = { b, p, whole, gap: side.gap, add, fill, out, block, quad, prism, cap, openings, inset, slopes, roof, turned, hall, P, plaque };
  const plain = b.make === 'fab' ? fabs(kit).fab : STORES.includes(b.make) ? stores(kit)[b.make] : PUBLICS.includes(b.make) ? publics(kit)[b.make] : OFFICES.includes(b.make) ? offices(kit)[b.make] : HUBS.includes(b.make) ? hubs(kit)[b.make] : sheds(kit)[b.make];
  if (plain) return plain();
  (make[b.make] ?? museums(kit)[b.make] ?? heirlooms(kit)[b.make] ?? churches(kit)[b.make])();
  // 夜裡的投射燈：廟只照正面，地標四面都照
  const flood = (f, a, d) => add('flood', P(f, a, d, 0), 0, { rank: 0 });
  flood(whole, 0, whole.W / 2 + 3);
  if (b.make !== 'temple' && b.make !== 'arch') { flood(whole, 0, -whole.W / 2 - 3); for (const s of [1, -1]) flood(whole, s * (whole.L / 2 + 3), 0); }
}
