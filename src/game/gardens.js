// 村子裡屋旁的空地：一排檳榔、一叢香蕉、幾棵木瓜、一小塊菜園。位置是示意，避開馬路、門口、田、停著的車。
import { gap2, Grid } from './houses.js';
import { seeded } from './textures.js';
import { pairs } from './tiles.js';

export const GARDEN = ['banana', 'areca', 'papaya', 'patch'];
const odd = ([x, y], p) => { let o = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = [p[i], p[j]]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) o = !o; } return o; };
const ROOM = { banana: 1.7, areca: 0.9, papaya: 1.3, patch: 2.9 }; // 各需要多大的空位

// rural 是鄉下程度 0 到 9。回傳 { make, x, y, heading, size, tone }
export function* gardens(data, mask, [cx, cy], size, rural) {
  const out = [];
  if (rural < 5) return out;
  const roads = new Grid();
  for (const r of data.roads) { const p = pairs(r.p); for (let i = 1; i < p.length; i++) roads.add([p[i - 1], p[i]], [p[i - 1], p[i], r.l * 1.5 + 0.5], 22); }
  const fields = new Grid();
  for (const a of data.areas) { const p = pairs(a.p); fields.add(p, p); }
  yield;
  const toRoad = (q) => roads.at(q).reduce((m, [a, b, half]) => Math.min(m, Math.sqrt(gap2(q, a, b)) - half), 99);
  const clear = ([x, y], r) => {
    if (Math.abs(x - cx) > size / 2 - 1 || Math.abs(y - cy) > size / 2 - 1 || toRoad([x, y]) < 2.6 + r) return false;
    for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]]) {
      const q = [x + dx, y + dy];
      if (mask.busy(...q) || mask.wet(...q) || data.paved?.(...q) || fields.at(q).some((p) => odd(q, p))) return false;
    }
    return !out.some((o) => Math.hypot(o.x - x, o.y - y) < ROOM[o.make] + r - 0.3);
  };
  for (const [n, b] of [...data.buildings, ...data.filler].entries()) {
    if (n % 12 === 11) yield;
    const p = pairs(b.p);
    const random = seeded(Math.round(Math.abs(p[0][0] * 53 + p[0][1] * 97)) + 17);
    random();
    if (random() > 0.18 + rural * 0.035) continue;
    const turn = p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0) > 0 ? 1 : -1;
    const pick = random();
    const make = pick < 0.3 ? 'areca' : pick < 0.58 ? 'banana' : pick < 0.74 ? 'papaya' : 'patch';
    const first = Math.floor(random() * p.length);
    for (let k = 0; k < p.length; k++) {
      const [a, q] = [p[(first + k) % p.length], p[(first + k + 1) % p.length]];
      const len = Math.hypot(q[0] - a[0], q[1] - a[1]);
      if (len < 3.5) continue;
      const u = [(q[0] - a[0]) / len, (q[1] - a[1]) / len];
      const face = [u[1] * turn, -u[0] * turn];
      const P = (s, d) => [a[0] + u[0] * s + face[0] * d, a[1] + u[1] * s + face[1] * d];
      // 面對馬路的那一面是門口，不種
      const near = toRoad(P(len / 2, 0));
      if (near < 15 && toRoad(P(len / 2, 3)) < near) continue;
      const heading = Math.atan2(u[1], u[0]);
      const put = (s, d, scale) => { const at = P(s, d); if (!clear(at, ROOM[make])) return false; out.push({ make, x: at[0], y: at[1], heading: make === 'patch' ? heading : random() * 6.28, size: scale, tone: random() }); return true; };
      let done = 0;
      if (make === 'areca') { const d = 3.2 + random() * 3; for (let s = -1; s < len + 3 && done < 8; s += 1.9) if (put(s, d, 0.8 + random() * 0.35)) done++; }
      else if (make === 'patch') { for (const [s, d] of [[len / 2, 5], [len / 2, 8], [len * 0.2, 6]]) if (!done && put(s, d, 0.85 + random() * 0.25)) done++; } else for (let t = 0; t < 7 && done < (make === 'banana' ? 3 : 2); t++) if (put(random() * (len + 2) - 1, 3.2 + random() * 5, 0.8 + random() * 0.4)) done++;
      if (done) break;
    }
  }
  return out;
}
