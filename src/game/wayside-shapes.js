// 郊外路邊東西的樣子：正面朝 +x。看板上的店名都是虛構的。
import * as THREE from 'three';
import { canvasTexture } from './geometry.js';
import { at, fuse, rod, roundBox } from './shapes.js';
import { TOWER } from './wayside.js';

const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
const box = (w, h, d, x, y, z, c, r = 0.02) => [at(roundBox(w, h, d, r, 1), x, y, z), c];
const cube = (w, h, d, x, y, z, c) => [at(new THREE.BoxGeometry(w, h, d), x, y, z), c];
const tube = (r0, r1, h, x, y, z, c, n = 14) => [at(new THREE.CylinderGeometry(r0, r1, h, n), x, y, z), c];

const ADS = [
  { paper: ['#c9281e', '#8f1512'], ink: '#ffe9a8', big: '鹽埕土雞城', small: '桶仔雞　活魚三吃', draw: 'bird' },
  { paper: ['#f7efd8', '#e7cf9a'], ink: '#7a2b16', big: '月光老餅舖', small: '古早味　伴手禮', draw: 'moon' },
  { paper: ['#1f6a8c', '#12405a'], ink: '#ffffff', big: '浪花水產', small: '虱目魚　白蝦　文蛤', draw: 'fish' },
  { paper: ['#3d7a3a', '#225a2c'], ink: '#fff6cf', big: '稻香農機行', small: '耕耘機　割稻機　維修', draw: 'leaf' },
];
const poster = (size) => canvasTexture(size, size, (g) => {
  const [W, H] = [size, size / 4];
  ADS.forEach((ad, i) => {
    g.save();
    g.beginPath(); g.rect(0, i * H, W, H); g.clip();
    g.translate(0, i * H);
    // 一列的長寬比是 4:1，牌面是 10:4.4，畫的時候先把座標換成牌面的比例
    g.scale(W / 1000, H / 440);
    const f = g.createLinearGradient(0, 0, 0, 440); f.addColorStop(0, ad.paper[0]); f.addColorStop(1, ad.paper[1]);
    g.fillStyle = f; g.fillRect(0, 0, 1000, 440);
    g.save(); g.translate(165, 215); g.fillStyle = ad.ink; g.strokeStyle = ad.ink; g.lineWidth = 12;
    if (ad.draw === 'moon') { g.fillStyle = '#e0a53c'; g.beginPath(); g.arc(0, 0, 112, 0, 7); g.fill(); g.strokeStyle = '#a7641c'; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * 62, Math.sin(a) * 62, 26, 0, 7); g.stroke(); } }
    if (ad.draw === 'fish') { g.beginPath(); g.ellipse(-8, 0, 105, 52, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(80, 0); g.lineTo(140, -56); g.lineTo(122, 0); g.lineTo(140, 56); g.fill(); g.fillStyle = ad.paper[1]; g.beginPath(); g.arc(-68, -12, 10, 0, 7); g.fill(); }
    if (ad.draw === 'bird') { g.beginPath(); g.ellipse(0, 24, 92, 70, -0.2, 0, 7); g.fill(); g.beginPath(); g.arc(-74, -52, 40, 0, 7); g.fill(); g.beginPath(); g.moveTo(70, 0); g.lineTo(140, -84); g.lineTo(112, 36); g.fill(); g.fillStyle = '#f3a51f'; g.beginPath(); g.moveTo(-110, -56); g.lineTo(-146, -44); g.lineTo(-108, -36); g.fill(); g.strokeStyle = '#f3a51f'; for (const x of [-20, 24]) { g.beginPath(); g.moveTo(x, 88); g.lineTo(x, 132); g.stroke(); } }
    if (ad.draw === 'leaf') for (let k = -3; k <= 3; k++) { g.save(); g.translate(0, 120); g.rotate(k * 0.24); g.beginPath(); g.ellipse(0, -120, 13, 122, 0, 0, 7); g.fill(); g.restore(); }
    g.restore();
    g.fillStyle = ad.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 158px ${FONT}`; g.fillText(ad.big, 640, 172, 660);
    g.font = `700 66px ${FONT}`; g.fillText(ad.small, 640, 330, 640);
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 8; g.strokeRect(10, 10, 980, 420);
    g.restore();
  });
}, false);

function towerFrame() {
  const { wide, high, up, legs } = TOWER;
  const steel = 0x8d9597;
  const parts = [];
  for (const k of [-1, 1]) parts.push(tube(0.17, 0.2, up + high, -0.16, (up + high) / 2, (k * legs) / 2, steel, 10), cube(0.5, 0.35, 0.5, -0.16, 0.1, (k * legs) / 2, 0xa6a296));
  for (const y of [up + 0.3, up + high / 2, up + high - 0.3]) parts.push(cube(0.1, 0.12, wide - 0.3, -0.08, y, 0, 0x6f777a));
  for (const [y0, y1] of [[1.2, up], [up, 1.2]]) parts.push([rod([-0.16, y0, -legs / 2], [-0.16, y1, legs / 2], 0.05, 6), 0x7c8587]);
  parts.push(cube(0.07, high, wide, 0, up + high / 2, 0, 0x767d7f));
  // 下緣的走道和照明燈
  parts.push(cube(0.7, 0.05, wide - 0.6, 0.36, up - 0.12, 0, 0x6f777a));
  for (let k = -1.5; k <= 1.5; k++) parts.push([rod([0.05, up - 0.05, k * 2.4], [1.1, up + 0.1, k * 2.4], 0.025, 5), 0x6f777a], box(0.2, 0.16, 0.34, 1.12, up + 0.14, k * 2.4, 0x3a4042));
  return fuse(parts);
}
function towerFace(i) {
  const { wide, high, up } = TOWER;
  const g = new THREE.PlaneGeometry(wide, high).rotateY(Math.PI / 2).translate(0.045, up + high / 2, 0);
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / TOWER.kinds);
  return g;
}
// 抽水小屋：水泥磚牆、鐵皮頂、抽水管和出水口
const pump = () => fuse([
  cube(2, 2.2, 2.4, 0, 1.1, 0, 0xb7b0a2), cube(2.3, 0.1, 2.7, 0, 2.28, 0, 0x6d8f86), cube(0.04, 1.75, 0.85, 1.01, 0.95, -0.5, 0x54748a), box(0.06, 0.34, 0.26, 1.04, 1.5, 0.45, 0x9da3a2),
  cube(0.03, 0.4, 0.6, 1.01, 1.75, 0.55, 0x3a4244), [rod([0.4, 0.5, 1.2], [0.4, 0.5, 2], 0.09, 10), 0x4d7fa6], [rod([0.4, 0.5, 2], [0.4, 0.05, 2.15], 0.09, 10), 0x4d7fa6], [rod([-0.5, 2.3, 0.7], [-0.5, 3.1, 0.7], 0.03, 6), 0x777d7f],
  cube(1.3, 0.3, 0.9, 0.5, 0.05, 2.4, 0xa39d90), cube(1, 0.05, 0.6, 0.5, 0.2, 2.4, 0x3c5a5e),
]);
// 農具間：浪板牆，斜屋頂，門半開，旁邊堆肥料袋
function hut() {
  const parts = [cube(2.7, 2.3, 0.06, 0, 1.15, -1.95, 0x7f9a8b), cube(2.7, 2.3, 0.06, 0, 1.15, 1.95, 0x7f9a8b), cube(0.06, 2.4, 3.9, -1.35, 1.2, 0, 0x76907f), cube(0.06, 2.4, 1.9, 1.35, 1.2, -1, 0x86a192), cube(0.06, 0.5, 2, 1.35, 2.15, 0.95, 0x86a192), cube(2.5, 0.04, 3.8, 0, 0.03, 0, 0x6f675a)];
  for (let z = -1.85; z < 1.95; z += 0.24) { if (z < 0) parts.push(cube(0.03, 2.35, 0.05, 1.39, 1.2, z, 0x6d8577)); parts.push(cube(0.03, 2.35, 0.05, -1.39, 1.2, z, 0x62796b)); }
  for (let x = -1.25; x < 1.3; x += 0.24) for (const z of [-1.99, 1.99]) parts.push(cube(0.05, 2.25, 0.03, x, 1.15, z, 0x6b8375));
  parts.push([at(new THREE.BoxGeometry(3.3, 0.06, 4.4), 0, 2.56, 0, { rz: 0.07 }), 0x9aa19e]);
  parts.push(box(0.55, 0.16, 0.8, 1.7, 0.1, 1.5, 0xe6e2d4, 0.06), box(0.55, 0.16, 0.8, 1.72, 0.25, 1.46, 0xd9c98e, 0.06), box(0.5, 0.16, 0.78, 1.68, 0.4, 1.52, 0xe6e2d4, 0.06), tube(0.28, 0.28, 0.85, 0.5, 0.45, 1.3, 0x2f6c9c), [rod([1.42, 0.05, 0.1], [1.42, 1.7, 0.02], 0.02, 5), 0x8a6a44]);
  return fuse(parts);
}
// 農用搬運車：車頭在左邊（−z），後面是空車斗
function tiller() {
  const wheel = (x, z, r) => [[at(new THREE.CylinderGeometry(r, r, 0.2, 16).rotateX(Math.PI / 2).rotateY(Math.PI / 2), x, r, z), 0x26282a], [at(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.22, 10).rotateX(Math.PI / 2).rotateY(Math.PI / 2), x, r, z), 0xc9b13b]];
  return fuse([
    ...[-0.55, 0.55].flatMap((x) => [...wheel(x, -0.95, 0.36), ...wheel(x, 0.75, 0.36)]), box(0.95, 0.12, 2.7, 0, 0.55, 0, 0x3d4446), box(0.75, 0.5, 0.75, 0, 0.84, -1.12, 0xb4402c, 0.08), box(0.6, 0.1, 0.4, 0, 0.98, -0.42, 0x24272a, 0.04),
    [rod([0, 0.95, -0.85], [0, 1.28, -0.68], 0.025, 6), 0x2b2e30], [at(new THREE.TorusGeometry(0.19, 0.022, 6, 16).rotateX(-1.1), 0, 1.3, -0.67), 0x1f2224], [rod([0.25, 1.05, -1.3], [0.25, 1.6, -1.3], 0.035, 6), 0x55595b],
    box(1.35, 0.06, 1.75, 0, 0.72, 0.68, 0x4c7a58), ...[-0.66, 0.66].map((x) => box(0.05, 0.34, 1.75, x, 0.9, 0.68, 0x4c7a58)), box(1.35, 0.34, 0.05, 0, 0.9, 1.54, 0x4c7a58), box(1.35, 0.34, 0.05, 0, 0.9, -0.18, 0x4c7a58),
    tube(0.06, 0.06, 0.05, 0.25, 0.9, -1.51, 0xf3efd8, 10), tube(0.06, 0.06, 0.05, -0.25, 0.9, -1.51, 0xf3efd8, 10),
  ]);
}
// 稻草人：竹竿、舊襯衫、斗笠
const scarecrow = () => fuse([
  [rod([0, 0, 0], [0, 1.6, 0], 0.03, 6), 0x9a7b4c], [rod([0, 1.22, -0.72], [0, 1.22, 0.72], 0.025, 6), 0x9a7b4c], box(0.2, 0.62, 0.46, 0, 1, 0, 0x5b7fa6, 0.06), box(0.15, 0.17, 1.24, 0, 1.22, 0, 0x5b7fa6, 0.05),
  [at(new THREE.SphereGeometry(0.14, 12, 8), 0, 1.52, 0), 0xe3d3ac], [at(new THREE.ConeGeometry(0.36, 0.2, 16), 0, 1.69, 0), 0xcdb06a], box(0.16, 0.2, 0.4, 0, 0.64, 0, 0xb99a5c, 0.05),
]);
// 反光導標：白桿黑帶，兩面各一片反光片
const delineator = () => fuse([
  box(0.035, 0.92, 0.1, 0, 0.46, 0, 0xeceae2, 0.01), box(0.037, 0.2, 0.102, 0, 0.72, 0, 0x24282a, 0.01),
  cube(0.006, 0.13, 0.055, -0.021, 0.72, 0, 0xff8a1e), cube(0.006, 0.13, 0.055, 0.021, 0.72, 0, 0xff8a1e),
]);

export function waysideShapes(small) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.08 });
  const tower = towerFrame();
  // 夜裡看板有燈照著
  const face = new THREE.MeshBasicMaterial({ map: poster(small ? 1024 : 2048), toneMapped: false });
  const cap = small ? 6 : 12;
  return [
    ...ADS.flatMap((_, i) => [{ kind: `tower${i}`, cap, near: 1.7, cast: 1, material, geometry: tower }, { kind: `tower${i}`, part: 'face', cap, near: 1.7, cast: 0, glow: [0xb9bab6, 0x9d9a90], material: face, geometry: towerFace(i) }]),
    { kind: 'pump', cap, cast: 1, material, geometry: pump() },
    { kind: 'hut', cap, cast: 1, material, geometry: hut() },
    { kind: 'tiller', cap, near: 0.9, cast: 2, material, geometry: tiller() },
    { kind: 'scarecrow', cap, near: 0.9, cast: 2, material, geometry: scarecrow() },
    { kind: 'delineator', cap: small ? 40 : 110, near: 0.85, cast: 0, material, geometry: delineator() },
  ];
}
