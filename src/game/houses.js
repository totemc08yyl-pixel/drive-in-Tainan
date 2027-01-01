// 街屋的外觀：依建物外框，在臨路的每一面做出騎樓、鐵捲門、磁磚牆、招牌和鐵窗，其他面是普通牆面。
// 位置和樣式是示意，不是實景。只改外觀；碰撞仍照原本的房屋外框。
import * as THREE from 'three';
import { COMMON, panelCell, PANELS, SHOP_SIGNS, signName, STORE_PAINT, tallCell, tradeCell, wideCell } from './facades.js';
import { tradeOf } from './shopfronts.js';
import { to3 } from './geometry.js';
import { seeded } from './textures.js';
import { WALL, wallColor } from './walls.js';

const DUTY = Object.fromEntries(Object.entries({ police: 0x1d3c78, fire: 0xb0221c, post: 0x0e7448, hospital: 0xe8eeee, hall: 0x5b3d28, library: 0x3f5f58, market: 0xd06a1e, cross: 0xc5322d }).map(([k, c]) => [k, new THREE.Color(c)]));

export const FLOOR = 3.3;
const BAND = STORE_PAINT.map((c) => new THREE.Color(c));
const ARCADE_M = 2.8; // 騎樓深度
const TILE = 1.2;
const colors = (list) => list.map((c) => new THREE.Color(c));
const TILE_COLORS = colors([0xe6dfd0, 0xcdb7a3, 0xb9c4c0, 0xd9c7c0, 0x9d5f4c, 0xcfd3d4, 0xb8a98c, 0x8d9b97, 0xe9e4da]);
const CEMENT = colors([0xc9c5bb, 0xb5b2aa, 0xd4cec0]);
const SHEETS = colors([0x3f6f93, 0x4c7f63, 0x9aa1a3, 0xa8a492, 0x8c4a38]);
const PLANT = colors([0xb9c0c2, 0x9fb0b6, 0xc9c6b8, 0x8fa39a, 0xa9b4bd]);
const WHITE = new THREE.Color(0xffffff);

// 一張張四邊形，累積後變成一個網格。用緊湊的格式存，全城都有街屋時記憶體才不會太大
export class Quads {
  constructor(origin, room = 256) { Object.assign(this, { origin, n: 0, i: 0 }); this.#size(room); }

  #size(room) {
    const grow = (Type, old, size) => { const next = new Type(size); if (old) next.set(old); return next; };
    this.room = room;
    this.pos = grow(Float32Array, this.pos, room * 3);
    this.uv = grow(Float32Array, this.uv, room * 2);
    this.nor = grow(Int8Array, this.nor, room * 4);
    this.col = grow(Uint8Array, this.col, room * 4);
    this.index = grow(Uint32Array, this.index, room * 1.5);
  }

  #vertex(p, n, uv, c) {
    const k = this.n++;
    this.pos.set(p, k * 3);
    this.uv.set(uv, k * 2);
    this.nor.set([n[0] * 127, n[1] * 127, n[2] * 127, 0], k * 4);
    this.col.set([c.r * 255, c.g * 255, c.b * 255, (c.a ?? 1) * 255], k * 4);
  }

  // 三或四個角 [x, y, h]，照順序繞一圈；n 是朝外的方向
  add(corners, n, uvs, color) {
    if (this.n + 4 > this.room) this.#size(this.room * 2);
    const p = corners.map((c) => to3(c[0] - this.origin[0], c[1] - this.origin[1], c[2]));
    const size = Math.hypot(...n) || 1;
    const normal = to3(n[0] / size, n[1] / size, n[2] / size);
    const e1 = p[1].map((v, i) => v - p[0][i]);
    const e2 = p[2].map((v, i) => v - p[0][i]);
    const facing = (e1[1] * e2[2] - e1[2] * e2[1]) * normal[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * normal[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * normal[2];
    const at = this.n;
    p.forEach((q, i) => this.#vertex(q, normal, uvs[i], color));
    for (const k of p.length === 3 ? (facing > 0 ? [0, 1, 2] : [0, 2, 1]) : (facing > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2])) this.index[this.i++] = at + k;
  }

  // 貼上圖集裡的一格，[左, 下, 右, 上]。從外面看文字一定是正的
  picture(corners, n, [x0, y0, x1, y1], color = WHITE) {
    const mirrored = (corners[1][0] - corners[0][0]) * -n[1] + (corners[1][1] - corners[0][1]) * n[0] < 0;
    const [l, r] = mirrored ? [x1, x0] : [x0, x1];
    this.add(corners, n, [[l, y0], [r, y0], [r, y1], [l, y1]], color);
  }

  mesh(material, { cast = true } = {}) {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, this.n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, this.n * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, this.n * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, this.n * 4), 4, true));
    const index = this.index.subarray(0, this.i);
    g.setIndex(new THREE.BufferAttribute(this.n < 65536 ? Uint16Array.from(index) : index.slice(), 1));
    const m = new THREE.Mesh(g, material);
    m.position.set(...to3(...this.origin));
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  }
}

// ---------- 找出哪一面臨路 ----------
export const gap2 = (p, a, b) => { const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return (p[0] - a[0] - dx * t) ** 2 + (p[1] - a[1] - dy * t) ** 2; };
export const within = (p, pts) => { let odd = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = [pts[i], pts[j]]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd; } return odd; };

// 方格索引：只看附近的東西，不必每次掃過整個分塊
export class Grid {
  constructor(cell = 24) { this.cell = cell; this.cells = new Map(); }

  add(points, item, pad = 0) {
    const c = (v) => Math.floor(v / this.cell);
    const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
    for (let i = c(Math.min(...xs) - pad); i <= c(Math.max(...xs) + pad); i++) for (let j = c(Math.min(...ys) - pad); j <= c(Math.max(...ys) + pad); j++) {
      const k = i * 65536 + j;
      const list = this.cells.get(k);
      if (list) list.push(item); else this.cells.set(k, [item]);
    }
  }

  // 只有加入時的 pad 不小於查詢距離，結果才完整
  at(p) { return this.cells.get(Math.floor(p[0] / this.cell) * 65536 + Math.floor(p[1] / this.cell)) ?? NONE; }
}
const NONE = [];

