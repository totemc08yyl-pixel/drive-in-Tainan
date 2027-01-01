// 棒壘球場和高爾夫球場上立著的東西：後擋網、休息區、照明燈、計分板和果嶺旗。位置由 scripts/build-fields.mjs 算好。
import * as THREE from 'three';
import { rect } from './collision.js';
import { at, fuse, rod } from './shapes.js';

const SIZE = { backstop: [8, 0.3], dugout: [9, 2.2], floodlight: [0.7, 0.7], scoreboard: [7.6, 0.6] };
export const fieldProps = (list = []) => list.map(([kind, x, y, heading]) => ({ kind, p: [x, y, 0], heading, rank: 0, lean: 0, color: 0, size: 1 }));
export const fieldBoxes = (list = []) => list.filter(([k]) => SIZE[k]).map(([k, x, y, a]) => [rect(x, y, a, ...SIZE[k]), { kind: k === 'floodlight' ? 'pole' : 'fence' }]);

// 鐵絲網：貼圖上的斜格線
function wire() {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
  const g = c.getContext('2d');
  g.strokeStyle = '#97a39f'; g.lineWidth = 2.6;
  for (let i = -64; i <= 64; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const box = (w, h, d, x, y, z, o) => at(new THREE.BoxGeometry(w, h, d), x, y, z, o);
// 各個模型都沿著 x 軸擺，正面朝 -z（資料座標的 +y 在左手邊）
export function fieldShapes(small) {
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 });
  const STEEL = 0x5c6b68;
  const frame = [-4, -1.33, 1.33, 4].map((x) => [rod([x, 0, 0], [x, 6, 0], 0.06, 6), STEEL]);
  for (const y of [0.1, 2, 4, 6]) frame.push([rod([-4, y, 0], [4, y, 0], 0.04, 5), STEEL]);
  frame.push([box(8, 1, 0.16, 0, 0.5, 0), 0x2f5c4a]);
  const mesh = new THREE.PlaneGeometry(8, 5).translate(0, 3.5, 0);
  const uv = mesh.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 16, uv.getY(i) * 10);
  const dug = [[box(9, 0.12, 2.6, 0, 2.5, 0, { rx: 0.06 }), 0x2f5c4a], [box(9, 2.4, 0.12, 0, 1.2, 1.05), 0xc9c6ba], [box(8.4, 0.08, 0.42, 0, 0.5, 0.6), 0x9a7a52], [box(8.4, 0.3, 0.06, 0, 0.25, 0.6), 0x8a8d8a]];
  for (const x of [-4.4, 4.4]) dug.push([box(0.12, 2.4, 2.1, x, 1.2, 0), 0xc9c6ba]);
  for (const x of [-4.4, 0, 4.4]) dug.push([rod([x, 0, -1.05], [x, 2.5, -1.05], 0.05, 6), STEEL]);
  const pole = [[at(new THREE.CylinderGeometry(0.16, 0.3, 24, 8), 0, 12, 0), 0xaab0b0]];
  const lamps = [];
  for (const y of [23.2, 24.2, 25.2]) { pole.push([box(4.4, 0.1, 0.1, 0, y, 0), 0x8d9494]); for (let i = 0; i < 5; i++) { pole.push([box(0.62, 0.62, 0.3, (i - 2) * 0.88, y, -0.1, { rx: -0.45 }), 0x4b5152]); lamps.push([box(0.5, 0.5, 0.06, (i - 2) * 0.88, y - 0.09, -0.26, { rx: -0.45 }), 0xffffff]); } }
  const board = [[box(7.6, 3.6, 0.35, 0, 4.4, 0), 0x1f3d33], [box(7.8, 0.18, 0.45, 0, 6.28, 0), 0xd8d8d0], [box(7.8, 0.18, 0.45, 0, 2.52, 0), 0xd8d8d0]];
  for (const x of [-3, 3]) board.push([rod([x, 0, 0], [x, 2.6, 0], 0.14, 8), 0x8d9494]);
  for (const z of [-0.2]) { for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) board.push([box(0.44, 0.7, 0.05, -1.9 + i * 0.58, 4.6 - r * 1, z), 0x10211c]); for (const y of [4.6, 3.6]) board.push([box(1, 0.5, 0.05, -3, y, z), 0xcfd4cc]); board.push([box(4, 0.5, 0.05, 0, 5.7, z), 0xcfd4cc]); for (let i = 0; i < 3; i++) board.push([box(0.24, 0.24, 0.05, -1.2 + i * 0.5, 2.95, z), [0x49a35c, 0xd9b32c, 0xc2453a][i]]); }
  const flag = new THREE.BufferGeometry();
  flag.setAttribute('position', new THREE.Float32BufferAttribute([0, 2.35, 0, 0, 1.85, 0, 0.62, 2.1, 0, 0, 2.35, 0, 0.62, 2.1, 0, 0, 1.85, 0], 3));
  flag.computeVertexNormals();
  const pin = [[rod([0, 0, 0], [0, 2.36, 0], 0.022, 5), 0xf3f1e6], [flag, 0xd23b2c], [at(new THREE.CircleGeometry(0.1, 10).rotateX(-Math.PI / 2), 0, 0.03, 0), 0x1b1c1a]];
  return [
    { kind: 'backstop', cap: 9, cast: 1, near: 1.5, material: solid, geometry: fuse(frame) },
    { kind: 'backstop', part: 'mesh', cap: 9, cast: 0, near: 1.5, material: new THREE.MeshLambertMaterial({ map: wire(), side: THREE.DoubleSide, transparent: true, depthWrite: false }), geometry: mesh },
    { kind: 'dugout', cap: 6, cast: 1, near: 1.5, material: solid, geometry: fuse(dug) },
    { kind: 'floodlight', cap: small ? 8 : 16, cast: small ? 0 : 1, near: 2.2, material: solid, geometry: fuse(pole) },
    { kind: 'floodlight', part: 'glow', cap: small ? 8 : 16, cast: 0, near: 2.2, glow: [0xd9dedc, 0xfff3d2], material: new THREE.MeshBasicMaterial({ color: 0xd9dedc, toneMapped: false }), geometry: fuse(lamps) },
    { kind: 'scoreboard', cap: 4, cast: 1, near: 2.2, material: solid, geometry: fuse(board) },
    { kind: 'pin', cap: 8, cast: 0, near: 1.5, material: solid, geometry: fuse(pin) },
  ];
}
