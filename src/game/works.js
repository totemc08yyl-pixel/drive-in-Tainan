// 施工中的工地：圍籬、大門、地基、怪手、打樁機、砂石車、土堆和材料。資料由 scripts/build-works.mjs 產生。
// 工地的範圍是地圖資料；裡面擺了什麼、機具的樣子是示意。這裡全部自製，沒有用外部模型。
import * as THREE from 'three';
import { Obstacles, rect } from './collision.js';
import { canvasTexture } from './geometry.js';
import { at, fuse, rod, roundBox } from './shapes.js';
import { pairs } from './tiles.js';

export const GATE = { half: 4.4, leaf: 4.1 };
const SPAN = 6; // 地基的柱子間隔
const POURED = 2.9;
const KIND = { e: 'digger', p: 'piler', t: 'dumper', d: 'heap', o: 'office', r: 'rebar', c: 'pipes', w: 'loo', m: 'ply' };
// 佔地的長和寬（長沿著朝向）
const SIZE = { e: [5.6, 2.7], p: [6, 3.2], t: [7.4, 2.5], d: [5.2, 5.2], o: [2.5, 6.1], r: [6, 1.6], c: [2.5, 3.2], w: [1.15, 1.15], m: [2.5, 1.3] };
const turn = (x, y, a, s, d) => [x + Math.cos(a) * s - Math.sin(a) * d, y + Math.sin(a) * s + Math.cos(a) * d];

// 地基上每根柱子的位置；前面幾排已經灌好水泥
export function columns([x, y, a, L, W, k]) {
  const out = [];
  const done = Math.round(L * k * 0.8);
  for (let i = 0; i <= L; i++) for (let j = 0; j <= W; j++) out.push({ p: turn(x, y, a, (i - L / 2) * SPAN, (j - W / 2) * SPAN), a, poured: i < done });
  return out;
}
const slabOf = ([x, y, a, L, W]) => rect(x, y, a, L * SPAN + 2, W * SPAN + 2);

export function workGround(tile, { earth, slab }) {
  for (const p of tile?.a ?? []) earth.polygon(pairs(p));
  for (const b of tile?.b ?? []) slab.polygon(slabOf(b));
}
// 和空地的圍籬同一種畫法
export const workFences = (tile) => (tile?.f ?? []).map(([ax, ay, bx, by, nx, ny, color]) => ({ a: [ax, ay], b: [bx, by], n: [nx, ny], color, back: 0 }));
// 不長草、不停車的範圍：工地裡面，和大門口
export const workYards = (tile) => [...(tile?.a ?? []).map(pairs), ...(tile?.g ?? []).map(([x, y, a]) => rect(...turn(x, y, a, 5, 0), a, 10, 9))];

export function workProps(tile) {
  if (!tile) return [];
  const out = [];
  for (const [k, kind] of Object.entries(KIND)) for (const [x, y, a, n] of tile[k] ?? []) out.push({ kind, p: [x, y, 0], heading: a, rank: 0, color: n % 4, ...(k === 'd' ? { scale: [0.75 + (n % 10) * 0.05, 0.7 + (n % 7) * 0.1, 0.75 + (n % 6) * 0.08] } : {}) });
  for (const b of tile.b ?? []) for (const c of columns(b)) out.push({ kind: c.poured ? 'pillar' : 'cage', p: [...c.p, 0], heading: c.a, rank: 0 });
  for (const [x, y, a, name] of tile.g ?? []) {
    out.push({ kind: 'workGate', p: [x, y, 0], heading: a, rank: 0 });
    const q = turn(x, y, a, 0.14, GATE.half + 2.6);
    out.push({ kind: 'workBoard', p: [...q, 0], heading: a, rank: 0 });
    if (name) out.push({ kind: 'plaque', p: [...turn(x, y, a, 0.16, -(GATE.half + 2.4)), 1.55], heading: a, text: `plain1:${name}`, wide: Math.min(5.6, 1 + name.length * 0.34), rank: 0 });
  }
  return out;
}
export function workObstacles(tile) {
  if (!tile) return null;
  const out = new Obstacles();
  for (const k of Object.keys(KIND)) for (const [x, y, a] of tile[k] ?? []) out.add(rect(x, y, a, ...SIZE[k]), { kind: 'works', z0: 0, z1: 3 });
  for (const b of tile.b ?? []) for (const c of columns(b)) out.add(rect(...c.p, c.a, 0.6, 0.6), { kind: 'works', z0: 0, z1: 3 });
  for (const [x, y, a] of tile.g ?? []) for (const s of [1, -1]) out.add(rect(...turn(x, y, a, -GATE.leaf / 2, s * GATE.half), a, GATE.leaf, 0.12), { kind: 'fence', z0: 0, z1: 2.2 });
  return out;
}

