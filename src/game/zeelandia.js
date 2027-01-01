// 安平古堡的兩層紅磚平台：鋪磚的台面、階梯、花圃、老樹和古砲。
// 外框是地圖資料；階梯、花圃、樹和古砲的位置與樣子是示意。
import * as THREE from 'three';

const GRASS = new THREE.Color(0x66793f);
const PAVING = new THREE.Color(0xb58a6c);
export const LOW_M = 2.5; // 下層台面
export const HIGH_M = 5; // 上層台面
export const TERRACE = [[-6622.92, 8975.59], [-6615.74, 8954.16], [-6574.91, 8970.32], [-6602.39, 9011.87], [-6632.09, 8999.96]]; // 逆時針
const LOW_STAIR = { at: [-6598.3, 8932.7], wide: 7 }; // 下層平台南面
const HIGH_STAIR = { at: [-6595.3, 8962.2], wide: 6 }; // 上層平台南面

const edges = (q) => q.map((a, i) => { const e = q[(i + 1) % q.length]; const len = Math.hypot(e[0] - a[0], e[1] - a[1]); const u = [(e[0] - a[0]) / len, (e[1] - a[1]) / len]; return { a, e, len, c: [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], u, v: [u[1], -u[0]] }; }).filter((f) => f.len > 0.05);
const away = (q, f) => { const s = Math.max(0, Math.min(f.len, (q[0] - f.a[0]) * f.u[0] + (q[1] - f.a[1]) * f.u[1])); return Math.hypot(q[0] - f.a[0] - f.u[0] * s, q[1] - f.a[1] - f.u[1] * s); };
const nearest = (q, list) => [...list].sort((m, n) => away(q, m) - away(q, n))[0];
const within = ([x, y], p) => p.reduce((odd, a, i) => { const b = p[(i + 1) % p.length]; return (a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !odd : odd; }, false);

// 花圃：沿著下層平台的邊，避開上層平台和階梯
export function beds(p) {
  const out = [];
  const [walls, upper] = [edges(p), edges(TERRACE)];
  for (const f of walls) {
    const n = Math.floor((f.len - 4) / 10);
    for (let k = 0; k < n; k++) {
      const s = ((k + 0.5) / n) * f.len;
      const q = [f.a[0] + f.u[0] * s - f.v[0] * 4.6, f.a[1] + f.u[1] * s - f.v[1] * 4.6];
      if (!within(q, p) || within(q, TERRACE) || upper.some((e) => away(q, e) < 6) || walls.some((e) => away(q, e) < 3.9)) continue;
      if (Math.hypot(q[0] - LOW_STAIR.at[0], q[1] - LOW_STAIR.at[1]) < 9 || out.some((o) => Math.hypot(o.x - q[0], o.y - q[1]) < 8)) continue;
      out.push({ x: q[0], y: q[1], u: f.u, v: f.v });
    }
  }
  return out;
}
export const oldGuns = () => edges(TERRACE).filter((f) => f.v[1] > -0.5 && f.v[0] < 0.5).flatMap((f) => [0.3, 0.7].map((t) => ({ x: f.a[0] + f.u[0] * f.len * t - f.v[0] * 2.2, y: f.a[1] + f.u[1] * f.len * t - f.v[1] * 2.2, angle: Math.atan2(f.v[1], f.v[0]) })));

export function zeelandia({ p, out, quad, block, prism, add, C }) {
  // 台面鋪紅磚
  const deck = (q, z) => { for (const t of THREE.ShapeUtils.triangulateShape(q.map((a) => new THREE.Vector2(...a)), [])) out.tile.add(t.map((k) => [...q[k], z]), [0, 0, 1], t.map((k) => [(q[k][0] - q[0][0]) / 2, (q[k][1] - q[0][1]) / 2]), PAVING); };
  // 女兒牆，階梯口留空
  const rail = (q, z, gap, h = 0.8) => {
    for (const f of edges(q)) {
      const s0 = (gap.at[0] - f.c[0]) * f.u[0] + (gap.at[1] - f.c[1]) * f.u[1];
      const open = away(gap.at, f) < 1.5;
      const spans = open ? [[-f.len / 2, s0 - gap.wide / 2], [s0 + gap.wide / 2, f.len / 2]] : [[-f.len / 2, f.len / 2]];
      for (const [a, e] of spans) if (e - a > 0.3) { block(f, (a + e) / 2, -0.15, z, e - a, 0.3, h, C.brick, out.tile, 1.2); block(f, (a + e) / 2, -0.15, z + h, e - a + 0.1, 0.42, 0.1, C.stone); }
    }
  };
  const stairs = (q, gap, z0, z1) => {
    const f = { ...nearest(gap.at, edges(q)), c: gap.at };
    const n = Math.round((z1 - z0) / 0.18);
    const run = 0.32;
    for (let i = 0; i < n; i++) block(f, 0, (n - i - 0.5) * run, z0 - 0.05, gap.wide, run, ((i + 1) / n) * (z1 - z0) + 0.05, C.stone, out.cement);
    for (const s of [1, -1]) { const x = s * (gap.wide / 2 + 0.2); for (let i = 0; i < n; i += 2) block(f, x, (n - i - 1) * run, z0 - 0.05, 0.4, run * 2, ((i + 2) / n) * (z1 - z0) + 0.55, C.brick, out.tile, 1.2); }
  };
  return {
    platform() {
      prism(p, -0.3, LOW_M + 0.3, C.brick, out.tile, null);
      deck(p, LOW_M);
      rail(p, LOW_M, LOW_STAIR, 0.7);
      stairs(p, LOW_STAIR, 0, LOW_M);
      for (const [n, b] of beds(p).entries()) {
        const f = { c: [b.x, b.y], u: b.u, v: b.v };
        block(f, 0, 0, LOW_M, 6.4, 3.4, 0.4, C.brick, out.tile, 1.2);
        quad(out.paint, [[-3, -1.5], [3, -1.5], [3, 1.5], [-3, 1.5]].map(([s, d]) => [f.c[0] + f.u[0] * s + f.v[0] * d, f.c[1] + f.u[1] * s + f.v[1] * d, LOW_M + 0.42]), GRASS, [[0, 0], [2, 0], [2, 1], [0, 1]], [0, 0, 1]);
        add('tree', [b.x, b.y, LOW_M + 0.35], n * 1.7, { rank: 0, size: 0.85 + (n % 3) * 0.1, sort: n % 3 === 1 ? 'flame' : 'banyan' });
      }
    },
    terrace() {
      prism(p, LOW_M - 0.1, HIGH_M - LOW_M + 0.1, C.brick, out.tile, null);
      deck(p, HIGH_M);
      rail(p, HIGH_M, HIGH_STAIR);
      stairs(p, HIGH_STAIR, LOW_M, HIGH_M);
      for (const g of oldGuns()) { block({ c: [g.x, g.y], u: [Math.cos(g.angle), Math.sin(g.angle)], v: [-Math.sin(g.angle), Math.cos(g.angle)] }, 0, 0, HIGH_M, 2.6, 1.5, 0.35, C.stone, out.cement); add('smallGun', [g.x, g.y, HIGH_M + 0.35], g.angle, { rank: 0 }); }
    },
  };
}
