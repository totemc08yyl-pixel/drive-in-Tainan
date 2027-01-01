// 公共機關門口的東西：郵筒、警察局的紅燈、旗桿、消防車。正面都朝 +x。
import * as THREE from 'three';
import { at, fuse, rod, roundBox } from './shapes.js';
import { finish } from './textures.js';

const box = (w, h, d, x, y, z, r = 0.03) => at(roundBox(w, h, d, r, 2), x, y, z);

// 一紅一綠兩個郵筒：綠的收平信，紅的收限時和航空
function mailbox() {
  const parts = [];
  for (const [z, color] of [[-0.42, 0x1a7a46], [0.42, 0xb92a22]]) {
    parts.push([box(0.46, 1.02, 0.5, 0, 0.77, z, 0.05), color]);
    parts.push([at(new THREE.CylinderGeometry(0.25, 0.25, 0.44, 18, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), 0, 1.27, z), color]);
    parts.push([box(0.03, 0.05, 0.34, 0.235, 1.14, z, 0.01), 0x14191b]);
    parts.push([box(0.02, 0.2, 0.3, 0.235, 0.86, z, 0.008), 0xf1efe6]);
    for (const x of [-0.15, 0.15]) for (const k of [-0.17, 0.17]) parts.push([box(0.06, 0.3, 0.06, x, 0.13, z + k, 0.01), 0x3b4144]);
  }
  return fuse(parts);
}

// 旗子：紅底，左上角藍色，白色的日
function flag() {
  const [w, h, n] = [1.8, 1.2, 14];
  const sheet = (x0, x1, y0, y1, lift) => {
    const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0, n, 1).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 4.2) * 0.1 * (p.getX(i) / w) + lift);
    return g;
  };
  const parts = [[sheet(0, w, 0, h, 0), 0xc2201f]];
  for (const s of [0.012, -0.012]) {
    parts.push([sheet(0, w / 2, h / 2, h, s), 0x1d3a8a]);
    const disc = new THREE.CircleGeometry(0.15, 18);
    if (s < 0) disc.rotateY(Math.PI);
    parts.push([at(disc, w / 4, h * 0.75, s * 2.5 + Math.sin((w / 4) * 4.2) * 0.1 * 0.25), 0xf4f5f4]);
  }
  return fuse(parts.map(([g, c]) => [at(g, 0.06, 6.9, 0), c]));
}
const pole = () => fuse([[rod([0, 0, 0], [0, 8.3, 0], 0.045, 10), 0xcfd4d4], [at(new THREE.SphereGeometry(0.09, 12, 8), 0, 8.36, 0), 0xd9b24a], [box(0.7, 0.3, 0.7, 0, 0.1, 0), 0xa8a59b]]);

// 消防車
function engine() {
  const red = [
    [box(1.9, 2.15, 2.4, 2.75, 1.62, 0, 0.14), 0xffffff],
    [box(5.3, 1.9, 2.4, -0.95, 1.55, 0, 0.06), 0xffffff],
  ];
  const rest = [
    [box(7.4, 0.3, 2.2, 0, 0.55, 0), 0x23282b],
    [box(0.06, 0.86, 2.06, 3.7, 2.1, 0), 0x1a2429],
    [box(0.16, 0.34, 2.44, 3.72, 0.72, 0), 0xe6e9e8],
    [box(0.3, 0.16, 1.7, 2.75, 2.79, 0, 0.05), 0xc22a22],
    [box(4.9, 0.1, 0.5, -0.9, 2.62, -0.55), 0xb9c0c2], [box(4.9, 0.1, 0.5, -0.9, 2.62, 0.55), 0xb9c0c2],
  ];
  for (const s of [1, -1]) {
    rest.push([box(1.1, 0.72, 0.05, 2.8, 2.12, s * 1.2), 0x1a2429], [box(7.1, 0.16, 0.04, -0.05, 1.28, s * 1.21), 0xf2f0e6]);
    for (const x of [-3, -1.6, -0.2]) rest.push([box(1.26, 1.02, 0.04, x + 0.25, 1.93, s * 1.21), 0xaab1b3]);
    for (const x of [2.5, -1.9]) { const g = new THREE.CylinderGeometry(0.5, 0.5, 0.34, 22).rotateX(Math.PI / 2); rest.push([at(g, x, 0.5, s * 1.06), 0x17191a]); rest.push([at(new THREE.CylinderGeometry(0.26, 0.26, 0.36, 16).rotateX(Math.PI / 2), x, 0.5, s * 1.07), 0xb9bfc1]); }
    rest.push([box(0.05, 0.2, 0.34, 3.73, 1.15, s * 0.85), 0xf6f4e6], [box(0.05, 0.3, 0.2, -3.62, 1.1, s * 1.02), 0x8f1712]);
  }
  // 梯子的橫桿
  for (let x = -3.1; x < 1.4; x += 0.45) rest.push([box(0.06, 0.06, 1.2, x, 2.7, 0, 0.01), 0xd8dcdc]);
  return [fuse(red), fuse(rest)];
}

export function civicShapes() {
  const matte = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1, ...o });
  const [red, rest] = engine();
  return [
    { kind: 'mailbox', cap: 6, near: 0.8, cast: 1, material: matte(), geometry: mailbox() },
    { kind: 'beacon', cap: 8, cast: 0, material: new THREE.MeshBasicMaterial({ color: 0xe0251c, toneMapped: false }), geometry: new THREE.SphereGeometry(0.17, 16, 12) },
    { kind: 'flag', part: 'pole', cap: 8, near: 1.2, cast: 1, material: matte({ roughness: 0.35, metalness: 0.5 }), geometry: pole() },
    { kind: 'flag', part: 'cloth', cap: 8, near: 1.2, cast: 1, material: matte({ side: THREE.DoubleSide, roughness: 0.8, metalness: 0 }), geometry: flag() },
    { kind: 'engine', part: 'paint', cap: 3, cast: 1, material: finish.paint(0xb51f1a, { vertexColors: true }), geometry: red },
    { kind: 'engine', part: 'rest', cap: 3, cast: 1, material: finish.add(matte({ roughness: 0.4, metalness: 0.3 }), 0.5), geometry: rest },
  ];
}
