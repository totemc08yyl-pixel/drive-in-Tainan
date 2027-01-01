// 路上常見的小貨車，車頭朝 +x。自己畫的通用平頭小貨車，沒有廠牌標誌。長寬和小客車一樣，碰撞範圍不變。
import * as THREE from 'three';
import { CAR } from './physics.js';
import { at, rod, roundBox, wheelParts } from './shapes.js';

const [F, W] = [CAR.length / 2, CAR.width - 0.12];
const WHEEL = { radius: 0.3, width: 0.18 };
const BED = { from: -F + 0.03, to: 0.78, y: 0.78 };
const box = (w, h, d, x, y, z, r = 0.02, turn) => at(roundBox(w, h, d, r, 1), x, y, z, turn);
const SLOPE = 0.3; // 擋風玻璃往後倒的斜率

// 車頭上半部：前面往後斜，門上的玻璃跟著斜
function upper(w, h, d, x, y, z, r) {
  const g = roundBox(w, h, d, r, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) p.setX(i, p.getX(i) - (p.getY(i) + h / 2) * SLOPE);
  g.computeVertexNormals();
  return at(g, x, y, z);
}

export function truckParts() {
  const white = 0xffffff;
  const [black, dark, steel] = [0x101213, 0x23272a, 0x8d9497];
  const paint = [[box(1.36, 0.78, W, F - 0.7, 0.74, 0, 0.07), white], [upper(1.36, 0.86, W - 0.06, F - 0.72, 1.44, 0, 0.07), white]];
  const rest = [
    [box(4.2, 0.16, 0.8, -0.05, 0.5, 0), black], [box(0.1, 0.2, W - 0.1, F - 0.02, 0.44, 0, 0.04), dark],
    [box(0.03, 0.1, 0.9, F - 0.01, 0.72, 0, 0.01), dark], [box(0.02, 0.15, 0.34, F + 0.03, 0.46, 0, 0.005), 0xf4f4ee], [box(0.02, 0.15, 0.34, -F - 0.01, 0.56, 0, 0.005), 0xf4f4ee],
    [box(BED.to - BED.from, 0.07, W, (BED.to + BED.from) / 2, BED.y, 0), steel], [box(0.08, 0.16, W - 0.2, -F + 0.06, 0.55, 0), dark],
  ];
  // 貨斗三面的圍板，車頭後面有擋架
  const [mid, long] = [(BED.to + BED.from) / 2, BED.to - BED.from];
  for (const s of [-1, 1]) paint.push([box(long, 0.34, 0.04, mid, BED.y + 0.2, s * (W / 2 - 0.02), 0.012), white]);
  paint.push([box(0.04, 0.34, W, BED.from + 0.02, BED.y + 0.2, 0, 0.012), white], [box(0.04, 0.34, W, BED.to - 0.02, BED.y + 0.2, 0, 0.012), white]);
  for (const s of [-1, 1]) {
    for (let x = BED.from + 0.35; x < BED.to; x += 0.72) rest.push([box(0.05, 0.3, 0.02, x, BED.y + 0.19, s * (W / 2 + 0.005), 0.005), dark]);
    rest.push([rod([BED.to - 0.03, BED.y, s * (W / 2 - 0.06)], [BED.to - 0.03, 1.78, s * (W / 2 - 0.06)], 0.022, 6), steel]);
  }
  for (const y of [1.4, 1.6, 1.78]) rest.push([rod([BED.to - 0.03, y, -W / 2 + 0.06], [BED.to - 0.03, y, W / 2 - 0.06], 0.018, 6), steel]);
  // 玻璃：前面一片斜的，兩側各一片
  const lean = Math.atan(SLOPE);
  rest.push([box(0.03, 0.62, W - 0.26, F - 0.165, 1.46, 0, 0.01, { rz: lean }), 0x1a2226], [box(0.03, 0.36, W - 0.5, F - 1.39, 1.58, 0, 0.01), 0x1a2226]);
  for (const s of [-1, 1]) {
    const pane = upper(0.84, 0.5, 0.03, F - 0.76, 1.5, s * (W / 2 - 0.03), 0.01);
    rest.push([pane, 0x1a2226], [box(0.012, 0.62, 0.012, F - 1.2, 0.8, s * (W / 2), 0.004), black], [box(0.14, 0.03, 0.03, F - 1.06, 0.98, s * (W / 2 + 0.01), 0.01), dark]);
    rest.push([rod([F - 0.2, 1.22, s * (W / 2 - 0.05)], [F - 0.06, 1.34, s * (W / 2 + 0.1)], 0.014, 5), black], [box(0.05, 0.24, 0.15, F - 0.06, 1.42, s * (W / 2 + 0.12), 0.02), black]);
  }
  const spots = [1.42, -1.3].flatMap((x) => [-1, 1].map((s) => [x, WHEEL.radius, s * (W / 2 - 0.07)]));
  for (const [x, , z] of spots.slice(0, 2)) rest.push([at(new THREE.CylinderGeometry(0.38, 0.38, 0.02, 16).rotateX(Math.PI / 2), x, 0.36, Math.sign(z) * (W / 2)), black]);
  const lamp = (x, y, z, h, w, s) => [box(0.05, h, w, x, y, s * z, 0.015), white];
  const both = (...a) => [-1, 1].map((s) => lamp(...a, s));
  return {
    size: CAR, paint, rest, glass: null, spots, wheel: wheelParts(WHEEL.radius, WHEEL.width, { spokes: 5, seg: 16, rim: 0xb5babb }),
    head: both(F, 0.72, 0.6, 0.17, 0.26), tail: both(-F - 0.01, 0.56, 0.62, 0.12, 0.16),
    left: [lamp(F, 0.9, 0.62, 0.07, 0.22, -1), lamp(-F - 0.01, 0.56, 0.48, 0.12, 0.1, -1)],
    right: [lamp(F, 0.9, 0.62, 0.07, 0.22, 1), lamp(-F - 0.01, 0.56, 0.48, 0.12, 0.1, 1)],
  };
}
// 廂式貨車的貨廂，蓋在貨斗上
export function cargoBox() {
  const [mid, long] = [(BED.to + BED.from) / 2, BED.to - BED.from];
  const top = 2.02;
  const parts = [[box(long + 0.02, top - BED.y, W + 0.04, mid, (top + BED.y) / 2, 0, 0.03), 0xe3e5e3]];
  for (const s of [-1, 1]) for (const y of [BED.y + 0.03, top - 0.03]) parts.push([box(long + 0.05, 0.06, 0.03, mid, y, s * (W / 2 + 0.025), 0.01), 0x9ba2a4]);
  parts.push([box(0.02, top - BED.y - 0.1, 0.02, BED.from - 0.02, (top + BED.y) / 2, 0, 0.005), 0x5c6365]);
  for (const s of [-1, 1]) parts.push([box(0.03, top - BED.y - 0.16, 0.025, BED.from - 0.02, (top + BED.y) / 2, s * 0.16, 0.008), 0x7d8587]);
  return parts;
}
// 計程車的車頂燈
export const taxiLamp = () => [[box(0.16, 0.13, 0.46, -0.42, 1.53, 0, 0.03), 0xffffff]];

