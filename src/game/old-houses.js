// 村子裡的紅瓦厝和三合院：單層、斜屋頂、紅磚或白灰牆。外框照地圖資料，樣式是示意，不是實景。
// 只改外觀；碰撞仍照原本的房屋外框，所以三合院的院子前面有圍牆和門。
import * as THREE from 'three';
import { PANELS } from './facades.js';
import { to3 } from './geometry.js';
import { streetAt, within } from './houses.js';
import { seeded } from './textures.js';

const colors = (list) => list.map((c) => new THREE.Color(c));
const TILES = colors([0xad7560, 0xa06a58, 0xb58470, 0x8d6659, 0x9c7b6a]);
const SHEETS = colors([0x3f6f93, 0x8c4a38, 0x9aa1a3]);
const BRICK = colors([0xa77a69, 0x9b6f60, 0xb08a78]);
const LIME = colors([0xe9e3d4, 0xdcd6c8, 0xe6dcc4, 0xcfd3cc]);
const [STONE, WOOD, DOOR, RED, DARK, RIDGE, YARD] = colors([0xd8d2c4, 0x6a5040, 0x7d4a3e, 0xb8403a, 0x43342c, 0xc4b2a0, 0xb9b3a6]);
const ROOM = [30, 520]; // 太小是倉庫，太大是廠房
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

// 鄉下程度 0 到 9。越鄉下，老房子越多；大一點的路旁邊少一半
export const oldShare = (rural, c = 0) => (rural / 9) ** 1.3 * (c ? 0.5 : 0.85);

// 直角多邊形拆成幾個長方形：[s0, s1, d0, d1]，大的在前面。不是直角的回傳 null
export function blocks(pts) {
  const line = (v) => [...v].sort((a, b) => a - b).reduce((l, x) => (l.length && x - l.at(-1) < 0.5 ? l : [...l, x]), []);
  const snap = (v, l) => l.find((x) => Math.abs(x - v) < 0.5);
  const [xs, ys] = [line(pts.map((p) => p[0])), line(pts.map((p) => p[1]))];
  const p = pts.map(([x, y]) => [snap(x, xs), snap(y, ys)]);
  if (p.some((a, i) => { const b = p[(i + 1) % p.length]; return a[0] !== b[0] && a[1] !== b[1]; })) return null;
  const free = xs.slice(1).map((x, i) => ys.slice(1).map((y, j) => within([(x + xs[i]) / 2, (y + ys[j]) / 2], p)));
  const out = [];
  for (;;) {
    let best = null;
    for (let a = 0; a < free.length; a++) for (let c = 0; c < ys.length - 1; c++) for (let b = a; b < free.length; b++) for (let d = c; d < ys.length - 1; d++) {
      let ok = true;
      for (let i = a; ok && i <= b; i++) for (let j = c; ok && j <= d; j++) ok = free[i][j];
      const size = (xs[b + 1] - xs[a]) * (ys[d + 1] - ys[c]);
      if (ok && (!best || size > best.size)) best = { size, a, b, c, d };
    }
    if (!best) return out;
    for (let i = best.a; i <= best.b; i++) for (let j = best.c; j <= best.d; j++) free[i][j] = false;
    out.push([xs[best.a], xs[best.b + 1], ys[best.c], ys[best.d + 1]]);
  }
}