// ---------- 模型。正面朝 +x ----------
// 細小的零件用普通方塊就好，大件的才倒圓角
const box = (w, h, d, x, y, z, r = 0.03, turned) => at(r > 0.03 ? roundBox(w, h, d, r, 1) : new THREE.BoxGeometry(w, h, d), x, y, z, turned);
const [DARK, STEEL, GLASS, RUST] = [0x24272a, 0x8f9699, 0x223038, 0x8a5136];
const disc = (r, w, x, y, z, color, n = 12) => [at(new THREE.CylinderGeometry(r, r, w, n).rotateX(Math.PI / 2), x, y, z), color];
// 履帶：兩頭圓、中間平，裡面看得到輪子
function crawler(long, wide, gauge, h = 0.82) {
  const parts = [];
  for (const s of [1, -1]) {
    const z = s * gauge;
    parts.push([box(long - h, h, wide, 0, h / 2, z, 0.04), DARK]);
    for (const e of [1, -1]) { parts.push(disc(h / 2, wide, e * (long - h) / 2, h / 2, z, DARK, 14), disc(h * 0.3, wide + 0.05, e * (long - h) / 2, h / 2, z, STEEL, 10)); }
    for (let i = 0; i < 4; i++) parts.push(disc(0.13, wide + 0.05, (i / 3 - 0.5) * (long - h - 0.5), 0.22, z, STEEL, 8));
    for (let i = 0; i < 11; i++) for (const y of [0.01, h]) parts.push([box(0.07, 0.05, wide + 0.02, (i / 10 - 0.5) * (long - h), y, z, 0.01), 0x3a3e41]);
  }
  parts.push([box(long * 0.55, 0.32, gauge * 2, 0, h * 0.62, 0), 0x3a3e41]);
  return parts;
}
// 一節吊臂：兩點之間的方樑
function arm(a, b, w0, w1, deep) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const g = new THREE.BoxGeometry(d, 1, deep);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (p.getX(i) < 0 ? w0 : w1));
  g.computeVertexNormals();
  return at(g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, { rz: Math.atan2(b[1] - a[1], b[0] - a[0]) });
}
const cab = (x, y, z) => [[box(1.35, 1.5, 0.98, x, y, z, 0.08), 0xffffff], [box(1.15, 0.86, 1.0, x + 0.02, y + 0.2, z, 0.04), GLASS], [box(1.38, 0.8, 0.8, x + 0.01, y + 0.18, z, 0.04), GLASS], [box(1.45, 0.07, 1.06, x, y + 0.76, z, 0.03), DARK]];
function digger() {
  const body = [[box(2.5, 0.85, 2.45, -0.75, 1.42, 0, 0.14), 0xffffff], [box(0.62, 1, 2.45, -1.95, 1.4, 0, 0.18), 0xe6e0d2], ...cab(0.35, 1.85, -0.7).slice(0, 1), [arm([0.45, 1.5], [1.9, 3.6], 0.42, 0.5, 0.36), 0xffffff], [arm([1.8, 3.62], [3.15, 3.1], 0.48, 0.3, 0.34), 0xffffff], [arm([2.75, 3.5], [3.6, 1.35], 0.4, 0.24, 0.28), 0xffffff]];
  const rest = [...crawler(3.9, 0.56, 1.05), ...cab(0.35, 1.85, -0.7).slice(1), [at(new THREE.CylinderGeometry(0.62, 0.7, 0.24, 18), 0, 0.92, 0), DARK],
    [rod([0.9, 1.35, 0], [1.75, 2.9, 0], 0.085, 8), STEEL], [rod([1.5, 3.66, 0], [2.78, 3.56, 0], 0.075, 8), STEEL], [rod([3.05, 3.5, 0], [3.68, 1.75, 0], 0.06, 8), STEEL], [rod([-1.3, 1.8, 0.7], [-1.3, 2.35, 0.7], 0.06, 8), DARK]];
  // 挖斗：弧形的斗身和前緣的齒
  const bucket = new THREE.CylinderGeometry(0.52, 0.52, 0.95, 12, 1, true, 0.3, 3.9).rotateX(Math.PI / 2);
  rest.push([at(bucket, 3.45, 0.86, 0), 0x55595b], [at(new THREE.CylinderGeometry(0.5, 0.5, 0.94, 12, 1, true, 0.3, 3.9).rotateX(Math.PI / 2).scale(1, 1, 1), 3.45, 0.86, 0), 0x55595b]);
  for (const s of [1, -1]) rest.push([at(new THREE.CircleGeometry(0.52, 12, 0.9, 3.9).rotateY(s > 0 ? 0 : Math.PI), 3.45, 0.86, s * 0.47), 0x4a4e50], [box(0.1, 0.06, 0.1, 1.5, 2.6, s * 0.2), DARK]);
  for (let i = 0; i < 5; i++) rest.push([box(0.24, 0.06, 0.09, 3.1, 0.45, (i - 2) * 0.2, 0.01), STEEL]);
  return { body, rest };
}
// 打樁機：履帶底座、機身、一支高桅桿和螺旋鑽桿
function piler() {
  const body = [[box(3.3, 1.5, 2.7, -1.15, 1.9, 0, 0.12), 0xffffff], ...cab(1, 2.1, -0.9).slice(0, 1), [box(0.66, 15.6, 0.62, 2.35, 8.9, 0, 0.05), 0xffffff]];
  const rest = [...crawler(4.9, 0.7, 1.25, 0.95), ...cab(1, 2.1, -0.9).slice(1), [at(new THREE.CylinderGeometry(0.9, 0.95, 0.26, 18), 0, 1.06, 0), DARK], [box(0.5, 1.3, 2.75, -2.75, 1.9, 0, 0.06), 0x3a3e41],
    [rod([0.2, 2.5, 0.75], [2.1, 9.5, 0.2], 0.1, 8), STEEL], [rod([0.2, 2.5, -0.3], [2.1, 9.5, -0.2], 0.1, 8), STEEL], [box(0.95, 0.5, 0.8, 2.5, 16.85, 0, 0.05), DARK], disc(0.3, 0.2, 2.85, 17.1, 0, STEEL), [box(0.9, 1.1, 0.95, 2.95, 12.6, 0, 0.06), 0xb5392c], [rod([3.05, 0.1, 0], [3.05, 12.2, 0], 0.11, 8), STEEL], [rod([3.05, 13.1, 0], [3.05, 17, 0], 0.025, 5), DARK]];
  for (let i = 0; i < 20; i++) rest.push([at(new THREE.CylinderGeometry(0.36, 0.36, 0.035, 12), 3.05, 0.35 + i * 0.3, 0, { rz: 0.28 }), 0x777d80]);
  for (let i = 0; i < 18; i++) rest.push([box(0.7, 0.04, 0.66, 2.35, 1.6 + i * 0.84, 0, 0.01), DARK]);
  return { body, rest };
}
function dumper() {
  const body = [[box(1.9, 1.05, 2.4, 2.65, 1.12, 0, 0.1), 0xffffff], [box(1.75, 1.1, 2.3, 2.62, 2.05, 0, 0.16), 0xffffff]];
  const rest = [[box(7, 0.28, 0.95, -0.05, 0.84, 0), DARK], [box(0.05, 0.72, 2, 3.5, 2.12, 0, 0.02), GLASS], [box(1.1, 0.56, 2.34, 2.85, 2.18, 0, 0.02), GLASS], [box(0.16, 0.34, 2.42, 3.6, 0.62, 0, 0.04), DARK], [box(0.05, 0.36, 1.5, 3.61, 1.16, 0, 0.01), 0x2f3437]];
  // 砂石斗，裡面裝著土
  const [lo, hi] = [1.05, 2.25];
  rest.push([box(4.9, 0.14, 2.3, -1.15, lo, 0), 0x5d6b62], [box(4.6, 0.3, 2.05, -1.15, 2.12, 0, 0.14), 0x8a6c4b], [box(4.9, 0.12, 2.42, -1.15, hi, 0, 0.02), 0x6f7f74], [box(4.68, 0.16, 2.2, -1.15, hi + 0.01, 0, 0.02), 0x8a6c4b]);
  for (const s of [1, -1]) { rest.push([box(4.9, hi - lo, 0.09, -1.15, (lo + hi) / 2, s * 1.15, 0.01), 0x6f7f74], [box(0.05, 0.22, 0.34, 3.63, 0.92, s * 0.9, 0.02), 0xf2efe2], [box(0.08, 0.4, 0.2, 3.45, 2.15, s * 1.38, 0.03), DARK], [rod([3.3, 2.4, s * 1.15], [3.45, 2.35, s * 1.38], 0.02, 5), DARK]); for (let i = 0; i < 6; i++) rest.push([box(0.1, hi - lo, 0.07, -3.45 + i * 0.92, (lo + hi) / 2, s * 1.22, 0.01), 0x5d6b62]); }
  for (const e of [1, -1]) rest.push([box(0.09, hi - lo + (e > 0 ? 0.35 : 0), 2.3, -1.15 + e * 2.42, (lo + hi) / 2 + (e > 0 ? 0.17 : 0), 0, 0.01), 0x6f7f74]);
  for (const x of [2.55, -1.5, -2.75]) for (const s of [1, -1]) rest.push(disc(0.5, 0.34, x, 0.5, s * 0.98, 0x17191a, 16), disc(0.27, 0.36, x, 0.5, s * 0.98, STEEL, 10));
  return { body, rest };
}
// 一堆土：不規則的錐形，底部散開
function heap() {
  const g = new THREE.SphereGeometry(1, 22, 9, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = g.attributes.position;
  const color = [];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const k = 1 + 0.13 * Math.sin(a * 3 + 0.7) + 0.07 * Math.sin(a * 7 + 2);
    const r = Math.hypot(x, z);
    p.setXYZ(i, x * 3 * k, 2.1 * Math.max(0, 1 - r) ** 1.15 * (1 + 0.12 * Math.sin(a * 5) * r) - 0.03, z * 3 * k);
    color.push(y);
  }
  g.computeVertexNormals();
  return fuse([[g, 0x9a7a55]]);
}
// 貨櫃改的工地辦公室：門窗在正面，屋頂一台冷氣
function office() {
  const body = [[box(2.4, 2.5, 6, 0, 1.42, 0, 0.03), 0xffffff]];
  const rest = [[box(2.44, 0.14, 6.06, 0, 2.7, 0, 0.02), STEEL], [box(2.44, 0.14, 6.06, 0, 0.2, 0, 0.02), 0x596064], [box(0.05, 2, 0.86, 1.2, 1.24, 1.9, 0.01), 0x7f8a90], [box(0.05, 0.1, 0.06, 1.24, 1.2, 1.6, 0.01), DARK], [box(0.5, 0.16, 1.1, 1.45, 0.1, 1.9, 0.01), 0x6b6f70], [box(0.3, 0.56, 0.8, -1.35, 1.9, 1.2, 0.03), 0xe5e5df]];
  for (const z of [-1.9, 0.1]) rest.push([box(0.05, 0.9, 1.25, 1.2, 1.55, z, 0.01), 0xd9dcda], [box(0.06, 0.76, 1.1, 1.21, 1.55, z, 0.01), GLASS], [box(0.07, 0.78, 0.04, 1.215, 1.55, z, 0.005), 0xd9dcda]);
  for (const s of [1, -1]) for (const x of [1.16, -1.16]) rest.push([box(0.12, 2.5, 0.12, x, 1.42, s * 2.96, 0.01), STEEL]);
  for (let i = 0; i < 15; i++) rest.push([box(0.04, 2.3, 0.14, -1.21, 1.42, -2.7 + i * 0.386, 0.01), 0xd2d4cf]);
  return { body, rest };
}
function rebar() {
  const parts = [[box(0.2, 0.2, 1.5, 1.9, 0.1, 0), 0x8b6d49], [box(0.2, 0.2, 1.5, -1.9, 0.1, 0), 0x8b6d49]];
  for (let b = 0; b < 3; b++) for (let i = 0; i < 9; i++) { const r = i ? 0.1 : 0; const a = i * 0.79; parts.push([rod([-2.95 + (i % 3) * 0.08, 0.3 + Math.sin(a) * r, (b - 1) * 0.46 + Math.cos(a) * r], [2.9 + ((i * 5) % 4) * 0.06, 0.3 + Math.sin(a) * r, (b - 1) * 0.46 + Math.cos(a) * r], 0.045, 5), i % 2 ? RUST : 0x6f4733]); }
  for (let b = 0; b < 2; b++) for (let i = 0; i < 7; i++) { const a = i * 0.9; parts.push([rod([-2.9, 0.56 + Math.sin(a) * 0.09, (b - 0.5) * 0.46 + Math.cos(a) * 0.09], [2.9, 0.56 + Math.sin(a) * 0.09, (b - 0.5) * 0.46 + Math.cos(a) * 0.09], 0.045, 5), i % 2 ? RUST : 0x6f4733]); }
  return fuse(parts);
}
// 水泥管：三根在下、兩根在上，看得到裡面是空的
function pipes() {
  const parts = [];
  for (const [y, z] of [[0.5, -1.02], [0.5, 0], [0.5, 1.02], [1.38, -0.51], [1.38, 0.51]]) {
    parts.push([at(new THREE.CylinderGeometry(0.5, 0.5, 2.4, 18, 1, true).rotateZ(Math.PI / 2), 0, y, z), 0xa9a79f]);
    const inner = new THREE.CylinderGeometry(0.4, 0.4, 2.4, 18, 1, true).rotateZ(Math.PI / 2).toNonIndexed();
    const p = inner.attributes.position; const n = inner.attributes.normal;
    for (let i = 0; i < p.count; i += 3) { const b = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]; p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, ...b); }
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    parts.push([at(inner, 0, y, z), 0x6b6a65]);
    for (const s of [1, -1]) parts.push([at(new THREE.RingGeometry(0.4, 0.5, 18).rotateY((s * Math.PI) / 2), s * 1.2, y, z), 0xb7b5ac]);
  }
  for (const s of [1, -1]) parts.push([box(1.6, 0.16, 0.16, 0, 0.08, s * 1.58), 0x8b6d49]);
  return fuse(parts);
}
function loo() {
  return fuse([[box(1.1, 2.1, 1.1, 0, 1.13, 0, 0.03), 0x2d78a8], [box(0.03, 1.8, 0.78, 0.56, 1.1, 0, 0.01), 0x6fa6c7], [box(1.16, 0.16, 1.16, 0, 2.24, 0, 0.06), 0xe9e9e3], [box(0.05, 0.1, 0.05, 0.59, 1.1, 0.28, 0.01), DARK], [box(0.02, 0.18, 0.4, 0.58, 1.75, 0, 0.005), 0xf2f2ec], [rod([-0.4, 2.2, 0.4], [-0.4, 2.7, 0.4], 0.05, 8), 0xe9e9e3]]);
}
function ply() {
  const parts = [[box(2.4, 0.12, 0.1, 0, 0.06, 0.4), 0x8b6d49], [box(2.4, 0.12, 0.1, 0, 0.06, -0.4), 0x8b6d49]];
  for (let i = 0; i < 9; i++) parts.push([box(2.4, 0.045, 1.2, ((i * 7) % 5) * 0.03 - 0.06, 0.15 + i * 0.055, ((i * 3) % 4) * 0.02 - 0.03, 0.005), i % 2 ? 0xc59a56 : 0xd7863a]);
  for (let i = 0; i < 6; i++) parts.push([rod([-1.1, 0.68 + (i % 2) * 0.08, -0.4 + i * 0.16], [1.1, 0.68 + (i % 2) * 0.08, -0.4 + i * 0.16], 0.04, 6), STEEL]);
  return fuse(parts);
}
// 一根柱子的鋼筋籠；pillar 是已經灌好水泥的
function cage(from = 0, tall = 1.9) {
  const parts = [];
  for (let i = 0; i < 8; i++) { const [x, z] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]][i]; parts.push([rod([x * 0.2, from, z * 0.2], [x * 0.2, from + tall - (i % 3) * 0.12, z * 0.2], 0.02, 4), RUST]); }
  for (let h = from + 0.25; h < from + tall - 0.3; h += 0.35) for (const s of [1, -1]) parts.push([box(0.46, 0.025, 0.025, 0, h, s * 0.21, 0.005), RUST], [box(0.025, 0.025, 0.46, s * 0.21, h, 0, 0.005), RUST]);
  return parts;
}
// 大門：兩扇往裡開的鐵皮門，柱子上有紅色警示燈
function gate() {
  const parts = [];
  for (const s of [1, -1]) {
    parts.push([box(0.2, 2.9, 0.2, 0, 1.45, s * GATE.half, 0.02), 0x5b6265], [box(GATE.leaf, 1.95, 0.05, -GATE.leaf / 2, 1.15, s * GATE.half, 0.01), 0xd6b23c]);
    for (let i = 0; i < 9; i++) parts.push([box(0.24, 1.95, 0.07, -0.25 - i * 0.46, 1.15, s * GATE.half, 0.01), i % 2 ? 0x2b2d2e : 0xe3bd3f]);
    for (const y of [0.16, 2.14]) parts.push([box(GATE.leaf, 0.08, 0.1, -GATE.leaf / 2, y, s * GATE.half, 0.01), STEEL]);
  }
  return fuse(parts);
}
const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
const notice = () => canvasTexture(512, 384, (g) => {
  g.fillStyle = '#f4f3ec'; g.fillRect(0, 0, 512, 384);
  g.fillStyle = '#1d5a3c'; g.fillRect(0, 0, 512, 92);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.font = `900 62px ${FONT}`; g.fillText('新建工程施工中', 256, 48, 480);
  g.strokeStyle = '#44504a'; g.lineWidth = 3;
  ['工程名稱', '工　　期', '安全衛生'].forEach((t, i) => { const y = 108 + i * 52; g.strokeRect(14, y, 484, 52); g.beginPath(); g.moveTo(168, y); g.lineTo(168, y + 52); g.stroke(); g.fillStyle = '#26332c'; g.font = `700 28px ${FONT}`; g.fillText(t, 91, y + 27); g.fillText(['新建工程', '依許可證所載', '進場請戴安全帽'][i], 333, y + 27, 310); });
  g.fillStyle = '#e2b52d'; g.fillRect(0, 276, 512, 108);
  g.fillStyle = '#1c1c1a'; g.font = `900 58px ${FONT}`; g.fillText('施工危險　請勿進入', 256, 332, 490);
}, false);

