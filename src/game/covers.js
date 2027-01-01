// 大棚頂底下的東西：市場的菜攤和菜籃、停車棚的機車和汽車。用途是真實資料，擺法是示意。畫面和碰撞用同一份。
import * as THREE from 'three';
import { rect } from './collision.js';
import { gap2, within } from './houses.js';
import { at, fuse, rod } from './shapes.js';
import { seeded } from './textures.js';

const SIZE = { veg: [2.5, 1.5], crates: [1.5, 1.3], parked: [4.5, 1.85], parkedtruck: [5.2, 1.95] };
const PLAN = { market: { along: 4.2, across: 4.4, edge: 2.4 }, scooters: { along: 0.85, across: 4.4, edge: 1.1 }, cars: { along: 2.75, across: 10.5, edge: 2.5 } };

export function coverThings(p, use, roads) {
  const plan = PLAN[use];
  if (!plan) return [];
  const long = p.map((a, i) => { const e = p[(i + 1) % p.length]; return [Math.hypot(e[0] - a[0], e[1] - a[1]), a, e]; }).sort((m, n) => n[0] - m[0])[0];
  const u = [(long[2][0] - long[1][0]) / long[0], (long[2][1] - long[1][1]) / long[0]];
  const v = [-u[1], u[0]];
  const [s, t] = [u, v].map((d) => p.map((q) => q[0] * d[0] + q[1] * d[1]));
  const [s0, s1, t0, t1] = [Math.min(...s), Math.max(...s), Math.min(...t), Math.max(...t)];
  const random = seeded((Math.round(Math.abs(p[0][0] * 13 + p[0][1] * 7)) % 99991) + 3);
  const turn = Math.atan2(u[1], u[0]);
  const clear = (q, far) => !roads.some((r) => { if (r.z) return false; const m = r.l * 1.5 + 0.5 + far; const f = r.p; for (let i = 2; i + 1 < f.length; i += 2) if (gap2(q, [f[i - 2], f[i - 1]], [f[i], f[i + 1]]) < m * m) return true; return false; });
  const out = [];
  const rows = Math.max(1, Math.floor((t1 - t0 - plan.edge * 2) / plan.across) + 1);
  const cols = Math.max(1, Math.floor((s1 - s0 - plan.edge * 2) / plan.along) + 1);
  if (use === 'cars' && t1 - t0 < 4.4) return [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const [luck, tone, slip] = [random(), random(), random()];
    const a = (s0 + s1) / 2 + (i - (cols - 1) / 2) * plan.along;
    const d = (t0 + t1) / 2 + (j - (rows - 1) / 2) * plan.across;
    const q = [u[0] * a + v[0] * d, u[1] * a + v[1] * d];
    let kind, heading = turn;
    if (use === 'market') { if (luck < 0.18 || i % 9 === 4) continue; kind = luck < 0.68 ? 'veg' : 'crates'; heading += (j % 2 ? Math.PI : 0) + (slip - 0.5) * 0.12; }
    else if (use === 'scooters') { if (luck < 0.22) continue; kind = 'scooter'; heading += Math.PI / 2 + (j % 2 ? Math.PI : 0) + (slip - 0.5) * 0.16; }
    else { if (luck < 0.35) continue; kind = luck > 0.95 ? 'parkedtruck' : 'parked'; heading += Math.PI / 2 + (slip < 0.5 ? Math.PI : 0); }
    const [l, w] = SIZE[kind] ?? [1.7, 0.6];
    const shape = rect(...q, heading, l + 0.5, w + 0.3);
    if (!shape.every((c) => within(c, p)) || !clear(q, l / 2 + 0.6)) continue;
    out.push({ kind, p: [...q, kind === 'parked' || kind === 'parkedtruck' ? 0 : 0.01], heading, rank: use === 'market' ? (i % 3) / 3 : random(), lean: kind === 'scooter' ? 0.12 : 0, color: Math.floor(tone * 8), size: kind === 'veg' || kind === 'crates' ? 0.95 + tone * 0.1 : 1 });
  }
  return out;
}
export const coverBoxes = (things) => things.filter((o) => o.kind !== 'scooter').map((o) => [rect(o.p[0], o.p[1], o.heading, ...SIZE[o.kind]), { kind: o.kind === 'parked' || o.kind === 'parkedtruck' ? 'car' : 'stall' }]);

const box = (w, h, d, x, y, z, o) => at(new THREE.BoxGeometry(w, h, d), x, y, z, o);
const GREENS = [0x5f8f3a, 0x7fa845, 0x3f7434, 0xd9762a, 0xc23a2c, 0xe2c04a, 0x7a3f6b, 0xe9e4cf];
// 一籃菜：塑膠籃加上面凸起來的菜
function basket(x, y, z, k) {
  const parts = [[box(0.56, 0.26, 0.4, x, y + 0.13, z), [0x2f62a8, 0xb8402f, 0x2f7f57, 0xd8a83c][k % 4]]];
  for (let i = 0; i < 6; i++) parts.push([at(new THREE.SphereGeometry(0.11, 6, 4), x + ((i % 3) - 1) * 0.16, y + 0.28, z + ((i >> 1) % 2 ? 0.09 : -0.09)), GREENS[(k * 3 + (i >> 2)) % GREENS.length]]);
  return parts;
}
export const coverShapes = (small) => {
  const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const veg = [[box(2.4, 0.06, 1.2, 0, 0.72, 0), 0x9c8a6a], [box(2.4, 0.35, 0.05, 0, 0.52, 0.58), 0x3d7c86]];
  for (const [x, z] of [[-1.1, -0.5], [1.1, -0.5], [-1.1, 0.5], [1.1, 0.5]]) veg.push([rod([x, 0, z], [x, 0.72, z], 0.03, 5), 0x9aa0a0]);
  for (let i = 0; i < 8; i++) veg.push(...basket(-0.9 + (i % 4) * 0.6, 0.75, i < 4 ? -0.28 : 0.28, i));
  veg.push([rod([1.1, 0.7, -0.5], [1.1, 1.9, -0.5], 0.02, 5), 0x9aa0a0], [at(new THREE.ConeGeometry(0.2, 0.14, 10), 1.1, 1.9, -0.5), 0xd6d2c4]);
  const crates = [[box(1.4, 0.13, 1.2, 0, 0.07, 0), 0x8a6a45]];
  for (let j = 0; j < 4; j++) for (const [n, [x, z]] of [[-0.36, -0.3], [0.36, -0.3], [-0.36, 0.3], [0.36, 0.3]].entries()) { if (j === 3 && n > 1) continue; crates.push([box(0.68, 0.27, 0.54, x, 0.28 + j * 0.3, z), [0x2f62a8, 0xb8402f, 0x2f7f57, 0x3d6fa8][(j + n) % 4]]); if (j === 3 || (j === 2 && n > 1)) crates.push([box(0.58, 0.1, 0.44, x, 0.45 + j * 0.3, z), GREENS[(n + j) % 4]]); }
  return [{ kind: 'veg', cap: small ? 60 : 150, near: 0.9, cast: 2, material: matte, geometry: fuse(veg) }, { kind: 'crates', cap: small ? 40 : 90, near: 0.9, cast: 2, material: matte, geometry: fuse(crates) }];
};
