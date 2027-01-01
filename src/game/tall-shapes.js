// 高壓電塔、煙囪、水塔、通訊塔和儲槽的造型。塔的正面朝 x（線路方向），左右是 z。
import * as THREE from 'three';
import { at, fuse } from './shapes.js';

// 種類：0 不畫、1 單根鋼桿、2 小鐵塔（69 kV）、3 中鐵塔（161 kV）、4 大鐵塔（345 kV）
export const BASE = [0, 0.6, 1.9, 3.3, 4.8]; // 塔腳離中心多遠
const LATTICE = { 2: { top: 29, waist: 17, neck: 0.55, arms: [[18.5, 3.2], [22, 3.6], [25.5, 3]], hang: 1.1 }, 3: { top: 44, waist: 26, neck: 0.85, arms: [[27.5, 5], [33, 5.8], [38.5, 4.8]], hang: 1.9 }, 4: { top: 62, waist: 36, neck: 1.3, arms: [[38, 8.2], [46, 9.4], [54, 7.8]], hang: 3.4 } };
const POLE = { top: 27, arms: [[17.5, 2], [20.5, 2.2], [23.5, 1.9]], hang: 1 };
// 電線掛的位置：[離中心多遠, 高度]，由下到上三條；最後是塔頂的地線
export const HANG = [0, 1, 2, 3, 4].map((k) => { const s = k === 1 ? POLE : LATTICE[Math.max(2, k)]; return { arms: s.arms.map(([h, l]) => [l, h - s.hang]), top: s.top }; });

