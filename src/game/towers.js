// 大樓和校舍的立體細節：校舍的走廊樓板、柱子和入口，屋頂的女兒牆、樓梯間、水塔、冷氣主機、冷卻塔和光電板。
// 建物的外框、樓層是地圖資料；這些設備的種類和位置是示意。
import * as THREE from 'three';
import { PANELS, panelCell, tradeCell } from './facades.js';
import { seeded } from './textures.js';
import { WALL } from './walls.js';

const c = (v) => new THREE.Color(v);
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
const T = { cap: c(0xd4cec0), slab: c(0xdedad0), box: c(0xd6d8d5), vent: c(0x59605f), fan: c(0x3c4244), pane: c(0xffffff), leg: c(0x8f9698), white: c(0xe9e7e0), sky: c(0xbcc9c9) };
// 屋頂地面：水泥、綠色和磚紅色的防水漆
const DECKS = [0xb9b5aa, 0xa9a79f, 0x86a08c, 0xb08672, 0xc4beb0].map(c);
// 校舍的強調色：磚紅、墨綠、藍、土黃、灰
const ACCENTS = [0xa4553f, 0x4f7a66, 0x5b7fa0, 0xc39a4a, 0x8a8f91].map(c);
// 校舍的牆色：白、米黃、二丁掛磚色、淺灰
export const SCHOOL_WALLS = [0xe9e5da, 0xe2d5bb, 0xd0a48e, 0xd9dcda, 0xe6ddca, 0xc4937c];
// 辦公和商業大樓的牆色：白、淺灰、米色磚、紅磚、藍灰、深灰
const OFFICE_WALLS = [0xece9e1, 0xc3c6c6, 0xd6c2a2, 0xb78a72, 0x9fb0ba, 0x8b9294, 0xe2d9c6].map(c);
const PANE = [0x54788a, 0x4b7f86, 0x5b6f86, 0x6d7f80].map(c);
export const officeColor = (pts) => OFFICE_WALLS[Math.floor(diceOf(pts, 59)() * OFFICE_WALLS.length)];
// 立面：0 直條柱、1 外框格子、2 玻璃帷幕、3 橫條遮陽板
export const officeFace = (pts) => Math.floor(diceOf(pts, 61)() * 4);
// 住宅大樓：主牆配一種深色磚。低樓層和頂樓換成深色，轉角和直帶也用它
const HOMES = [[0xe4ddcf, 0xa88270], [0xd9d6cf, 0x8f9395], [0xdcc9ae, 0x9d7d68], [0xe9e6de, 0xbf9f80], [0xcdb7a2, 0x8f7264], [0xd2d6d7, 0x7c8890], [0xe3d3c4, 0xb58270], [0xd5cdb9, 0x98957c]].map((v) => v.map(c));
const homeOf = (pts) => HOMES[Math.floor(diceOf([[Math.round(pts[0][0] / 130), Math.round(pts[0][1] / 130)]], 71)() * HOMES.length)]; // 同一個社區同一套顏色
export const homesColor = (pts) => homeOf(pts)[0];
export function homesBands(b, pts) {
  if (b.look !== WALL.balcony || b.floors < 7) return null;
  return { tone: homeOf(pts)[1], low: Math.max(2, Math.round(b.floors * (0.14 + diceOf(pts, 73)() * 0.14))), high: b.floors > 11 ? 2 : 1 };
}
const spanOf = (pts) => pts.reduce((s, a, i) => { const e = pts[(i + 1) % pts.length]; return s + a[0] * e[1] - e[0] * a[1]; }, 0) / 2;
const diceOf = (pts, n) => seeded(Math.round(Math.abs(pts[0][0] * 23 + pts[0][1] * 71)) + n);

export const deckOf = (b, pts) => DECKS[Math.floor(diceOf(pts, 41)() * DECKS.length)];

