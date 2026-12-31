// 台南街景：騎樓、鐵捲門、磁磚牆、鐵窗、冷氣、水塔、鐵皮加蓋、招牌，以及電線桿、路燈、行道樹和停放的機車。
// 位置和樣式是示意，不是實景。只改外觀；碰撞仍照原本的房屋外框。
import * as THREE from 'three';
import { bars, cement, corrugated, leaves, panels, PANELS, signs, SIGNS, tallCell, tileWall, wideCell } from './facades.js';
import { to3 } from './geometry.js';
import { pairs } from './tiles.js';
import { at, fuse, rod, roundBox, scooterParts } from './shapes.js';
import { finish, grounded, seeded } from './textures.js';

// 目前只做嘉藥校門附近的樣板段
export const SAMPLE_M = 330;
const FLOOR = 3.3;
const ARCADE_M = 2.8; // 騎樓深度
const TILE_COLORS = [0xe6dfd0, 0xcdb7a3, 0xb9c4c0, 0xd9c7c0, 0x9d5f4c, 0xcfd3d4, 0xb8a98c, 0x8d9b97, 0xe9e4da].map((c) => new THREE.Color(c));
const CEMENT = [0xc9c5bb, 0xb5b2aa, 0xd4cec0].map((c) => new THREE.Color(c));
const SHEETS = [0x3f6f93, 0x4c7f63, 0x9aa1a3, 0xa8a492, 0x8c4a38].map((c) => new THREE.Color(c));
const WHITE = new THREE.Color(0xffffff);

// 一張張四邊形，累積後變成一個網格
class Quads {
  constructor(origin) { Object.assign(this, { origin, pos: [], nor: [], uv: [], col: [] }); }