// 路越大，房子可以離得越遠還算臨路
export const FRONT_M = [8, 14, 18];
export function streetAt(mid, n, roads) {
  let best = null;
  for (const s of roads.at(mid)) {
    const [dx, dy] = [s.b[0] - s.a[0], s.b[1] - s.a[1]];
    const t = Math.max(0, Math.min(1, ((mid[0] - s.a[0]) * dx + (mid[1] - s.a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const v = [s.a[0] + dx * t - mid[0], s.a[1] + dy * t - mid[1]];
    const d = Math.hypot(...v);
    const gap = d - s.half;
    if (gap > FRONT_M[s.c] || (v[0] * n[0] + v[1] * n[1]) < d * 0.75) continue;
    if (!best || gap < best.gap) best = { gap, c: s.c };
  }
  return best;
}

// ---------- 一棟建物 ----------
// 記住哪裡掛過哪一塊招牌，附近已經有的就換一家，同一條街才不會三間都同名
const APART_M = 130;
export class SignBook {
  #used = new Map();

  // 離最近一塊同名招牌多遠
  #gap(name, [x, y]) { return Math.min(Infinity, ...(this.#used.get(name) ?? []).map((q) => Math.hypot(q[0] - x, q[1] - y))); }
  note(name, at) { const list = this.#used.get(name); if (list) list.push(at); else this.#used.set(name, [at]); }

  // 從 start 開始輪流看，挑第一個離得夠遠的；都不夠遠就挑最遠的
  choose(list, start, at, name) {
    let best = [-1, list[start]];
    for (let i = 0; i < list.length; i++) {
      const item = list[(start + i) % list.length];
      const d = this.#gap(name(item), at);
      if (d > best[0]) best = [d, item];
      if (d > APART_M) break;
    }
    return best[1];
  }
  common(tall, random, at) {
    const name = (i) => signName(i, tall);
    const i = this.choose(COMMON, Math.floor(random() * COMMON.length), at, name);
    this.note(name(i), at);
    this.last = name(i);
    return tall ? tallCell(i) : wideCell(i);
  }
  brand(list, start, at) {
    const name = ([a, b]) => signName(a < 0 ? b : a, a >= 0);
    const v = this.choose(list, start, at, name);
    for (const [i, tall] of [[v[0], true], [v[1], false]]) if (i >= 0) this.note(signName(i, tall), at);
    return v;
  }
}

const SKYLIGHT = new THREE.Color(0xc9d6d3);
const VENT = new THREE.Color(0xb9bfbf);
// b：p 外框、floors、height、style（row 透天街屋、tower 大樓、plant 廠房、civic 學校醫院等）、front 一定臨路的那一面、color 大樓牆色
export function dress(b, { roads, homes, out, add, small, book = new SignBook() }) {
  const area = b.p.reduce((s, p, i) => { const q = b.p[(i + 1) % b.p.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const pts = area > 0 ? b.p : [...b.p].reverse();
  const count = pts.length;
  const first = b.front === undefined ? -1 : area > 0 ? b.front : count - 2 - b.front;
  const random = seeded(Math.round(Math.abs(b.p[0][0] * 73 + b.p[0][1] * 179)) + 7);
  // 夜裡哪些門窗亮著。用另一組亂數，街屋的樣子才不會變
  const late = seeded(Math.round(Math.abs(b.p[0][0] * 51 + b.p[0][1] * 133)) + 11);
  const LIT = { r: 1, g: 1, b: 1, a: 0 };
  const INSIDE = { r: 1, g: 1, b: 1, a: 0.42 }; // 店裡本來就畫得亮，夜裡少亮一點
  const COOL = { r: 1, g: 1, b: 1, a: 0.2 };
  const DIM = { r: 1, g: 1, b: 1, a: 0.45 };
  const pick = (list) => list[Math.floor(random() * list.length)];
  const filler = first >= 0;
  const [plant, civic] = [b.style === 'plant', b.style === 'civic'];
  const top = filler ? b.floors * FLOOR + 0.9 : b.height;
  const bare = pick(CEMENT);
  const own = plant ? pick(PLANT) : pick(TILE_COLORS);

  const edges = pts.map((a, i) => {
    const q = pts[(i + 1) % count];
    const len = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1e-6;
    const u = [(q[0] - a[0]) / len, (q[1] - a[1]) / len];
    const n = [u[1], -u[0], 0];
    const e = { len, u, n, left: [-u[0], -u[1], 0], right: [u[0], u[1], 0], P: (s, d, h) => [a[0] + u[0] * s - n[0] * d, a[1] + u[1] * s - n[1] * d, h], street: null, party: false, back: 0 };
    if (len < 2) return e;
    const mid = [a[0] + u[0] * len / 2, a[1] + u[1] * len / 2];
    // 外面緊貼著另一棟就是共同壁
    const probe = (d) => { const p = [mid[0] + n[0] * d, mid[1] + n[1] * d]; return homes.at(p).some((h) => h !== b.p && within(p, h)); };
    e.party = probe(0.7);
    if (len >= 3 && !e.party) e.street = streetAt(mid, n, roads);
    // 和路之間隔著別棟房子就不算臨路
    if (e.street && [2, 4, 7, 10, 14].some((d) => d < e.street.gap && probe(d))) e.street = null;
    if (i === first) e.street = { gap: e.street?.gap ?? 2, c: Math.max(1, e.street?.c ?? 1) };
    return e;
  });
  // 有真實名稱的建物，在最長的臨路面掛名稱牌
  const main = b.name ? edges.filter((e) => e.street).sort((x, y) => y.len - x.len)[0] : null;
  const plaque = (e, s, h, wide, d = -0.2) => add('plaque', e.P(s, d, h), Math.atan2(e.n[1], e.n[0]), { text: `${b.duty ?? `plain${Math.floor(random() * 4)}`}:${b.name}`, wide, rank: 0 });
  // 公共機關：整條色帶和門口的設備
  function duty(e, h, half) {
    const color = DUTY[b.duty];
    if (!color || !e.street) return;
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const [s0, s1] = [0.05, e.len - 0.05];
    const d = -0.1;
    out.paint.add([e.P(s0, d, h - half), e.P(s1, d, h - half), e.P(s1, d, h + half), e.P(s0, d, h + half)], e.n, uv, color);
    out.paint.add([e.P(s0, d, h + half), e.P(s1, d, h + half), e.P(s1, 0, h + half), e.P(s0, 0, h + half)], [0, 0, 1], uv, color);
    out.paint.add([e.P(s0, 0, h - half), e.P(s1, 0, h - half), e.P(s1, d, h - half), e.P(s0, d, h - half)], [0, 0, -1], uv, color);
    const heading = Math.atan2(e.n[1], e.n[0]);
    const room = Math.max(0.5, Math.min(e.street.gap - 0.4, 2.4));
    const mid = e.len / 2;
    const put = (kind, s, back = room) => add(kind, e.P(Math.max(0.5, Math.min(e.len - 0.5, s)), -back, 0), heading, { rank: 0 });
    if (b.duty === 'post') put('mailbox', mid + 2.9, 0.55);
    if (b.duty === 'police') for (const k of [-1, 1]) add('beacon', e.P(Math.max(0.4, Math.min(e.len - 0.4, mid + k * 2.5)), -0.3, 2.65), heading, { rank: 0 });
    if (b.duty === 'fire' && civic) for (const k of [-3, -2, -1, 1, 2, 3]) { const s = mid + k * 4.3; if (s > 2.3 && s < e.len - 2.3) panel(e, 0, PANELS.ground.shutter[0], s - 1.8, s + 1.8, -0.05, 0, Math.min(h - half - 0.05, 3.2)); }
    if (b.duty === 'fire' && e.street.gap > 9.5 && e.len > 9) put('engine', mid + 4.4, Math.min(6.2, e.street.gap - 4.4));
    if (['police', 'fire', 'hall'].includes(b.duty) && e.street.gap > 1.6) put('flag', mid - Math.min(4.5, e.len / 2 - 0.8));
    // 醫院樓頂的紅十字
    if (b.duty === 'hospital' && top > 6) {
      const [x, y] = [mid, top - 0.2];
      const plate = (w, t, back, c) => out.paint.add([e.P(x - w, back, y - t), e.P(x + w, back, y - t), e.P(x + w, back, y + t), e.P(x - w, back, y + t)], e.n, uv, c);
      plate(1.5, 1.5, -0.2, WHITE); plate(1.05, 0.34, -0.25, DUTY.cross); plate(0.34, 1.05, -0.26, DUTY.cross);
    }
  }
  const turn = (i) => edges[(i + count - 1) % count].u[0] * edges[i].u[0] + edges[(i + count - 1) % count].u[1] * edges[i].u[1];
  const square = count === 4 && edges.every((_, i) => Math.abs(turn(i)) < 0.17);
  // 兩端都接近直角、旁邊的牆夠深，才挖得出騎樓
  edges.forEach((e, i) => {
    const [before, after] = [edges[(i + count - 1) % count], edges[(i + 1) % count]];
    const corner = (x, y) => x.u[0] * y.u[1] - x.u[1] * y.u[0] > 0.96;
    if (!plant && !civic && e.street && e.len >= 3.4 && e.street.c && corner(before, e) && corner(e, after) && Math.min(before.len, after.len) > ARCADE_M + 3.2 && !before.back && !after.back && random() < 0.85) e.back = ARCADE_M;
  });

  const wall = (list, e, s0, s1, d, h0, h1, c, unit) => {
    if (s1 - s0 < 0.02 || h1 - h0 < 0.02) return;
    list.add([e.P(s0, d, h0), e.P(s1, d, h0), e.P(s1, d, h1), e.P(s0, d, h1)], e.n, [[s0 / unit, h0 / unit], [s1 / unit, h0 / unit], [s1 / unit, h1 / unit], [s0 / unit, h1 / unit]], c);
  };
  const face = wallColor(b.color ?? WHITE, b.look ?? WALL.plain);
  // 重複窗戶的牆：從第 k 層開始
  const windows = (e, s0, s1, h0, h1, rows) => {
    if (s1 - s0 < 0.02) return;
    const cells = s1 - s0 < 1.7 ? 0 : Math.max(1, Math.round((s1 - s0) / 3.2));
    out.window.add([e.P(s0, 0, h0), e.P(s1, 0, h0), e.P(s1, 0, h1), e.P(s0, 0, h1)], e.n, [[0, 0], [cells, 0], [cells, rows], [0, rows]], face);
  };
  openShops();
  edges.forEach((e, i) => {
    if (e.len < 0.02) return;
    // 隔壁那一面有騎樓時，這一面的一樓要從騎樓後面開始
    const [s0, s1] = [edges[(i + count - 1) % count].back, e.len - edges[(i + 1) % count].back];
    if (plant) { shed(e); return; }
    if (e.street && civic) entrance(e);
    else if (e.street) { front(e, s0, s1); return; }
    if (filler || e.party) { wall(out.cement, e, 0, e.len, 0, FLOOR, top, bare, 6); wall(out.cement, e, s0, s1, 0, -0.3, FLOOR, bare, 6); flank(e, s0, s1); return; }
    if (s0 || s1 < e.len) { windows(e, s0, s1, -0.3, FLOOR, 1); windows(e, 0, e.len, FLOOR, top, Math.max(1, b.floors - 1)); } else windows(e, 0, e.len, -0.3, top, b.floors);
  });
  // 屋頂
  const cap = plant ? [out.sheet, own, 1] : [out.cement, bare, 6];
  const flatCap = (poly) => cap[0].add(poly.map((p) => [...p, top]), [0, 0, 1], poly.map((p) => [(p[0] - pts[0][0]) / cap[2], (p[1] - pts[0][1]) / cap[2]]), cap[1]);
  if (plant && square && area * area > 120 ** 2) ridges(); else if (square) flatCap(pts); else for (const t of THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(...p)), [])) flatCap(t.map((k) => pts[k]));

  crown();

  // 鐵皮廠房的斜屋頂：太寬就好幾棟並排，有的是一邊採光的鋸齒屋頂；屋脊上有通風球，坡面有透光的長條
  function ridges() {
    const [A, B] = edges[0].len >= edges[1].len ? [edges[0], edges[1]] : [edges[1], edges[2]];
    const [L, W] = [A.len, B.len];
    const pick2 = seeded(Math.round(Math.abs(pts[0][0] * 31 + pts[0][1] * 57)) + 19);
    const saw = L > 30 && W > 30 && pick2() < 0.22;
    const spans = Math.max(1, Math.round(W / (saw ? 11 : 24)));
    const w = W / spans;
    const rise = saw ? Math.min(3, w * 0.24) : Math.min(3.4, (w / 2) * (0.14 + pick2() * 0.1));
    // 從 A 邊往裡面算 d，沿著 A 邊算 s；四個角不一定完全方正，所以在兩邊中間內插
    const C = edges[(edges.indexOf(A) + 2) % 4];
    const at = (s, d, h) => { const [p, q] = [A.P(s * L, 0, 0), C.P((1 - s) * C.len, 0, 0)]; return [p[0] + (q[0] - p[0]) * d, p[1] + (q[1] - p[1]) * d, h]; };
    const slope = (d0, h0, d1, h1, list, color, s0 = 0, s1 = 1, lift = 0) => { const run = (d1 - d0) * W; const k = (h1 - h0) / run; const up = [A.n[0] * k, A.n[1] * k, 1]; list.add([at(s0, d0, h0 + lift), at(s1, d0, h0 + lift), at(s1, d1, h1 + lift), at(s0, d1, h1 + lift)], up, [[0, 0], [(s1 - s0) * L, 0], [(s1 - s0) * L, Math.hypot(run, h1 - h0)], [0, Math.hypot(run, h1 - h0)]], color); };
    for (let i = 0; i < spans; i++) {
      const [d0, d1] = [i / spans, (i + 1) / spans];
      const mid = saw ? d1 : (d0 + d1) / 2;
      slope(d0, top, mid, top + rise, out.sheet, own);
      if (saw) out.paint.add([at(0, d1, top), at(1, d1, top), at(1, d1, top + rise), at(0, d1, top + rise)], [-A.n[0], -A.n[1], 0], [[0, 0], [1, 0], [1, 1], [0, 1]], SKYLIGHT);
      else slope(mid, top + rise, d1, top, out.sheet, own);
      for (const s of [0, 1]) { const n = s ? A.u : A.left; out.sheet.add([at(s, d0, top), at(s, d1, top), at(s, mid, top + rise), at(s, mid, top + rise)], [n[0], n[1], 0], [[0, 0], [w, 0], [saw ? w : w / 2, rise], [saw ? w : w / 2, rise]], own); }
      if (saw || L < 16) continue;
      const q = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let k = 0, n = Math.min(8, Math.floor(L / 12)); k < n; k++) {
        const s = (k + 0.5) / n;
        const half = 0.5 / L;
        // 透光浪板
        for (const [a, b, ha, hb] of [[d0 + (mid - d0) * 0.18, d0 + (mid - d0) * 0.85, 0.18, 0.85], [d1 - (d1 - mid) * 0.18, d1 - (d1 - mid) * 0.85, 0.18, 0.85]]) { const k1 = (rise / (w / 2)) * (b > a ? 1 : -1); out.paint.add([at(s - half, a, top + rise * ha + 0.06), at(s + half, a, top + rise * ha + 0.06), at(s + half, b, top + rise * hb + 0.06), at(s - half, b, top + rise * hb + 0.06)], [A.n[0] * k1, A.n[1] * k1, 1], q, SKYLIGHT); }
        // 通風球
        if (k % 2) continue;
        const c = at(Math.min(0.98, s + 3 / L), mid, top + rise - 0.1);
        for (let j = 0; j < 6; j++) { const [x, y] = [(j / 6) * Math.PI * 2, ((j + 1) / 6) * Math.PI * 2]; const p = (t, r, h) => [c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r, c[2] + h]; const n = [Math.cos((x + y) / 2), Math.sin((x + y) / 2), 0.1]; out.paint.add([p(x, 0.3, 0), p(y, 0.3, 0), p(y, 0.46, 0.62), p(x, 0.46, 0.62)], n, q, VENT); out.paint.add([p(x, 0.46, 0.62), p(y, 0.46, 0.62), p(0, 0, 0.98), p(0, 0, 0.98)], [n[0], n[1], 1], q, VENT); }
      }
    }
  }

  // 大樓屋頂：女兒牆、電梯機房和水塔
  function crown() {
    if (filler || plant || b.style === 'row' || b.floors < 3 || count > 24) return;
    const c = b.color ?? WHITE;
    const high = b.floors > 5 ? 1.15 : 0.8;
    for (const e of edges) {
      if (e.len < 0.3) continue;
      const q = (d, n) => out.paint.add([e.P(0, d, top), e.P(e.len, d, top), e.P(e.len, d, top + high), e.P(0, d, top + high)], n, [[0, 0], [1, 0], [1, 1], [0, 1]], c);
      q(-0.03, e.n); q(0.2, [-e.n[0], -e.n[1], 0]);
      out.paint.add([e.P(0, -0.06, top + high), e.P(e.len, -0.06, top + high), e.P(e.len, 0.24, top + high), e.P(0, 0.24, top + high)], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], CEMENT[2]);
    }
    // 機房放在最長邊往內的地方，四個角都要在屋頂裡
    const e = [...edges].sort((x, y) => y.len - x.len)[0];
    const [l, w, h] = b.floors > 5 ? [5.2, 4.4, 3.6] : [3.4, 3, 2.6];
    for (const d of [3, 5, 8]) for (const t of [0.5, 0.3, 0.7]) {
      const s = e.len * t - l / 2;
      const box = [[s, d], [s + l, d], [s + l, d + w], [s, d + w]];
      if (!box.every(([x, y]) => within(e.P(x, y, 0), pts))) continue;
      const side = (p0, p1, n) => out.paint.add([e.P(...p0, top), e.P(...p1, top), e.P(...p1, top + h), e.P(...p0, top + h)], n, [[0, 0], [1, 0], [1, 1], [0, 1]], c);
      const back = [-e.n[0], -e.n[1], 0];
      side(box[0], box[1], e.n); side(box[1], box[2], e.right); side(box[2], box[3], back); side(box[3], box[0], e.left);
      out.paint.add(box.map(([x, y]) => e.P(x, y, top + h)), [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], CEMENT[1]);
      for (const k of [0.28, 0.72]) add('tank', e.P(s + l * k, d + w / 2, top + h), 0, { rank: random(), size: 1.15 });
      return;
    }
  }
  // 街屋的側牆：有的開小窗，有的包鐵皮，有的整面掛廣告。用另一組亂數，門面的樣子才不會變
  function flank(e, s0, s1) {
    if (s1 - s0 < 3.4 || b.floors > 7) return;
    // 隔壁的房子擋到多高。不知道高度的當成兩層樓
    const hidden = (s) => { const p = e.P(s, -0.7, 0); return homes.at(p).reduce((h, q) => (q !== b.p && within(p, q) ? Math.max(h, q.top ? q.top + (q.top < 5 ? 1.6 : 0.2) : 7.5) : h), 0); };
    const cover = Math.max(...[0.1, 0.3, 0.5, 0.7, 0.9].map((t) => hidden(e.len * t)));
    if (cover > top - 2.4) return;
    const dice = seeded(Math.round(Math.abs(e.P(0, 0, 0)[0] * 37 + e.P(0, 0, 0)[1] * 61)) + 19);
    dice();
    const what = dice();
    const low = Math.max(b.floors > 1 ? FLOOR : 0.2, cover);
    if (what < 0.3) { // 防漏水包的浪板
      const c = SHEETS[Math.floor(dice() * SHEETS.length)];
      wall(out.sheet, e, 0.06, e.len - 0.06, -0.06, low + 0.1, top + 0.12, c, 1);
      out.sheet.add([e.P(0.06, -0.06, top + 0.12), e.P(e.len - 0.06, -0.06, top + 0.12), e.P(e.len - 0.06, 0.1, top + 0.12), e.P(0.06, 0.1, top + 0.12)], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], c);
      return;
    }
    let ceiling = top;
    if (what > 0.84 && e.len > 6 && b.floors > 2 && cover < top - 4.5) { // 牆面廣告
      const w = Math.min(e.len - 1.2, 10);
      board(e, e.len / 2 - w / 2, e.len / 2 + w / 2, -0.12, 0, top - 0.7 - w / 4, top - 0.7, false, book.common(false, dice, e.P(e.len / 2, 0, 0)));
      ceiling = top - 0.9 - w / 4;
    }
    const columns = Math.max(1, Math.round((s1 - s0) / 3.6));
    const col = dice() < 0.5 ? 7 : PANELS.upper[Math.floor(dice() * PANELS.upper.length)];
    const half = col === 7 ? 0.45 : 0.75;
    const heading = Math.atan2(e.n[1], e.n[0]);
    for (let i = 0; i < columns; i++) {
      const s = s0 + ((i + 0.35 + dice() * 0.3) * (s1 - s0)) / columns;
      const sure = i === columns >> 1; // 至少有一排窗，才不會整片空白
      const used = dice() < 0.85 || sure;
      for (let f = 0; f < b.floors; f++) {
        const [h0, h1, r, cool] = [f * FLOOR + 1.35, f * FLOOR + (col === 7 ? 2.25 : 2.5), dice(), dice()];
        if (!used || (r < 0.14 && !sure) || h1 > ceiling - 0.2 || h0 < cover) continue;
        panel(e, 1, col, s - half, s + half, -0.03, h0, h1);
        if (r > 0.72) add('cage', e.P(s, 0, (h0 + h1) / 2), heading, { rank: r, scale: [0.6, h1 - h0 + 0.2, half * 2 + 0.2] });
        if (cool < 0.25 && f) add('cooler', e.P(s, 0, h0 - 0.45), heading, { rank: cool * 4 });
      }
    }
    if (!small) { const s = s1 - 0.5; wall(out.cement, e, s, s + 0.11, -0.1, cover, top, CEMENT[0], 6); } // 水管
  }
  // 公寓臨路那一面真的凸出來的陽台
  function balconies(e, s0, s1) {
    if (b.look !== WALL.balcony || small || b.floors > 18 || s1 - s0 < 3) return;
    const cells = Math.max(1, Math.round((s1 - s0) / 3.2));
    const [step, deep] = [(s1 - s0) / cells, 1.05];
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const c = b.color ?? WHITE;
    for (let i = 0; i < cells; i += 2) for (let f = 1; f < b.floors; f++) {
      const [a, z, h] = [s0 + i * step + 0.12, s0 + (i + 1) * step - 0.12, FLOOR + ((f - 1) * (top - FLOOR)) / Math.max(1, b.floors - 1)];
      const [low, up] = [h + 0.02, h + 1.1];
      out.paint.add([e.P(a, -deep, low - 0.14), e.P(z, -deep, low - 0.14), e.P(z, -deep, up), e.P(a, -deep, up)], e.n, uv, c);
      out.paint.add([e.P(a, 0, low - 0.14), e.P(a, -deep, low - 0.14), e.P(a, -deep, up), e.P(a, 0, up)], e.left, uv, c);
      out.paint.add([e.P(z, -deep, low - 0.14), e.P(z, 0, low - 0.14), e.P(z, 0, up), e.P(z, -deep, up)], e.right, uv, c);
      out.paint.add([e.P(a, -deep, low - 0.14), e.P(z, -deep, low - 0.14), e.P(z, 0, low - 0.14), e.P(a, 0, low - 0.14)], [0, 0, -1], uv, CEMENT[1]);
      out.paint.add([e.P(a, -deep, up), e.P(z, -deep, up), e.P(z, -deep + 0.12, up), e.P(a, -deep + 0.12, up)], [0, 0, 1], uv, CEMENT[2]);
    }
  }

  // 學校、醫院、廟這些：維持一般外牆，門口鋪面加上大門和雨遮
  function entrance(e) {
    apron(e, 0, e.len);
    if (e === main) { const wide = Math.min(e.len * 0.6, 7); const h = Math.max(1.2, Math.min(top - wide / 8 - 0.15, 3.5 + wide / 8)); plaque(e, e.len / 2, h, wide); duty(e, h, wide / 8 + 0.1); }
    if (e.len < 12) return;
    const mid = e.len / 2;
    panel(e, 0, PANELS.ground.shop[0], mid - 2, mid + 2, -0.05, 0, 2.9);
    out.cement.add([e.P(mid - 2.8, -1.8, 3.05), e.P(mid + 2.8, -1.8, 3.05), e.P(mid + 2.8, 0, 3.05), e.P(mid - 2.8, 0, 3.05)], [0, 0, -1], [[0, 0], [1, 0], [1, 0.3], [0, 0.3]], CEMENT[2]);
    out.cement.add([e.P(mid - 2.8, -1.8, 3.3), e.P(mid + 2.8, -1.8, 3.3), e.P(mid + 2.8, 0, 3.3), e.P(mid - 2.8, 0, 3.3)], [0, 0, 1], [[0, 0], [1, 0], [1, 0.3], [0, 0.3]], CEMENT[2]);
    wall(out.cement, e, mid - 2.8, mid + 2.8, -1.8, 3.05, 3.3, CEMENT[2], 6);
  }
  // 房子到人行道之間鋪水泥，不露出泥地
  function apron(e, s0, s1) {
    if (e.street.gap > 0.6) out.cement.add([e.P(s0, -e.street.gap, -0.02), e.P(s1, -e.street.gap, -0.02), e.P(s1, 0, -0.02), e.P(s0, 0, -0.02)], [0, 0, 1], [[s0 / 3, -e.street.gap / 3], [s1 / 3, -e.street.gap / 3], [s1 / 3, 0], [s0 / 3, 0]], CEMENT[1]);
  }

  // 廠房：浪板牆、大鐵捲門
  function shed(e) {
    wall(out.sheet, e, 0, e.len, 0, -0.3, top, own, 1);
    if (e.street) apron(e, 0, e.len);
    // 屋簷下一長條採光浪板
    if (e.len > 16 && top > 5.4) wall(out.paint, e, 1.2, e.len - 1.2, -0.04, top - 1.35, top - 0.55, SKYLIGHT, 3);
    if (!e.street || e.len < 5) return;
    const doors = Math.max(1, Math.floor(e.len / 11));
    const h = Math.min(4.2, top - 0.5);
    for (let k = 0; k < doors; k++) { const mid = ((k + 0.5) * e.len) / doors; panel(e, 0, pick(PANELS.ground.shutter), mid - 1.9, mid + 1.9, -0.05, 0.02, h); if (top > 6 && e.len / doors > 8) panel(e, 1, 3, mid + 2.6, mid + 4.4, -0.05, 1.4, 2.6); }
    if (e === main) plaque(e, e.len / 2, Math.min(top - 0.7, h + 0.85), Math.min(e.len * 0.6, 5.2));
    else if (top > 4.9 && e.street.c && random() < 0.5) board(e, e.len / 2 - 2.6, e.len / 2 + 2.6, -0.14, 0, h + 0.1, Math.min(top - 0.1, h + 1.3), false, book.common(false, random, e.P(e.len / 2, 0, 0)));
  }
  function panel(e, row, col, s0, s1, d, h0, h1) {
    out.panel.picture([e.P(s0, d, h0), e.P(s1, d, h0), e.P(s1, d, h1), e.P(s0, d, h1)], e.n, panelCell(row, col), row ? (late() < 0.42 ? [LIT, COOL, DIM][Math.floor(late() * 3)] : WHITE) : PANELS.ground.shop.includes(col) ? LIT : PANELS.ground.half.includes(col) ? DIM : WHITE);
  }
  // 招牌：side 是伸出牆面的直式，兩面都有字；否則貼在牆面上
  function board(e, s0, s1, d0, d1, h0, h1, side, cell) {
    const { P } = e;
    const m = 0.004;
    const face = [cell[0] + m, cell[1] + m / 2, cell[2] - m, cell[3] - m / 2];
    const [x, y] = [cell[0] + 0.004, cell[1] + 0.001];
    const edge = [[x, y], [x + 0.002, y], [x + 0.002, y + 0.001], [x, y + 0.001]];
    const ends = [[P(s0, d1, h0), P(s0, d0, h0), P(s0, d0, h1), P(s0, d1, h1)], [P(s1, d0, h0), P(s1, d1, h0), P(s1, d1, h1), P(s1, d0, h1)]];
    const middle = [P(s0, d0, h0), P(s1, d0, h0), P(s1, d0, h1), P(s0, d0, h1)];
    if (side) { out.sign.picture(ends[0], e.left, face); out.sign.picture(ends[1], e.right, face); out.sign.add(middle, e.n, edge, WHITE); } else { out.sign.picture(middle, e.n, face); out.sign.add(ends[0], e.left, edge, WHITE); out.sign.add(ends[1], e.right, edge, WHITE); }
    out.sign.add([P(s0, d0, h0), P(s1, d0, h0), P(s1, d1, h0), P(s0, d1, h0)], [0, 0, -1], edge, WHITE);
  }

  // 臨路的一面：長排建物切成一間一間，每間有自己的門面
  // 一面牆切成幾間
  function units(e) { return !filler && e.len > 8.4 ? Math.round(e.len / 5.2) : 1; }
  // 地圖資料標了店家的，分給最近的那一間門面；每間一家
  function openShops() {
    const spots = plant || civic ? [] : edges.flatMap((e) => (e.street ? Array.from({ length: units(e) }, (_, k) => ({ e, k, p: e.P(((k + 0.5) * e.len) / units(e), 0, 0) })) : []));
    for (const [x, y, kind] of b.shops ?? []) {
      let best = null;
      for (const s of spots) { if (s.e.shops?.[s.k] || !SHOP_SIGNS[kind]) continue; const d = Math.hypot(s.p[0] - x, s.p[1] - y); if (!best || d < best.d) best = { d, s }; }
      if (best && best.d < 30) (best.s.e.shops ??= {})[best.s.k] = kind;
    }
  }
  function front(e, lo, hi) {
    const split = !filler && e.len > 8.4;
    const n = units(e);
    const w = e.len / n;
    for (let k = 0; k < n; k++) unit(e, k * w, w, Math.max(k * w, lo), Math.min((k + 1) * w, hi), b.style === 'row' && split, e === main && k === n >> 1, e.shops?.[k]);
  }
  function unit(e, s0, width, lo, hi, row, named, shop) {
    // 這家店的直式和橫式招牌；店面太窄掛不了橫式的，就挑有直式的
    const brands = shop ? SHOP_SIGNS[shop].filter((v) => (width > 2.4 && top > 2.9 ? v[1] >= 0 : v[0] >= 0)) : [];
    const brand = brands.length ? book.brand(brands, Math.floor(random() * brands.length), e.P(s0 + width / 2, 0, 0)) : null;
    const { street, back } = e;
    const busy = street.c ? 1 : 0.35;
    const color = row ? pick(TILE_COLORS) : own;
    const s1 = s0 + width;
    const heading = Math.atan2(e.n[1], e.n[0]);
    const prop = (kind, s, d, h, options) => add(kind, e.P(s, d, h), heading, { rank: random(), ...options });
    const tall = b.floors > 6;
    if (tall) { windows(e, s0, s1, FLOOR, top, b.floors - 1); balconies(e, s0, s1); } else wall(out.tile, e, s0, s1, 0, FLOOR, top, color, TILE);
    const strip = (d0, d1, h, up, c, unit) => out.cement.add([e.P(s0, d0, h), e.P(s1, d0, h), e.P(s1, d1, h), e.P(s0, d1, h)], [0, 0, up], [[s0 / unit, d0 / unit], [s1 / unit, d0 / unit], [s1 / unit, d1 / unit], [s0 / unit, d1 / unit]], c);
    // 騎樓：柱子、天花板、墊高的地坪
    if (back) {
      strip(0, back, FLOOR, -1, CEMENT[2], 6);
      strip(0, back, 0.12, 1, CEMENT[1], 3);
      wall(out.cement, e, s0, s1, 0, -0.3, 0.12, CEMENT[1], 6);
      const [near, far, size] = [0.02, 0.5, 0.44];
      for (const s of width > 9 ? [s0, s0 + width / 2 - 0.22, s1 - size] : [s0, s1 - size]) {
        const side = (d0, d1, a, z, n) => out.tile.add([e.P(a, d0, 0.1), e.P(z, d1, 0.1), e.P(z, d1, FLOOR), e.P(a, d0, FLOOR)], n, [[0, 0], [size / TILE, 0], [size / TILE, 2.7], [0, 2.7]], color);
        side(near, near, s, s + size, e.n); side(near, far, s, s, e.left); side(near, far, s + size, s + size, e.right); side(far, far, s, s + size, [-e.n[0], -e.n[1], 0]);
      }
    }
    // 一樓門面
    wall(out.cement, e, lo, hi, back, -0.3, FLOOR, bare, 6);
    const clear = hi - lo;
    const bays = clear < 2 ? 0 : Math.max(width > 4 ? 2 : 1, Math.round(clear / 3.1));
    const bay = clear / (bays || 1);
    const open = random() < 0.55 * busy || Boolean(shop);
    if (open && bays) add('spill', e.P((lo + hi) / 2, -1.5, 0), heading, { rank: 0 });
    const [fronts, closed] = [[], []]; // 等招牌挑好，再決定開不開門、店裡的樣子
    for (let i = 0; i < bays; i++) {
      const garage = shop === 'moto' || shop === 'car';
      const kind = shop && (i === 0 || shop === 'store') ? (garage ? 'half' : 'shop') : i === bays - 1 && bays > (street.c ? 2 : 1) && random() < 0.6 ? 'door' : open ? (random() < 0.75 ? 'shop' : 'half') : 'shutter';
      const w = kind === 'door' ? Math.min(1.5, bay - 0.4) : bay - 0.36;
      const mid = lo + (i + 0.5) * bay;
      const col = pick(PANELS.ground[kind]);
      if (kind === 'shop' || (shop && kind === 'half')) fronts.push([mid - w / 2, mid + w / 2]); else if (kind === 'shutter') closed.push([mid - w / 2, mid + w / 2, col]); else panel(e, 0, col, mid - w / 2, mid + w / 2, back - 0.05, 0.12, kind === 'door' ? 2.4 : 2.85);
    }
    apron(e, s0, s1);
    const wanted = width > 3.4 && b.floors > 1 && (random() < 0.6 * busy || named) && (named || !b.duty);
    const banner = wanted ? Math.min(width - 0.6, 4.6) : shop && width > 2.4 && top > 2.9 ? Math.min(width - 0.3, 4.6) : 0;
    const middle = (s0 + s1) / 2;
    // 樓上的窗戶、鐵窗、雨遮和冷氣
    if (!tall) {
      const cage = random();
      const awning = random() < 0.45 ? pick(SHEETS) : null;
      const style = Math.floor(random() * PANELS.upper.length);
      const columns = Math.max(width > 4 ? 2 : 1, Math.round(width / 3.1));
      const step = width / columns;
      for (let f = 1; f < b.floors; f++) for (let i = 0; i < columns; i++) {
        const mid = s0 + (i + 0.5) * step;
        const w = Math.min(2.2, step - 0.7) / 2;
        const [h0, h1] = [f * FLOOR + 1.05, f * FLOOR + 2.6];
        if (h1 > top - 0.15) continue;
        panel(e, 1, random() < 0.8 ? PANELS.upper[style] : pick(PANELS.upper), mid - w, mid + w, -0.03, h0, h1);
        const caged = random() < cage;
        if (caged) prop('cage', mid, 0, (h0 + h1) / 2 - 0.05, { scale: [1, 1.75, w * 2 + 0.24] });
        if (awning && !caged) out.sheet.add([e.P(mid - w - 0.15, -0.75, h1 + 0.02), e.P(mid + w + 0.15, -0.75, h1 + 0.02), e.P(mid + w + 0.15, 0, h1 + 0.36), e.P(mid - w - 0.15, 0, h1 + 0.36)], [e.n[0] * 0.4, e.n[1] * 0.4, 0.9], [[0, 0], [w * 2, 0], [w * 2, 1], [0, 1]], awning);
        if (random() < 0.42 && !(f === 1 && Math.abs(mid - middle) < banner / 2 + 1.3)) prop('cooler', mid + (random() < 0.5 ? -1 : 1) * Math.max(0.2, w - 0.45), caged ? -0.02 : 0, h0 - (caged ? 0.75 : 0.42), {});
      }
      if (!small) { // 落水管
        const pipe = (a, z, d0, d1, n) => out.cement.add([e.P(a, d0, 0.1), e.P(z, d1, 0.1), e.P(z, d1, top), e.P(a, d0, top)], n, [[0, 0], [0.02, 0], [0.02, top / 6], [0, top / 6]], CEMENT[0]);
        pipe(s1 - 0.16, s1 - 0.05, -0.1, -0.1, e.n); pipe(s1 - 0.16, s1 - 0.16, 0, -0.1, e.left); pipe(s1 - 0.05, s1 - 0.05, -0.1, 0, e.right);
      }
    }
    roof(e, s0, width);
    book.last = null;
    if (b.floors > 1 && (random() < 0.68 * busy || shop)) {
      const high = Math.min(top - FLOOR - 0.7, 2.6 + random() * 1.8);
      const s = random() < 0.5 ? s0 + 0.12 : s1 - 0.32;
      if (high > 1.4 && !b.duty && !(brand && brand[0] < 0)) board(e, s, s + 0.2, -1.05, -0.12, FLOOR + 0.55, FLOOR + 0.55 + high, true, brand ? tallCell(brand[0]) : book.common(true, random, e.P(s, 0, 0)));
    }
    if (shop === 'store' && !named) storeBand(e, s0, s1);
    if (named) { const h = Math.min(top - 0.5, FLOOR + 0.2); const wide = banner || Math.min(width - 0.3, 3.4); plaque(e, middle, h, wide); duty(e, h, wide / 8 + 0.06); } else if (banner) board(e, middle - banner / 2, middle + banner / 2, -0.16, 0, Math.min(FLOOR - 0.35, top - 0.95), Math.min(FLOOR + 0.72, top + 0.12), false, brand ? wideCell(Math.max(0, brand[1])) : book.common(false, random, e.P(middle, 0, 0)));
    // 掛了招牌的店大多開著，第二個門洞有一半機會拉下鐵捲門
    const dice = Math.abs(Math.sin(e.P(s0, 0, 0)[0] * 3.7 + e.P(s0, 0, 0)[1] * 9.1)) * 1000;
    const wake = book.last && !fronts.length && dice % 1 < (street.c ? 0.85 : 0.6);
    for (const [i, [a, z, col]] of closed.entries()) if (wake && (i === 0 || (dice * 7) % 1 < 0.5)) fronts.push([a, z]); else panel(e, 0, col, a, z, back - 0.05, 0.12, 2.85);
    if (wake) add('spill', e.P((lo + hi) / 2, -1.5, 0), heading, { rank: 0 });
    // 店裡的樣子照招牌的行業；沒有招牌的是住家客廳或老店
    const trade = shop || book.last ? tradeOf(book.last, shop) : named ? 'clinic' : ['home', 'home', 'dry', 'ware'][Math.floor(Math.abs(e.P(s0, 0, 0)[0] * 7)) % 4];
    for (const [a, z] of fronts) out.panel.picture([e.P(a, back - 0.05, 0.12), e.P(z, back - 0.05, 0.12), e.P(z, back - 0.05, 2.85), e.P(a, back - 0.05, 2.85)], e.n, tradeCell(trade), INSIDE);
    // 門口的盆栽和佔位子的三角錐
    if (!named && bays) {
      const [what, side] = [late(), late() < 0.5];
      if (what < 0.2) prop('pots', side ? lo + 0.75 : hi - 0.75, back ? back - 0.42 : -0.4, back ? 0.12 : 0, {});
      else if (what < 0.28 && !back && street.gap > 1.5 && width > 3.4) for (const s of [s0 + 0.5, s1 - 0.5]) prop('cone', s, -1.05, 0, {});
    }
    // 停放的機車：人行道夠寬就停在門口，否則停進騎樓
    const roomy = street.gap > 3.2;
    if (random() < 0.75 && (roomy || back)) {
      const n = 2 + Math.floor(random() * Math.max(1, width / 1.5));
      const start = 0.8 + random() * 1.2;
      for (let i = 0; i < n && start + i * 0.82 < width - 0.7; i++) {
        if (random() < 0.18) continue;
        prop('scooter', s0 + start + i * 0.82, roomy ? -1.35 : 1.5, roomy ? 0.02 : 0.12, { turn: (random() < 0.85 ? Math.PI : 0) + (random() - 0.5) * 0.2, lean: 0.12, color: Math.floor(random() * 8) });
      }
    }
  }
  // 便利商店：整間店寬的色帶
  function storeBand(e, s0, s1) {
    const [h, d] = [Math.min(FLOOR + 0.185, top - 0.41), -0.1];
    for (const [low, high, c] of [[-0.56, 0.56, BAND[0]], [-0.66, -0.56, BAND[1]]]) out.paint.add([e.P(s0 + 0.04, d, h + low), e.P(s1 - 0.04, d, h + low), e.P(s1 - 0.04, d, h + high), e.P(s0 + 0.04, d, h + high)], e.n, [[0, 0], [1, 0], [1, 1], [0, 1]], c);
  }
  // 屋頂的鐵皮加蓋和水塔。只有方正的房子才加蓋
  function roof(e, s0, width) {
    if (!square || b.floors > 6 || edges.find((x) => x.street) !== e) return;
    const depth = edges[(edges.indexOf(e) + 1) % 4].len;
    const { P } = e;
    if (random() < 0.55 && depth > 7 && width > 3.2 && width < 15) {
      const c = pick(SHEETS);
      const [d0, d1, h0, h1] = [1.2 + random() * 1.6, depth - 0.4, top + 2.7, top + 2.1];
      const [a, z] = [s0 + 0.15, s0 + width - 0.15];
      const side = (s, n) => out.sheet.add([P(s, d0, top), P(s, d1, top), P(s, d1, h1), P(s, d0, h0)], n, [[0, 0], [d1 - d0, 0], [d1 - d0, 2], [0, 2.6]], c);
      side(a, e.left); side(z, e.right);
      out.sheet.add([P(a, d0, top), P(z, d0, top), P(z, d0, h0), P(a, d0, h0)], e.n, [[0, 0], [z - a, 0], [z - a, 2.6], [0, 2.6]], c);
      out.sheet.add([P(a - 0.1, d0 - 0.6, h0 + 0.05), P(z + 0.1, d0 - 0.6, h0 + 0.05), P(z + 0.1, d1 + 0.2, h1 + 0.02), P(a - 0.1, d1 + 0.2, h1 + 0.02)], [0, 0, 1], [[0, 0], [z - a, 0], [z - a, 8], [0, 8]], c);
      const bays = Math.max(1, Math.round(width / 3.1));
      for (let i = 0; i < bays; i++) if (random() < 0.7) { const mid = s0 + ((i + 0.5) * width) / bays; panel(e, 1, 7, mid - 0.6, mid + 0.6, d0 - 0.03, top + 0.9, top + 1.9); }
      if (random() < 0.6 && depth > 9) add('tank', P(s0 + width * (0.3 + random() * 0.4), d0 + 2.2, h0 - 0.12), 0, { rank: random() });
    } else if (depth > 4 && width > 2.6) for (let i = 0; i < (width > 5 && random() < 0.4 ? 2 : 1); i++) add('tank', P(s0 + Math.min(width - 1, 1.2 + i * 1.7 + random() * Math.max(0, width - 3)), 1.4 + random() * 1.4, top), 0, { rank: random() });
  }
}