// 辦公、商業大樓：二樓以上加上立面，窗戶對齊貼圖的格子
function offices({ b, pts, edges, out, top, small, FLOOR }) {
  if (b.floors < 4 || pts.length > 60) return;
  const kind = officeFace(pts);
  const dice = diceOf(pts, 67);
  const own = b.color ?? T.white;
  const trim = dice() < 0.5 ? T.white : own.clone().lerp(new THREE.Color(0xffffff), 0.35);
  const glass = PANE[Math.floor(dice() * PANE.length)];
  for (const e of edges) {
    if (e.len < 5 || e.party) continue;
    // 臨路那一面的一樓是店面，樓層線從一樓頂算起；其他面從地面算起，和貼圖一致
    const z0 = e.street ? FLOOR : (top + 0.3) / b.floors - 0.3;
    const step = (top - z0) / (b.floors - 1);
    const level = (f) => z0 + (f - 1) * step; // 第 f 層的頂、第 f+1 層的地板
    const bar = (lo, hi, deep, tone, under = true) => {
      out.paint.add([e.P(0, -deep, lo), e.P(e.len, -deep, lo), e.P(e.len, -deep, hi), e.P(0, -deep, hi)], e.n, UV, tone);
      if (deep < 0.1) return;
      out.paint.add([e.P(0, 0, hi), e.P(e.len, 0, hi), e.P(e.len, -deep, hi), e.P(0, -deep, hi)].reverse(), [0, 0, 1], UV, tone);
      if (under) out.paint.add([e.P(0, 0, lo), e.P(e.len, 0, lo), e.P(e.len, -deep, lo), e.P(0, -deep, lo)], [0, 0, -1], UV, tone);
    };
    const post = (s, w, deep, tone, lo = z0, hi = top) => {
      const [a, z] = [Math.max(0, s - w / 2), Math.min(e.len, s + w / 2)];
      out.paint.add([e.P(a, -deep, lo), e.P(z, -deep, lo), e.P(z, -deep, hi), e.P(a, -deep, hi)], e.n, UV, tone);
      if (deep < 0.1) return;
      out.paint.add([e.P(a, 0, lo), e.P(a, -deep, lo), e.P(a, -deep, hi), e.P(a, 0, hi)], e.left, UV, tone);
      out.paint.add([e.P(z, -deep, lo), e.P(z, 0, lo), e.P(z, 0, hi), e.P(z, -deep, hi)], e.right, UV, tone);
    };
    const cells = Math.max(1, Math.round(e.len / 3.2));
    const at = (i) => (i * e.len) / cells;
    if (kind === 0) {
      for (let i = 0; i <= cells * (small ? 1 : 2); i++) post(at(small ? i : i / 2), i % 2 && !small ? 0.22 : 0.42, 0.34, trim);
      bar(z0 - 0.1, z0 + 0.35, 0.4, trim); bar(top - 0.5, top, 0.4, trim);
    } else if (kind === 1) {
      for (let i = 0; i <= cells; i += 2) post(Math.min(at(i), e.len), 0.7, 0.4, trim);
      for (let f = 1; f <= b.floors; f++) bar(level(f) - (f === b.floors ? 0.5 : 0.28), level(f) + (f === b.floors ? 0 : 0.28), 0.36, trim);
    } else if (kind === 2) {
      // 樓板的位置也包上玻璃，再加細的金屬框
      for (let f = 1; f <= b.floors; f++) bar(f === 1 ? z0 : level(f) - step * 0.16, Math.min(top, level(f) + step * 0.26), 0.05, glass, false);
      for (let i = 0; i <= cells; i++) post(at(i), 0.12, 0.13, T.leg);
      for (let f = 1; f < b.floors; f++) bar(level(f) - 0.04, level(f) + 0.04, 0.11, T.leg, false);
      post(0.45, 0.9, 0.16, trim); post(e.len - 0.45, 0.9, 0.16, trim);
    } else {
      for (let f = 1; f < b.floors; f++) { const z = level(f) + step * 0.86; bar(z, z + 0.16, 0.75, trim); }
      post(0.9, 1.8, 0.2, own); post(e.len - 0.9, 1.8, 0.2, own);
      if (e.len > 24) post(e.len * 0.5, 2.4, 0.24, trim);
    }
  }
}

