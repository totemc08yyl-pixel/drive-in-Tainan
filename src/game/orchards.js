// 果園的水果。果樹的位置是地圖資料，種什麼是照各區有名的產地推定：
// 芒果：玉井、楠西、南化、左鎮、大內、官田；文旦：麻豆、下營；柳丁：東山、白河、六甲、柳營。其他區不標。
import * as THREE from 'three';
import { at, fuse } from './shapes.js';
import { seeded } from './textures.js';

// 各區公所附近的座標，離哪個最近就當成哪一區
const WARDS = [
  ['mango', 24250, 22750], ['mango', 26750, 28250], ['mango', 25750, 13750], ['mango', 18750, 15250], ['mango', 13250, 22250], ['mango', 9250, 30250],
  ['pomelo', 3250, 29250], ['pomelo', 3750, 35250],
  ['orange', 18250, 45250], ['orange', 19750, 47750], ['orange', 12750, 34750], ['orange', 8750, 39750],
  [null, -4750, 27250], [null, -2250, 22750], [null, 1250, 22250], [null, 7250, 23750], [null, 7250, 17750], [null, 8750, 13250], [null, 3250, 11750], [null, 10250, 4750], [null, 14250, 4750],
  [null, 4250, 44250], [null, 9250, 43250], [null, 14250, 49750], [null, -4250, 34250], [null, 2750, 5750], [null, -1750, 7750], [null, -4250, 14250], [null, 10250, -4250], [null, 13750, -5750], [null, 37250, 18250],
];
export const FRUITS = ['mango', 'pomelo', 'orange'];
export function fruitAt(x, y) {
  let [best, kind] = [Infinity, null];
  for (const [k, a, b] of WARDS) { const d = (x - a) ** 2 + (y - b) ** 2; if (d < best) [best, kind] = [d, k]; }
  return kind;
}

// 掛在樹冠下半圈外側。芒果套著紙袋（白的、牛皮紙色的），文旦和柳丁是圓的
export function fruitShape(kind) {
  const random = seeded(kind.length * 131);
  const parts = [];
  for (let i = 0; i < (kind === 'orange' ? 34 : 24); i++) {
    const [a, t] = [random() * 6.28, 1.1 + random() * (kind === 'mango' ? 0.7 : 0.95)]; // t：離頭頂的角度，1.57 是水平
    const r = (kind === 'mango' ? 0.9 : 1.0) + random() * 0.14;
    const [x, y, z] = [Math.cos(a) * Math.sin(t) * 1.95 * r, 4.3 + Math.cos(t) * 1.5 * r, Math.sin(a) * Math.sin(t) * 1.95 * r];
    if (kind === 'mango') parts.push([at(new THREE.CylinderGeometry(0.05, 0.15, 0.42, 5, 1), x, y - 0.1, z, { ry: a }), random() < 0.7 ? 0xf0ece0 : 0xc9a877]);
    else if (kind === 'pomelo') parts.push([at(new THREE.IcosahedronGeometry(0.17, 0).scale(1, 1.15, 1), x, y, z, { ry: a }), random() < 0.5 ? 0xb5bf4e : 0x9fb043]);
    else parts.push([at(new THREE.IcosahedronGeometry(0.125, 0), x, y, z, { ry: a }), random() < 0.75 ? 0xe8912e : 0xd8a93a]);
  }
  return fuse(parts);
}
