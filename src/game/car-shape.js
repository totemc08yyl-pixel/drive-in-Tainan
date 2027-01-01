// 小客車的造型：車身是一片連續曲面，輪拱、門縫、車燈都沿著它算出來。全部自製，沒有用外部模型。
// 車頭朝 +x、左邊是 -z、原點在車身中心的地面。回傳依材質分組的零件，每個零件是 [幾何, 顏色]。
import * as THREE from 'three';
import { CAR } from './physics.js';
import { at, loft, rod, roundBox, wheelParts } from './shapes.js';

export const WHEEL = { radius: 0.33, width: 0.215, z: 0.775 };
const ARCH_R = 0.395;
const AXLES = [CAR.wheelbase / 2, -CAR.wheelbase / 2];

// 通過各點、不會過衝的平滑曲線
function curve(points) {
  const n = points.length;
  const slope = points.slice(1).map((p, i) => (p[1] - points[i][1]) / (p[0] - points[i][0]));
  const m = points.map((_, i) => (i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i])));
  return (x) => {
    const i = Math.min(n - 2, Math.max(0, points.findIndex((p, k) => k > 0 && x <= p[0]) - 1));
    const h = points[i + 1][0] - points[i][0];
    const t = Math.min(1, Math.max(0, (x - points[i][0]) / h));
    return points[i][1] * (1 + 2 * t) * (1 - t) ** 2 + m[i] * h * t * (1 - t) ** 2 + points[i + 1][1] * t * t * (3 - 2 * t) + m[i + 1] * h * t * t * (t - 1);
  };
}
// 車身三條主要曲線：上緣高度、下緣高度、半寬
const deck = curve([[-2.25, 0.8], [-2.21, 0.9], [-2.1, 0.965], [-1.7, 0.985], [-0.4, 0.95], [1, 0.94], [1.7, 0.865], [2.05, 0.79], [2.19, 0.725], [2.25, 0.64]]);
const floor = curve([[-2.25, 0.38], [-2.2, 0.28], [-2.05, 0.225], [-1.6, 0.2], [1.6, 0.18], [2.08, 0.2], [2.2, 0.27], [2.25, 0.4]]);
const half = curve([[-2.25, 0.66], [-2.2, 0.77], [-2.05, 0.85], [-1.7, 0.888], [-0.6, 0.9], [0.9, 0.9], [1.6, 0.885], [1.95, 0.83], [2.14, 0.73], [2.21, 0.64], [2.25, 0.52]]);
const arch = (x) => Math.max(-1, ...AXLES.map((c) => (Math.abs(x - c) < ARCH_R ? WHEEL.radius + Math.sqrt(ARCH_R ** 2 - (x - c) ** 2) : -1)));
const lower = (x) => Math.max(floor(x), arch(x));
// 某個位置、某個高度的車側有多寬。腰線附近有一道淺淺的折線
export function side(x, y) {
  const k = y > 0.56 ? 0.075 * ((y - 0.56) / 0.4) ** 2 : 0.1 * ((0.56 - y) / 0.36) ** 2;
  return half(x) * (1 - k) + 0.012 * Math.exp(-(((y - 0.7) / 0.035) ** 2)) * (Math.abs(x) < 1.95 ? 1 : 0);
}
const bulge = (k) => 0.05 * (1 - k * k);
const hood = (x, z) => deck(x) + 0.028 * (1 - Math.min(1, (z / (half(x) * 0.84)) ** 2));

