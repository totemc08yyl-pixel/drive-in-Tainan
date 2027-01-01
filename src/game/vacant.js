// 市區和城郊的空地：沿人行道內側圍一段鐵皮圍籬，有的立著「售地」這類看板，有的擺檳榔攤或小吃攤。位置是示意，每次都一樣。
// 這裡只算位置和障礙物，不碰畫面。圍籬在人行道以內，不占馬路，路口、站牌和上下車的地方都留空。
import { Obstacles, rect } from './collision.js';
import { Grid, gap2, within } from './houses.js';
import { seeded } from './textures.js';
import { pairs } from './tiles.js';

const WALK_M = 3.3;
const STEP = 3;
export const FENCE_H = 2.2;
// 檳榔攤和小吃攤：深、寬。離圍籬線往內一點，正面朝馬路
export const KIOSK = { deep: 2.4, wide: 3.6, back: 1.9 };
const CART = { deep: 2.5, wide: 3.1, step: 3.8, kinds: 6 };
export const BOARD = { wide: 5.2, high: 2.3, up: 2.5, kinds: 4 };

// 回傳 { fences: [{ a, b, n, color, back }], boards: [{ x, y, a, kind }] }。n 是朝馬路的方向，back 是兩端往內折的長度
export function* vacantLots(data, [cx, cy], size, { keep = [], taken = () => false } = {}) {
  const [homes, roads, areas] = [new Grid(), new Grid(), new Grid()];
  const box = (p) => [[Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1]))], [Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]];
  for (const b of [...data.buildings.map((b) => b.p), ...data.filler.map((b) => b.p), ...(data.near?.h ?? [])]) { const p = pairs(b); homes.add(box(p), p); }
  yield;
  for (const a of data.areas) { const p = pairs(a.p); areas.add(box(p), p); }
  for (const r of data.roads) { const p = pairs(r.p); const room = r.l * 1.5 + 0.5 + WALK_M - 0.15; for (let i = 1; i < p.length; i++) roads.add([p[i - 1], p[i]], { a: p[i - 1], b: p[i], room }, room); }
  for (const [ax, ay, bx, by, half] of data.near?.r ?? []) roads.add([[ax, ay], [bx, by]], { a: [ax, ay], b: [bx, by], room: half + WALK_M - 0.15 }, half + WALK_M);
  for (const s of data.free ?? []) roads.add([s.a, s.b], { a: s.a, b: s.b, room: s.wide + 2 }, s.wide + 2);
  yield;
  const shut = [...keep, ...data.signals.map((g) => ({ x: g.pole[0], y: g.pole[1], r: 16 }))];
  const clear = (p) => Math.abs(p[0] - cx) < size / 2 - 1 && Math.abs(p[1] - cy) < size / 2 - 1 && !homes.at(p).some((h) => within(p, h)) && !roads.at(p).some((s) => gap2(p, s.a, s.b) < s.room ** 2) && !areas.at(p).some((a) => within(p, a)) && !taken(...p);
  const random = seeded((Math.imul(cx | 0, 2617) ^ Math.imul(cy | 0, 51413)) >>> 1 || 1);
  const [fences, boards, stalls] = [[], [], []];
  let n = 0;
  for (const r of data.roads) {
    if (r.z) continue;
    const pts = pairs(r.p);
    const off = r.l * 1.5 + 0.5 + WALK_M;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 15) continue;
      const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      for (const side of [1, -1]) {
        const out = [-u[1] * side, u[0] * side];
        const spot = (s, d) => [a[0] + u[0] * s + out[0] * (off + d), a[1] + u[1] * s + out[1] * (off + d)];
        // 前後 13 公尺深都空著，才算空地
        const free = (s) => [0, 2, 4.5, 7.5, 10.5, 13].every((d) => clear(spot(s, d))) && !shut.some((k) => Math.hypot(k.x - spot(s, 0)[0], k.y - spot(s, 0)[1]) < k.r);
        for (let s = 2 + random() * 5; s < len - 12;) {
          const [want, luck, tone, what, where] = [12 + random() * 30, random(), random(), random(), random()];
          let e = s;
          while (e + STEP <= len - 2 && e - s < want && free(e + STEP)) e += STEP;
          if (!free(s) || e - s < 11) { s = Math.max(e, s) + STEP; continue; }
          if (luck < 0.34) fences.push({ a: spot(s, 0), b: spot(e, 0), n: [-out[0], -out[1]], color: Math.floor(tone * 5), back: 5 });
          if (luck < 0.1 || (luck > 0.34 && luck < 0.5)) { const [x, y] = spot(s + (e - s) * (0.35 + where * 0.3), luck < 0.34 ? 1 : 0.8); boards.push({ x, y, a: Math.atan2(-out[1], -out[0]), kind: Math.floor(what * BOARD.kinds), up: luck < 0.34 }); }
          // 檳榔攤一間，小吃攤一到三攤
          const put = (kind, at) => { const [x, y] = spot(at, KIOSK.back); stalls.push({ kind, x, y, a: Math.atan2(-out[1], -out[0]) }); };
          if (luck > 0.5 && luck < 0.575) put('betel', s + (e - s) * (0.35 + where * 0.3));
          else if (luck > 0.575 && luck < 0.69) { const many = Math.min(1 + Math.floor(tone * 3), Math.floor((e - s) / CART.step) - 1); for (let k = 0; k < many; k++) put(`stall${(Math.floor(what * CART.kinds) + k) % CART.kinds}`, s + (e - s) / 2 + (k - (many - 1) / 2) * CART.step); }
          s = e + 6 + where * 25;
        }
      }
    }
    if (++n % 2 === 0) yield;
  }
  return { fences, boards, stalls };
}

