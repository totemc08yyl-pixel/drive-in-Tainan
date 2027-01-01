// 路邊的小東西：消防栓、變電箱、路口的凸面鏡、人孔蓋、盆栽和三角錐。位置是排出來的，不是真實位置。
import * as THREE from 'three';
import { at, fuse, rod, roundBox } from './shapes.js';

const box = (w, h, d, x, y, z, r = 0.02) => at(roundBox(w, h, d, r, 1), x, y, z);
const tube = (r0, r1, h, x, y, z, n = 14) => at(new THREE.CylinderGeometry(r0, r1, h, n), x, y, z);

function hydrant() {
  const red = 0xb8281f;
  return fuse([
    [tube(0.17, 0.19, 0.07, 0, 0.035, 0), red], [tube(0.1, 0.11, 0.56, 0, 0.33, 0), red], [tube(0.14, 0.14, 0.05, 0, 0.6, 0), red],
    [at(new THREE.SphereGeometry(0.115, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.62, 0), red], [tube(0.03, 0.03, 0.07, 0, 0.75, 0, 6), 0xd8d5cc],
    [rod([0, 0.45, -0.2], [0, 0.45, 0.2], 0.055, 12), red], [rod([0, 0.45, 0.2], [0, 0.45, 0.225], 0.068, 12), 0xd8d5cc], [rod([0, 0.45, -0.225], [0, 0.45, -0.2], 0.068, 12), 0xd8d5cc], [rod([0, 0.4, 0], [0.19, 0.4, 0], 0.07, 12), red],
  ]);
}
// 台電的綠色變電箱：水泥座、兩扇門、黃色警告牌
function cabinet() {
  const green = 0x56705f;
  return fuse([
    [box(0.86, 0.2, 1.5, 0, 0.08, 0), 0xa39d90], [box(0.7, 1.16, 1.34, 0, 0.76, 0, 0.03), green], [box(0.78, 0.06, 1.42, 0, 1.36, 0), 0x4a6253],
    [box(0.012, 1.02, 0.012, 0.354, 0.76, 0, 0.002), 0x2c3a32], [box(0.03, 0.14, 0.03, 0.365, 0.78, 0.09, 0.005), 0x22282a],
    [box(0.012, 0.2, 0.24, 0.356, 1.06, -0.34, 0.002), 0xe7b91f], [box(0.014, 0.1, 0.03, 0.358, 1.07, -0.34, 0.002), 0x22211c],
    ...[0.32, 0.38, 0.44].map((y) => [box(0.014, 0.02, 0.4, 0.354, y, 0.34, 0.002), 0x2c3a32]),
  ]);
}
// 凸面鏡：橘色桿子，鏡面另外一個網格才會反光
const mirrorPole = () => fuse([
  [rod([0, 0, 0], [0, 2.75, 0], 0.045, 10), 0xe2661d], [at(new THREE.TorusGeometry(0.42, 0.035, 8, 26).rotateY(Math.PI / 2), 0.1, 2.5, 0), 0xe2661d],
  [at(new THREE.CircleGeometry(0.42, 26).rotateY(-Math.PI / 2), 0.06, 2.5, 0), 0xc95a19], [box(0.34, 0.02, 0.62, 0.2, 2.95, 0), 0xe2661d],
]);
const mirrorFace = () => new THREE.SphereGeometry(0.75, 24, 8, 0, Math.PI * 2, 0, 0.58).rotateZ(-Math.PI / 2).translate(-0.5, 2.5, 0);
// 人孔蓋：貼在路面上的薄片
function manhole() {
  const flat = (a, b, y, c, n = 28) => [new THREE.RingGeometry(a, b, n).rotateX(-Math.PI / 2).translate(0, y, 0), c];
  const parts = [flat(0, 0.4, 0, 0x3a3c3c), flat(0.35, 0.385, 0.001, 0x6c6e6b), flat(0.14, 0.17, 0.001, 0x5c5e5b)];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; parts.push([new THREE.PlaneGeometry(0.1, 0.03).rotateX(-Math.PI / 2).rotateY(a).translate(Math.cos(a) * 0.26, 0.001, -Math.sin(a) * 0.26), 0x5f615e]); }
  return fuse(parts);
}
// 門口的盆栽，三盆一組
function pots() {
  const parts = [];
  for (const [z, s, pot, leaf] of [[-0.42, 1, 0xa4593a, 0x4f7a3a], [0.02, 0.72, 0x7f8a8c, 0x6b8c3e], [0.42, 1.15, 0x8f4a30, 0x3f6b38]]) {
    parts.push([tube(0.16 * s, 0.11 * s, 0.26 * s, 0, 0.13 * s, z, 12), pot], [tube(0.145 * s, 0.145 * s, 0.01, 0, 0.262 * s, z, 12), 0x3a2e24]);
    for (let i = 0; i < 9; i++) {
      const [a, t] = [i * 2.4, 0.35 + (i % 3) * 0.3];
      const g = new THREE.SphereGeometry(0.15 * s, 6, 4).scale(0.42, 1.25, 0.9).rotateZ(-t).rotateY(a);
      parts.push([g.translate(Math.cos(a) * 0.11 * s, (0.42 + (i % 4) * 0.07) * s, z - Math.sin(a) * 0.11 * s), i % 2 ? leaf : 0x567f3d]);
    }
  }
  return fuse(parts);
}
const cone = () => fuse([
  [box(0.36, 0.035, 0.36, 0, 0.02, 0), 0xd24a1c], [tube(0.03, 0.14, 0.66, 0, 0.36, 0, 16), 0xe2551f],
  [tube(0.083, 0.108, 0.12, 0, 0.35, 0, 16), 0xf3f1ea], [tube(0.051, 0.07, 0.09, 0, 0.53, 0, 16), 0xf3f1ea],
]);

export function roadsideShapes(small) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 });
  const lid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xdfe8ec, roughness: 0.06, metalness: 1 });
  const cap = small ? 24 : 60;
  return [
    { kind: 'hydrant', cap, near: 0.45, cast: 2, material, geometry: hydrant() },
    { kind: 'cabinet', cap, near: 0.7, cast: 2, material, geometry: cabinet() },
    { kind: 'mirror', cap, near: 0.6, cast: 2, material, geometry: mirrorPole() },
    { kind: 'mirror', part: 'face', cap, near: 0.6, cast: 0, material: glass, geometry: mirrorFace() },
    { kind: 'manhole', cap: cap * 2, near: 0.5, cast: 0, material: lid, geometry: manhole() },
    { kind: 'pots', cap: cap * 2, near: 0.4, cast: 2, material, geometry: pots() },
    { kind: 'cone', cap, near: 0.4, cast: 2, material, geometry: cone() },
  ];
}