const tube = (points, r, n = 18) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), n, r, 5);
// 貼著車身的一片：從車側某處繞過轉角，到車頭或車尾的正面。low、high 是沿路的高度
function wrap(z, from, end, inner, low, high, lift = 0.006) {
  const s = Math.sign(end);
  const path = [];
  for (let i = 0; i <= 14; i++) { const x = from + (end - from) * Math.sin((i / 14) * Math.PI / 2); path.push([x, null]); }
  const edge = (y) => side(end, y);
  for (let i = 1; i <= 6; i++) path.push([end, i / 6]);
  const rows = path.map(([x, k], i) => {
    const t = i / (path.length - 1);
    const [a, b] = [low(t), high(t)];
    return Array.from({ length: 5 }, (_, j) => {
      const y = a + ((b - a) * j) / 4;
      const w = k === null ? side(x, y) : edge(y) + (inner - edge(y)) * k;
      const puff = lift + 0.012 * Math.sin((j / 4) * Math.PI) * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
      const round = k === null ? 0 : bulge(Math.max(w / edge(y), Math.abs(y - 0.56) / 0.3));
      const out = k === null ? Math.max(0, (Math.abs(x) - 1.95) / 0.3) : 1;
      return [x + s * (round + puff * out), y, z * (w + puff * (1 - out * 0.7))];
    });
  });
  return loft(z * s > 0 ? rows.reverse() : rows, { close: false, caps: false });
}
const ease = (points) => { const f = curve(points); return (t) => f(t); };

function shell(fine) {
  const xs = [];
  const step = fine ? 0.055 : 0.14;
  for (let x = -2.05; x <= 2.05; x += step) if (AXLES.every((c) => Math.abs(Math.abs(x - c) - ARCH_R) > step * 0.4)) xs.push(x);
  xs.push(-2.25, -2.235, -2.2, -2.13, 2.12, 2.17, 2.21, 2.235, 2.25);
  for (const c of AXLES) for (const s of [-1, 1]) xs.push(c + s * ARCH_R, c + s * (ARCH_R + 0.004), c + s * ARCH_R * 0.985);
  xs.sort((a, b) => a - b);
  const rise = fine ? 10 : 4;
  const outer = xs.map((x) => {
    const [w, t, a] = [half(x), deck(x), lower(x)];
    const shoulder = Math.max(a + 0.02, t - 0.085);
    const line = [];
    for (let i = 0; i <= rise; i++) { const y = a + ((shoulder - a) * i) / rise; line.push([y, side(x, y)]); }
    const from = side(x, shoulder);
    for (let i = 1; i <= (fine ? 4 : 2); i++) { const q = (i / (fine ? 4 : 2)) * (Math.PI / 2); line.push([shoulder + (t - shoulder) * Math.sin(q), w * 0.84 + (from - w * 0.84) * Math.cos(q)]); }
    for (const f of fine ? [0.62, 0.4, 0.2, 0] : [0.45, 0]) line.push([hood(x, w * f), w * f]);
    return [...line.map(([y, z]) => [x, y, -z]), ...line.slice(0, -1).reverse().map(([y, z]) => [x, y, z])];
  });
  const under = xs.map((x) => { const [a, b, w] = [lower(x), floor(x), side(x, lower(x)) - 0.004]; const inner = Math.min(0.56, w - 0.02); return [[x, a, w], [x, a, inner], [x, b, inner], [x, b, -inner], [x, a, -inner], [x, a, -w]]; });
  // 車頭與車尾微微鼓起，不是一片平板
  const cap = (row, front) => {
    const y0 = (row[0][1] + deck(row[0][0])) / 2;
    const rings = (fine ? [1, 0.93, 0.8, 0.6, 0.35, 0.02] : [1, 0.7, 0.02]).map((k) => row.map(([x, y, z]) => [x + (front ? 1 : -1) * bulge(k), y0 + (y - y0) * k, z * k]));
    return loft(front ? rings : rings.reverse(), { caps: false });
  };
  // 車室下方挖空，從車內才看得到儀表台
  const top = loft(outer, { close: false, caps: false });
  const at = top.attributes.position;
  const inside = (i) => { const [x, z] = [at.getX(i), Math.abs(at.getZ(i))]; return x > -1.6 && x < 0.9 && z < half(x) * 0.8 && at.getY(i) > 0.8; };
  const keep = [];
  for (let i = 0; i < top.index.count; i += 3) { const tri = [0, 1, 2].map((k) => top.index.getX(i + k)); if (!tri.some(inside)) keep.push(...tri); }
  top.setIndex(keep);
  return { paint: [top, cap(outer.at(-1), true), cap(outer[0], false)], under: loft(under, { close: false, caps: false }) };
}