// 廂型車：一整個方盒，前擋往後斜，側面三片窗，右邊是滑門。長寬和小客車一樣
export function vanParts() {
  const white = 0xffffff;
  const [black, dark, glassy, steel] = [0x101213, 0x23272a, 0x1a2226, 0xb4babd];
  const LEAN = 0.42;
  const cabin = (w, h, d, x, y, z, r) => { const g = roundBox(w, h, d, r, 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) p.setX(i, p.getX(i) - (p.getY(i) + h / 2) * LEAN); g.computeVertexNormals(); return at(g, x, y, z); };
  const paint = [[box(4.4, 0.76, W, 0, 0.7, 0, 0.1), white], [cabin(4.28, 0.95, W - 0.07, -0.05, 1.5, 0, 0.11), white]];
  const rest = [
    [box(4.1, 0.16, 0.8, 0, 0.36, 0), black], [box(0.14, 0.2, W - 0.06, F - 0.06, 0.42, 0, 0.05), dark], [box(0.14, 0.2, W - 0.06, -F + 0.06, 0.42, 0, 0.05), dark],
    [box(0.03, 0.11, 0.86, F - 0.035, 0.77, 0, 0.012), black], [box(0.02, 0.15, 0.34, F + 0.03, 0.46, 0, 0.005), 0xf4f4ee], [box(0.02, 0.15, 0.34, -F - 0.01, 0.56, 0, 0.005), 0xf4f4ee],
    [box(0.03, 0.74, W - 0.3, 1.895, 1.52, 0, 0.01, { rz: Math.atan(LEAN) }), glassy], [box(0.02, 0.46, W - 0.42, -F + 0.055, 1.56, 0, 0.008), glassy], [box(0.02, 0.018, W - 0.2, -F + 0.05, 1.18, 0, 0.005), black],
  ];
  for (const s of [-1, 1]) {
    const z = s * ((W - 0.07) / 2 + 0.002);
    rest.push([cabin(1.02, 0.48, 0.016, 1.17, 1.53, z, 0.007), glassy], [box(1.18, 0.48, 0.016, -0.28, 1.53, z, 0.007), glassy], [box(1.0, 0.48, 0.016, -1.48, 1.53, z, 0.007), glassy]);
    for (const x of [1.42, 0.38, -0.92]) rest.push([box(0.012, x > 1 ? 0.6 : 1.3, 0.012, x, x > 1 ? 0.72 : 1.06, s * (W / 2 - 0.006), 0.004), black]);
    for (const x of [0.52, 0.22]) rest.push([box(0.15, 0.03, 0.03, x, 1.0, s * (W / 2 + 0.008), 0.01), steel]);
    if (s > 0) rest.push([box(1.25, 0.022, 0.014, -1.5, 1.12, s * (W / 2 - 0.02), 0.005), black]);
    rest.push([rod([1.5, 1.2, s * (W / 2 - 0.05)], [1.62, 1.26, s * (W / 2 + 0.1)], 0.016, 5), black], [box(0.06, 0.2, 0.15, 1.64, 1.32, s * (W / 2 + 0.11), 0.025), black]);
    for (const x of [1.38, -1.36]) rest.push([at(new THREE.CylinderGeometry(0.37, 0.37, 0.02, 18).rotateX(Math.PI / 2), x, 0.35, s * (W / 2)), black]);
  }
  const spots = [1.38, -1.36].flatMap((x) => [-1, 1].map((s) => [x, WHEEL.radius, s * (W / 2 - 0.07)]));
  const lamp = (x, y, z, h, w, s) => [box(0.05, h, w, x, y, s * z, 0.018), white];
  const both = (...a) => [-1, 1].map((s) => lamp(...a, s));
  return {
    size: CAR, paint, rest, glass: null, spots, wheel: wheelParts(WHEEL.radius, WHEEL.width, { spokes: 5, seg: 16, rim: 0xb5babb }),
    head: both(F - 0.055, 0.8, 0.6, 0.15, 0.28), tail: both(-F + 0.055, 1.08, 0.72, 0.28, 0.11),
    left: [lamp(F - 0.055, 0.67, 0.62, 0.06, 0.24, -1), lamp(-F + 0.05, 0.86, 0.72, 0.13, 0.11, -1)],
    right: [lamp(F - 0.055, 0.67, 0.62, 0.06, 0.24, 1), lamp(-F + 0.05, 0.86, 0.72, 0.13, 0.11, 1)],
  };
}
// 垃圾車的車廂：黃色的壓縮廂，後面斜斜的投入口，車頂有警示燈
export function binBody() {
  const [yellow, dark, rib, green] = [0xe8b923, 0x1b1e20, 0xb98f14, 0x2f7a4a];
  const [from, to, top] = [BED.from + 0.62, BED.to + 0.02, 2.04];
  const mid = (from + to) / 2;
  const parts = [[box(to - from, top - BED.y, W + 0.04, mid, (top + BED.y) / 2, 0, 0.07), yellow]];
  for (const s of [-1, 1]) {
    for (let x = from + 0.3; x < to - 0.1; x += 0.46) parts.push([box(0.06, top - BED.y - 0.2, 0.03, x, (top + BED.y) / 2, s * (W / 2 + 0.025), 0.01), rib]);
    parts.push([box(to - from - 0.1, 0.14, 0.012, mid, BED.y + 0.14, s * (W / 2 + 0.03), 0.004), green]);
    // 投入口兩側的板子
    parts.push([box(0.62, 0.86, 0.05, BED.from + 0.31, BED.y + 0.42, s * (W / 2 - 0.01), 0.02), yellow], [rod([BED.from + 0.1, BED.y - 0.1, s * (W / 2 - 0.08)], [BED.from + 0.1, BED.y + 0.9, s * (W / 2 - 0.08)], 0.022, 6), 0xc7cccd]);
  }
  parts.push([box(0.66, 0.5, W - 0.04, BED.from + 0.42, 1.78, 0, 0.05, { rz: 0.5 }), yellow], [box(0.5, 0.06, W - 0.1, BED.from + 0.36, BED.y + 0.06, 0, 0.02), dark], [box(0.04, 0.8, W - 0.12, BED.from + 0.6, BED.y + 0.45, 0, 0.01), dark], [box(0.07, 0.3, W - 0.06, BED.from + 0.04, BED.y + 0.1, 0, 0.02), yellow]);
  for (const s of [-1, 1]) parts.push([at(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 12), 1.55, 1.93, s * 0.4), 0xff8a1a]);
  parts.push([box(0.22, 0.14, 0.2, 1.3, 1.95, 0, 0.03), 0x8d9497]); // 播音樂的喇叭
  return parts;
}