  // 四個角 [x, y, h]，從左下開始逆時針；n 是朝外的方向
  add(corners, n, uvs, color) {
    const [nx, ny, nh] = n;
    const p = corners.map((c) => to3(c[0] - this.origin[0], c[1] - this.origin[1], c[2]));
    const normal = to3(nx, ny, nh);
    const e1 = p[1].map((v, i) => v - p[0][i]);
    const e2 = p[2].map((v, i) => v - p[0][i]);
    const facing = (e1[1] * e2[2] - e1[2] * e2[1]) * normal[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * normal[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * normal[2];
    for (const k of facing > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { this.pos.push(...p[k]); this.nor.push(...normal); this.uv.push(...uvs[k]); this.col.push(color.r, color.g, color.b); }
  }

  // 貼上圖集裡的一格，[左, 下, 右, 上]。從外面看文字一定是正的
  picture(corners, n, [x0, y0, x1, y1], color = WHITE) {
    const mirrored = (corners[1][0] - corners[0][0]) * -n[1] + (corners[1][1] - corners[0][1]) * n[0] < 0;
    const [l, r] = mirrored ? [x1, x0] : [x0, x1];
    this.add(corners, n, [[l, y0], [r, y0], [r, y1], [l, y1]], color);
  }

  mesh(material, { cast = true } = {}) {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    for (const [name, data, size] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['color', this.col, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    const m = new THREE.Mesh(g, material);
    m.position.set(...to3(...this.origin));
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  }
}

// ---------- 材質 ----------
let looks = null;
export function streetLooks(small) {
  if (looks) return looks;
  const wide = small ? 1024 : 2048;
  const { map, shine } = panels(wide);
  const wall = tileWall(256);
  const plain = cement(256);
  const sheet = corrugated();
  const own = (material) => grounded(material);
  looks = {
    tile: own(finish.add(new THREE.MeshStandardMaterial({ map: wall, vertexColors: true, roughness: 0.42, metalness: 0 }), 0.35)),
    cement: own(new THREE.MeshLambertMaterial({ map: plain, vertexColors: true })),
    panel: finish.add(new THREE.MeshStandardMaterial({ map, roughnessMap: shine, metalnessMap: shine, vertexColors: true, roughness: 1, metalness: 1 }), 0.75),
    sheet: finish.add(new THREE.MeshStandardMaterial({ map: sheet, vertexColors: true, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }), 0.5),
    sign: finish.add(new THREE.MeshStandardMaterial({ map: signs(wide), vertexColors: true, roughness: 0.35, metalness: 0 }), 0.35),
    wire: new THREE.LineBasicMaterial({ color: 0x23272a }),
  };
  return looks;
}

// ---------- 一棟街屋 ----------
function house(b, out, add, roomy) {
  const [f0, f1, b1, b0] = pairs(b.p);
  const width = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]);
  const u = [(f1[0] - f0[0]) / width, (f1[1] - f0[1]) / width];
  const depthRaw = [(b0[0] + b1[0] - f0[0] - f1[0]) / 2, (b0[1] + b1[1] - f0[1] - f1[1]) / 2];
  const depth = Math.hypot(...depthRaw);
  const inward = depthRaw.map((v) => v / depth);
  const front = [-inward[0], -inward[1], 0];
  const left = [-u[0], -u[1], 0];
  const right = [u[0], u[1], 0];
  // s 沿著門面、d 往屋內、h 高度
  const P = (s, d, h) => [f0[0] + u[0] * s + inward[0] * d, f0[1] + u[1] * s + inward[1] * d, h];
  const random = seeded(Math.round(Math.abs(f0[0] * 73 + f0[1] * 179)) + 7);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const color = pick(TILE_COLORS);
  const bare = pick(CEMENT);
  const top = b.v * FLOOR + 0.9;
  const arcade = depth > 6 && random() < 0.85;
  const back = arcade ? ARCADE_M : 0;
  const TILE = 1.2;
  const wall = (list, s0, d0, s1, d1, h0, h1, n, c, unit = TILE) => {
    const len = Math.hypot(s1 - s0, d1 - d0) / unit;
    list.add([P(s0, d0, h0), P(s1, d1, h0), P(s1, d1, h1), P(s0, d0, h1)], n, [[0, h0 / unit], [len, h0 / unit], [len, h1 / unit], [0, h1 / unit]], c);
  };
  const block = (list, s0, s1, d0, d1, h0, h1, c, unit) => {
    wall(list, s0, d0, s1, d0, h0, h1, front, c, unit); wall(list, s0, d0, s0, d1, h0, h1, left, c, unit); wall(list, s1, d0, s1, d1, h0, h1, right, c, unit); wall(list, s0, d1, s1, d1, h0, h1, [...inward, 0], c, unit);
    flat(list, s0, s1, d0, d1, h1, 1, c, unit); flat(list, s0, s1, d0, d1, h0, -1, c, unit);
  };
  const flat = (list, s0, s1, d0, d1, h, up, c, unit = 6) => list.add([P(s0, d0, h), P(s1, d0, h), P(s1, d1, h), P(s0, d1, h)], [0, 0, up], [[s0 / unit, d0 / unit], [s1 / unit, d0 / unit], [s1 / unit, d1 / unit], [s0 / unit, d1 / unit]], c);
  const panel = (row, col, s0, s1, d, h0, h1) => { const [x, y] = [col / PANELS.cols, 1 - (row + 1) / 2]; const e = 0.003; out.panel.picture([P(s0, d, h0), P(s1, d, h0), P(s1, d, h1), P(s0, d, h1)], front, [x + e, y + e, x + 1 / PANELS.cols - e, y + 0.5 - e]); };
  const prop = (kind, s, d, h, options) => add(kind, P(s, d, h), Math.atan2(front[1], front[0]), { rank: random(), ...options });

  // 樓上：正面貼磁磚，側面和背面是水泥
  wall(out.tile, 0, 0, width, 0, FLOOR, top, front, color);
  for (const [s, n] of [[0, left], [width, right]]) { wall(out.cement, s, 0, s, depth, FLOOR, top, n, bare, 6); wall(out.cement, s, back, s, depth, -0.3, FLOOR, n, bare, 6); }
  wall(out.cement, 0, depth, width, depth, -0.3, top, [...inward, 0], bare, 6);
  flat(out.cement, 0, width, 0, depth, top, 1, bare);
  // 騎樓：柱子、天花板、墊高的地坪
  if (arcade) {
    flat(out.cement, 0, width, 0, back, FLOOR, -1, CEMENT[2]);
    flat(out.cement, 0, width, 0, back, 0.12, 1, CEMENT[1], 3);
    wall(out.cement, 0, 0, width, 0, -0.3, 0.12, front, CEMENT[1], 6);
    for (const s of width > 9 ? [0, width / 2 - 0.22, width - 0.44] : [0, width - 0.44]) block(out.tile, s, s + 0.44, 0.02, 0.5, 0.1, FLOOR, color, TILE);
  }
  // 一樓門面
  wall(out.cement, 0, back, width, back, -0.3, FLOOR, front, bare, 6);
  const bays = Math.max(2, Math.round(width / 3.1));
  const bay = width / bays;
  const open = random() < 0.55;
  for (let i = 0; i < bays; i++) {
    const kind = i === bays - 1 && bays > 2 && random() < 0.6 ? 'door' : open ? (random() < 0.75 ? 'shop' : 'half') : 'shutter';
    const w = kind === 'door' ? Math.min(1.5, bay - 0.4) : bay - 0.36;
    panel(0, pick(PANELS.ground[kind]), (i + 0.5) * bay - w / 2, (i + 0.5) * bay + w / 2, back - 0.05, 0.12, kind === 'door' ? 2.4 : 2.85);
  }
  // 騎樓外到人行道之間鋪水泥，不露出泥地
  flat(out.cement, 0, width, -2.6, 0, -0.02, 1, CEMENT[1], 3);
  const banner = random() < 0.6 ? Math.min(width - 0.8, 4.6) : 0;
  // 樓上的窗戶、鐵窗、雨遮和冷氣
  const cage = random();
  const awning = random() < 0.45 ? pick(SHEETS) : null;
  const style = Math.floor(random() * PANELS.upper.length);
  for (let f = 1; f < b.v; f++) for (let i = 0; i < bays; i++) {
    const mid = (i + 0.5) * bay;
    const w = Math.min(2.2, bay - 0.7) / 2;
    const [h0, h1] = [f * FLOOR + 1.05, f * FLOOR + 2.6];
    panel(1, random() < 0.8 ? PANELS.upper[style] : pick(PANELS.upper), mid - w, mid + w, -0.03, h0, h1);
    const caged = random() < cage;
    if (caged) prop('cage', mid, 0, (h0 + h1) / 2 - 0.05, { scale: [1, 1.75, w * 2 + 0.24] });
    if (awning && !caged) out.sheet.add([P(mid - w - 0.15, -0.75, h1 + 0.02), P(mid + w + 0.15, -0.75, h1 + 0.02), P(mid + w + 0.15, 0, h1 + 0.36), P(mid - w - 0.15, 0, h1 + 0.36)], [front[0] * 0.4, front[1] * 0.4, 0.9], [[0, 0], [w * 2, 0], [w * 2, 1], [0, 1]], awning);
    if (random() < 0.42 && !(f === 1 && Math.abs(mid - width / 2) < banner / 2 + 1.3)) prop('cooler', mid + (random() < 0.5 ? -1 : 1) * Math.max(0.2, w - 0.45), caged ? -0.02 : 0, h0 - (caged ? 0.75 : 0.42), {});
  }
  // 落水管
  block(out.cement, width - 0.16, width - 0.05, -0.1, 0, 0.1, top, CEMENT[0], 6);

  // 屋頂：鐵皮加蓋、水塔、女兒牆
  if (random() < 0.55 && depth > 7) {
    const c = pick(SHEETS);
    const [d0, d1, h0, h1] = [1.2 + random() * 1.6, depth - 0.4, top + 2.7, top + 2.1];
    const [s0, s1] = [0.15, width - 0.15];
    const side = (s, n) => out.sheet.add([P(s, d0, top), P(s, d1, top), P(s, d1, h1), P(s, d0, h0)], n, [[0, 0], [d1 - d0, 0], [d1 - d0, 2], [0, 2.6]], c);
    side(s0, left); side(s1, right);
    out.sheet.add([P(s0, d0, top), P(s1, d0, top), P(s1, d0, h0), P(s0, d0, h0)], front, [[0, 0], [s1 - s0, 0], [s1 - s0, 2.6], [0, 2.6]], c);
    out.sheet.add([P(s0 - 0.25, d0 - 0.6, h0 + 0.05), P(s1 + 0.25, d0 - 0.6, h0 + 0.05), P(s1 + 0.25, d1 + 0.2, h1 + 0.02), P(s0 - 0.25, d1 + 0.2, h1 + 0.02)], [0, 0, 1], [[0, 0], [s1 - s0, 0], [s1 - s0, 8], [0, 8]], c);
    for (let i = 0; i < bays; i++) if (random() < 0.7) panel(1, 7, (i + 0.5) * bay - 0.6, (i + 0.5) * bay + 0.6, d0 - 0.03, top + 0.9, top + 1.9);
    if (random() < 0.6) prop('tank', width * (0.25 + random() * 0.5), d0 + 2.2, h0 - 0.12, {});
  } else for (let i = 0; i < (random() < 0.4 ? 2 : 1); i++) prop('tank', Math.min(width - 1, 1.2 + i * 1.7 + random() * 2), 1.4 + random() * 1.4, top, {});

  // 招牌：直式伸出牆面，橫式在騎樓上方
  const board = (list, s0, s1, d0, d1, h0, h1, face, cell) => {
    const e = 0.004;
    const inner = [cell[0] + e, cell[1] + e, cell[2] - e, cell[3] - e];
    const edge = [[cell[0] + 0.01, cell[1] + 0.002], [cell[0] + 0.012, cell[1] + 0.002], [cell[0] + 0.012, cell[1] + 0.004], [cell[0] + 0.01, cell[1] + 0.004]];
    if (face === 'side') {
      // 兩面都有字，從任一方向看都是正的
      list.picture([P(s0, d1, h0), P(s0, d0, h0), P(s0, d0, h1), P(s0, d1, h1)], left, inner);
      list.picture([P(s1, d0, h0), P(s1, d1, h0), P(s1, d1, h1), P(s1, d0, h1)], right, inner);
      list.add([P(s0, d0, h0), P(s1, d0, h0), P(s1, d0, h1), P(s0, d0, h1)], front, edge, WHITE);
    } else {
      list.picture([P(s0, d0, h0), P(s1, d0, h0), P(s1, d0, h1), P(s0, d0, h1)], front, inner);
      list.add([P(s0, d0, h0), P(s0, d1, h0), P(s0, d1, h1), P(s0, d0, h1)], left, edge, WHITE);
      list.add([P(s1, d0, h0), P(s1, d1, h0), P(s1, d1, h1), P(s1, d0, h1)], right, edge, WHITE);
    }
    list.add([P(s0, d0, h1), P(s1, d0, h1), P(s1, d1, h1), P(s0, d1, h1)], [0, 0, 1], edge, WHITE);
    list.add([P(s0, d0, h0), P(s1, d0, h0), P(s1, d1, h0), P(s0, d1, h0)], [0, 0, -1], edge, WHITE);
  };
  if (random() < 0.68) {
    const high = Math.min(top - FLOOR - 0.7, 2.6 + random() * 1.8);
    const s = random() < 0.5 ? 0.12 : width - 0.32;
    board(out.sign, s, s + 0.2, -1.05, -0.12, FLOOR + 0.55, FLOOR + 0.55 + high, 'side', tallCell(Math.floor(random() * SIGNS.tall)));
  }
  if (banner) {
    const w = banner;
    const s = (width - w) / 2;
    board(out.sign, s, s + w, -0.16, 0, FLOOR - 0.35, FLOOR + 0.72, 'front', wideCell(Math.floor(random() * SIGNS.wide)));
  }

  // 停放的機車：人行道夠寬就停在門口，否則停進騎樓
  if (random() < 0.75 && (roomy || arcade)) {
    const n = 2 + Math.floor(random() * Math.max(1, width / 1.5));
    const start = 0.8 + random() * 1.2;
    for (let i = 0; i < n && start + i * 0.82 < width - 0.7; i++) {
      if (random() < 0.18) continue;
      const turn = random() < 0.85 ? Math.PI : 0;
      add('scooter', P(start + i * 0.82, roomy ? -1.35 : 1.5, roomy ? 0.02 : 0.12), Math.atan2(front[1], front[0]) + turn + (random() - 0.5) * 0.2, { rank: random(), lean: 0.12, color: Math.floor(random() * 8) });
    }
  }
}

// ---------- 路邊 ----------
const gap2 = (p, a, b) => { const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return (p[0] - a[0] - dx * t) ** 2 + (p[1] - a[1] - dy * t) ** 2; };
const halfOf = (r) => r.l * 1.5 + 0.5;
function roadside(data, inside, add, wires) {
  const segs = [];
  for (const r of data.roads) { const p = pairs(r.p); for (let i = 1; i < p.length; i++) segs.push({ r, a: p[i - 1], b: p[i], half: halfOf(r) }); }
  const homes = [...data.buildings.filter((b) => b.k !== 'roof'), ...data.filler].map((b) => pairs(b.p));
  // 離每條路的路面、每棟房子和號誌桿都要有距離
  const free = (p, room, wall = 0.7) => segs.every((s) => gap2(p, s.a, s.b) > (s.half + room) ** 2) && homes.every((h) => h.every((q, i) => gap2(p, q, h[(i + 1) % h.length]) > wall ** 2)) && data.signals.every((g) => Math.hypot(g.pole[0] - p[0], g.pole[1] - p[1]) > 3.5);
  for (const r of data.roads) {
    if (r.z || (!r.c && r.l < 2)) continue;
    const pts = pairs(r.p);
    const half = halfOf(r);
    const random = seeded(Math.round(Math.abs(pts[0][0] * 31 + pts[0][1] * 57)) + 3);
    for (const side of [1, -1]) {
      let s = 6;
      let from = 0;
      let last = null;
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1], pts[i]];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
        const heading = Math.atan2(d[1], d[0]);
        for (; s < from + len; s += 6) {
          const step = Math.round(s / 6);
          const spot = (out) => [a[0] + d[0] * (s - from) - d[1] * side * out, a[1] + d[1] * (s - from) + d[0] * side * out];
          if (step % 6 === 1) {
            // 一側電線桿、一側路燈
            const p = spot(half + 0.65);
            if (!inside(p) || !free(p, 0.45, 0.5)) { last = null; continue; }
            if (side === 1) { add('pole', [...p, 0], heading, { rank: 0 }); if (last && Math.hypot(last[0] - p[0], last[1] - p[1]) < 48) wires.push([last, p, d]); last = p; } else add('lamp', [...p, 0], heading + Math.PI / 2, { rank: 0 });
          } else if (r.c === 2 && step % 4 === 3) {
            const p = spot(half + 1.25);
            // 路口前後不種樹，才不會擋住紅綠燈
            if (inside(p) && free(p, 0.9, 1.6) && data.signals.every((g) => Math.hypot(g.pole[0] - p[0], g.pole[1] - p[1]) > 28)) add('tree', [...p, 0], random() * 7, { rank: random(), size: 0.78 + random() * 0.3 });
          }
        }
        from += len;
      }
    }
  }
}
// 電線：三條，中間微微下垂
function wireMesh(wires, origin, material) {
  if (!wires.length) return null;
  const pos = [];
  for (const [a, b, d] of wires) for (const [off, h] of [[-0.7, 8.7], [0, 8.75], [0.7, 8.7], [0.12, 7.1]]) {
    let last = null;
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const p = to3(a[0] + (b[0] - a[0]) * t - d[1] * off - origin[0], a[1] + (b[1] - a[1]) * t + d[0] * off - origin[1], h - (1 - (2 * t - 1) ** 2) * 0.55);
      if (last) pos.push(...last, ...p);
      last = p;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.LineSegments(g, material);
  m.position.set(...to3(...origin));
  return m;
}

// 建一個分塊的街景。回傳網格和要重複擺放的物件；分段執行，開車時才不會卡
export function* buildStreet({ filler, data, origin, inside, small }) {
  const look = streetLooks(small);
  const out = Object.fromEntries(['tile', 'cement', 'panel', 'sheet', 'sign'].map((k) => [k, new Quads(origin)]));
  const props = [];
  const add = (kind, p, heading, options) => props.push({ kind, p, heading, ...options });
  const roads = data.roads.map((r) => ({ pts: pairs(r.p), half: halfOf(r) }));
  for (const [n, b] of filler.entries()) {
    const [f0, f1] = pairs(b.p);
    const mid = [(f0[0] + f1[0]) / 2, (f0[1] + f1[1]) / 2];
    const room = Math.min(...roads.flatMap(({ pts, half }) => pts.slice(1).map((p, i) => Math.sqrt(gap2(mid, pts[i], p)) - half)));
    house(b, out, add, room > 3.2);
    if (n % 6 === 5) yield;
  }
  const wires = [];
  roadside(data, inside, add, wires);
  yield;
  const meshes = Object.entries(out).map(([k, q]) => q.mesh(look[k], { cast: k !== 'panel' })).filter(Boolean);
  const lines = wireMesh(wires, origin, look.wire);
  if (lines) meshes.push(lines);
  return { meshes, props };
}

// ---------- 重複的物件 ----------
const SCOOTER = [0x9fb3bd, 0xd8d4c8, 0x2c3236, 0x7d1f22, 0x2f5a73, 0xc7b38a, 0x4d6b57, 0xb9c0c4].map((c) => new THREE.Color(c));
function foliage() {
  const random = seeded(71);
  const parts = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < 46; i++) {
    const [a, t] = [random() * 7, Math.acos(1 - random() * 1.55)];
    v.set(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a));
    const r = 0.62 + random() * 0.38;
    const g = at(new THREE.PlaneGeometry(1.75, 1.75), v.x * 1.9 * r, 4.35 + v.y * 1.35 * r, v.z * 1.9 * r, { rx: random() * 7, ry: random() * 7 });
    // 法線一律朝外，整棵樹的明暗才會柔和
    const n = g.attributes.normal;
    for (let k = 0; k < 4; k++) n.setXYZ(k, v.x * 0.8, v.y * 0.8 + 0.35, v.z * 0.8);
    parts.push([g, 0xffffff]);
  }
  return fuse(parts, { uv: true });
}
// 鐵窗：前、左、右、上、下五面欄杆，往外凸 0.55 公尺
function cageShape() {
  const face = (w, h) => new THREE.PlaneGeometry(w, h);
  return fuse([[at(face(1, 1), 0.55, 0, 0, { ry: Math.PI / 2 }), 0xffffff], [at(face(0.55, 1), 0.275, 0, 0.5), 0xffffff], [at(face(0.55, 1), 0.275, 0, -0.5), 0xffffff], [at(face(0.55, 1), 0.275, 0.5, 0, { rx: Math.PI / 2 }), 0xffffff], [at(face(0.55, 1), 0.275, -0.5, 0, { rx: Math.PI / 2 }), 0xffffff]], { uv: true });
}
function shapes() {
  const vertex = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05, ...o });
  const alpha = (map, o) => new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.42, ...o });
  const leaf = alpha(leaves());
  // 葉片兩面用同一個法線
  leaf.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;'); };
  const scooter = scooterParts({ detail: 0.5 });
  const legs = [];
  for (const [x, z] of [[0.42, 0.42], [0.42, -0.42], [-0.42, 0.42], [-0.42, -0.42]]) legs.push([rod([x, 0, z], [x, 0.85, z], 0.035, 5), 0x8b9194]);
  legs.push([at(roundBox(1, 0.06, 1, 0.02, 1), 0, 0.85, 0), 0x8b9194]);
  const fan = new THREE.CylinderGeometry(0.19, 0.19, 0.02, 18).rotateZ(Math.PI / 2);
  return [
    { kind: 'tank', cap: 90, cast: 2, material: finish.metal(0xffffff, { vertexColors: true, roughness: 0.28, metalness: 0.85 }), geometry: fuse([...legs, [at(new THREE.CylinderGeometry(0.58, 0.58, 1.25, 20), 0, 1.52, 0), 0xc4cacc], [at(new THREE.SphereGeometry(0.58, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 2.14, 0, { s: [1, 0.35, 1] }), 0xc4cacc], [at(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 20), 0, 1.3, 0), 0x9fa5a7], [at(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 20), 0, 1.78, 0), 0x9fa5a7], [rod([0.62, 0.1, 0], [0.62, 1.1, 0], 0.03, 5), 0x4d6f86]]) },
    { kind: 'cage', cap: 420, cast: 0, near: 0.7, material: alpha(bars(), { alphaTest: 0.35 }), geometry: cageShape() },
    { kind: 'cooler', cap: 260, cast: 0, near: 0.7, material: vertex(), geometry: fuse([[at(roundBox(0.32, 0.58, 0.82, 0.03, 1), 0.24, 0, 0), 0xdcdcd4], [at(fan.clone(), 0.405, 0, -0.12), 0x33393b], [at(fan.clone(), 0.41, 0, -0.12, { s: [1, 0.32, 0.32] }), 0xc9c9c2], [at(new THREE.BoxGeometry(0.5, 0.04, 0.05), 0.24, -0.32, 0.3), 0x7d8385], [at(new THREE.BoxGeometry(0.5, 0.04, 0.05), 0.24, -0.32, -0.3), 0x7d8385]]) },
    { kind: 'pole', cap: 40, cast: 1, material: vertex(), geometry: fuse([[at(new THREE.CylinderGeometry(0.11, 0.17, 9.2, 12), 0, 4.6, 0), 0xa3a19a], [at(new THREE.BoxGeometry(0.09, 0.1, 1.9), 0, 8.55, 0), 0x6d7376], [at(new THREE.BoxGeometry(0.07, 0.08, 0.8), 0, 7.05, 0.1), 0x6d7376], ...[-0.7, 0, 0.7].map((z) => [at(new THREE.CylinderGeometry(0.045, 0.06, 0.2, 8), 0, 8.7, z), 0xd8d3c6]), [at(new THREE.CylinderGeometry(0.26, 0.26, 0.75, 14), 0.38, 6.4, 0), 0x8f979a], [at(new THREE.CylinderGeometry(0.178, 0.178, 0.5, 12), 0, 1.25, 0), 0xe0b11c], [at(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12), 0, 1.25, 0), 0x1f2224]]) },
    { kind: 'lamp', cap: 40, cast: 1, material: vertex({ metalness: 0.4, roughness: 0.45 }), geometry: fuse([[at(new THREE.CylinderGeometry(0.06, 0.1, 7.6, 12), 0, 3.8, 0), 0x7c8a86], [rod([0, 7.55, 0], [1.9, 8.1, 0], 0.045), 0x7c8a86], [at(roundBox(0.75, 0.1, 0.28, 0.04, 1), 2.1, 8.12, 0, { rz: 0.12 }), 0xb7bdbd], [at(new THREE.BoxGeometry(0.5, 0.02, 0.2), 2.12, 8.06, 0, { rz: 0.12 }), 0xfaf6e0], [at(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 10), 0, 0.15, 0), 0x68736f]]) },
    { kind: 'tree', part: 'trunk', cap: 60, cast: 1, material: vertex({ roughness: 0.95 }), geometry: fuse([[rod([0, -0.1, 0], [0.06, 2.6, 0.04], 0.13, 8), 0x6f6254], [rod([0.06, 2.5, 0.04], [0.9, 4.1, 0.3], 0.07, 6), 0x6f6254], [rod([0.06, 2.4, 0.04], [-0.7, 4.0, 0.6], 0.075, 6), 0x6f6254], [rod([0.06, 2.6, 0.04], [0, 4.4, -0.8], 0.07, 6), 0x6f6254], [at(roundBox(1.1, 0.12, 1.1, 0.04, 1), 0, 0.03, 0), 0x9b958a], [at(new THREE.BoxGeometry(0.9, 0.02, 0.9), 0, 0.1, 0), 0x5a4a38]]) },
    { kind: 'tree', part: 'crown', cap: 60, cast: 1, material: leaf, geometry: foliage() },
    { kind: 'scooter', part: 'paint', cap: 60, near: 0.5, cast: 2, tint: true, material: finish.paint(0xffffff, { vertexColors: true }), geometry: fuse(scooter.paint) },
    { kind: 'scooter', part: 'rest', cap: 60, near: 0.5, cast: 0, material: finish.add(vertex({ roughness: 0.5, metalness: 0.25 }), 0.5), geometry: fuse(scooter.rest) },
  ];
}

