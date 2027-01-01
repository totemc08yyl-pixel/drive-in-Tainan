// 億載金城：四角有稜堡的環形土牆，中間是操練場。內外兩圈外框是地圖資料，
// 城門在通往護城河橋的步道上；牆高、大砲和銅像的樣子是示意。
import * as THREE from 'three';
import { at, fuse } from './shapes.js';

// 土牆內側的外框（OpenStreetMap relation/2138696 的 inner）
const YARD = [[-6867.2, 7436.5], [-6808.1, 7478.3], [-6807.4, 7484.6], [-6811.7, 7495.7], [-6803.5, 7503.9], [-6800.3, 7503.4], [-6796, 7493.7], [-6803.5, 7484.3], [-6804.1, 7477.9], [-6761.6, 7415.8], [-6759, 7415.8], [-6746.2, 7419.4], [-6736.3, 7413], [-6736.5, 7409.4], [-6747.8, 7405.5], [-6758.9, 7412.9], [-6762.2, 7413], [-6784.9, 7397.7], [-6786.7, 7400], [-6800.5, 7389.7], [-6798.7, 7387.3], [-6824.9, 7367.8], [-6825.5, 7362.7], [-6820.5, 7352.3], [-6827.1, 7344.4], [-6831.1, 7344.7], [-6836.8, 7352.7], [-6829.5, 7363.1], [-6828.9, 7368.9], [-6870.7, 7433.9], [-6873.9, 7435.4], [-6887, 7433.8], [-6896.1, 7442.2], [-6895.5, 7445.2], [-6884.3, 7449.8], [-6872.9, 7438.6]];
export const GATE = { x: -6771, y: 7456.9, n: [0.828, 0.561], half: 4.2 };
export const MOAT = { from: [-6750.2, 7470], to: [-6762.3, 7461.8], w: 3.4 }; // 護城河上的橋
export const WALK_M = 2.3; // 土牆頂的高度
const PARAPET_M = 3.3;
const GRASS = new THREE.Color(0x66793f);

const area = (q) => q.reduce((s, a, i) => { const e = q[(i + 1) % q.length]; return s + a[0] * e[1] - e[0] * a[1]; }, 0) / 2;
export const ccw = (q) => (area(q) < 0 ? [...q].reverse() : q);
const side = (q) => (q[0] - GATE.x) * -GATE.n[1] + (q[1] - GATE.y) * GATE.n[0]; // 沿著牆離城門中心多遠
const out1 = (q) => (q[0] - GATE.x) * GATE.n[0] + (q[1] - GATE.y) * GATE.n[1];

// 在城門兩側把一圈外框切開，回傳從一側繞一圈到另一側的點
export function opened(q, half = GATE.half) {
  const ring = ccw(q);
  for (let i = 0; i < ring.length; i++) {
    const [a, e] = [ring[i], ring[(i + 1) % ring.length]];
    const [s0, s1] = [side(a), side(e)];
    if (Math.abs(out1(a)) > 30 || Math.abs(out1(e)) > 30 || Math.min(s0, s1) > -half || Math.max(s0, s1) < half) continue;
    const cut = (s) => { const t = (s - s0) / (s1 - s0); return [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t]; };
    const dir = s1 > s0 ? 1 : -1;
    return [cut(half * dir), ...ring.slice(i + 1), ...ring.slice(0, i + 1), cut(-half * dir)];
  }
  return null;
}

const GUN_LINE = [[-6828.9, 7368.9], [-6870.7, 7433.9]]; // 向海那一面
export function guns() {
  const [a, e] = GUN_LINE;
  const len = Math.hypot(e[0] - a[0], e[1] - a[1]);
  const u = [(e[0] - a[0]) / len, (e[1] - a[1]) / len];
  const sea = [-u[1], u[0]];
  const big = [0.13, 0.42, 0.71].map((t) => ({ big: true, x: a[0] + u[0] * len * t + sea[0] * 4.4, y: a[1] + u[1] * len * t + sea[1] * 4.4, angle: Math.atan2(sea[1], sea[0]) }));
  // 四個稜堡各一尊小砲，朝外
  const small = [[-6831.2, 7335, -1.7], [-6726, 7408.6, -0.1], [-6905, 7444.6, 3.0], [-6800.6, 7515, 1.5]].map(([x, y, angle]) => ({ big: false, x, y, angle }));
  return [...big, ...small];
}