// 住宅大樓：轉角和每隔幾戶一條凸出的直帶，換色的樓層有一道腰線，高樓頂上有造型框架
function homes({ b, pts, edges, out, top, small, FLOOR }) {
  const bands = homesBands(b, pts);
  if (!bands || pts.length > 90) return;
  const { tone, low, high } = bands;
  const dice = diceOf(pts, 79);
  const every = 2 * (1 + Math.floor(dice() * 2)); // 幾格一條，兩格是一戶的陽台加窗
  const wide = 0.5 + dice() * 0.4;
  const own = b.color ?? T.white;
  const stripe = dice() < 0.6 ? tone : own;
  for (const e of edges) {
    if (e.len < 3 || e.party) continue;
    const z0 = e.street ? FLOOR : -0.3;
    const rows = e.street ? b.floors - 1 : b.floors;
    const step = (top - z0) / rows;
    const post = (s, w, deep, color, lo, hi) => {
      const [a, z] = [Math.max(0, s - w / 2), Math.min(e.len, s + w / 2)];
      out.paint.add([e.P(a, -deep, lo), e.P(z, -deep, lo), e.P(z, -deep, hi), e.P(a, -deep, hi)], e.n, UV, color);
      out.paint.add([e.P(a, 0, lo), e.P(a, -deep, lo), e.P(a, -deep, hi), e.P(a, 0, hi)], e.left, UV, color);
      out.paint.add([e.P(z, -deep, lo), e.P(z, 0, lo), e.P(z, 0, hi), e.P(z, -deep, hi)], e.right, UV, color);
    };
    const bar = (z, h, deep, color) => {
      out.paint.add([e.P(0, -deep, z), e.P(e.len, -deep, z), e.P(e.len, -deep, z + h), e.P(0, -deep, z + h)], e.n, UV, color);
      out.paint.add([e.P(0, -deep, z + h), e.P(e.len, -deep, z + h), e.P(e.len, 0, z + h), e.P(0, 0, z + h)], [0, 0, 1], UV, color);
      out.paint.add([e.P(0, 0, z), e.P(e.len, 0, z), e.P(e.len, -deep, z), e.P(0, -deep, z)], [0, 0, -1], UV, color);
    };
    post(0.3, 0.6, 0.12, tone, z0, top); post(e.len - 0.3, 0.6, 0.12, tone, z0, top);
    const cells = Math.max(1, Math.round(e.len / 3.2));
    if (e.len > 9) for (let i = every; i < cells; i += every) post((i * e.len) / cells, wide, 0.28, stripe, z0 + (e.street ? 0.9 : 0), top);
    // 腰線
    for (const r of [b.floors - rows === 0 ? low : low - 1, rows - high]) bar(z0 + r * step - 0.12, 0.3, 0.34, T.cap);
    if (!small && b.floors > 11) for (let r = (e.street ? low - 1 : low) + 4; r < rows - high - 1; r += 4) bar(z0 + r * step - 0.08, 0.16, 0.2, T.cap);
  }
}
// 高樓頂上的造型框架：樓梯間四周的柱子和格柵
function crown({ b, pts, out, top, within, small }) {
  const bands = homesBands(b, pts);
  if (!bands || b.floors < 12) return;
  const x = pts.reduce((s, p) => s + p[0], 0) / pts.length, y = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const long = pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return [q[0] - p[0], q[1] - p[1], Math.hypot(q[0] - p[0], q[1] - p[1])]; }).sort((p, q) => q[2] - p[2])[0];
  const u = [long[0] / long[2], long[1] / long[2]], v = [-u[1], u[0]];
  const at = (a, k) => [x + u[0] * a + v[0] * k, y + u[1] * a + v[1] * k];
  let [L, W] = [9, 6];
  while (L > 4 && ![[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]].every(([i, j]) => within(at(i * (L + 0.8), j * (W + 0.8)), pts))) { L *= 0.85; W *= 0.85; }
  if (L <= 4) return;
  const H = top + 1.1, tall = b.floors > 18 ? 8.5 : 6.2;
  const box = (a0, a1, k0, k1, z, h, tone) => {
    const q = [at(a0, k0), at(a1, k0), at(a1, k1), at(a0, k1)];
    q.forEach((p, i) => { const e = q[(i + 1) % 4]; const d = Math.hypot(e[0] - p[0], e[1] - p[1]) || 1; out.paint.add([[...p, z], [...e, z], [...e, z + h], [...p, z + h]], [(e[1] - p[1]) / d, -(e[0] - p[0]) / d, 0], UV, tone); });
    out.paint.add(q.map((p) => [...p, z + h]), [0, 0, 1], UV, tone);
    out.paint.add([...q].reverse().map((p) => [...p, z]), [0, 0, -1], UV, tone);
  };
  for (const i of [-1, -0.33, 0.33, 1]) for (const j of [-1, 1]) box(i * L - 0.35, i * L + 0.35, j * W - 0.35, j * W + 0.35, top - 0.1, H + tall - top, bands.tone);
  for (const j of [-1, 1]) box(-L - 0.5, L + 0.5, j * W - 0.45, j * W + 0.45, H + tall - 0.1, 0.9, T.white);
  for (const i of [-1, 1]) box(i * L - 0.45, i * L + 0.45, -W, W, H + tall - 0.1, 0.9, T.white);
  const n = small ? 4 : 8;
  for (let i = 1; i < n; i++) box(-L + (i * 2 * L) / n - 0.1, -L + (i * 2 * L) / n + 0.1, -W, W, H + tall + 0.25, 0.4, T.white);
}