// 決定一棟房子要不要做成老房子；不適合就回傳 false，照原本的街屋做
export function cottage(b, { roads, homes, out, add, small }) {
  const n = b.p.length;
  if (!b.rural || n < 4 || n > 10) return false;
  const size = b.p.reduce((s, p, i) => { const q = b.p[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  if (Math.abs(size) < ROOM[0] || Math.abs(size) > ROOM[1]) return false;
  const pts = size > 0 ? b.p : [...b.p].reverse();
  const first = b.front === undefined ? -1 : size > 0 ? b.front : n - 2 - b.front;
  // 哪一面是正面：臨路最近的那一面，沒有臨路就用最長的
  const edges = pts.map((a, i) => {
    const q = pts[(i + 1) % n];
    const len = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1e-6;
    const u = [(q[0] - a[0]) / len, (q[1] - a[1]) / len];
    const mid = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2];
    return { a, len, u, n: [u[1], -u[0]], street: len > 3 ? streetAt(mid, [u[1], -u[0], 0], roads) : null };
  });
  const main = edges[first] ?? edges.filter((e) => e.street).sort((x, y) => x.street.gap - y.street.gap)[0] ?? [...edges].sort((x, y) => y.len - x.len)[0];
  const random = seeded(Math.round(Math.abs(b.p[0][0] * 87 + b.p[0][1] * 151)) + 5);
  if (random() > oldShare(b.rural, main.street?.c)) return false;
  const { a, u, n: face } = main;
  // 以正面為準的座標：s 沿著正面，d 往裡面
  const local = pts.map(([x, y]) => [(x - a[0]) * u[0] + (y - a[1]) * u[1], -(x - a[0]) * face[0] - (y - a[1]) * face[1]]);
  const parts = blocks(local);
  if (!parts?.length || parts.length > 4 || Math.min(parts[0][1] - parts[0][0], parts[0][3] - parts[0][2]) < 3) return false;

  const P = (s, d, h) => [a[0] + u[0] * s - face[0] * d, a[1] + u[1] * s - face[1] * d, h];
  const along = (s, d, h = 0) => [u[0] * s - face[0] * d, u[1] * s - face[1] * d, h]; // 方向
  const pick = (list) => list[Math.floor(random() * list.length)];
  const late = seeded(Math.round(Math.abs(b.p[0][0] * 31 + b.p[0][1] * 117)) + 3);
  const brick = random() < 0.55;
  const wall = brick ? pick(BRICK) : pick(LIME);
  const sheet = random() < 0.2;
  const tile = sheet ? pick(SHEETS) : pick(TILES);
  const heading = Math.atan2(face[1], face[0]);
  const quad = (list, corners, dir, c, uv = UV) => list.add(corners.map((p) => P(...p)), along(...dir), uv, c);
  const shared = (s, d) => { const p = P(s, d, 0); return homes.at(p).some((h) => h !== b.p && within(p, h)); };

  // 直立的牆：從 (s0,d0) 到 (s1,d1)，dir 是朝外的方向
  const upright = (s0, d0, s1, d1, dir, h0, h1, c = wall, list = brick ? out.tile : out.cement) => {
    const [len, k] = [Math.hypot(s1 - s0, d1 - d0), list === out.tile ? 1.2 : 6];
    quad(list, [[s0, d0, h0], [s1, d1, h0], [s1, d1, h1], [s0, d0, h1]], dir, c, [[0, h0 / k], [len / k, h0 / k], [len / k, h1 / k], [0, h1 / k]]);
  };
  const box = (s0, s1, d0, d1, h0, h1, c, list = out.paint) => {
    upright(s0, d0, s1, d0, [0, -1], h0, h1, c, list); upright(s0, d1, s1, d1, [0, 1], h0, h1, c, list);
    upright(s0, d0, s0, d1, [-1, 0], h0, h1, c, list); upright(s1, d0, s1, d1, [1, 0], h0, h1, c, list);
    quad(out.paint, [[s0, d0, h1], [s1, d0, h1], [s1, d1, h1], [s0, d1, h1]], [0, 0, 1], c);
  };

  // 一間斜屋頂的房子。long 是屋脊的方向：s 或 d
  function hall([s0, s1, d0, d1], long, eave) {
    const turn = (x, y, h) => (long === 's' ? [x, y, h] : [y, x, h]);
    const dir = (x, y, h = 0) => (long === 's' ? [x, y, h] : [y, x, h]);
    const [a0, a1, b0, b1] = long === 's' ? [s0, s1, d0, d1] : [d0, d1, s0, s1];
    const mid = (b0 + b1) / 2;
    const span = b1 - b0;
    const rise = Math.min(3, span * 0.27);
    const top = eave + rise;
    const list = sheet ? out.sheet : out.roof;
    const unit = sheet ? 1 : 0.9;
    for (const [x0, y0, x1, y1, n] of [[a0, b0, a1, b0, [0, -1]], [a0, b1, a1, b1, [0, 1]]]) upright(...turn(x0, y0).slice(0, 2), ...turn(x1, y1).slice(0, 2), dir(...n), -0.3, eave);
    for (const [x, n] of [[a0, -1], [a1, 1]]) {
      upright(...turn(x, b0).slice(0, 2), ...turn(x, b1).slice(0, 2), dir(n, 0), -0.3, eave);
      const k = brick ? 1.2 : 6;
      (brick ? out.tile : out.cement).add([turn(x, b0, eave), turn(x, b1, eave), turn(x, mid, top)].map((p) => P(...p)), along(...dir(n, 0)), [[0, eave / k], [span / k, eave / k], [span / 2 / k, top / k]], wall);
      // 山牆上緣的馬背收邊
      const o = x + n * 0.14;
      for (const [y, z] of [[b0 - 0.3, mid], [b1 + 0.3, mid]]) { const h = eave - (0.3 * rise) / (span / 2); quad(out.paint, [turn(o, y, h - 0.16), turn(o, z, top - 0.12), turn(o, z, top + 0.16), turn(o, y, h + 0.1)], dir(n, 0), STONE); }
    }
    // 兩片屋面，往外伸出一點屋簷
    const over = 0.45;
    const drop = (over * rise) / (span / 2);
    for (const [y, n] of [[b0 - over, -1], [b1 + over, 1]]) {
      const slope = Math.hypot(span / 2 + over, rise + drop);
      const [x0, x1, low] = [a0 - 0.14, a1 + 0.14, eave - drop];
      const uv = [[0, 0], [(x1 - x0) / unit, 0], [(x1 - x0) / unit, slope / unit], [0, slope / unit]];
      quad(list, [turn(x0, y, low + 0.1), turn(x1, y, low + 0.1), turn(x1, mid, top + 0.1), turn(x0, mid, top + 0.1)], dir(0, n * rise, span / 2), tile, uv);
      quad(out.paint, [turn(x0, y, low - 0.02), turn(x1, y, low - 0.02), turn(x1, y, low + 0.1), turn(x0, y, low + 0.1)], dir(0, n), sheet ? tile : WOOD);
      if (!small) quad(out.paint, [turn(x0, y, low - 0.02), turn(x1, y, low - 0.02), turn(x1, n < 0 ? b0 : b1, eave), turn(x0, n < 0 ? b0 : b1, eave)], [0, 0, -1], WOOD);
    }
    // 屋脊
    if (!sheet) { const [q0, q1] = [turn(a0 - 0.16, mid - 0.14), turn(a1 + 0.16, mid + 0.14)]; box(Math.min(q0[0], q1[0]), Math.max(q0[0], q1[0]), Math.min(q0[1], q1[1]), Math.max(q0[1], q1[1]), top, top + 0.3, RIDGE); }
  }
  // 牆上的門窗：at(x, h, out) 換成正面座標
  const onWall = (s0, d0, du, dir) => (x0, x1, h0, h1, off, c, list = out.paint) => quad(list, [[x0, h0], [x1, h0], [x1, h1], [x0, h1]].map(([x, h]) => [s0 + du[0] * x + dir[0] * off, d0 + du[1] * x + dir[1] * off, h]), dir, c);
  const pane = (s0, d0, du, dir, x, w, h0, h1) => {
    const put = onWall(s0, d0, du, dir);
    put(x - w / 2 - 0.1, x + w / 2 + 0.1, h0 - 0.1, h1 + 0.1, 0.02, STONE);
    const col = Math.floor(random() * PANELS.upper.length);
    const [u0, v0, m] = [PANELS.upper[col] / PANELS.cols, 0, 0.003];
    const lit = late() < 0.45 ? { r: 1, g: 1, b: 1, a: 0 } : { r: 1, g: 1, b: 1, a: 1 };
    const spot = (y, h) => P(s0 + du[0] * y + dir[0] * 0.05, d0 + du[1] * y + dir[1] * 0.05, h);
    out.panel.picture([spot(x - w / 2, h0), spot(x + w / 2, h0), spot(x + w / 2, h1), spot(x - w / 2, h1)], along(...dir), [u0 + m, v0 + m, u0 + 1 / PANELS.cols - m, v0 + 0.5 - m], lit);
  };
  const door = (s0, d0, du, dir, x, w, fancy) => {
    const put = onWall(s0, d0, du, dir);
    put(x - w / 2 - 0.14, x + w / 2 + 0.14, 0, 2.34, 0.03, STONE);
    put(x - w / 2, x + w / 2, 0.06, 2.2, 0.05, DOOR);
    put(x - 0.02, x + 0.02, 0.06, 2.2, 0.06, DARK);
    for (const k of w > 1.2 ? [-1, 1] : [0]) put(x + k * w * 0.25 - w * 0.16, x + k * w * 0.25 + w * 0.16, 1.15, 2.02, 0.06, DARK);
    if (!fancy) return;
    // 春聯
    for (const k of [-1, 1]) put(x + k * (w / 2 + 0.34) - 0.13, x + k * (w / 2 + 0.34) + 0.13, 0.75, 2.15, 0.03, RED);
    put(x - w / 2, x + w / 2, 2.42, 2.64, 0.03, RED);
  };
  // 正面：中間是門，兩邊各幾個窗
  const fronted = (s0, s1, d, fancy) => {
    const len = s1 - s0;
    const mid = len / 2;
    door(s0, d, [1, 0], [0, -1], mid, len > 6 ? 1.5 : 0.95, fancy);
    for (let x = mid + 2.3; x < len - 0.75; x += 2.3) for (const q of [x, len - x]) pane(s0, d, [1, 0], [0, -1], q, 1.15, 1, 2.1);
  };
  const sides = ([s0, s1, d0, d1]) => {
    for (const [s, n] of [[s0, -1], [s1, 1]]) for (let d = d0 + 1.9; d < d1 - 1.3; d += 3.4) if (!shared(s + n * 0.7, d)) pane(s, 0, [0, 1], [n, 0], d, 1, 1.05, 2);
  };

  const [W, D] = [parts[0][1] - parts[0][0], parts[0][3] - parts[0][2]];
  const gap = main.street?.gap ?? 0;
  const ground = (s0, s1, d0, d1, h, c = YARD) => quad(out.cement, [[s0, d0, h], [s1, d0, h], [s1, d1, h], [s0, d1, h]], [0, 0, 1], c, [[s0 / 3, d0 / 3], [s1 / 3, d0 / 3], [s1 / 3, d1 / 3], [s0 / 3, d1 / 3]]);
  const [f0, f1] = [parts[0][0], parts[0][1]];
  if (gap > 0.6) ground(0, main.len, -gap, 0, -0.02);

  if (parts.length === 1 && W >= 9 && D >= 9.5) {
    // 三合院：正身在後面，左右兩條護龍，前面是稻埕和矮牆
    const deep = Math.min(6.4, D * 0.44);
    const wing = Math.max(2.4, Math.min(4.2, W * 0.27));
    const back = D - deep;
    hall([f0, f1, back, D], 's', 3.25);
    for (const s of [f0, f1 - wing]) hall([s, s + wing, 0.12, back + 0.2], 'd', 2.7);
    const [y0, y1] = [f0 + wing, f1 - wing];
    fronted(y0, y1, back, true);
    for (const [s, n] of [[y0, 1], [y1, -1]]) { const m = back / 2; door(s, 0, [0, 1], [n, 0], m, 0.95); if (back > 6) for (const d of [m - 1.9, m + 1.9]) pane(s, 0, [0, 1], [n, 0], d, 0.9, 1.05, 2); }
    for (const s of [f0, f1 - wing]) pane(s, 0.12, [1, 0], [0, -1], wing / 2, 1, 1.1, 2);
    sides([f0, f1, 0, D]);
    ground(y0, y1, 0, back, 0.03);
    // 矮牆和院門
    const gate = Math.min(1.5, (y1 - y0) / 4);
    const m = (y0 + y1) / 2;
    for (const [q0, q1] of [[y0, m - gate], [m + gate, y1]]) box(q0, q1, 0, 0.2, -0.3, 1.05, wall, brick ? out.tile : out.cement);
    for (const s of [m - gate - 0.16, m + gate - 0.16]) box(s, s + 0.32, -0.04, 0.28, -0.3, 1.75, STONE);
    for (const k of [-1, 1]) for (let i = 0; i < 6; i++) { const s = m + k * (0.06 + ((gate - 0.24) * (i + 0.5)) / 6); box(s - 0.025, s + 0.025, 0.08, 0.12, 0.08, 1.4, DOOR); }
    for (const h of [0.2, 1.3]) box(m - gate + 0.16, m + gate - 0.16, 0.07, 0.13, h, h + 0.06, DOOR);
    add('pots', P(y0 + 0.5, back - 0.5, 0.03), heading, { rank: random() });
    if (random() < 0.7) add('scooter', P(y1 - 1.3, back * 0.55, 0.03), heading, { rank: random(), turn: random() * 0.6, lean: 0.12, color: Math.floor(random() * 8) });
    return true;
  }
  for (const [i, r] of parts.entries()) {
    const [w, d] = [r[1] - r[0], r[3] - r[2]];
    if (Math.min(w, d) < 1.2) { box(r[0], r[1], r[2], r[3], -0.3, 2.4, wall, brick ? out.tile : out.cement); continue; }
    // 一排房子裡的，屋脊和馬路平行；獨棟的順著長邊
    const row = b.front !== undefined;
    hall(r, i === 0 && row ? 's' : w >= d ? 's' : 'd', i === 0 ? 3.15 : 2.75);
    if (i && r[2] < 0.5 && w > 2.4) pane(r[0], r[2], [1, 0], [0, -1], w / 2, 1, 1.05, 2);
  }
  // 正面不一定在最大的那一塊
  const faced = parts.find((r) => r[2] < 0.5 && r[1] - r[0] > 3) ?? parts[0];
  fronted(faced[0], faced[1], faced[2], random() < 0.75);
  sides(parts[0]);
  if (gap > 1.4 && random() < 0.5) add('pots', P(faced[0] + 0.9, -0.4, 0), heading, { rank: random() });
  if (gap > 3.2 && random() < 0.6) add('scooter', P(faced[1] - 1.1, -1.35, 0.02), heading, { rank: random(), turn: Math.PI + (random() - 0.5) * 0.3, lean: 0.12, color: Math.floor(random() * 8) });
  return true;
}