export function fort({ p, out, quad, block, inset, turned, cap, P, plaque, add, C }) {
  const levels = [[0, -0.3], [0.7, PARAPET_M]];
  const whole = ccw(p);
  const line = (q, d) => { const cutRing = opened(q); return d ? openInset(cutRing, d) : cutRing; };
  // 斷開的線往左邊（城內）平移
  const openInset = (q, d) => inset(q, d).map((a, i) => (i && i < q.length - 1 ? a : shiftEnd(q, i, d)));
  const shiftEnd = (q, i, d) => { const [a, e] = i ? [q.at(-2), q.at(-1)] : [q[0], q[1]]; const l = Math.hypot(e[0] - a[0], e[1] - a[1]); return [q[i][0] - ((e[1] - a[1]) / l) * d, q[i][1] + ((e[0] - a[0]) / l) * d]; };
  const band = (q0, z0, q1, z1, color, list, unit, sign, lift = 0) => { let run = 0; for (let i = 0; i + 1 < q0.length; i++) { const len = Math.hypot(q0[i + 1][0] - q0[i][0], q0[i + 1][1] - q0[i][1]); if (len > 0.05) quad(list, [[...q0[i], z0], [...q0[i + 1], z0], [...q1[i + 1], z1], [...q1[i], z1]], color, [[run / unit, z0 / unit], [(run + len) / unit, z0 / unit], [(run + len) / unit, (z1 + lift) / unit], [run / unit, (z1 + lift) / unit]], [sign * (q0[i + 1][1] - q0[i][1]), -sign * (q0[i + 1][0] - q0[i][0]), lift ? 9 : 0.01]); run += len; } };
  const [o0, o1, o2] = [line(whole, 0), line(whole, levels[1][0]), line(whole, 1.5)];
  band(o0, -0.3, o1, PARAPET_M, C.brick, out.tile, 1.2, 1);
  band(o1, PARAPET_M, o2, PARAPET_M, C.stone, out.cement, 3, 1, 0.8);
  band(o2, WALK_M, o2, PARAPET_M, C.brick, out.tile, 1.2, -1);
  const yard = ccw(YARD);
  const [i0, i1] = [line(yard, 0), line(yard, -2)];
  band(i0, 0, i1, WALK_M, GRASS, out.paint, 4, -1, 2);
  cap([...o2, ...[...i1].reverse()], WALK_M, GRASS);

  // 城門：紅磚拱門，中間的門洞看得穿
  const f = { c: [GATE.x, GATE.y], u: [-GATE.n[1], GATE.n[0]], v: GATE.n };
  const deep = -Math.min(...[i0[0], i0.at(-1)].map(out1)) + 0.5;
  const [d0, d1, H, r, spring, w] = [0.9, -deep, 5, 1.55, 2.2, GATE.half + 0.25];
  const arch = Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * Math.PI; return [-Math.cos(a) * r, spring + Math.sin(a) * r]; });
  const face = (d, s) => {
    const plane = (pts, color = C.brick, list = out.tile, unit = 1.2) => quad(list, pts.map(([a, z]) => P(f, a, d, z)), color, pts.map(([a, z]) => [a / unit, z / unit]), [f.v[0] * s, f.v[1] * s, 0]);
    plane([[-w, -0.3], [-r, -0.3], [-r, H], [-w, H]]); plane([[r, -0.3], [w, -0.3], [w, H], [r, H]]);
    for (let k = 0; k < 12; k++) plane([arch[k], arch[k + 1], [arch[k + 1][0], H], [arch[k][0], H]]);
  };
  face(d0, 1); face(d1, -1);
  const inside = [[-r, -0.3], ...arch, [r, -0.3]];
  for (let k = 0; k + 1 < inside.length; k++) { const [a, e] = [inside[k], inside[k + 1]]; quad(out.tile, [P(f, a[0], d0, a[1]), P(f, e[0], d0, e[1]), P(f, e[0], d1, e[1]), P(f, a[0], d1, a[1])], C.brick, [[0, 0], [0, 0.5], [deep / 1.2, 0.5], [deep / 1.2, 0]], [-f.u[0] * (a[0] + e[0]), -f.u[1] * (a[0] + e[0]), a[1] > spring || e[1] > spring ? -2 : 0]); }
  for (const s of [1, -1]) quad(out.tile, [P(f, s * w, d0, -0.3), P(f, s * w, d1, -0.3), P(f, s * w, d1, H), P(f, s * w, d0, H)], C.brick, [[0, 0], [deep / 1.2, 0], [deep / 1.2, 4.4], [0, 4.4]], [f.u[0] * s, f.u[1] * s, 0]);
  quad(out.cement, [P(f, -w, d0, H), P(f, w, d0, H), P(f, w, d1, H), P(f, -w, d1, H)], C.stone, [[0, 0], [3, 0], [3, 5], [0, 5]], [0, 0, 1]);
  quad(out.cement, [P(f, -r, d0, 0.05), P(f, r, d0, 0.05), P(f, r, d1, 0.05), P(f, -r, d1, 0.05)], C.stone, [[0, 0], [1, 0], [1, 5], [0, 5]], [0, 0, 1]);
  for (const d of [d0 - 0.2, d1 + 0.2]) { block(f, 0, d, H, w * 2, 0.4, 0.25, C.stone); for (let a = -w + 0.45; a < w; a += 1.26) block(f, a, d, H + 0.25, 0.8, 0.4, 0.6, C.brick, out.tile, 1.2); }
  for (let k = 0; k < 12; k++) for (const [d, s] of [[d0 + 0.05, 1], [d1 - 0.05, -1]]) { const o = (q) => { const g = Math.hypot(q[0], q[1] - spring); return [(q[0] / g) * (r + 0.3), spring + ((q[1] - spring) / g) * (r + 0.3)]; }; const [a, e] = [arch[k], arch[k + 1]]; quad(out.paint, [a, e, o(e), o(a)].map(([x, z]) => P(f, x, d, z)), C.stone, [[0, 0], [1, 0], [1, 1], [0, 1]], [f.v[0] * s, f.v[1] * s, 0]); }
  plaque(f, 0, d0 + 0.08, 4.4, 2.9, 'temple', Math.atan2(f.v[1], f.v[0]));

  // 大砲的三合土砲座
  for (const g of guns()) { turned([g.x, g.y], g.big ? [[1.9, WALK_M - 0.1], [1.9, WALK_M + 0.3], [0.01, WALK_M + 0.3]] : [[1.2, WALK_M - 0.1], [1.2, WALK_M + 0.2], [0.01, WALK_M + 0.2]], 18, C.stone, out.cement); add(g.big ? 'bigGun' : 'smallGun', [g.x, g.y, WALK_M + (g.big ? 0.3 : 0.2)], g.angle, { rank: 0 }); }
  add('shen', P(f, 0, -42, 0), Math.atan2(f.v[1], f.v[0]), { rank: 0 });

  // 護城河橋
  const [a, e] = [MOAT.from, MOAT.to];
  const len = Math.hypot(e[0] - a[0], e[1] - a[1]);
  const u = [(e[0] - a[0]) / len, (e[1] - a[1]) / len];
  const b = { c: [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], u, v: [u[1], -u[0]] };
  block(b, 0, 0, -0.1, len, MOAT.w, 0.28, C.stone, out.cement);
  for (const s of [1, -1]) { block(b, 0, s * (MOAT.w / 2 - 0.1), 0.15, len, 0.16, 0.12, C.stone); block(b, 0, s * (MOAT.w / 2 - 0.1), 0.95, len + 0.2, 0.2, 0.12, C.brick); const n = Math.round(len / 1.5); for (let i = 0; i <= n; i++) block(b, (i / n - 0.5) * len, s * (MOAT.w / 2 - 0.1), 0.15, 0.24, 0.24, 0.84, C.brick); }
}