// 校舍：每層樓板和柱子凸出來，沒有臨路的也有一個入口
export function relief({ b, pts, edges, out, top, small, FLOOR }) {
  if (b.look === WALL.office) { offices({ b, pts, edges, out, top, small, FLOOR }); return; }
  if (b.look === WALL.balcony) { homes({ b, pts, edges, out, top, small, FLOOR }); return; }
  if (b.look !== WALL.corridor || b.floors > 12 || pts.length > 70) return;
  const dice = diceOf(pts, 43);
  // 同一個校園用同一個顏色
  const tone = ACCENTS[Math.abs(Math.floor(pts[0][0] / 260) * 7 + Math.floor(pts[0][1] / 260) * 3) % ACCENTS.length];
  const step = (top + 0.3) / b.floors; // 貼圖每格從地面下 0.3 公尺開始
  const deep = 0.42;
  const long = [...edges].sort((x, y) => y.len - x.len)[0];
  for (const e of edges) {
    if (e.len < 6 || e.party) continue;
    for (let f = 1; f <= b.floors; f++) {
      const [lo, hi] = [f * step - 0.55, f * step - 0.25];
      out.paint.add([e.P(0, -deep, lo), e.P(e.len, -deep, lo), e.P(e.len, -deep, hi), e.P(0, -deep, hi)], e.n, UV, f === b.floors ? tone : T.slab);
      out.paint.add([e.P(0, 0, lo), e.P(e.len, 0, lo), e.P(e.len, -deep, lo), e.P(0, -deep, lo)], [0, 0, -1], UV, T.slab);
      out.paint.add([e.P(0, 0, hi), e.P(e.len, 0, hi), e.P(e.len, -deep, hi), e.P(0, -deep, hi)], [0, 0, 1], UV, T.slab);
    }
    // 柱子對齊貼圖上的柱子，隔一根做一根
    const cells = Math.max(1, Math.round(e.len / 3.2));
    for (let i = 0; i <= cells; i += small ? 4 : 2) {
      const s = Math.min(e.len - 0.4, (i * e.len) / cells);
      const q = (a, da, z, dz, n) => out.paint.add([e.P(a, da, -0.3), e.P(z, dz, -0.3), e.P(z, dz, top), e.P(a, da, top)], n, UV, tone);
      q(s, -deep - 0.06, s + 0.4, -deep - 0.06, e.n); q(s, 0, s, -deep - 0.06, e.left); q(s + 0.4, -deep - 0.06, s + 0.4, 0, e.right);
    }
  }
  // 最長那一面的入口：雨遮、玻璃門、臺階
  if (long.len < 14 || long.street) return;
  const m = long.len * (0.35 + dice() * 0.3);
  const slab = (s0, s1, d, z0, z1, color) => {
    const P = long.P;
    out.paint.add([P(s0, d, z0), P(s1, d, z0), P(s1, d, z1), P(s0, d, z1)], long.n, UV, color);
    out.paint.add([P(s0, 0, z0), P(s0, d, z0), P(s0, d, z1), P(s0, 0, z1)], long.left, UV, color);
    out.paint.add([P(s1, d, z0), P(s1, 0, z0), P(s1, 0, z1), P(s1, d, z1)], long.right, UV, color);
    out.paint.add([P(s0, 0, z1), P(s1, 0, z1), P(s1, d, z1), P(s0, d, z1)], [0, 0, 1], UV, color);
    out.paint.add([P(s0, 0, z0), P(s1, 0, z0), P(s1, d, z0), P(s0, d, z0)], [0, 0, -1], UV, color);
  };
  slab(m - 3, m + 3, -2.4, 3, 3.4, tone); slab(m - 2.7, m + 2.7, -1.5, -0.3, 0.15, T.cap); slab(m - 2.3, m + 2.3, -1.1, 0.15, 0.3, T.cap);
  out.panel.picture([long.P(m - 2, -0.5, 0.3), long.P(m + 2, -0.5, 0.3), long.P(m + 2, -0.5, 2.95), long.P(m - 2, -0.5, 2.95)], long.n, tradeCell('clinic'), { r: 1, g: 1, b: 1, a: 0.6 });
  for (const s of [m - 2.7, m + 2.4]) { out.paint.add([long.P(s, -2.25, -0.2), long.P(s + 0.3, -2.25, -0.2), long.P(s + 0.3, -2.25, 3), long.P(s, -2.25, 3)], long.n, UV, T.white); out.paint.add([long.P(s + 0.3, -2.25, -0.2), long.P(s + 0.3, -1.95, -0.2), long.P(s + 0.3, -1.95, 3), long.P(s + 0.3, -2.25, 3)], long.right, UV, T.white); out.paint.add([long.P(s, -1.95, -0.2), long.P(s, -2.25, -0.2), long.P(s, -2.25, 3), long.P(s, -1.95, 3)], long.left, UV, T.white); }
}