const STEEL = 0x9ba3a6;
// 三角柱做的桿件，面數最少；thick 是粗細
function beam(a, b, thick) {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const d = q.clone().sub(p);
  const g = new THREE.CylinderGeometry(thick, thick, d.length(), 3, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const m = p.add(q).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
}
const insulator = (x, y, z, len) => [[beam([x, y, z], [x, y - len, z], 0.1 + len * 0.03), 0x5d4a42]];

// far 是遠看用的：桿件少一點、粗一點
export function pylon(kind, far = false) {
  const parts = [];
  if (kind === 1) {
    parts.push([at(new THREE.CylinderGeometry(0.2, 0.52, POLE.top, far ? 5 : 10, 1), 0, POLE.top / 2, 0), 0xa9adab], [at(new THREE.CylinderGeometry(0.75, 0.75, 0.35, far ? 5 : 10), 0, 0.17, 0), 0xa39f95]);
    for (const [h, l] of POLE.arms) for (const z of [1, -1]) { parts.push([beam([0, h - 0.15, z * 0.2], [0, h + 0.25, z * l], far ? 0.12 : 0.09), 0xa9adab], ...insulator(0, h + 0.2, z * l, POLE.hang + 0.2)); }
    return fuse(parts);
  }
  const { top, waist, neck, arms, hang } = LATTICE[kind];
  const foot = BASE[kind];
  const thick = (foot / 30) * (far ? 1.5 : 1) + 0.02;
  // 某個高度的半寬：腰以下收得快，腰以上幾乎直的
  const half = (h) => (h < waist ? foot + (neck * 1.25 - foot) * (h / waist) ** 0.82 : neck * 1.25 + (neck * 0.8 - neck * 1.25) * ((h - waist) / (arms[2][0] + 1.5 - waist)));
  const levels = far ? [0, waist * 0.42, waist * 0.75, waist, arms[2][0] + 1.5] : [0, 0.24, 0.45, 0.63, 0.78, 0.9, 1].map((v) => v * waist).concat(arms.flatMap(([h]) => [h, h + 1.5]).filter((h) => h > waist + 0.5));
  const corner = (h, k) => { const r = half(h); return [[r, h, r], [r, h, -r], [-r, h, -r], [-r, h, r]][k % 4]; };
  for (let i = 1; i < levels.length; i++) for (let k = 0; k < 4; k++) {
    const [lo, hi] = [levels[i - 1], levels[i]];
    parts.push([beam(corner(lo, k), corner(hi, k), thick), STEEL], [beam(corner(lo, k), corner(hi, k + 1), thick * 0.55), STEEL]);
    if (!far || i < 3) parts.push([beam(corner(lo, k + 1), corner(hi, k), thick * 0.55), STEEL]);
    if (!far) parts.push([beam(corner(hi, k), corner(hi, k + 1), thick * 0.5), STEEL]);
  }
  const head = arms[2][0] + 1.5;
  for (let k = 0; k < 4; k++) parts.push([beam(corner(head, k), [0, top, 0], thick * 0.8), STEEL]);
  for (const [h, l] of arms) for (const z of [1, -1]) {
    const r = half(h);
    for (const x of [r, -r]) parts.push([beam([x, h, z * r], [0, h + 0.1, z * l], thick * 0.7), STEEL], [beam([x, h + 1.5, z * half(h + 1.5)], [0, h + 0.1, z * l], thick * 0.6), STEEL]);
    if (!far) for (const f of [0.35, 0.68]) { const q = r + (l - r) * f; const w = r * (1 - f); parts.push([beam([w, h + 0.04, z * q], [-w, h + 0.04, z * q], thick * 0.4), STEEL], [beam([w, h + 0.04, z * q], [w * 0.95, h + 1.5 - 1.4 * f, z * q], thick * 0.4), STEEL], [beam([-w, h + 0.04, z * q], [-w * 0.95, h + 1.5 - 1.4 * f, z * q], thick * 0.4), STEEL]); }
    parts.push(...insulator(0, h + 0.05, z * l, hang));
  }
  if (!far) for (let k = 0; k < 4; k++) { const [x, , z] = corner(0, k); parts.push([at(new THREE.CylinderGeometry(0.4, 0.55, 0.5, 8), x, 0.2, z), 0xa39f95]); }
  return fuse(parts);
}

// 半徑和高度都做成 1，擺放時再放大；分段要細一點，看起來才圓
export const SHAPES = {
  chimney() { const ring = (y0, y1, c) => [at(new THREE.CylinderGeometry(0.62 + 0.38 * (1 - y1), 0.62 + 0.38 * (1 - y0), y1 - y0, 18, 1, true), 0, (y0 + y1) / 2, 0), c]; return fuse([ring(0, 0.6, 0xb9b4a8), ...[0, 1, 2, 3, 4].map((i) => ring(0.6 + i * 0.08, 0.68 + i * 0.08, i % 2 ? 0xe4e0d6 : 0xb23a2c)), [at(new THREE.CylinderGeometry(0.58, 0.58, 0.01, 18), 0, 0.985, 0), 0x1d1b1a]]); },
  water() { return fuse([[at(new THREE.CylinderGeometry(0.42, 0.55, 0.72, 16, 1, true), 0, 0.36, 0), 0xb9b6ac], [at(new THREE.CylinderGeometry(1.5, 0.45, 0.14, 24, 1, true), 0, 0.72, 0), 0xaeb0aa], [at(new THREE.CylinderGeometry(1.5, 1.5, 0.17, 24, 1, true), 0, 0.875, 0), 0xc4cdd0], [at(new THREE.ConeGeometry(1.55, 0.05, 24), 0, 0.985, 0), 0x9aa6aa], ...[0.25, 0.5].map((y) => [at(new THREE.CylinderGeometry(0.56, 0.56, 0.008, 16), 0, y, 0), 0x8f8f88])]); },
  mast() { const out = []; for (let i = 0; i < 9; i++) { const [lo, hi] = [i / 10, (i + 1) / 10]; const w = (h) => 1 - h * 0.82; const c = i % 2 ? 0xe6e3dc : 0xb5392c; const p = (h, k) => [Math.cos((k * Math.PI * 2) / 3) * w(h), h, Math.sin((k * Math.PI * 2) / 3) * w(h)]; for (let k = 0; k < 3; k++) { out.push([beamFlat(p(lo, k), p(hi, k), 0.05), c], [beamFlat(p(lo, k), p(hi, k + 1), 0.028), c]); } } out.push([at(new THREE.CylinderGeometry(0.03, 0.05, 0.1, 5), 0, 0.95, 0), 0xe6e3dc]); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; out.push([at(new THREE.BoxGeometry(0.12, 0.05, 0.22), Math.cos(a) * 0.5, k < 3 ? 0.86 : 0.78, Math.sin(a) * 0.5, { ry: -a }), 0xd9dcdc]); } return fuse(out); },
  tank() { return fuse([[at(new THREE.CylinderGeometry(1, 1, 0.94, 28, 1, true), 0, 0.47, 0), 0xd4d6d2], [at(new THREE.ConeGeometry(1.01, 0.07, 28), 0, 0.97, 0), 0xc2c6c4], ...[0.3, 0.62].map((y) => [at(new THREE.CylinderGeometry(1.006, 1.006, 0.012, 28, 1, true), 0, y, 0), 0xaab0b0]), [at(new THREE.BoxGeometry(0.05, 0.94, 0.07), 1.01, 0.47, 0), 0x7c8486]]); },
  silo() { return fuse([[at(new THREE.CylinderGeometry(1, 1, 0.8, 20, 1, true), 0, 0.42, 0), 0xb9bfc0], [at(new THREE.ConeGeometry(1.03, 0.18, 20), 0, 0.91, 0), 0x9fa7a9], ...[0.15, 0.3, 0.45, 0.6, 0.75].map((y) => [at(new THREE.CylinderGeometry(1.012, 1.012, 0.012, 20, 1, true), 0, y, 0), 0x959d9f])]); },
};
// 單位大小的桿件：高度會被放大很多，粗細只算水平方向
function beamFlat(a, b, r) {
  const g = new THREE.CylinderGeometry(r, r, 1, 3, 1, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5; p.setXYZ(i, p.getX(i) + a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, p.getZ(i) + a[2] + (b[2] - a[2]) * t); }
  return g;
}
