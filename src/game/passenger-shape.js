// 乘客的模型：學生、長輩、上班族、遊客、買菜的人和一般人，各有衣服和隨身物品。面朝 +x，右手在 +z。
import * as THREE from 'three';
import { at, fuse, rod, roundBox } from './shapes.js';

const SKIN = [0xd3a380, 0xc79270, 0xdcb090];
const TOPS = { adult: [0xb4473a, 0x3f6fa8, 0x4b8a5b, 0xd08a2e, 0x8a5a78], office: [0xe9ebee, 0xc9d8e8, 0xdfe3e6], student: [0xf0f0ea, 0xd6e2ee], elder: [0x8d7f9c, 0x9a8f78, 0x6f8a86, 0xb08a7a], traveller: [0xe2b33c, 0x4f9aa8, 0xd9694a, 0xf0e9da], shopper: [0xc06f86, 0x7fa06a, 0xd2a25a, 0x6f8fb4] };
const PANTS = { adult: [0x2b3644, 0x6b6356, 0x4f6178], office: [0x23272e, 0x3a3f48], student: [0x22304e, 0x3d4250], elder: [0x4a4640, 0x5c5a55], traveller: [0xa89878, 0x56697d], shopper: [0x3c3a44, 0x6b5a4c] };
const SHOE = { office: 0x1c1a19, student: 0xe6e6e2, traveller: 0xd8d2c4 };
export const TALL = { adult: 1, office: 1.02, student: 0.95, elder: 0.93, traveller: 1, shopper: 0.95 };

// 手臂稍微往外斜、手肘微彎；手上提的東西跟著手移動
function bent(g, side) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = Math.max(p.getY(i), -0.56);
    const a = 0.24 * Math.min(1, Math.max(0, (-0.2 - y) / 0.12));
    const [x, d] = [p.getX(i), y + 0.26];
    p.setXYZ(i, y > p.getY(i) ? x - Math.sin(a) * d : x * Math.cos(a) - d * Math.sin(a), (y > p.getY(i) ? 0 : x * Math.sin(a)) + d * Math.cos(a) - 0.26 + p.getY(i) - y, p.getZ(i) - side * y * 0.12);
  }
  g.computeVertexNormals();
  return g;
}

