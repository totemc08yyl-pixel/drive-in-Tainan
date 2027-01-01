// 市區公車的外形，車頭朝 +x，右側是 +z。自己畫的通用低地板大客車，沒有業者商標。
import * as THREE from 'three';
import { BUS } from './buses.js';
import { at, rod, roundBox, wheelParts } from './shapes.js';

const [L, W, TOP] = [BUS.length, BUS.width, 3.02];
const box = (w, h, d, x, y, z, r = 0.03) => at(roundBox(w, h, d, r, 1), x, y, z);
const WHEEL = { radius: 0.47, width: 0.28 };

export function busParts() {
  const paint = [[box(L - 0.02, 0.74, W + 0.02, 0, 0.72, 0, 0.14), 0xffffff], [box(L - 1.2, 0.1, W + 0.03, -0.2, 2.44, 0, 0.02), 0xffffff]];
  const rest = [[box(L - 0.06, TOP - 0.36, W, 0, (TOP + 0.36) / 2, 0, 0.17), 0xeeefec], [box(3.1, 0.24, 1.7, -0.9, TOP + 0.08, 0, 0.08), 0xd5d8d6], [box(L - 0.5, 0.22, W - 0.16, 0, 0.3, 0, 0.05), 0x1b1d1f]];
  // 黑色的擋風玻璃框和車尾
  rest.push([box(0.1, 2.05, W - 0.14, L / 2 - 0.04, 1.86, 0, 0.05), 0x14181a], [box(0.08, 0.95, W - 0.4, -L / 2 + 0.02, 2.05, 0, 0.05), 0x14181a], [box(0.06, 0.2, 1.5, -L / 2, 1.05, 0), 0x2a2e30]);
  const panes = [];
  // 車窗一格一格；右側留兩個車門
  for (let x = -L / 2 + 1; x < L / 2 - 0.6; x += 1.32) for (const z of [1, -1]) {
    if (z > 0 && (Math.abs(x - 4.3) < 1.2 || Math.abs(x - 0.35) < 1.2)) continue;
    panes.push([box(1.22, 0.98, 0.03, x, 1.84, z * (W / 2 + 0.005), 0.01), 0xffffff]);
  }
  for (const x of [4.3, 0.35]) {
    rest.push([box(1.3, 2.05, 0.05, x, 1.42, W / 2, 0.02), 0x33383b]);
    for (const k of [-0.3, 0.3]) panes.push([box(0.5, 1.75, 0.03, x + k, 1.45, W / 2 + 0.02, 0.01), 0xffffff]);
  }
  panes.push([box(0.03, 1.22, W - 0.36, L / 2 + 0.012, 1.72, 0, 0.01), 0xffffff], [box(0.03, 0.72, W - 0.7, -L / 2 - 0.022, 2.02, 0, 0.01), 0xffffff]);
  const spots = [BUS.wheelbase / 2, -BUS.wheelbase / 2].flatMap((x) => [-1, 1].map((z) => [x, WHEEL.radius, z * (W / 2 - 0.08)]));
  for (const [x, , z] of spots) rest.push([at(new THREE.CylinderGeometry(0.6, 0.6, 0.024, 20).rotateX(Math.PI / 2), x, 0.55, Math.sign(z) * (W / 2)), 0x0f1112]);
  // 後照鏡
  for (const z of [1, -1]) rest.push([rod([L / 2 - 0.1, 2.5, z * 1.1], [L / 2 + 0.32, 2.35, z * 1.36], 0.025, 6), 0x1b1d1f], [box(0.09, 0.42, 0.2, L / 2 + 0.33, 2.1, z * 1.38), 0x1b1d1f]);
  const pair = (x, y, z, h, w, sides = [1, -1]) => sides.map((s) => [box(0.06, h, w, x, y, s * z, 0.02), 0xffffff]);
  return {
    size: BUS, paint, rest, panes, glass: null, spots, wheel: wheelParts(WHEEL.radius, WHEEL.width, { spokes: 8, seg: 16, rim: 0x9da3a5 }),
    head: pair(L / 2 + 0.005, 0.74, 0.88, 0.2, 0.36), tail: pair(-L / 2 - 0.005, 1.25, 1.05, 0.42, 0.14),
    left: [...pair(L / 2 + 0.005, 0.95, 0.98, 0.1, 0.18, [-1]), ...pair(-L / 2 - 0.005, 1.62, 1.05, 0.18, 0.14, [-1])],
    right: [...pair(L / 2 + 0.005, 0.95, 0.98, 0.1, 0.18, [1]), ...pair(-L / 2 - 0.005, 1.62, 1.05, 0.18, 0.14, [1])],
  };
}
// 路線顯示幕的位置：[x, 高, z, 寬, 高度, 朝向]
export const BOARDS = [[L / 2 + 0.035, 2.66, 0, 1.75, 0.3, 0], [2.55, 2.66, W / 2 + 0.03, 1.5, 0.26, -Math.PI / 2], [-L / 2 - 0.045, 2.66, 0, 1.2, 0.22, Math.PI]];
