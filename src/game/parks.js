// 公園和夜市：步道、長椅、矮路燈、涼亭、噴水池，還有夜市的攤位和逛街的人。資料由 scripts/build-parks.mjs 產生。
// 攤位上寫的是常見小吃，不是真實店家。
import * as THREE from 'three';
import { canvasTexture } from './geometry.js';
import { at, fuse, rod, roundBox } from './shapes.js';
import { pairs } from './tiles.js';
import { isWonder } from './wonders.js';

const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
const STALLS = [['蚵仔煎', 0xc8362b, '#c8281e'], ['鹽酥雞', 0xe0952a, '#d2691e'], ['珍珠奶茶', 0x2f6fb0, '#1d5b9b'], ['烤魷魚', 0xd9c23a, '#9b2c1f'], ['地瓜球', 0x3a8a5c, '#24734a'], ['套圈圈', 0x7a4aa0, '#6a358f']];
export const STALL_KINDS = STALLS.length;

export function parkProps(tile) {
  const out = [];
  const add = (kind, x, y, heading, more) => out.push({ kind, p: [x, y, 0], heading, rank: 0, ...more });
  for (const [x, y, a] of tile?.b ?? []) add('bench', x, y, a);
  for (const [x, y, a] of tile?.l ?? []) add('plamp', x, y, a);
  for (const [x, y, a, size] of tile?.s ?? []) add('pavilion', x, y, a, { scale: [size / 3.6, 1, size / 3.6] });
  for (const [x, y, a, size] of tile?.w ?? []) if (!isWonder(x, y)) add('fountain', x, y, a, { scale: [size / 3.6, 1, size / 3.6] });
  for (const [x, y, a] of tile?.e ?? []) add('gym', x, y, a);
  for (const [x, y, a, n] of tile?.n ?? []) { add('parkstone', x, y, a); out.push({ kind: 'plaque', p: [x + Math.cos(a) * 0.235, y + Math.sin(a) * 0.235, 0.86], heading: a, text: `plain2:${n}`, wide: 1.9, rank: 0 }); }
  for (const [x, y, a, s] of tile?.i ?? []) add('pondrock', x, y, a, { scale: [s, s * 0.9, s] });
  for (const [x, y, a] of tile?.y ?? []) add('lotus', x, y, a);
  for (const [x, y, a] of tile?.d ?? []) out.push({ kind: 'pondDeck', p: [x, y, 0.2], heading: a, rank: 0 });
  for (const [x, y, a, k] of tile?.m ?? []) add(`stall${k}`, x, y, a);
  return out;
}
// 步道和夜市的鋪面
const slab = (x, y, a, l, w) => { const [c, s] = [Math.cos(a), Math.sin(a)]; return [[l, w], [-l, w], [-l, -w], [l, -w]].map(([i, j]) => [x + (c * i - s * j) / 2, y + (s * i + c * j) / 2]); };
export function parkGround(tile, { pavement, asphalt, slab: pad }) {
  for (const [x, y, a] of tile?.e ?? []) pad.polygon(slab(x, y, a, 6.2, 2.9));
  for (const p of tile?.o ?? []) pad.ribbon(pairs(p), 0.38);
  for (const [half, ...p] of tile?.f ?? []) pavement.ribbon(pairs(p), half);
  for (const g of tile?.g ?? []) asphalt.polygon(pairs(g));
}