// 回傳五個幾何：身體、左右腿（原點在髖關節）、左右手（原點在肩膀）
function pieces({ kind, look }, sit = false) {
  const pick = (list, k) => list[(look >>> k) % list.length];
  const [skin, top, pants, shoe] = [pick(SKIN, 1), pick(TOPS[kind], 3), pick(PANTS[kind], 6), SHOE[kind] ?? 0x3a332e];
  const woman = kind === 'shopper' || (look >>> 9) % 2 === 0;
  const hair = kind === 'elder' ? 0xb9b6b0 : (look >>> 10) % 4 ? 0x1b1817 : 0x3a2a20;
  const ball = (r, x, y, z, s = 1) => at(new THREE.SphereGeometry(r, ...(r < 0.03 ? [8, 6] : r < 0.09 ? [12, 8] : [16, 12])), x, y, z, { s });
  const cap = (r, len, x, y, z, s = 1) => at(new THREE.CapsuleGeometry(r, len, 3, 12), x, y, z, { s });
  const turned = (rows, s) => at(new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(r, y)), 16), 0, 0, 0, { s });
  // 上粗下細的手腳
  const limb = (r1, r2, y1, y2, z = 0) => at(new THREE.CylinderGeometry(r1, r2, y1 - y2, 12, 1), 0, (y1 + y2) / 2, z);
  const block = (w, h, d, r, x, y, z, o) => at(roundBox(w, h, d, r, 2), x, y, z, o);

  const body = [
    // 衣服從肩膀到下襬是一整件，下襬蓋住褲頭
    [turned([[0.155, 0.93], [0.152, 0.97], [woman ? 0.128 : 0.142, 1.1], [0.156, 1.25], [0.157, 1.32], [0.14, 1.385], [0.098, 1.428], [0.058, 1.452]], [0.8, 1, woman ? 1.14 : 1.26]), top],
    [turned([[0.01, 0.8], [0.09, 0.82], [0.136, 0.89], [0.128, 0.98]], [0.8, 1, woman ? 1.14 : 1.24]), pants],
    [rod([0, 1.4, 0], [0.01, 1.52, 0], 0.048, 10), skin], [ball(0.1, 0.015, 1.6, 0, [1, 1.2, 0.88]), skin], [ball(0.112, -0.012, 1.638, 0, [1, 1.04, 0.93]), hair],
    [ball(0.016, 0.112, 1.585, 0, [1, 1.3, 0.8]), skin], [ball(0.016, 0.098, 1.545, 0, [0.4, 0.28, 1.25]), 0x9a5548], ...[1, -1].flatMap((z) => [[ball(0.011, 0.1, 1.612, z * 0.034), 0x1a1614], [ball(0.022, 0.01, 1.595, z * 0.09, [0.7, 1.2, 0.5]), skin]]),
  ];
  // 長髮或馬尾
  if (woman && kind !== 'elder') body.push((look >>> 11) % 2 ? [cap(0.095, 0.14, -0.05, 1.5, 0, [0.62, 1, 0.98]), hair] : [cap(0.035, 0.16, -0.13, 1.52, 0, [1, 1, 1]), hair]);
  if (woman && kind === 'elder') body.push([ball(0.05, -0.11, 1.66, 0), hair]);
  // 裙子：學生和買菜的人有一部分穿
  const skirt = woman && (kind === 'student' || (kind === 'shopper' && (look >>> 12) % 2));
  if (skirt) body.push([at(new THREE.CylinderGeometry(0.15, 0.25, 0.42, 16, 1), 0, 0.78, 0, { s: [0.85, 1, 1.12] }), pants]);
  const leg = (z) => [[ball(0.078, 0, 0, z), skirt ? skin : pants], [limb(0.078, 0.058, 0, -0.44, z), skirt ? skin : pants], [ball(0.058, 0, -0.44, z), skirt ? skin : pants], [limb(0.058, skirt ? 0.036 : 0.05, -0.44, -0.85, z), skirt ? skin : pants], [block(0.25, 0.08, 0.095, 0.03, 0.045, -0.875, z), shoe]];
  const sleeve = kind === 'office' || kind === 'elder';
  const arm = () => [[ball(0.058, 0, -0.005, 0, [1, 0.95, 0.95]), top], [limb(0.058, sleeve ? 0.05 : 0.061, 0, sleeve ? -0.25 : -0.21), top], ...(sleeve ? [[ball(0.05, 0, -0.25, 0), top], [limb(0.05, 0.036, -0.25, -0.51), top]] : [[limb(0.041, 0.038, -0.2, -0.28), skin], [ball(0.038, 0, -0.28, 0), skin], [limb(0.038, 0.027, -0.28, -0.53), skin]]), [ball(0.042, 0.01, -0.55, 0, [1, 1.2, 0.7]), skin]];
  const [left, right] = [arm(), arm()];
  if (sit) { if (kind === 'office' && !woman) body.push([block(0.012, 0.26, 0.05, 0.005, 0.122, 1.24, 0), pick([0x8c2f33, 0x2c4470, 0x3c5a48], 7)]); return { body, left, right }; }

  if (kind === 'student') { // 書包背在背後
    body.push([block(0.15, 0.4, 0.3, 0.05, -0.2, 1.2, 0), pick([0x2f4a6b, 0x23272b, 0x8c3a35, 0x3f6a50], 5)], [block(0.05, 0.2, 0.22, 0.02, -0.285, 1.12, 0), 0x1f2428]);
    for (const z of [0.1, -0.1]) body.push([rod([-0.1, 1.42, z], [0.12, 1.32, z], 0.016, 6), 0x1f2428], [rod([0.12, 1.32, z], [0.08, 1.08, z * 1.3], 0.016, 6), 0x1f2428]);
  }
  if (kind === 'office') { // 領帶和公事包
    if (!woman) body.push([block(0.012, 0.26, 0.05, 0.005, 0.122, 1.24, 0), pick([0x8c2f33, 0x2c4470, 0x3c5a48], 7)]);
    left.push([block(0.36, 0.26, 0.09, 0.025, 0, -0.76, 0), 0x3a2a20], [rod([-0.07, -0.6, 0], [0.07, -0.6, 0], 0.011, 6), 0x241a14]);
  }
  if (kind === 'elder') left.push([rod([0.05, -0.53, 0], [0.09, -1.34, 0], 0.013, 8), 0x6a4a2c], [rod([-0.03, -0.53, 0], [0.1, -0.53, 0], 0.016, 8), 0x6a4a2c]); // 拐杖
  if (kind === 'shopper') { // 兩袋菜，青蔥露在外面
    left.push([block(0.24, 0.27, 0.15, 0.05, 0, -0.78, 0), 0xcf4a44], ...[-0.04, 0.03].map((x) => [rod([x, -0.7, 0], [x * 3 + 0.03, -0.46, 0.05], 0.012, 5), 0x4f9a3c]));
    left.push([rod([-0.07, -0.68, 0], [0, -0.57, 0], 0.007, 5), 0xcf4a44], [rod([0.07, -0.68, 0], [0, -0.57, 0], 0.007, 5), 0xcf4a44]);
  }
  if (kind === 'traveller') { // 漁夫帽、相機和行李箱
    const hat = pick([0xd9ccb0, 0x3b4a5c, 0xb5654a], 8);
    body.push([at(new THREE.CylinderGeometry(0.1, 0.125, 0.1, 16), -0.01, 1.73, 0), hat], [at(new THREE.CylinderGeometry(0.125, 0.19, 0.045, 18), -0.01, 1.675, 0), hat]);
    body.push([block(0.07, 0.075, 0.12, 0.015, 0.15, 1.16, 0), 0x1c1e20], [at(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 12), 0.2, 1.16, 0, { rz: Math.PI / 2 }), 0x2c3034]);
    for (const z of [0.06, -0.06]) body.push([rod([0.13, 1.19, z], [0.04, 1.42, z * 1.4], 0.008, 5), 0x1c1e20]);
  }
  return { body, legs: [leg(0), leg(0)], left, right };
}
export function passengerParts(who) {
  const { body, legs, left, right } = pieces(who);
  return [body, ...legs, left, right].map((g) => fuse(g)).map((g, i) => (i < 3 ? g : bent(g, i === 3 ? -1 : 1)));
}
// 坐在右後座的樣子：只有上半身，腿被座椅擋住。座標是車身座標
export const SEAT = [-0.79, -0.31, 0.35];
export function seated(who) {
  const { body, left, right } = pieces(who, true);
  const arms = [[left, -1], [right, 1]].flatMap(([list, s]) => list.map(([g, c]) => [g.rotateZ(0.75).translate(0, 1.37, s * 0.174), c]));
  return fuse([...body, ...arms]).scale(0.96, 0.99, 0.96).translate(...SEAT);
}