// 車室：一圈圈往上縮的圓角矩形。前後左右各有幾欄，欄位決定是玻璃還是車柱
export const STYLES = {
  sedan: { low: { y: 0.9, f: 1.08, r: -1.8, b: 0.795 }, top: { y: 1.4, f: 0.2, r: -1.02, b: 0.61 }, crown: 0.075 },
  hatch: { low: { y: 0.9, f: 1.1, r: -2.02, b: 0.798 }, top: { y: 1.46, f: 0.27, r: -1.55, b: 0.63 }, crown: 0.075 },
  suv: { low: { y: 0.9, f: 1.04, r: -2.1, b: 0.8 }, top: { y: 1.56, f: 0.22, r: -1.78, b: 0.65 }, crown: 0.08 },
};
export function cabinRing({ y, f, r, b }, fine = true) {
  const [edge, arc, long] = fine ? [8, 5, 14] : [4, 3, 6];
  const c = b * 0.34;
  const pts = [];
  const mid = (f + r) / 2;
  const put = (x, z, tag) => { const end = x > mid ? 0.13 * ((x - mid) / (f - mid)) ** 4 : -0.1 * ((mid - x) / (mid - r)) ** 4; pts.push([x - end * (z / b) ** 2, y, z, tag]); };
  const bend = (cx, cz, from, tag) => { for (let i = 0; i < arc; i++) { const a = from + (i / arc) * (Math.PI / 2); put(cx + Math.cos(a) * c, cz - Math.sin(a) * c, `${tag}${i / arc >= 0.35 ? 'post' : 'glass'}`); } };
  // 從車頭右側開始，繞過左邊、車尾、右邊
  for (let i = 0; i < edge; i++) put(f, b - c - ((b - c) * 2 * i) / edge, 'front');
  bend(f - c, -(b - c), 0, 'A');
  const post = (i) => (i === Math.floor(long * 0.5) ? 'post' : i >= long - (fine ? 2 : 1) ? 'post' : 'window');
  for (let i = 0; i < long; i++) put(f - c - ((f - r - 2 * c) * i) / long, -b, post(i));
  for (let i = 0; i < arc; i++) { const a = Math.PI / 2 + (i / arc) * (Math.PI / 2); put(r + c + Math.cos(a) * c, -(b - c) - Math.sin(a) * c, i / arc < 0.65 ? 'post' : 'rear'); }
  for (let i = 0; i < edge; i++) put(r, -(b - c) + ((b - c) * 2 * i) / edge, 'rear');
  for (let i = 0; i < arc; i++) { const a = Math.PI + (i / arc) * (Math.PI / 2); put(r + c + Math.cos(a) * c, b - c - Math.sin(a) * c, i / arc >= 0.35 ? 'post' : 'rear'); }
  for (let i = 0; i < long; i++) put(r + c + ((f - r - 2 * c) * i) / long, b, post(long - 1 - i));
  for (let i = 0; i < arc; i++) { const a = Math.PI * 1.5 + (i / arc) * (Math.PI / 2); put(f - c + Math.cos(a) * c, b - c - Math.sin(a) * c, i / arc < 0.65 ? 'post' : 'front'); }
  return pts;
}
export const between = (a, b, t) => ({ y: a.y + (b.y - a.y) * t, f: a.f + (b.f - a.f) * t, r: a.r + (b.r - a.r) * t, b: a.b + (b.b - a.b) * t + 0.018 * Math.sin(Math.PI * t) });

function cabin(style, fine) {
  const { low, top, crown } = STYLES[style];
  const rows = (fine ? [0, 0.2, 0.4, 0.6, 0.78, 0.92, 1] : [0, 0.5, 0.92, 1]).map((t) => between(low, top, t));
  const cap = fine ? [[0.985, 0.3], [0.95, 0.55], [0.86, 0.78], [0.66, 0.92], [0.36, 0.985], [0.02, 1]] : [[0.95, 0.5], [0.66, 0.9], [0.02, 1]];
  const [cx, a] = [(top.f + top.r) / 2, (top.f - top.r) / 2];
  for (const [k, h] of cap) rows.push({ y: top.y + crown * h, f: cx + a * k, r: cx - a * k, b: top.b * k });
  const rings = rows.map((r) => cabinRing(r, fine));
  const whole = loft(rings.map((r) => r.map((p) => p.slice(0, 3))), { caps: false });
  const m = rings[0].length;
  const glassRows = fine ? 5 : 2;
  const pick = (test) => { const g = whole.clone(); const from = [...whole.index.array]; const list = []; for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < m; j++) if (test(i, rings[0][j][3])) list.push(...from.slice((i * m + j) * 6, (i * m + j) * 6 + 6)); g.setIndex(list); return g; };
  const isPost = (tag) => tag.endsWith('post');
  return { glass: pick((i, tag) => i < glassRows && !isPost(tag)), paint: pick((i, tag) => i >= glassRows || isPost(tag)), belt: rings[0].map((p) => [p[0], p[1] + 0.045, p[2] * 1.002]), top };
}