// 每種物件全地圖只用一組 InstancedMesh，隨車子移動換成附近的那些，繪製次數固定
export class Props {
  constructor(parent) {
    this.parent = parent;
    this.sets = null;
    this.lists = new Map(); // 分塊 → 物件
    this.at = null;
    this.dirty = false;
  }

  set(key, props) { this.lists.set(key, props); this.dirty = true; }
  // 附近行道樹的位置，給落葉用
  trees(x, y, reach = 45) { const out = []; for (const list of this.lists.values()) for (const p of list) if (p.kind === 'tree' && Math.hypot(p.p[0] - x, p.p[1] - y) < reach) out.push(p.p); return out; }
  drop(key) { if (this.lists.delete(key)) this.dirty = true; }
  setLevel({ rich }) { Object.assign(this, { reach: rich ? 190 : 95, share: rich ? 1 : 0.55, rich, dirty: true }); }

  prepare() {
    if (this.sets) return;
    this.sets = shapes().map((s) => {
      const mesh = new THREE.InstancedMesh(s.geometry, s.material, s.cap);
      if (s.tint) mesh.setColorAt(0, new THREE.Color());
      mesh.count = 1; // 第一次先在地底畫一個，把材質準備好
      mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, -60, 0));
      mesh.castShadow = s.cast > 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = s.part !== 'crown';
      this.parent.add(mesh);
      return { ...s, mesh };
    });
  }

  update(x, y) {
    if (!this.dirty && this.at && Math.hypot(x - this.at[0], y - this.at[1]) < 12) return;
    this.prepare();
    this.at = [x, y];
    this.dirty = false;
    const near = { };
    for (const list of this.lists.values()) for (const p of list) {
      const d = Math.hypot(p.p[0] - x, p.p[1] - y);
      if (d < this.reach && p.rank <= this.share) (near[p.kind] ??= []).push([d, p]);
    }
    for (const list of Object.values(near)) list.sort((a, b) => a[0] - b[0]);
    const pose = new THREE.Object3D();
    pose.rotation.order = 'YXZ';
    for (const s of this.sets) {
      const list = (near[s.kind] ?? []).filter(([d]) => d < this.reach * (s.near ?? 1)).slice(0, s.cap);
      list.forEach(([, p], i) => {
        pose.position.set(...to3(...p.p));
        pose.rotation.set(p.lean ?? 0, p.heading, 0);
        if (p.scale) pose.scale.set(...p.scale); else pose.scale.setScalar(p.size ?? 1);
        pose.updateMatrix();
        s.mesh.setMatrixAt(i, pose.matrix);
        if (s.tint) s.mesh.setColorAt(i, SCOOTER[p.color]);
      });
      s.mesh.count = list.length;
      s.mesh.castShadow = s.cast === 1 || (s.cast === 2 && this.rich);
      s.mesh.instanceMatrix.needsUpdate = true;
      if (s.tint) s.mesh.instanceColor.needsUpdate = true;
    }
  }
}
