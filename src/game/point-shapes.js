// 公共自行車、雕像、紀念碑和郵筒的樣子，都是通用款，沒有品牌標誌。正面朝 +z。
import * as THREE from 'three';
import { docks, sizeOf } from './places.js';
import { at, fuse, loft, oval, rod, roundBox } from './shapes.js';
import { finish } from './textures.js';

const [WHITE, YELLOW, DARK, STEEL, GREY] = [0xeceeea, 0xe9a51c, 0x23292c, 0x9aa3a6, 0x6d777b];

// 低跨點的公共自行車，車頭朝 -z，前輪卡在車柱上
function bike() {
  const out = [];
  const wheel = (z) => {
    out.push([at(new THREE.TorusGeometry(0.3, 0.026, 6, 18), 0, 0.33, z, { ry: Math.PI / 2 }), DARK], [at(new THREE.TorusGeometry(0.272, 0.012, 4, 18), 0, 0.33, z, { ry: Math.PI / 2 }), STEEL]);
    for (let k = 0; k < 3; k++) { const t = (k * Math.PI) / 3; out.push([rod([0, 0.33 + Math.sin(t) * 0.27, z + Math.cos(t) * 0.27], [0, 0.33 - Math.sin(t) * 0.27, z - Math.cos(t) * 0.27], 0.005, 3), STEEL]); }
    out.push([at(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 8), 0, 0.33, z, { rz: Math.PI / 2 }), STEEL]);
    out.push([at(new THREE.TorusGeometry(0.345, 0.03, 5, 12, Math.PI * 0.8), 0, 0.33, z, { ry: Math.PI / 2 }).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, 0)), YELLOW]);
  };
  wheel(-0.54); wheel(0.52);
  const tube = (a, b, r = 0.024, c = WHITE) => out.push([rod(a, b, r, 7), c]);
  // 車架：一根粗的低跨斜管、座管、後叉、前叉
  tube([0, 0.72, -0.36], [0, 0.36, -0.06], 0.036); tube([0, 0.36, -0.06], [0, 0.31, 0.12], 0.036);
  tube([0, 0.3, 0.12], [0, 0.86, 0.26], 0.026); tube([0, 0.31, 0.12], [0, 0.33, 0.52], 0.02); tube([0, 0.66, 0.21], [0, 0.33, 0.52], 0.016);
  tube([0, 1.0, -0.3], [0, 0.66, -0.4], 0.026); for (const x of [-0.06, 0.06]) tube([x, 0.66, -0.4], [x, 0.33, -0.54], 0.016);
  tube([-0.27, 1.03, -0.2], [0.27, 1.03, -0.2], 0.014, DARK); tube([0, 1.02, -0.3], [0, 1.03, -0.2], 0.018, DARK);
  out.push([at(roundBox(0.19, 0.075, 0.27, 0.035, 1), 0, 0.92, 0.28), DARK], [at(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 10), 0, 0.3, 0.12, { rz: Math.PI / 2 }), GREY]);
  tube([0.1, 0.3, 0.12], [0.1, 0.17, 0.02], 0.012, GREY); tube([-0.1, 0.3, 0.12], [-0.1, 0.43, 0.22], 0.012, GREY);
  // 車籃、尾燈
  for (const [w, h, d, x, y, z] of [[0.34, 0.2, 0.012, 0, 0.9, -0.62], [0.34, 0.2, 0.012, 0, 0.9, -0.4], [0.012, 0.2, 0.22, -0.17, 0.9, -0.51], [0.012, 0.2, 0.22, 0.17, 0.9, -0.51], [0.34, 0.012, 0.22, 0, 0.8, -0.51]]) out.push([at(new THREE.BoxGeometry(w, h, d), x, y, z), 0x3a4347]);
  out.push([at(new THREE.BoxGeometry(0.05, 0.04, 0.03), 0, 0.74, 0.5), 0x9c1e18]);
  return out;
}
const dock = () => [[at(roundBox(0.2, 0.78, 0.24, 0.05, 1), 0, 0.42, -0.82), 0xd9dcd8], [at(roundBox(0.21, 0.1, 0.25, 0.04, 1), 0, 0.84, -0.82), YELLOW], [at(new THREE.BoxGeometry(0.1, 0.06, 0.012), 0, 0.72, -0.695), DARK], [at(new THREE.BoxGeometry(0.7, 0.03, 0.34), 0, 0.045, -0.82), GREY]];
// 服務立柱：螢幕朝馬路，上面掛站名
const totem = () => [[at(roundBox(0.62, 2.25, 0.2, 0.05, 1), 0, 1.15, 0), 0xe8eae6], [at(roundBox(0.64, 0.34, 0.22, 0.04, 1), 0, 2.12, 0), YELLOW], [at(new THREE.BoxGeometry(0.34, 0.26, 0.02), 0, 1.3, 0.105), 0x1c3038], [at(new THREE.BoxGeometry(0.16, 0.12, 0.02), 0, 1.02, 0.105), DARK], [at(roundBox(0.74, 0.1, 0.34, 0.03, 1), 0, 0.06, 0), GREY]];