// 屋頂
export function topside({ b, pts, edges, out, add, top, small, within }) {
  if (b.floors < 3 && !(b.look === WALL.corridor && b.floors === 2)) return;
  const color = b.color ?? T.white;
  const size = Math.abs(spanOf(pts));
  const dice = diceOf(pts, 47);
  const school = b.look === WALL.corridor;
  const high = b.floors > 5 ? 1.15 : 0.8;
  crown({ b, pts, out, top, within, small });
  if (pts.length < 140) for (const e of edges) {
    if (e.len < 0.3) continue;
    const q = (d, n) => out.paint.add([e.P(0, d, top), e.P(e.len, d, top), e.P(e.len, d, top + high), e.P(0, d, top + high)], n, UV, color);
    q(-0.03, e.n); q(0.2, [-e.n[0], -e.n[1], 0]);
    out.paint.add([e.P(0, -0.06, top + high), e.P(e.len, -0.06, top + high), e.P(e.len, 0.24, top + high), e.P(0, 0.24, top + high)], [0, 0, 1], UV, T.cap);
  }
  const used = [];
  // 找一塊放得下的地方：靠著某一面往內 d 公尺。八個點都要在屋頂裡，也不和別的東西重疊
  const order = [...edges].filter((e) => e.len > 7).sort((x, y) => y.len - x.len).slice(0, 8);
  const place = (l, w, from = 2.2) => {
    for (let go = 0; go < 26; go++) {
      const e = order[Math.floor(dice() ** 1.6 * order.length)];
      if (!e || e.len < l + 1) continue;
      const s = 0.5 + dice() * (e.len - l - 1);
      const d = from + Math.floor(dice() * 5) * 3.2;
      const box = [[s, d], [s + l, d], [s + l, d + w], [s, d + w]];
      const mid = e.P(s + l / 2, d + w / 2, 0);
      const r = Math.hypot(l, w) / 2;
      if (used.some(([x, y, k]) => Math.hypot(x - mid[0], y - mid[1]) < r + k + 0.6)) continue;
      if (![...box, [s + l / 2, d - 1], [s + l / 2, d + w + 1], [s - 0.5, d + w / 2], [s + l + 0.5, d + w / 2]].every(([x, y]) => within(e.P(x, y, 0), pts))) continue;
      used.push([mid[0], mid[1], r]);
      return { e, s, d, l, w };
    }
    return null;
  };
  const cube = ({ e, s, d }, x, y, l, w, z, h, tone, lid = tone) => {
    const [a, k, f, g] = [s + x, s + x + l, d + y, d + y + w];
    const side = (s0, d0, s1, d1, n) => out.paint.add([e.P(s0, d0, z), e.P(s1, d1, z), e.P(s1, d1, z + h), e.P(s0, d0, z + h)], n, UV, tone);
    side(a, f, k, f, e.n); side(k, f, k, g, e.right); side(k, g, a, g, [-e.n[0], -e.n[1], 0]); side(a, g, a, f, e.left);
    out.paint.add([e.P(a, f, z + h), e.P(k, f, z + h), e.P(k, g, z + h), e.P(a, g, z + h)], [0, 0, 1], UV, lid);
  };
  // 樓梯間和機房，上面放水塔。越大的樓越多座
  const rooms = Math.min(small ? 2 : 4, 1 + Math.floor(size / 1100));
  for (let i = 0; i < rooms; i++) {
    const [l, w, h] = b.floors > 5 && !i ? [5.2, 4.4, 3.6] : [3.6, 3.2, 2.7];
    const at = place(l, w);
    if (!at) continue;
    cube(at, 0, 0, l, w, top, h, color, T.cap);
    cube(at, -0.25, -0.25, l + 0.5, w + 0.5, top + h, 0.18, T.cap);
    const { e, s, d } = at;
    out.panel.picture([e.P(s + 0.5, d - 0.04, top + 0.1), e.P(s + 1.5, d - 0.04, top + 0.1), e.P(s + 1.5, d - 0.04, top + 2.2), e.P(s + 0.5, d - 0.04, top + 2.2)], e.n, panelCell(0, PANELS.ground.door[0]), { r: 1, g: 1, b: 1, a: 1 });
    for (const k of i ? [0.5] : [0.28, 0.72]) add('tank', e.P(s + l * k, d + w / 2, top + h + 0.18), 0, { rank: dice(), size: 1.15 });
  }
  if (size < 260) return;
  // 校舍屋頂的光電板，一排一排
  if (school && dice() < 0.55) for (let i = 0; i < Math.min(small ? 2 : 5, Math.floor(size / 260)); i++) {
    const at = place(11, 3.6, 2.4);
    if (!at) continue;
    const { e, s, d } = at;
    const [z0, z1] = [top + 1.2, top + 1.9];
    const face = [[s, d], [s + 11, d], [s + 11, d + 3.6], [s, d + 3.6]].map(([x, y], k) => e.P(x, y, k < 2 ? z0 : z1));
    out.solar.add(face, [e.n[0] * 0.19, e.n[1] * 0.19, 1], [[0, 0], [11, 0], [11, 3.6], [0, 3.6]], T.pane);
    out.paint.add(face.map((p) => [p[0], p[1], p[2] - 0.05]), [-e.n[0] * 0.19, -e.n[1] * 0.19, -1], UV, T.leg);
    for (const x of [0.3, 5.5, 10.6]) for (const y of [0.2, 3.3]) cube(at, x, y, 0.1, 0.1, top, y > 1 ? 1.85 : 1.2, T.leg);
  }
  // 冷氣主機：一排小的；大樓再加冷卻塔
  for (let i = 0; i < Math.min(small ? 1 : 3, Math.floor(size / 500)); i++) {
    const n = 3 + Math.floor(dice() * 3);
    const at = place(n * 1.3, 1);
    if (!at) continue;
    for (let k = 0; k < n; k++) { cube(at, k * 1.3, 0, 0.95, 0.45, top + 0.15, 0.85, T.box); const { e, s, d } = at; out.paint.add([e.P(s + k * 1.3 + 0.1, d - 0.02, top + 0.28), e.P(s + k * 1.3 + 0.65, d - 0.02, top + 0.28), e.P(s + k * 1.3 + 0.65, d - 0.02, top + 0.88), e.P(s + k * 1.3 + 0.1, d - 0.02, top + 0.88)], e.n, UV, T.fan); }
  }
  if (size > 900 && b.floors > 3) for (let i = 0; i < (size > 2600 ? 3 : 1); i++) {
    const at = place(3.4, 3.4, 3);
    if (!at) continue;
    cube(at, 0, 0, 3.4, 3.4, top + 0.4, 2.8, T.white); cube(at, -0.05, -0.05, 3.5, 3.5, top + 0.6, 1, T.vent, T.white);
    const { e, s, d } = at;
    const ring = (r, z, k) => e.P(s + 1.7 + Math.cos((k / 10) * Math.PI * 2) * r, d + 1.7 + Math.sin((k / 10) * Math.PI * 2) * r, z);
    for (let k = 0; k < 10; k++) { const o = e.P(s + 1.7, d + 1.7, 0); const p = ring(1, 0, k + 0.5); out.paint.add([ring(1.35, top + 3.2, k), ring(1.35, top + 3.2, k + 1), ring(1.2, top + 3.9, k + 1), ring(1.2, top + 3.9, k)], [p[0] - o[0], p[1] - o[1], 0.1], UV, T.white); out.paint.add([ring(1.2, top + 3.75, k), ring(1.2, top + 3.75, k + 1), e.P(s + 1.7, d + 1.7, top + 3.75), e.P(s + 1.7, d + 1.7, top + 3.75)], [0, 0, 1], UV, T.fan); }
  }
  // 管線
  const run = place(Math.min(16, size / 60), 0.5);
  if (run) for (const y of [0, 0.3]) cube(run, 0, y, run.l, 0.14, top + 0.25, 0.14, T.leg);
}
