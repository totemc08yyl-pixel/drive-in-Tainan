// 郊外公路的路邊：反光導標、田中間的大型看板、抽水小屋、農具間、稻草人和搬運車，偶爾一間檳榔攤。
// 這裡只算位置和障礙物，不碰畫面。位置是示意，每次都一樣；馬路、路肩、水面、樹林和站牌旁邊都留空。
import { Obstacles, rect } from './collision.js';
import { Grid, gap2, within } from './houses.js';
import { seeded } from './textures.js';
import { pairs } from './tiles.js';
import { KIOSK } from './vacant.js';

// 大看板：寬、高、離地、柱子的間距；四種圖
export const TOWER = { wide: 10, high: 4.4, up: 4.6, legs: 5.4, kinds: 4 };
// 各種東西：深（朝路的方向）、寬、高、離路面多遠。post 離路面近，是軟的，撞到不算
export const THINGS = {
  tower: { deep: 0.5, wide: TOWER.wide, high: TOWER.up + TOWER.high, off: 13 },
  pump: { deep: 2.2, wide: 2.6, high: 2.7, off: 7 },
  hut: { deep: 3, wide: 4.2, high: 2.9, off: 8.5 },
  tiller: { deep: 1.6, wide: 3.1, high: 1.7, off: 3.4 },
  scarecrow: { deep: 0.4, wide: 1.5, high: 1.9, off: 7.5, soft: true },
  betel: { deep: KIOSK.deep, wide: KIOSK.wide, high: 3, off: 5 },
};
const FIELD = new Set(['rice', 'ripe', 'veg', 'pine', 'bare']);
const STEP = 62;