const STONE = 0xa9a69c;
const BRONZE = 0x7d6f4c;
const base = (w, h) => [[at(roundBox(w, 0.16, w, 0.03, 1), 0, 0.08, 0), STONE], [at(roundBox(w * 0.78, h - 0.28, w * 0.78, 0.03, 1), 0, h / 2, 0), 0xb9b5aa], [at(roundBox(w * 0.88, 0.14, w * 0.88, 0.03, 1), 0, h - 0.07, 0), STONE]];
// 站著的銅像：長袍從肩膀一路收到腳邊
function statue() {
  const up = (rings) => at(loft(rings.map(([y, d, w, z = 0]) => oval(y, z, d, w, 12, 2.3))), 0, 1.1, 0, { rz: Math.PI / 2 });
  // loft 沿 x 長，轉 90 度後 x 變成高度、y 變成左右，所以再轉半圈讓寬的那面朝前
  const figure = [up([[0, 0.3, 0.24], [0.35, 0.27, 0.21], [0.85, 0.23, 0.17], [1.15, 0.25, 0.17], [1.4, 0.27, 0.16], [1.5, 0.18, 0.12], [1.55, 0.075, 0.075], [1.6, 0.07, 0.075]]), up([[1.58, 0.05, 0.06], [1.64, 0.095, 0.11], [1.74, 0.108, 0.125], [1.83, 0.09, 0.105], [1.88, 0.03, 0.035]])];
  const arm = (s) => [[rod([s * 0.25, 2.5, 0], [s * 0.34, 2.12, 0.06], 0.062, 8), BRONZE], [rod([s * 0.34, 2.12, 0.06], [s * 0.18, 1.98, 0.24], 0.052, 8), BRONZE], [at(new THREE.SphereGeometry(0.068, 8, 6), s * 0.34, 2.12, 0.06), BRONZE], [at(new THREE.SphereGeometry(0.06, 8, 6), s * 0.17, 1.98, 0.25), BRONZE], [at(new THREE.SphereGeometry(0.085, 8, 6), s * 0.235, 2.5, 0), BRONZE]];
  return [...base(1.5, 1.1), ...figure.map((g) => [g, BRONZE]), ...arm(1), ...arm(-1)];
}
const slab = (w, h) => [[at(roundBox(w, 0.4, 0.95, 0.04, 1), 0, 0.2, 0), STONE], [at(roundBox(w * 0.66, h, 0.24, 0.06, 1), 0, 0.38 + h / 2, 0), 0x8c8a82], [at(new THREE.BoxGeometry(w * 0.5, h * 0.72, 0.02), 0, 0.42 + h / 2, 0.122), 0x45484a], ...[-0.18, 0, 0.18].map((x) => [at(new THREE.BoxGeometry(0.035, h * 0.56, 0.01), x, 0.42 + h / 2, 0.135), 0xb89a55])];
// 三種公共藝術：斜立的環、扭轉的柱、交錯的彎片
const ring = () => [...base(1.3, 0.5), [at(new THREE.TorusGeometry(0.95, 0.13, 10, 30), 0, 1.45, 0, { ry: 0.5 }), 0xb9452f], [at(new THREE.TorusGeometry(0.55, 0.09, 8, 24), 0, 1.3, 0, { ry: -0.7, rx: 0.3 }), 0xd9dcd8]];
function twist() {
  const rings = Array.from({ length: 15 }, (_, i) => { const t = i / 14; const r = 0.42 * (1 - t * 0.55); return Array.from({ length: 12 }, (_, k) => { const a = -(k / 12) * Math.PI * 2; const q = r * (0.72 + 0.28 * Math.cos(a * 3)); return [0.5 + t * 2.5, Math.sin(a + t * 2.6) * q, Math.cos(a + t * 2.6) * q]; }); });
  return [...base(1.4, 0.5), [at(loft(rings), 0, 0, 0, { rz: Math.PI / 2 }), 0x8fa0a8]];
}
const fins = () => [...base(1.6, 0.4), ...[0, 1, 2].map((k) => [at(new THREE.TorusGeometry(0.9 - k * 0.14, 0.07, 6, 18, Math.PI * 0.8), -0.35 + k * 0.28, 0.4, 0, { ry: k * 1.05, s: [1, 1.9 - k * 0.3, 2] }), [0x2f6f8c, 0xd0982f, 0x3d7d5a][k]]), [at(new THREE.SphereGeometry(0.24, 14, 10), 0, 1.15, 0), 0xd9dcd8]];
// 安平港邊的林默娘像：白色石像連底座約 20 公尺高。頭戴冕冠，雙手在胸前持笏
function mazu() {
  const W = 0xe9e7e0;
  // 一圈圈由下往上：高度、半寬、半深、左右位置、前後位置、直摺的深淺
  const body = (rings, n = 36) => at(loft(rings.map(([y, w, d, x = 0, z = 0, fold = 0]) => Array.from({ length: n }, (_, k) => { const t = -(k / n) * Math.PI * 2; const r = 1 + fold * Math.cos(t * 12); return [y, -x + Math.sin(t) * w * r, z + Math.cos(t) * d * r]; }))), 0, 4, 0, { rz: Math.PI / 2 });
  const out = [[at(roundBox(7, 0.9, 7, 0.1, 1), 0, 0.45, 0), STONE], [at(roundBox(5.6, 3, 5.6, 0.12, 1), 0, 2.3, 0), 0xc9c5ba], [at(roundBox(6.1, 0.4, 6.1, 0.1, 1), 0, 3.9, 0), STONE]];
  out.push([body([[0, 2.25, 1.8, 0, 0, 0.05], [0.8, 2.1, 1.65, 0, 0, 0.05], [4, 1.8, 1.35, 0, 0, 0.04], [7, 1.65, 1.2, 0, 0, 0.025], [8.6, 1.6, 1.1], [10, 1.8, 1.1], [10.9, 1.78, 1.02], [11.5, 1.35, 0.85], [12, 0.75, 0.62], [12.3, 0.46, 0.46], [12.9, 0.44, 0.46]]), W]);
  out.push([body([[12.55, 0.3, 0.35, 0, 0.06], [12.85, 0.52, 0.6, 0, 0.05], [13.4, 0.66, 0.74], [14, 0.68, 0.76], [14.6, 0.5, 0.56], [14.8, 0.2, 0.2]], 20), W]);
  // 髮髻、冕冠和前面的垂珠
  out.push([body([[13.3, 0.72, 0.5, 0, -0.42], [14, 0.78, 0.66, 0, -0.28], [14.5, 0.74, 0.72, 0, -0.08], [14.85, 0.62, 0.66], [15.2, 0.6, 0.62]], 18), W], [at(roundBox(1.5, 0.13, 2, 0.05, 1), 0, 19.25, 0.1, { rx: 0.06 }), W]);
  for (let k = -3; k <= 3; k++) out.push([rod([k * 0.2, 19.2, 1.04], [k * 0.2, 18.55, 1.04], 0.035, 5), W]);
  // 手臂貼著身體彎到胸前，寬袖從前臂垂下來
  for (const s of [-1, 1]) {
    out.push([body([[8.7, 0.44, 0.5, s * 1.72, 0.3], [9.6, 0.5, 0.55, s * 1.72, 0.12], [10.7, 0.48, 0.52, s * 1.5, 0], [11.3, 0.25, 0.3, s * 1.25, 0]], 16), W]);
    out.push([body([[4.6, 0.3, 0.1, s * 1.5, 1.3], [5.6, 0.5, 0.2, s * 1.4, 1.32, 0.05], [7.4, 0.72, 0.34, s * 1.2, 1.25, 0.05], [8.8, 0.86, 0.46, s * 1.05, 1.15], [9.4, 0.72, 0.4, s * 0.95, 1.1], [9.6, 0.4, 0.2, s * 0.9, 1.1]], 24), W]);
  }
  out.push([at(roundBox(0.42, 2.5, 0.14, 0.05, 1), 0, 14, 1.72, { rx: -0.1 }), W], [at(roundBox(0.95, 0.6, 0.6, 0.2, 2), 0, 13, 1.55), W]);
  return out;
}
// 白色燈塔，頂上是玻璃燈室
const lighthouse = () => [[at(new THREE.CylinderGeometry(2.3, 2.5, 0.8, 20), 0, 0.4, 0), STONE], [at(new THREE.CylinderGeometry(1.15, 1.9, 13.4, 20), 0, 7.4, 0), 0xeceae4], [at(new THREE.CylinderGeometry(1.8, 1.5, 0.35, 20), 0, 14.2, 0), 0xd6d4cc], ...Array.from({ length: 12 }, (_, k) => [rod([Math.cos(k * 0.5236) * 1.7, 14.3, Math.sin(k * 0.5236) * 1.7], [Math.cos(k * 0.5236) * 1.7, 15.3, Math.sin(k * 0.5236) * 1.7], 0.03, 4), 0xd6d4cc]), [at(new THREE.TorusGeometry(1.7, 0.04, 5, 24), 0, 15.3, 0, { rx: Math.PI / 2 }), 0xd6d4cc], [at(new THREE.CylinderGeometry(0.95, 0.95, 1.7, 12), 0, 15.25, 0), 0x9fb9bd], [at(new THREE.ConeGeometry(1.2, 0.9, 16), 0, 16.55, 0), 0x3d4a4e], [rod([0, 16.9, 0], [0, 18, 0], 0.04, 5), 0x3d4a4e], [at(new THREE.BoxGeometry(0.95, 2.1, 0.1), 0, 1.85, 1.84), 0x4a5a5f], ...[5.5, 9, 12].map((y) => [at(new THREE.BoxGeometry(0.45, 0.8, 0.1), 0, y, 1.98 - y * 0.056), 0x4a5a5f])];
// 郵筒：綠的寄平信，紅的寄限時
function post() {
  const box = (x, c) => [[at(roundBox(0.5, 0.86, 0.42, 0.06, 1), x, 0.86, 0), c], [at(new THREE.CylinderGeometry(0.21, 0.21, 0.5, 14, 1, false, 0, Math.PI), x, 1.27, 0, { rz: Math.PI / 2 }), c], [at(new THREE.BoxGeometry(0.34, 0.045, 0.02), x, 1.16, 0.212), 0x15191b], [at(new THREE.BoxGeometry(0.3, 0.2, 0.01), x, 0.92, 0.212), 0xeef0ea], [at(new THREE.BoxGeometry(0.42, 0.44, 0.34), x, 0.22, 0), 0x6d777b]];
  return [...box(-0.3, 0x1c6a43), ...box(0.3, 0xb3261f)];
}