const YELLOWS = [0xe2a11f, 0xd9741f, 0xe6b32a, 0xc9a24a].map((c) => new THREE.Color(c));
const CABS = [0x2f6ea5, 0xd8d6cd, 0x3c8a5f, 0xc4452f].map((c) => new THREE.Color(c));
const BOXES = [0xdfe0da, 0xa9c0cb, 0xdfe0da, 0xcfd6c9].map((c) => new THREE.Color(c));
export function workShapes() {
  const frame = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 });
  const soil = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const two = (kind, { body, rest }, cap, near, tones) => [
    { kind, part: 'body', cap, near, cast: 1, tint: true, tones, material: frame, geometry: fuse(body) },
    { kind, part: 'rest', cap, near, cast: 1, material: frame, geometry: fuse(rest) },
  ];
  const board = new THREE.PlaneGeometry(2.9, 2.1).rotateY(Math.PI / 2).translate(0.07, 2.55, 0);
  return [
    ...two('digger', digger(), 8, 1.4, YELLOWS), ...two('piler', piler(), 4, 2, YELLOWS), ...two('dumper', dumper(), 6, 1.4, CABS), ...two('office', office(), 4, 1.4, BOXES),
    { kind: 'heap', cap: 16, near: 1.5, cast: 1, material: soil, geometry: heap() },
    { kind: 'rebar', cap: 8, near: 0.9, cast: 2, material: frame, geometry: rebar() },
    { kind: 'pipes', cap: 8, near: 1.2, cast: 1, material: frame, geometry: pipes() },
    { kind: 'loo', cap: 4, cast: 1, material: frame, geometry: loo() },
    { kind: 'ply', cap: 6, near: 0.9, cast: 2, material: frame, geometry: ply() },
    { kind: 'cage', cap: 70, near: 0.9, cast: 2, material: frame, geometry: fuse([[box(0.7, 0.08, 0.7, 0, 0.03, 0, 0.02), 0xa5a299], ...cage()]) },
    { kind: 'pillar', cap: 50, near: 1.3, cast: 1, material: frame, geometry: fuse([[box(0.56, POURED, 0.56, 0, POURED / 2, 0, 0.015), 0xaaa79d], ...cage(POURED, 1.1)]) },
    { kind: 'workGate', cap: 4, near: 1.3, cast: 1, material: frame, geometry: gate() },
    { kind: 'workBoard', part: 'frame', cap: 4, cast: 1, material: frame, geometry: fuse([[box(0.08, 2.2, 3, 0, 2.55, 0, 0.02), 0x6b7376], ...[1, -1].map((s) => [box(0.1, 3.6, 0.1, -0.06, 1.8, s * 1.2, 0.01), 0x6b7376])]) },
    { kind: 'workBoard', part: 'face', cap: 4, cast: 0, material: new THREE.MeshStandardMaterial({ map: notice(), roughness: 0.5 }), geometry: board },
  ];
}