// 行李箱單獨一個，立在腳邊，不跟著手擺動
export function suitcase({ look }) {
  const shell = [0x2f7f86, 0xb9473f, 0x3a4654, 0xd0a23a][(look >>> 7) % 4];
  return fuse([
    [at(roundBox(0.24, 0.56, 0.38, 0.05, 2), 0, 0.35, 0), shell], ...[0.1, 0, -0.1].map((z) => [at(roundBox(0.012, 0.46, 0.02, 0.005, 1), 0.122, 0.35, z), shell]),
    ...[0.09, -0.09].map((z) => [rod([-0.07, 0.62, z], [-0.07, 1, z], 0.009, 6), 0xa7adb1]), [rod([-0.07, 1, 0.1], [-0.07, 1, -0.1], 0.015, 8), 0x1c1e20],
    ...[[0.08, 0.14], [0.08, -0.14], [-0.08, 0.14], [-0.08, -0.14]].map(([x, z]) => [at(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), x, 0.035, z, { rx: Math.PI / 2 }), 0x17191b]),
  ]);
}

// 撐開的傘，握在右手
export const umbrella = ({ look }) => fuse([
  [rod([0.47, 0.97, 0.24], [0.2, 2.1, 0.07], 0.012, 6), 0x8a8f92], [at(new THREE.ConeGeometry(0.6, 0.25, 8, 1, true), 0.21, 2.05, 0.075, { rz: 0.16 }), [0x2b3f66, 0x9c2f36, 0x3f7a6c, 0x6a4d80][(look >>> 2) % 4]],
]);