export function pointShapes(small) {
  const solid = finish.trim();
  const one = (kind, parts, cap, near, cast = 1) => ({ kind, cap, near, cast, material: solid, geometry: fuse(parts) });
  return [one('ubike', [...bike(), ...dock()], small ? 26 : 60, small ? 0.45 : 0.6, 2), one('udock', dock(), small ? 24 : 40, 0.5, 0), one('utotem', totem(), 5, 0.9),
    one('statue', statue(), 8, 0.8), one('stele', slab(1.8, 1.7), 5, 0.8), one('art0', ring(), 4, 0.9), one('art1', twist(), 4, 0.9), one('art2', fins(), 4, 0.9), one('post', post(), 3, 0.7), one('mazu', mazu(), 1, 1), one('lighthouse', lighthouse(), 2, 1)];
}

// 一個設施要擺的物件
export function pointProps(p) {
  const [l] = sizeOf(p);
  const P = (u, v) => [p.x + Math.cos(p.a) * u - Math.sin(p.a) * v, p.y + Math.sin(p.a) * u + Math.cos(p.a) * v];
  const prop = (kind, q, h = 0, more) => ({ kind, p: [q[0], q[1], h], heading: p.a, rank: 0, ...more });
  const sign = (q, h, wide) => prop('plaque', q, h, { heading: p.a - Math.PI / 2, text: `plain1:${p.n}`, wide });
  if (p.k === 'bike') return [prop('utotem', P(-l / 2 + 0.45, 0)), sign(P(-l / 2 + 0.45, -0.13), 1.66, 0.58), ...docks(p).map((d) => prop(d.full ? 'ubike' : 'udock', [d.x, d.y]))];
  const plate = { statue: [0.6, 0.55, 1], stele: [0.5, 0.2, 1.2], art0: [0.52, 0.27, 0.9], art1: [0.56, 0.27, 0.9], art2: [0.64, 0.22, 0.9], mazu: [2.83, 2.3, 3], lighthouse: [2.52, 0.42, 1.8] }[p.k];
  return [prop(p.k, [p.x, p.y]), ...(p.n && plate ? [sign(P(0, -plate[0]), plate[1], plate[2])] : [])];
}