export function carShape({ style = 'sedan', fine = true } = {}) {
  const [black, dark, grey, chrome] = [0x0d0e0f, 0x1b1d1f, 0x3b3e41, 0xc9ced1];
  const seg = fine ? 16 : 8;
  const ball = () => new THREE.SphereGeometry(1, seg, fine ? 10 : 6);
  const bodyShell = shell(fine);
  const room = cabin(style, fine);
  const out = { paint: [...bodyShell.paint, room.paint].map((g) => [g, 0xffffff]), glass: [[room.glass, 0xffffff]], trim: [[bodyShell.under, black]], chrome: [], carbon: [], lens: [], head: [], tail: [], reverse: [], left: [], right: [], plate: [] };
  const round = (w, h, d, r) => roundBox(w, h, d, r, fine ? 2 : 1);

  // 車頭：水箱罩、進氣口、下擾流
  out.trim.push([at(round(0.1, 0.13, 0.86, 0.04), 2.255, 0.49, 0), black], [at(round(0.16, 0.12, 1.1, 0.045), 2.16, 0.33, 0), black]);
  for (const y of fine ? [0.455, 0.49, 0.525] : [0.49]) out.chrome.push([at(round(0.02, 0.011, 0.8, 0.005), 2.305, y, 0), chrome]);
  out.carbon.push([at(round(0.26, 0.03, 1.36, 0.014), 2.05, 0.185, 0), 0xffffff], [at(round(0.24, 0.1, 1.24, 0.03), -2.19, 0.29, 0, { rz: -0.25 }), 0xffffff]);
  // 前後車牌
  out.plate.push([at(round(0.02, 0.15, 0.36, 0.008), 2.285, 0.4, 0), 0xf4f4ee], [at(round(0.02, 0.15, 0.36, 0.008), -2.3, 0.6, 0), 0xf4f4ee]);
  for (const z of [-1, 1]) {
    // 側裙、排氣管、門把
    out.carbon.push([at(round(1.72, 0.05, 0.07, 0.02), 0, 0.2, z * 0.83), 0xffffff]);
    out.chrome.push([at(new THREE.CylinderGeometry(0.036, 0.036, 0.14, seg, 1, false).rotateZ(Math.PI / 2), -2.25, 0.285, z * 0.5), chrome]);
    for (const x of [-0.18, -1.02]) out.chrome.push([at(round(0.17, 0.028, 0.035, 0.012), x, 0.79, z * (side(x, 0.79) + 0.012)), chrome]);
    // 頭燈：深色燈殼、兩顆魚眼和一條日行燈
    out.lens.push([wrap(z, 1.72, 2.25, 0.4, ease([[0, 0.7], [0.4, 0.595], [0.7, 0.575], [1, 0.592]]), ease([[0, 0.715], [0.4, 0.692], [0.7, 0.642], [1, 0.622]])), 0xffffff]);
    for (const [x, y, dz] of [[2.245, 0.612, 0.52], [2.165, 0.63, 0.665]]) out.head.push([at(ball(), x, y, z * dz, { s: [0.035, 0.027, 0.036] }), 0xffffff]);
    out.head.push([wrap(z, 1.85, 2.25, 0.4, ease([[0, 0.64], [0.4, 0.583], [0.7, 0.563], [1, 0.58]]), ease([[0, 0.65], [0.4, 0.594], [0.7, 0.575], [1, 0.592]]), 0.012), 0xffffff]);
    // 尾燈：紅色煞車燈在上、方向燈在下、倒車燈靠內側
    out.tail.push([wrap(z, -1.78, -2.25, 0.3, ease([[0, 0.815], [0.4, 0.745], [1, 0.73]]), ease([[0, 0.83], [0.4, 0.825], [0.65, 0.79], [1, 0.76]])), 0xffffff]);
    const turn = z < 0 ? out.left : out.right;
    turn.push([wrap(z, -1.95, -2.25, 0.48, ease([[0, 0.72], [0.4, 0.688], [1, 0.675]]), ease([[0, 0.73], [0.4, 0.735], [1, 0.72]])), 0xffffff], [wrap(z, 1.9, 2.25, 0.46, ease([[0, 0.54], [0.5, 0.515], [1, 0.52]]), ease([[0, 0.55], [0.5, 0.545], [1, 0.54]])), 0xffffff], [at(ball(), 0.88, 1.012, z * 1.05, { s: [0.022, 0.018, 0.06] }), 0xffffff]);
    out.reverse.push([at(round(0.03, 0.045, 0.13, 0.012), -2.268, 0.698, z * 0.39), 0xffffff]);
    // 後照鏡
    out.carbon.push([at(round(0.13, 0.125, 0.21, 0.045), 0.83, 1.02, z * 0.985), 0xffffff]);
    out.trim.push([rod([0.84, 0.935, z * 0.8], [0.83, 0.985, z * 0.92], 0.02, 6), dark]);
    // 門縫、輪拱飾條、引擎蓋接縫
    if (fine) {
      const seam = (line) => out.trim.push([tube(line.map(([x, y]) => [x, y, z * (side(x, y) + 0.0005)]), 0.0045), black]);
      seam([[0.82, 0.24], [0.84, 0.45], [0.83, 0.7], [0.78, 0.9]]);
      seam([[-0.36, 0.22], [-0.36, 0.45], [-0.36, 0.7], [-0.37, 0.9]]);
      seam([[-0.88, 0.24], [-0.9, 0.42], [-1.05, 0.66], [-1.24, 0.78], [-1.3, 0.92]]);
      out.trim.push([tube([1.04, 1.4, 1.75, 2.02].map((x) => [x, hood(x, 0.66) + 0.001, z * (0.7 - (x - 1.04) * 0.07)]), 0.0045), black]);
      out.trim.push([tube([[0.98, 0.985, z * 0.1], [1.0, 1.0, z * -0.25], [0.99, 0.995, z * -0.55]], 0.008, 8), black]); // 雨刷
    }
    for (const c of AXLES) out.trim.push([tube(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI; const [x, y] = [c + Math.cos(a) * ARCH_R, WHEEL.radius + Math.sin(a) * ARCH_R]; return [x, y, z * (side(x, y) + 0.001)]; }), 0.012, fine ? 24 : 10), dark]);
  }
  // 車窗下緣的膠條、第三煞車燈、鯊魚鰭天線
  out.trim.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(room.belt.map((p) => new THREE.Vector3(...p)), true), fine ? 80 : 30, 0.013, 5, true), black]);
  if (fine) out.tail.push([at(round(0.03, 0.02, 0.3, 0.008), room.top.r - 0.02, room.top.y + 0.022, 0), 0xffffff]);
  out.trim.push([at(new THREE.ConeGeometry(0.045, 0.09, 8), room.top.r + 0.2, room.top.y + 0.095, 0, { s: [1.7, 1, 0.5] }), black]);
  // 車室內部，隔著玻璃看得到
  out.cabin = [[at(round(1.9, 0.08, 1.4, 0.03), -0.35, 0.86, 0), dark], [at(round(0.5, 0.16, 1.44, 0.06), 0.72, 0.95, 0), dark], [at(new THREE.TorusGeometry(0.17, 0.016, 6, seg), 0.36, 1.03, -0.36, { ry: Math.PI / 2, rz: 0.4 }), black]];
  for (const z of [-0.36, 0.36]) out.cabin.push([at(round(0.14, 0.42, 0.46, 0.055), -0.32, 1.06, z, { rz: 0.16 }), grey], [at(round(0.09, 0.13, 0.24, 0.04), -0.39, 1.32, z), grey]);
  out.cabin.push([at(round(0.14, 0.36, 1.16, 0.055), -1.2, 1.03, 0, { rz: 0.3 }), grey]);
  return out;
}
// 右後車門，上下車時才換上：打開的門板、門框、玻璃，以及門後面的深色門洞。門的座標以鉸鏈為原點
export const HINGE = [-0.365, 0.86];
export function rearDoor() {
  const [grey, black] = [0x4a4d50, 0x0b0c0d];
  const back = curve([[0.24, -0.885], [0.42, -0.9], [0.66, -1.05], [0.78, -1.22], [0.87, -1.285]]);
  const rows = (lift, flip) => Array.from({ length: 9 }, (_, i) => {
    const y = 0.245 + (0.62 * i) / 8;
    const line = Array.from({ length: 8 }, (_, j) => { const x = HINGE[0] + ((back(y) - HINGE[0]) * j) / 7; return [x, y, side(x, y) + lift]; });
    return flip ? line.reverse() : line;
  });
  const local = (r) => r.map((line) => line.map(([x, y, z]) => [x - HINGE[0], y, z - HINGE[1]]));
  const sheet = (r) => loft(r, { close: false, caps: false });
  const z = (y) => 0.8 - ((y - 0.9) / 0.5) * 0.185 - HINGE[1];
  const frame = [[-0.01, 0.88], [-0.01, 1.35], [-0.56, 1.35], [-0.66, 1.29], [-0.91, 0.9]];
  const bar = frame.slice(1).map((b, i) => [rod([frame[i][0], frame[i][1], z(frame[i][1])], [b[0], b[1], z(b[1])], 0.018, 6), black]);
  const pane = [frame[0], frame[1], frame[2], frame[3], frame[4]].map(([x, y]) => [x, y, z(y)]);
  const glass = new THREE.BufferGeometry();
  glass.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3, 0, 3, 4, 2, 1, 0, 3, 2, 0, 4, 3, 0].flatMap((i) => pane[i]), 3));
  glass.computeVertexNormals();
  const edge = rows(-0.02).map((l) => l.at(-1)).map(([x, y, w]) => [x - HINGE[0], y, w - HINGE[1]]);
  return {
    paint: [[sheet(local(rows(0.004))), 0xffffff], [sheet(local(rows(0.004, true))), 0xffffff]],
    trim: [[sheet(local(rows(-0.055))), grey], [sheet(local(rows(-0.055, true))), grey], [tube(edge, 0.03), black], ...bar, [at(roundBox(0.34, 0.05, 0.05, 0.02), -0.42, 0.66, -0.06), black]],
    glass: [[glass, 0xffffff]],
    hole: [[sheet(rows(0.007)), black], [sheet(rows(0.007, true)), black]],
  };
}
export function driverShape(fine = true) {
  const ball = (r, ...a) => new THREE.SphereGeometry(r, fine ? 16 : 9, fine ? 12 : 6, ...a);
  return [
    [at(roundBox(0.22, 0.42, 0.4, 0.1), -0.18, 1.0, -0.36, { rz: 0.12 }), 0x2f5673], [at(ball(0.105), -0.2, 1.3, -0.36, { s: [1, 1.2, 0.88] }), 0xd0a183],
    [at(ball(0.115, 0, 7, 0, 1.45), -0.215, 1.32, -0.36, { s: [1, 1.12, 0.92], rz: 0.25 }), 0x1c1918],
    ...[-1, 1].flatMap((s) => [[rod([-0.14, 1.12, -0.36 + s * 0.2], [0.1, 0.98, -0.36 + s * 0.23], 0.045), 0x2f5673], [rod([0.1, 0.98, -0.36 + s * 0.23], [0.33, 1.06, -0.36 + s * 0.15], 0.036), 0xd0a183]]),
  ];
}
// 輪胎和輪圈分開，材質才能不一樣
export function wheelShape(fine = true) {
  const [tyre, ...rim] = wheelParts(WHEEL.radius, WHEEL.width, { spokes: fine ? 10 : 5, seg: fine ? 40 : 16, rim: 0x9ea4a7, bar: fine ? 0.1 : 0.2 });
  return { tyre: [tyre], rim };
}
export { AXLES };