// 圍籬的每一面：正面一道，兩端各往內折一段
export const faces = (f) => { const inward = (p) => [p[0] - f.n[0] * f.back, p[1] - f.n[1] * f.back]; return f.back ? [[f.a, f.b], [f.a, inward(f.a)], [f.b, inward(f.b)]] : [[f.a, f.b]]; };
const posts = (b) => [-1, 1].map((k) => [b.x - Math.sin(b.a) * k * BOARD.wide * 0.36, b.y + Math.cos(b.a) * k * BOARD.wide * 0.36]);

const sizeOf = (s) => (s.kind === 'betel' ? KIOSK : CART);
export function vacantObstacles({ fences, boards, stalls = [] }) {
  const out = new Obstacles();
  for (const f of fences) for (const [a, b] of faces(f)) out.add([a, b], { kind: 'fence', z0: 0, z1: FENCE_H });
  for (const b of boards) for (const [x, y] of posts(b)) out.add(rect(x, y, b.a, 0.2, 0.2), { kind: 'board', z0: 0, z1: 5 });
  for (const s of stalls) out.add(rect(s.x, s.y, s.a, sizeOf(s).deep, sizeOf(s).wide), { kind: 'stall', z0: 0, z1: 3 });
  return out;
}
// 停車和雜草要避開圍籬
export const byFence = ({ fences, boards, stalls = [] }, p, room) => stalls.some((s) => Math.hypot(s.x - p[0], s.y - p[1]) < room + 2.3) || fences.some((f) => faces(f).some(([a, b]) => gap2(p, a, b) < room ** 2)) || boards.some((b) => Math.hypot(b.x - p[0], b.y - p[1]) < room + BOARD.wide * 0.4);
export const boardProps = ({ boards, stalls = [] }) => [...boards.map((b) => ({ kind: `land${b.kind}`, p: [b.x, b.y, 0], heading: b.a, rank: 0 })), ...stalls.map((s) => ({ kind: s.kind, p: [s.x, s.y, 0], heading: s.a, rank: 0 }))];
