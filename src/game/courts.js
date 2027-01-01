// 廟埕和古蹟庭園：石板地、草地、老樹、金爐、石燈籠。資料由 scripts/build-courts.mjs 產生。
// 範圍是地圖資料；石板鋪在哪、金爐和燈籠的位置與樣子是示意。
import * as THREE from 'three';
import { Obstacles, rect } from './collision.js';
import { at, fuse, roundBox } from './shapes.js';
import { CAR } from './physics.js';
import { pairs } from './tiles.js';
import { TAXI_PAINT } from './traffic-look.js';
import { taxiLamp } from './truck-shape.js';

const YELLOW = new THREE.Color(TAXI_PAINT);
export function courtGround(tile, { lawnyard, flags, slab, lawn }) {
  for (const g of tile?.g ?? []) lawnyard.polygon(pairs(g));
  for (const c of tile?.c ?? []) flags.polygon(pairs(c));
  // 廣場上的草地，外面一圈水泥邊
  for (const r of tile?.r ?? []) slab.polygon(pairs(r));
  for (const q of tile?.q ?? []) lawn.polygon(pairs(q));
}
export const courtProps = (tile) => [
  ...(tile?.k ?? []).map(([x, y, a]) => ({ kind: 'burner', p: [x, y, 0], heading: a, rank: 0 })),
  ...(tile?.s ?? []).map(([x, y, a]) => ({ kind: 'stoneLamp', p: [x, y, 0], heading: a, rank: 0 })),
  ...(tile?.b ?? []).map(([x, y, a]) => ({ kind: 'bench', p: [x, y, 0], heading: a, rank: 0 })),
  ...(tile?.l ?? []).map(([x, y, a]) => ({ kind: 'plamp', p: [x, y, 0], heading: a, rank: 0 })),
  // 排班的計程車
  ...(tile?.x ?? []).flatMap(([x, y, a]) => [{ kind: 'parked', p: [x, y, 0], heading: a, rank: 0, tone: YELLOW }, { kind: 'rankLamp', p: [x, y, 0], heading: a, rank: 0 }]),
];
export function courtObstacles(tile) {
  if (!tile?.k && !tile?.s && !tile?.x) return null;
  const out = new Obstacles();
  for (const [x, y, a] of tile.k ?? []) out.add(rect(x, y, a, 2, 2), { kind: 'building' });
  for (const [x, y, a] of tile.s ?? []) out.add(rect(x, y, a, 0.7, 0.7), { kind: 'pole' });
  for (const [x, y, a] of tile.x ?? []) out.add(rect(x, y, a, CAR.length, CAR.width), { kind: 'car' });
  return out;
}

// 金爐：磚砌的三層小塔，爐口朝前，琉璃瓦頂
function burner() {
  const [brick, tile, gold, soot, stone] = [0xa8452f, 0xc9862c, 0xd9a93a, 0x1d1a18, 0xb5ad9e];
  const ring = (r0, r1, h, y, color) => [at(new THREE.CylinderGeometry(r0, r1, h, 6), 0, y + h / 2, 0), color];
  const parts = [ring(1.15, 1.2, 0.35, 0, stone), ring(0.95, 1, 1.5, 0.35, brick), ring(0.85, 1.3, 0.3, 1.85, tile), ring(0.66, 0.72, 0.95, 2.15, brick), ring(0.55, 1, 0.28, 3.1, tile), ring(0.42, 0.46, 0.5, 3.38, brick), ring(0.02, 0.72, 0.55, 3.88, tile)];
  parts.push([at(new THREE.SphereGeometry(0.13, 10, 8), 0, 4.5, 0), gold], [at(roundBox(0.14, 0.72, 0.62, 0.06, 1), 0.84, 0.95, 0), soot], [at(new THREE.BoxGeometry(0.1, 0.1, 0.86), 0.87, 1.4, 0), gold], [at(new THREE.BoxGeometry(0.08, 0.3, 0.3), 0.62, 2.6, 0), soot]);
  for (const s of [1, -1]) parts.push([at(new THREE.BoxGeometry(0.1, 0.8, 0.09), 0.87, 0.95, s * 0.39), gold]);
  return fuse(parts);
}
// 石燈籠：方座、柱子、火袋、翹角的頂
function lamp() {
  const stone = 0xaaa79d;
  const parts = [[at(new THREE.CylinderGeometry(0.34, 0.4, 0.22, 6), 0, 0.11, 0), stone], [at(new THREE.CylinderGeometry(0.13, 0.16, 0.9, 10), 0, 0.65, 0), stone], [at(new THREE.CylinderGeometry(0.33, 0.18, 0.18, 6), 0, 1.18, 0), stone], [at(new THREE.CylinderGeometry(0.47, 0.36, 0.1, 6), 0, 1.66, 0), stone], [at(new THREE.ConeGeometry(0.46, 0.3, 6), 0, 1.84, 0), stone], [at(new THREE.SphereGeometry(0.09, 8, 6), 0, 2.04, 0), stone]];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; parts.push([at(new THREE.BoxGeometry(0.06, 0.36, 0.06), Math.cos(a) * 0.24, 1.44, Math.sin(a) * 0.24), stone]); }
  return fuse(parts);
}
export function courtShapes() {
  const frame = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.03 });
  return [
    { kind: 'burner', cap: 8, near: 1.2, cast: 1, material: frame, geometry: burner() },
    { kind: 'rankLamp', cap: 8, cast: 0, glow: [0xe9e6d8, 0xfff3cf], material: new THREE.MeshBasicMaterial({ color: 0xe9e6d8, toneMapped: false }), geometry: fuse(taxiLamp()) },
    { kind: 'stoneLamp', cap: 16, cast: 1, material: frame, geometry: lamp() },
    { kind: 'stoneLamp', part: 'globe', glow: [0xd8d2bd, 0xffd58a], cap: 16, cast: 0, material: new THREE.MeshBasicMaterial({ color: 0xd8d2bd, toneMapped: false }), geometry: new THREE.CylinderGeometry(0.19, 0.19, 0.34, 6).translate(0, 1.44, 0) },
  ];
}
