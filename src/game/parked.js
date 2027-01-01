// 停在店門口、住家旁和空地上的汽車與小貨車。停在人行道以內，不占馬路，也不擋路口、站牌和乘客上下車的地方。
// 位置是示意，每次都一樣。這裡只算位置和障礙物，不碰畫面。
import { Obstacles, rect } from './collision.js';
import { Grid, gap2, within } from './houses.js';
import { CAR_BOX } from './places.js';
import { seeded } from './textures.js';
import { pairs } from './tiles.js';

const WALK_M = 3.1; // 人行道，行人要走
const NEAR_M = 9; // 離房子這麼近才會有人停車
const inRect = ([x, y], c, grow = 0) => { const [dx, dy] = [x - c.x, y - c.y]; return Math.abs(dx * Math.cos(c.a) + dy * Math.sin(c.a)) < CAR_BOX[0] / 2 + grow && Math.abs(-dx * Math.sin(c.a) + dy * Math.cos(c.a)) < CAR_BOX[1] / 2 + grow; };
export const underCar = (cars, p, grow = 0.4) => cars.some((c) => inRect(p, c, grow));

// keep：不能停的地方 [{ x, y, r }]；taken(x, y)：停車場、鐵軌這些已經有用途的地
export function* parkedAt(data, [cx, cy], size, { keep = [], taken = () => false } = {}) {
  const [homes, roads, areas] = [new Grid(), new Grid(), new Grid()];
  const box = (p) => [[Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1]))], [Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]];
  for (const [n, b] of [...data.buildings.map((b) => b.p), ...data.filler.map((b) => b.p), ...(data.near?.h ?? [])].entries()) { const p = pairs(b); homes.add(box(p), p, NEAR_M); if (n % 120 === 119) yield; }
  yield;
  for (const a of data.areas) { const p = pairs(a.p); areas.add(box(p), p); }
  for (const r of data.roads) { const p = pairs(r.p); const room = r.l * 1.5 + 0.5 + (r.z ? 1.5 : WALK_M); for (let i = 1; i < p.length; i++) roads.add([p[i - 1], p[i]], { a: p[i - 1], b: p[i], room }, room); }
  for (const [ax, ay, bx, by, half] of data.near?.r ?? []) roads.add([[ax, ay], [bx, by]], { a: [ax, ay], b: [bx, by], room: half + WALK_M }, half + WALK_M);
  for (const s of data.free ?? []) roads.add([s.a, s.b], { a: s.a, b: s.b, room: s.wide + 2 }, s.wide + 2);
  yield;
  const shut = [...keep, ...data.signals.map((g) => ({ x: g.pole[0], y: g.pole[1], r: 15 }))];
  const random = seeded((Math.imul(cx | 0, 9973) ^ Math.imul(cy | 0, 30011)) >>> 1 || 1);
  const out = [];
  const fits = (c) => {
    if (Math.abs(c.x - cx) > size / 2 - 3 || Math.abs(c.y - cy) > size / 2 - 3) return false;
    if (shut.some((k) => Math.hypot(k.x - c.x, k.y - c.y) < k.r)) return false;
    const close = homes.at([c.x, c.y]);
    if (!close.length) return false;
    if (out.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < (o.row === c.row ? 2.6 : 5.2))) return false;
    const corners = rect(c.x, c.y, c.a, CAR_BOX[0] + 0.7, CAR_BOX[1] + 0.5);
    const edge = corners.flatMap((p, i) => { const q = corners[(i + 1) % 4]; return [p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]]; });
    return [...edge, [c.x, c.y]].every((p) => !close.some((h) => within(p, h)) && !roads.at(p).some((s) => gap2(p, s.a, s.b) < s.room ** 2) && !areas.at(p).some((a) => within(p, a)) && !taken(...p)) && !close.some((h) => h.some((q) => inRect(q, c, 0.3)));
  };
  let n = 0;
  for (const [k, r] of data.roads.entries()) {
    if (r.z) continue;
    const pts = pairs(r.p);
    const half = r.l * 1.5 + 0.5;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 6) continue;
      const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      const road = Math.atan2(u[1], u[0]);
      for (const side of [1, -1]) {
        // 一小排直的停進去，或一台順著路停
        for (let s = 3 + random() * 6; s < len - 3;) {
          const [what, many, gap] = [random(), 1 + Math.floor(random() * 3.4), random()];
          const nose = what < 0.5;
          const off = side * (half + WALK_M + (nose ? 2.7 : 1.3));
          for (let m = 0; m < (nose ? many : 1); m++) {
            const [color, flip, slip, kind] = [random(), random(), random(), random()];
            const along = s + m * 2.7;
            const c = { x: a[0] + u[0] * along - u[1] * off, y: a[1] + u[1] * along + u[0] * off, a: road + (nose ? Math.PI / 2 : 0) + (flip < 0.5 ? Math.PI : 0) + (slip - 0.5) * 0.07, color: Math.floor(color * 8), truck: kind < 0.16, van: kind >= 0.16 && kind < 0.3, row: nose ? `${k}_${i}_${side}` : null };
            if (what < 0.8 && fits(c)) out.push(c);
          }
          s += (nose ? many * 2.7 : 5) + 3 + gap * 14;
        }
      }
    }
    if (++n % 2 === 0) yield;
  }
  return out;
}

export function parkedObstacles(cars) {
  const out = new Obstacles();
  for (const c of cars) out.add(rect(c.x, c.y, c.a, ...CAR_BOX), { kind: 'car' });
  return out;
}
export const parkedProps = (cars) => cars.map((c) => ({ kind: c.truck ? 'parkedtruck' : c.van ? 'parkedvan' : 'parked', p: [c.x, c.y, 0], heading: c.a, rank: 0, color: c.color }));