const within = ([x, y], p) => p.reduce((odd, a, i) => { const b = p[(i + 1) % p.length]; return (a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !odd : odd; }, false);
// 夜市和市場裡逛街的人：夜市晚上才有，黃昏市場和果菜市場白天就有。位置只由時間決定，沿著攤位中間的走道來回走
export class Crowd {
  constructor(tiles) {
    const shapes = Object.values(tiles).flatMap((t) => (t.g ?? []).map(pairs));
    this.markets = Object.values(tiles).flatMap((t) => (t.c ?? []).map(([x, y, a, reach, name]) => ({ x, y, a, reach, day: !/夜市/.test(name ?? ''), shape: shapes.find((p) => within([x, y], p)) ?? shapes.reduce((best, p) => (Math.hypot(p[0][0] - x, p[0][1] - y) < Math.hypot(best[0][0] - x, best[0][1] - y) ? p : best)) })));
  }

  around(x, y, t, max, night = true) {
    const out = [];
    for (const m of this.markets) {
      if (!(night || m.day) || Math.hypot(m.x - x, m.y - y) > m.reach + 110) continue;
      const [u, v] = [[Math.cos(m.a), Math.sin(m.a)], [-Math.sin(m.a), Math.cos(m.a)]];
      // 只算玩家附近的幾條走道，每條走道平均每 5 公尺一個人
      const rows = Math.ceil(m.reach / 7.4);
      const mine = Math.round(((x - m.x) * v[0] + (y - m.y) * v[1]) / 7.4 - 0.5);
      const each = Math.ceil((2 * m.reach) / 5);
      for (let row = Math.max(-rows, mine - 4); row <= Math.min(rows, mine + 4); row++) for (let k = 0; k < each; k++) {
        const i = (row + rows) * each + k;
        const r = (c) => { const s = Math.sin((i % 9973) * 91.7 + c * 47.3 + m.x) * 43758.5453; return s - Math.floor(s); };
        const way = r(1) < 0.5 ? 1 : -1;
        const pace = 0.45 + r(2) * 0.4;
        const s = ((((r(3) * 2 * m.reach + way * pace * t) % (2 * m.reach)) + 2 * m.reach) % (2 * m.reach)) - m.reach;
        const off = (row + 0.5) * 7.4 + way * -0.55 + (r(5) - 0.5) * 0.7;
        const q = [m.x + u[0] * s + v[0] * off, m.y + u[1] * s + v[1] * off];
        const d = Math.hypot(q[0] - x, q[1] - y);
        if (d > 95 || d < 3 || !within(q, m.shape)) continue;
        out.push([d, { x: q[0], y: q[1], z: 0, heading: m.a + (way > 0 ? 0 : Math.PI), speed: pace, look: r(6), step: t * pace * 4.6 + i }]);
      }
    }
    return out.sort((a, b) => a[0] - b[0]).slice(0, max).map((v) => v[1]);
  }
}

// ---------- 模型 ----------
const box = (w, h, d, x, y, z, r = 0.02) => at(roundBox(w, h, d, r, 1), x, y, z);
function bench() {
  const parts = [];
  for (const x of [-0.16, 0, 0.16]) parts.push([box(0.13, 0.05, 1.6, x, 0.45, 0), 0x8a5f3a]);
  for (const y of [0.66, 0.84]) parts.push([box(0.04, 0.13, 1.6, -0.27, y, 0), 0x8a5f3a]);
  for (const z of [-0.62, 0.62]) { parts.push([box(0.44, 0.06, 0.06, 0, 0.4, z), 0x33393b], [box(0.05, 0.42, 0.06, 0.18, 0.2, z), 0x33393b], [box(0.05, 0.95, 0.06, -0.24, 0.46, z), 0x33393b]); }
  return fuse(parts);
}
// 健身器材：走步機、扭腰盤、太極轉輪、伸展單槓，排成一列
function gym() {
  const [blue, yellow, grey, black] = [0x2f6ea5, 0xe2b32c, 0x9aa3a6, 0x24292b];
  const post = (x, z, h, c = blue) => [rod([x, 0, z], [x, h, z], 0.045, 10), c];
  const parts = [];
  // 走步機
  parts.push(post(-2.5, 0, 1.35), post(-1.7, 0, 1.35), [rod([-2.5, 1.33, 0], [-1.7, 1.33, 0], 0.03, 8), yellow], [rod([-2.5, 1.1, 0], [-1.7, 1.1, 0], 0.024, 8), yellow]);
  for (const [x, lean] of [[-2.28, 0.3], [-1.92, -0.3]]) parts.push([rod([x, 1.1, 0], [x, 0.2, lean], 0.022, 6), grey], [box(0.12, 0.04, 0.34, x, 0.18, lean), black]);
  // 扭腰盤
  parts.push(post(-0.6, 0, 1.25), [rod([-0.95, 1.2, 0], [-0.25, 1.2, 0], 0.024, 8), yellow]);
  for (const s of [-1, 1]) parts.push([at(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 20), -0.6, 0.2, s * 0.42), yellow], [at(new THREE.CylinderGeometry(0.1, 0.14, 0.18, 14), -0.6, 0.09, s * 0.42), grey]);
  // 太極轉輪
  parts.push(post(0.85, 0, 1.3));
  for (const s of [-1, 1]) parts.push([at(new THREE.TorusGeometry(0.27, 0.022, 8, 26), 0.85 + s * 0.3, 1.16, 0.06 * s, { rx: 0.5 }), yellow], [rod([0.85, 1.25, 0], [0.85 + s * 0.3, 1.16, 0.06 * s], 0.022, 6), blue], [rod([0.85 + s * 0.3 - 0.26, 1.16, 0.06 * s], [0.85 + s * 0.3 + 0.26, 1.16, 0.06 * s], 0.014, 6), yellow]);
  // 單槓
  parts.push(post(1.9, 0, 2.15), post(2.85, 0, 2.15), [rod([1.9, 2.1, 0], [2.85, 2.1, 0], 0.025, 8), yellow], [rod([1.9, 0.5, 0], [2.85, 0.5, 0], 0.022, 8), yellow]);
  return fuse(parts);
}
// 池邊的景石
function pondRock() {
  const g = new THREE.IcosahedronGeometry(0.62, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]; const k = 0.82 + 0.3 * Math.abs(Math.sin(x * 5.1 + y * 3.7 + z * 4.3)); p.setXYZ(i, x * k * 1.15, Math.max(-0.1, y * k * 0.8 + 0.16), z * k); }
  g.computeVertexNormals();
  return fuse([[g, 0x8d897f]]);
}
// 一叢荷花：貼著水面和挺出水面的荷葉，中間開著粉紅色的花
function lotus() {
  const parts = [];
  const leaf = (x, y, z, r, tilt) => parts.push([at(new THREE.ConeGeometry(r, r * 0.22, 11, 1, true), x, y, z, { rx: Math.PI + tilt, ry: x * 3 }), parts.length % 3 ? 0x4d8a45 : 0x649c4f]);
  for (let i = 0; i < 7; i++) { const a = i * 2.4; const r = 0.28 + (i / 7) * 0.95; leaf(Math.cos(a) * r, 0.03, Math.sin(a) * r, 0.34 + (i % 3) * 0.07, 0); }
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.6; const r = 0.25 + i * 0.17; const [x, z, h] = [Math.cos(a) * r, Math.sin(a) * r, 0.42 + (i % 2) * 0.22]; parts.push([rod([x, -0.05, z], [x, h, z], 0.014, 4), 0x57793f]); leaf(x, h, z, 0.33, 0.22); }
  for (const [x, z, h, s] of [[0.12, -0.3, 0.85, 1], [-0.55, 0.35, 0.68, 0.8]]) {
    parts.push([rod([x, -0.05, z], [x, h, z], 0.013, 4), 0x57793f], [at(new THREE.SphereGeometry(0.05 * s, 6, 5), x, h + 0.07, z), 0xe6c64a]);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; parts.push([at(new THREE.SphereGeometry(0.1 * s, 6, 5), x + Math.cos(a) * 0.1 * s, h + 0.08, z + Math.sin(a) * 0.1 * s, { s: [0.62, 1.15, 0.62], rz: -Math.cos(a) * 0.5, rx: Math.sin(a) * 0.5 }), i % 2 ? 0xf0a3bd : 0xe67fa3]); }
  }
  return fuse(parts);
}
// 觀景平台：木棧板伸進水池，三面欄杆。+x 朝池心
function pondDeck() {
  const [wood, dark] = [0x9a7449, 0x5d4630];
  const parts = [[box(4.5, 0.3, 4.8, 0.5, -0.1, 0), dark]];
  for (let i = 0; i < 15; i++) parts.push([box(0.28, 0.05, 4.9, -1.65 + i * 0.31, 0.1, 0), i % 2 ? wood : 0x8d6a42]);
  const post = (x, z) => parts.push([box(0.1, 1.05, 0.1, x, 0.62, z), dark]);
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) post(-1.2 + i * 1.3, s * 2.35);
  for (const z of [-1.2, 0, 1.2]) post(2.7, z);
  for (const y of [0.45, 0.78, 1.14]) { for (const s of [1, -1]) parts.push([box(4, 0.06, 0.07, 0.72, y, s * 2.35), wood]); parts.push([box(0.07, 0.06, 4.7, 2.7, y, 0), wood]); }
  return fuse(parts);
}
// 公園入口的名牌石：灰色石材，下面一圈矮花台
function parkStone() {
  return fuse([[box(0.4, 1.15, 2.3, 0, 0.66, 0, 0.1), 0xa7a49b], [box(0.52, 0.14, 2.5, 0, 0.1, 0, 0.04), 0x8b877e], [box(1.1, 0.24, 3, 0.1, 0.08, 0, 0.04), 0x9c8468],
    ...Array.from({ length: 9 }, (_, i) => [at(new THREE.IcosahedronGeometry(0.17, 1), 0.48, 0.25, -1.28 + i * 0.32, { s: [1, 0.8, 1.1] }), i % 3 === 1 ? 0xd8577a : 0x5d8a3c])]);
}
function pavilion() {
  const parts = [[box(4, 0.24, 4, 0, 0.06, 0), 0xb3ab9c]];
  for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) parts.push([rod([x, 0.1, z], [x, 2.75, z], 0.12, 10), 0x9a3226]);
  for (const k of [-1.5, 1.5]) parts.push([box(3.2, 0.2, 0.14, 0, 2.65, k), 0x6d2a20], [box(0.14, 0.2, 3.2, k, 2.65, 0), 0x6d2a20], [box(2.6, 0.07, 0.36, 0, 0.56, k * 0.92), 0xa79d8c]);
  parts.push([at(new THREE.ConeGeometry(3.25, 1.5, 4, 1).rotateY(Math.PI / 4), 0, 3.48, 0), 0xb5562c], [at(new THREE.SphereGeometry(0.16, 12, 8), 0, 4.3, 0), 0xd2a13c]);
  return fuse(parts);
}
function fountain() {
  return fuse([
    [at(new THREE.CylinderGeometry(1.8, 1.9, 0.5, 28), 0, 0.25, 0), 0xb7b0a2], [at(new THREE.CylinderGeometry(1.6, 1.6, 0.04, 28), 0, 0.5, 0), 0x6fa3b4],
    [at(new THREE.CylinderGeometry(0.2, 0.3, 1.1, 14), 0, 0.9, 0), 0xb7b0a2], [at(new THREE.CylinderGeometry(0.75, 0.35, 0.22, 22), 0, 1.45, 0), 0xb7b0a2], [at(new THREE.CylinderGeometry(0.64, 0.64, 0.03, 22), 0, 1.565, 0), 0x86b6c5],
    [at(new THREE.ConeGeometry(0.16, 0.9, 12), 0, 1.98, 0), 0xd9eaf0],
  ]);
}
// 攤位：正面朝 +x。棚布、攤車、桌子；招牌和燈泡另外一個網格，晚上會亮
function stall(color) {
  const parts = [];
  for (const x of [-0.95, 0.95]) for (const z of [-1.38, 1.38]) parts.push([rod([x, 0, z], [x, x > 0 ? 2.25 : 2.5, z], 0.028, 6), 0xb8bdbf]);
  const roof = new THREE.BoxGeometry(2.5, 0.05, 3.1).rotateZ(-0.12);
  parts.push([at(roof, 0.08, 2.46, 0), color], [box(0.03, 0.26, 3.08, 1.32, 2.2, 0, 0.01), color]);
  parts.push([box(0.8, 0.85, 2.5, 0.55, 0.47, 0), 0xc9cdcc], [box(0.95, 0.05, 2.7, 0.55, 0.92, 0), 0xe3e5e3]);
  // 檯面上的鍋子、食材盒和後面的箱子
  parts.push([at(new THREE.CylinderGeometry(0.28, 0.24, 0.16, 16), 0.5, 1.02, 0.75), 0x2b2f31]);
  for (const [i, c] of [0xd8a24a, 0xb5482f, 0x7c9a4a].entries()) parts.push([box(0.5, 0.12, 0.36, 0.55, 1, -0.95 + i * 0.44), c]);
  parts.push([box(0.5, 0.5, 0.7, -0.6, 0.25, 0.7), 0x3f6fa3], [box(0.42, 0.62, 0.42, -0.62, 0.31, -0.6), 0xb9442e]);
  return fuse(parts);
}
function stallLight() {
  // 貼圖左上角是燈泡的顏色，右邊是招牌
  const g = new THREE.PlaneGeometry(2.5, 0.52).rotateY(Math.PI / 2).translate(1.0, 0.5, 0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.03 + uv.getX(i) * 0.94, 0.02 + uv.getY(i) * 0.74);
  const bulbs = [-0.95, 0, 0.95].map((z) => { const b = new THREE.SphereGeometry(0.07, 8, 6).translate(0.7, 2.1, z); for (let i = 0; i < b.attributes.uv.count; i++) b.attributes.uv.setXY(i, 0.5, 0.95); return b; });
  const merged = [g, ...bulbs].map((q) => q.toNonIndexed());
  const out = new THREE.BufferGeometry();
  for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2]]) out.setAttribute(name, new THREE.Float32BufferAttribute(merged.flatMap((q) => [...q.attributes[name].array]), n));
  return out;
}
const sign = (text, color) => canvasTexture(256, 72, (g) => {
  g.fillStyle = '#fff1c9'; g.fillRect(0, 0, 256, 72);
  g.fillStyle = color; g.fillRect(0, 16, 256, 56);
  g.strokeStyle = '#ffe28a'; g.lineWidth = 3; g.strokeRect(4, 20, 248, 48);
  g.fillStyle = '#fff6df'; g.font = `900 38px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 46);
}, false);

export function parkShapes(small) {
  const more = small ? 1 : 2;
  const matte = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, ...o });
  const frame = matte();
  const glow = (o) => new THREE.MeshBasicMaterial({ toneMapped: false, ...o });
  return [
    { kind: 'bench', cap: 40, near: 0.6, cast: 2, material: frame, geometry: bench() },
    { kind: 'plamp', cap: 50, cast: 2, material: frame, geometry: fuse([[rod([0, 0, 0], [0, 3.3, 0], 0.045, 8), 0x3d4a47], [at(new THREE.CylinderGeometry(0.16, 0.1, 0.08, 12), 0, 3.3, 0), 0x3d4a47]]) },
    { kind: 'plamp', part: 'globe', glow: [0xe9ebe6, 0xffdf9e], cap: 50, cast: 0, material: glow({ color: 0xe9ebe6 }), geometry: new THREE.SphereGeometry(0.19, 12, 10).translate(0, 3.5, 0) },
    { kind: 'gym', cap: 8, near: 0.9, cast: 1, material: frame, geometry: gym() },
    { kind: 'pondrock', cap: 70, near: 0.7, cast: 1, material: frame, geometry: pondRock() },
    { kind: 'lotus', cap: 60, near: 0.6, cast: 0, material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), geometry: lotus() },
    { kind: 'pondDeck', cap: 4, near: 1, cast: 1, material: frame, geometry: pondDeck() },
    { kind: 'parkstone', cap: 8, near: 0.9, cast: 1, material: frame, geometry: parkStone() },
    { kind: 'pavilion', cap: 6, near: 1.2, cast: 1, material: frame, geometry: pavilion() },
    { kind: 'fountain', cap: 3, cast: 1, material: frame, geometry: fountain() },
    ...STALLS.flatMap(([text, color, paper], i) => [
      { kind: `stall${i}`, cap: 46 * more, cast: 2, material: frame, geometry: stall(color) },
      { kind: `stall${i}`, part: 'light', glow: [0xc9c9c4, 0xffffff], cap: 46 * more, cast: 0, material: glow({ map: sign(text, paper) }), geometry: stallLight() },
    ]),
  ];
}