// ---------- 大砲和銅像 ----------
const IRON = 0x2b2e30;
const along = (r0, r1, len, x, z) => at(new THREE.CylinderGeometry(r1, r0, len, 16).rotateZ(-Math.PI / 2), x + len / 2, z, 0);
function gun(size) {
  // 前膛砲：後粗前細，一節一節套起來；下面是鐵砲架和弧形滑軌
  const h = 1.45;
  const parts = [[at(new THREE.SphereGeometry(0.42, 14, 10), -1.35, h, 0), IRON], [along(0.44, 0.44, 1.5, -1.35, h), IRON], [along(0.37, 0.33, 0.9, 0.15, h), IRON], [along(0.27, 0.2, 2, 1.05, h), IRON], [along(0.25, 0.25, 0.12, 3, h), IRON], [along(0.12, 0.12, 0.02, 3.115, h), 0x050505], [at(new THREE.SphereGeometry(0.13, 10, 8), -1.84, h, 0), IRON]];
  for (const s of [1, -1]) {
    const shape = new THREE.Shape([[-1.5, 0.35], [0.9, 0.35], [0.5, 1.3], [-0.3, 1.5], [-1.4, 0.75]].map((q) => new THREE.Vector2(...q)));
    parts.push([at(new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false }), 0, 0, s * 0.52 - 0.05), 0x4a4038], [at(new THREE.BoxGeometry(3, 0.16, 0.18), -0.1, 0.25, s * 0.5), 0x3a3d3f], [at(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 12).rotateX(Math.PI / 2), 1.1, 0.16, s * 0.5), IRON], [at(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 12).rotateX(Math.PI / 2), -1.3, 0.16, s * 0.5), IRON]);
  }
  parts.push([at(new THREE.CylinderGeometry(0.11, 0.11, 1.15, 10).rotateX(Math.PI / 2), 0.05, h, 0), IRON], [at(new THREE.BoxGeometry(0.2, 0.12, 1.1), 0.8, 0.4, 0), 0x4a4038], [at(new THREE.BoxGeometry(0.2, 0.12, 1.1), -1.3, 0.4, 0), 0x4a4038]);
  return fuse(parts).scale(size, size, size);
}
// 沈葆楨銅像：清代官服、官帽，站在石座上
function shen() {
  const [bronze, stone] = [0x8f7650, 0xb4ada0];
  const robe = new THREE.LatheGeometry([[0.01, 0], [0.42, 0], [0.4, 0.3], [0.33, 0.9], [0.3, 1.25], [0.33, 1.5], [0.24, 1.66], [0.1, 1.74], [0.01, 1.74]].map((q) => new THREE.Vector2(...q)), 18).scale(0.8, 1, 1);
  const y = 2.5;
  const parts = [[at(new THREE.BoxGeometry(2.8, 0.4, 2.8), 0, 0.2, 0), stone], [at(new THREE.BoxGeometry(1.7, 2, 1.7), 0, 1.4, 0), stone], [at(new THREE.BoxGeometry(1.95, 0.16, 1.95), 0, 2.42, 0), stone], [at(new THREE.BoxGeometry(0.04, 0.8, 0.8), 0.86, 1.5, 0), 0x3c3f42], [at(robe, 0, y, 0), bronze], [at(new THREE.SphereGeometry(0.15, 14, 12).scale(1, 1.2, 0.95), 0.01, y + 1.9, 0), bronze], [at(new THREE.ConeGeometry(0.1, 0.26, 10).rotateX(Math.PI), 0.11, y + 1.72, 0), bronze], [at(new THREE.CylinderGeometry(0.24, 0.17, 0.1, 16), 0, y + 2.03, 0), bronze], [at(new THREE.ConeGeometry(0.17, 0.16, 14), 0, y + 2.14, 0), bronze], [at(new THREE.SphereGeometry(0.04, 8, 6), 0, y + 2.25, 0), bronze]];
  for (const s of [1, -1]) parts.push([at(new THREE.CylinderGeometry(0.09, 0.15, 0.75, 10).rotateZ(0.25), 0.1, y + 1.2, s * 0.34), bronze], [at(new THREE.BoxGeometry(0.3, 0.1, 0.13), 0.28, y + 0.05, s * 0.14), bronze]);
  return fuse(parts);
}
export function fortShapes() {
  const iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.45 });
  return [
    { kind: 'bigGun', cap: 3, near: 1.7, cast: 1, material: iron, geometry: gun(1.15) },
    { kind: 'smallGun', cap: 4, near: 1.7, cast: 1, material: iron, geometry: gun(0.62) },
    { kind: 'shen', cap: 1, near: 1.7, cast: 1, material: iron, geometry: shen() },
  ];
}