// 回傳 { fences: [], boards: [], stalls: 檳榔攤, things: [{ kind, x, y, a }], posts: [{ x, y, a }] }。a 是正面朝的方向
export function* waysides(data, [cx, cy], size, { keep = [], taken = () => false } = {}) {
  const [homes, roads, fields, others] = [new Grid(), new Grid(), new Grid(), new Grid()];
  const box = (p) => [[Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1]))], [Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]];
  for (const b of [...data.buildings.map((b) => b.p), ...data.filler.map((b) => b.p), ...(data.near?.h ?? [])]) { const p = pairs(b); homes.add(box(p), p, 6); }
  for (const a of data.areas) { const p = pairs(a.p); (FIELD.has(a.t) ? fields : others).add(box(p), p, 6); }
  for (const r of data.roads) { const p = pairs(r.p); const half = r.l * 1.5 + 0.5; for (let i = 1; i < p.length; i++) roads.add([p[i - 1], p[i]], { a: p[i - 1], b: p[i], half }, half + 8); }
  for (const [ax, ay, bx, by, half] of data.near?.r ?? []) roads.add([[ax, ay], [bx, by]], { a: [ax, ay], b: [bx, by], half }, half + 8);
  for (const s of data.free ?? []) roads.add([s.a, s.b], { a: s.a, b: s.b, half: s.wide + 2 }, s.wide + 10);
  yield;
  const inTile = (p, m) => Math.abs(p[0] - cx) < size / 2 - m && Math.abs(p[1] - cy) < size / 2 - m;
  const offRoad = (p, room) => roads.at(p).every((s) => gap2(p, s.a, s.b) > (s.half + room) ** 2);
  const inField = (p) => fields.at(p).some((a) => within(p, a));
  const clear = (p, room) => inTile(p, 1) && offRoad(p, room) && !others.at(p).some((a) => within(p, a)) && homes.at(p).every((h) => !within(p, h) && h.every((q, i) => gap2(p, q, h[(i + 1) % h.length]) > 1.5 ** 2)) && !taken(...p);
  const shut = [...keep, ...data.signals.map((g) => ({ x: g.pole[0], y: g.pole[1], r: 18 }))];
  const rails = data.rails ?? [];
  const out = { fences: [], boards: [], stalls: [], things: [], posts: [] };
  const placed = [];
  let n = 0;
  for (const r of data.roads) {
    if (++n % 3 === 0) yield;
    if (r.z || (!r.c && r.l < 2)) continue;
    const pts = pairs(r.p);
    const half = r.l * 1.5 + 0.5;
    const random = seeded(Math.round(Math.abs(pts[0][0] * 53 + pts[0][1] * 91)) + 17);
    const lined = random() < 0.45; // 整條路都有導標
    let from = 0;
    let [s, t] = [20 + random() * STEP, 15];
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.01) continue;
      const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      const turn = (p, q, v) => { const w = [v[0] - q[0], v[1] - q[1]]; const k = Math.hypot(...w) || 1; const o = [q[0] - p[0], q[1] - p[1]]; const j = Math.hypot(...o) || 1; return Math.abs(Math.asin(Math.max(-1, Math.min(1, (o[0] * w[1] - o[1] * w[0]) / (k * j))))); };
      const bend = (i > 1 && turn(pts[i - 2], a, b) > 0.09) || (i + 1 < pts.length && turn(a, b, pts[i + 1]) > 0.09);
      const spot = (at, out_, side) => [a[0] + u[0] * (at - from) - u[1] * side * out_, a[1] + u[1] * (at - from) + u[0] * side * out_];
      for (; t < from + len; t += 18) {
        if (!lined && !bend) continue;
        for (const side of [1, -1]) {
          const p = spot(t, half + 0.42, side);
          if (r.o && side === 1) continue; // 單向道的左邊是分隔島
          if (!clear(p, 0.36) || shut.some((k) => Math.hypot(k.x - p[0], k.y - p[1]) < k.r - 4) || rails.some(([x1, y1, x2, y2]) => gap2(p, [x1, y1], [x2, y2]) < 4)) continue;
          out.posts.push({ x: p[0], y: p[1], a: Math.atan2(u[1], u[0]) + (side === 1 ? 0 : Math.PI) });
        }
      }
      for (; s < from + len; s += STEP) {
        const [luck, left, slip, sort] = [random(), random() < 0.5, random(), random()];
        const kind = luck < 0.085 ? 'tower' : luck < 0.16 ? 'pump' : luck < 0.22 ? 'hut' : luck < 0.26 ? 'tiller' : luck < 0.32 ? 'scarecrow' : luck < 0.345 && r.c ? 'betel' : null;
        if (!kind || (kind === 'tower' && !r.c)) continue;
        const side = left && !r.o ? 1 : -1;
        const size_ = THINGS[kind];
        const at = spot(s, half + size_.off + slip * 1.5 + size_.deep / 2, side);
        const facing = Math.atan2(-u[0] * side, u[1] * side); // 正面朝馬路
        // 大看板斜斜對著來車
        const turnBy = kind === 'tower' ? side * (r.o ? 0.95 : slip < 0.5 ? 0.9 : -0.9) : 0;
        const face = facing + turnBy;
        const v = [Math.cos(face), Math.sin(face)];
        const corner = (d, w) => [at[0] + v[0] * d - v[1] * w, at[1] + v[1] * d + v[0] * w];
        const [d, w] = [size_.deep / 2 + 0.3, size_.wide / 2 + 0.3];
        const spots = [at, corner(d, w), corner(d, -w), corner(-d, w), corner(-d, -w), corner(0, w), corner(0, -w)];
        if (!spots.every((p) => clear(p, kind === 'tower' ? 4 : 3)) || (kind === 'scarecrow' && !inField(at)) || ((kind === 'betel' || kind === 'tiller') && spots.some(inField))) continue;
        if (shut.some((k) => Math.hypot(k.x - at[0], k.y - at[1]) < k.r + size_.wide / 2) || placed.some((q) => Math.hypot(q.x - at[0], q.y - at[1]) < (q.kind === kind ? 90 : 14))) continue;
        const item = { kind: kind === 'tower' ? `tower${Math.floor(sort * TOWER.kinds)}` : kind, x: at[0], y: at[1], a: face };
        placed.push({ ...item, kind });
        (kind === 'betel' ? out.stalls : out.things).push(item);
      }
      from += len;
    }
  }
  return out;
}

const typeOf = (q) => (q.kind.startsWith('tower') ? 'tower' : q.kind);
export const legsOf = (q) => [-1, 1].map((k) => [q.x - Math.sin(q.a) * k * TOWER.legs / 2, q.y + Math.cos(q.a) * k * TOWER.legs / 2]);
export function waysideObstacles(out, { things = [] }) {
  for (const q of things) {
    const t = THINGS[typeOf(q)];
    if (t.soft) continue;
    if (typeOf(q) === 'tower') for (const [x, y] of legsOf(q)) out.add(rect(x, y, q.a, 0.45, 0.45), { kind: 'board', z0: 0, z1: t.high });
    else out.add(rect(q.x, q.y, q.a, t.deep, t.wide), { kind: q.kind === 'tiller' ? 'tiller' : 'hut', z0: 0, z1: t.high });
  }
  return out;
}
export const waysideProps = ({ things = [], posts = [] }) => [...things.map((q) => ({ kind: q.kind, p: [q.x, q.y, -0.03], heading: q.a, rank: 0, turn: 0 })), ...posts.map((q) => ({ kind: 'delineator', p: [q.x, q.y, 0], heading: q.a, rank: 0 }))];
// 雜草和車子要避開
export const byWayside = ({ things = [] }, p, room) => things.some((q) => { const t = THINGS[typeOf(q)]; return typeOf(q) === 'tower' ? legsOf(q).some((l) => Math.hypot(l[0] - p[0], l[1] - p[1]) < room + 0.4) : Math.hypot(q.x - p[0], q.y - p[1]) < room + Math.max(t.deep, t.wide) / 2; });
