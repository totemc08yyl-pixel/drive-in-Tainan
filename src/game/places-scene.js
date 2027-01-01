// 公共設施的樣子：地面上的色塊和線，以及要重複擺放的物件。都是通用款，沒有品牌。
import * as THREE from 'three';
import { plateMaterial, plateShape } from './plates.js';
import { AXLES, carShape, WHEEL } from './car-shape.js';
import { rect } from './collision.js';
import { canvasTexture, to3, triangles } from './geometry.js';
import { courtPosts, FUEL, fuelScale, parkedCars, sizeOf } from './places.js';
import { pointProps, pointShapes } from './point-shapes.js';
import { at, fuse, rod, roundBox, wheelParts } from './shapes.js';
import { finish } from './textures.js';
import { truckParts, vanParts } from './truck-shape.js';

const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
const COLORS = { basketball: [0x3f7a5c, 0xa8523c], volleyball: [0x3f7a5c, 0xb5683e], tennis: [0x3c6f8c, 0x4f8a5f], badminton: [0x3f7a5c, 0x3f7a5c], pickleball: [0x3c6f8c, 0x4f8a5f], soccer: [0x5f8a48, 0x5f8a48] };

// 有顏色的地面
class Floor {
  constructor(origin, y) { Object.assign(this, { origin, y, pos: [], color: [], index: [] }); }
  polygon(points, hex) {
    const start = this.pos.length / 3;
    const c = new THREE.Color(hex);
    for (const p of points) { this.pos.push(...to3(p[0] - this.origin[0], p[1] - this.origin[1], this.y)); this.color.push(c.r, c.g, c.b); }
    for (const t of triangles(points)) this.index.push(...t.map((i) => start + i));
  }
  mesh(material) {
    if (!this.index.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setIndex(this.index);
    const m = new THREE.Mesh(g, material);
    m.position.set(...to3(...this.origin));
    m.receiveShadow = true;
    return m;
  }
}

// asphalt 和 white 是分塊原本的柏油和白線圖層
export function placeGround(list, origin, { asphalt, white }, materials) {
  const [floor, top] = [new Floor(origin, 0.012), new Floor(origin, 0.02)];
  for (const p of list) {
    const [c, s] = [Math.cos(p.a), Math.sin(p.a)];
    const P = (u, v) => [p.x + c * u - s * v, p.y + s * u + c * v];
    const line = (pts, half = 0.05) => white.ribbon(pts.map(([u, v]) => P(u, v)), half);
    const box = (u0, v0, u1, v1) => line([[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]]);
    const arc = (u, v, r, from = 0, to = Math.PI * 2, ku = 1) => line(Array.from({ length: 25 }, (_, i) => { const t = from + ((to - from) * i) / 24; return [u + Math.cos(t) * r * ku, v + Math.sin(t) * r]; }));
    if (p.k === 'lot') {
      if (p.p) { const q = []; for (let i = 0; i < p.p.length; i += 2) q.push([p.p[i], p.p[i + 1]]); asphalt.polygon(q); } else for (const [x, y, n] of p.r) asphalt.polygon(rect(x + c * (n - 1) * 1.3, y + s * (n - 1) * 1.3, p.a, n * 2.6, 5.2));
      for (const [x, y, n, way] of p.r) {
        const Q = (u, v) => [x + c * u - s * v, y + s * u + c * v];
        for (let i = 0; i <= n; i++) white.ribbon([Q(i * 2.6 - 1.3, -2.5), Q(i * 2.6 - 1.3, 2.5)], 0.05);
        white.ribbon([Q(-1.3, -2.5 * way), Q((n - 1) * 2.6 + 1.3, -2.5 * way)], 0.05);
      }
    } else if (p.k === 'fuel') {
      floor.polygon(rect(p.x, p.y, p.a, p.l + 2, p.w + 1), 0xb4b4ae);
      top.polygon(rect(p.x, p.y, p.a, FUEL.island[0] * fuelScale(p)[0], FUEL.island[1]), 0xd9b32c);
    } else if (p.k === 'court') {
      const [inner, outer] = COLORS[p.t];
      const [l, w] = [p.l / 2, p.w / 2];
      floor.polygon(rect(p.x, p.y, p.a, p.l, p.w), outer);
      const m = p.t === 'soccer' ? 1 : Math.min(1.6, w * 0.14);
      const [a, b] = [l - m, w - m];
      if (inner !== outer) top.polygon(rect(p.x, p.y, p.a, a * 2, b * 2), inner);
      box(-a, -b, a, b);
      if (p.t === 'basketball') {
        const ends = p.l < 19 ? [1] : [1, -1];
        if (ends.length > 1) { line([[0, -b], [0, b]]); arc(0, 0, 1.8); }
        for (const k of ends) { box(k * a, -2.45, k * (a - 5.8), 2.45); arc(k * (a - 5.8), 0, 1.8, -Math.PI / 2, Math.PI / 2, -k); arc(k * (a - 1.5), 0, Math.min(6.75, b - 0.4), -Math.PI / 2, Math.PI / 2, -k); }
      } else if (p.t === 'soccer') { line([[0, -b], [0, b]]); arc(0, 0, Math.min(9, b * 0.4)); for (const k of [1, -1]) box(k * a, -b * 0.5, k * (a - a * 0.25), b * 0.5); }
      else if (p.t === 'volleyball') for (const k of [-1, 1]) line([[k * 3, -b], [k * 3, b]]);
      else { for (const k of [-1, 1]) { line([[-a, k * b * 0.76], [a, k * b * 0.76]]); line([[k * a * 0.54, -b * 0.76], [k * a * 0.54, b * 0.76]]); } line([[-a * 0.54, 0], [a * 0.54, 0]]); }
    } else if (p.k === 'track') {
      // 紅土跑道：兩頭半圓，中間草地
      const ring = (r, half) => { const out = []; for (const k of [1, -1]) for (let i = 0; i <= 14; i++) { const t = -Math.PI / 2 + (i / 14) * Math.PI; out.push(P(k * (half + Math.cos(t) * r), k * Math.sin(t) * r)); } return out; };
      const r = p.w / 2;
      const half = Math.max(0, p.l / 2 - r);
      const wide = Math.min(7.3, r * 0.3);
      floor.polygon(ring(r, half), 0xa4523d);
      top.polygon(ring(r - wide, half), 0x6f8f52);
      for (let d = 0; d <= wide + 0.01; d += wide / 4) { const q = ring(r - 0.1 - d * 0.97, half); white.ribbon([...q, q[0]], 0.035); }
    } else if (p.k === 'pool') { floor.polygon(rect(p.x, p.y, p.a, p.l, p.w), 0x4fa6bd); for (let v = -p.w / 2 + 2.2; v < p.w / 2 - 1; v += 2.2) line([[-p.l / 2 + 0.5, v], [p.l / 2 - 0.5, v]], 0.06); box(-p.l / 2, -p.w / 2, p.l / 2, p.w / 2); }
    else if (p.k === 'play') { floor.polygon(rect(p.x, p.y, p.a, 11, 8), 0x9c4f43); top.polygon(rect(p.x, p.y, p.a, 9.6, 6.6), 0x3d7d78); }
  }
  return [floor.mesh(materials[0]), top.mesh(materials[1])].filter(Boolean);
}

export function placeProps(list) {
  const out = [];
  const add = (kind, p, heading, more) => out.push({ kind, p: [p[0], p[1], p[2] ?? 0], heading, rank: 0, ...more });
  for (const p of list) {
    const P = (u, v) => [p.x + Math.cos(p.a) * u - Math.sin(p.a) * v, p.y + Math.sin(p.a) * u + Math.cos(p.a) * v];
    if (sizeOf(p)) out.push(...pointProps(p));
    else if (p.k === 'lot') for (const c of parkedCars(p)) add('parked', [c.x, c.y, 0.03], c.a, { color: c.color });
    else if (p.k === 'fuel') { const [l, w] = fuelScale(p); add('fuel', [p.x, p.y], p.a, { scale: [l, 1, w] }); add('flood', [p.x, p.y], 0); if (p.s) add('fuelsign', p.s.slice(0, 2), p.s[2]); }
    else if (p.k === 'court') {
      const posts = courtPosts(p);
      if (p.t === 'basketball') posts.forEach((q, i) => add('hoop', q, p.a + (i ? 0 : Math.PI)));
      else if (p.t === 'soccer') for (const k of [1, -1]) add('goal', P(k * (p.l / 2 - 1), 0), p.a + (k > 0 ? Math.PI : 0));
      else add('net', [p.x, p.y], p.a, { scale: [1, p.t === 'volleyball' ? 1.55 : 1, p.w - 1.2] });
    } else if (p.k === 'play') { add('slide', P(-2.3, 0), p.a); add('swing', P(2.4, 0), p.a); }
    else if (p.k === 'gate') { add('gate', [p.x, p.y], p.a); add('plaque', [...P(0.2, 4.4), 1.05], p.a, { text: `plain1:${p.n}`, wide: 3.4 }); }
  }
  return out;
}

function priceBoard() {
  return canvasTexture(128, 384, (g) => {
    g.fillStyle = '#1d6b57'; g.fillRect(0, 0, 128, 384);
    g.fillStyle = '#f0b32e'; g.fillRect(0, 84, 128, 8);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = `700 38px ${FONT}`; g.fillText('加油站', 64, 44);
    ['92', '95', '98', '柴油'].forEach((t, i) => { g.fillStyle = '#f4f4ee'; g.fillRect(8, 104 + i * 69, 112, 60); g.fillStyle = ['#1c5f9f', '#c5302c', '#b98a12', '#2b3236'][i]; g.font = `700 ${i < 3 ? 46 : 38}px ${FONT}`; g.fillText(t, 64, 136 + i * 69); });
  }, false);
}
const net = () => canvasTexture(128, 64, (g) => { g.clearRect(0, 0, 128, 64); g.strokeStyle = '#e9ecea'; g.lineWidth = 2.5; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, 64); g.moveTo(0, i * 8); g.lineTo(128, i * 8); g.stroke(); } g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 7); });

// 給 Props 的物件種類，格式和 street.js 裡的一樣
export function placeShapes(small) {
  const solid = finish.trim();
  const fuel = [[at(roundBox(12, 0.75, 8, 0.08, 1), 0, 5.2, 0), 0xf1f1ec], [at(new THREE.BoxGeometry(12.04, 0.3, 8.04), 0, 5.14, 0), 0x1d7a62], [at(new THREE.BoxGeometry(12.05, 0.08, 8.05), 0, 4.94, 0), 0xf0b32e]];
  for (const [x, z] of FUEL.columns) fuel.push([at(new THREE.BoxGeometry(0.4, 4.85, 0.4), x, 2.42, z), 0xdfe2df]);
  for (const x of [-1.9, 1.9]) { fuel.push([at(roundBox(1, 1.75, 0.6, 0.06, 1), x, 0.95, 0), 0xe9e9e4], [at(new THREE.BoxGeometry(1.02, 0.5, 0.62), x, 1.5, 0), 0x22282b], [at(new THREE.BoxGeometry(1.01, 0.25, 0.61), x, 0.35, 0), 0x1d7a62]); for (const z of [0.36, -0.36]) for (const d of [-0.3, 0, 0.3]) fuel.push([at(new THREE.BoxGeometry(0.12, 0.3, 0.1), x + d, 1, z), [0xc5302c, 0x1c5f9f, 0xb98a12][Math.round(d / 0.3) + 1]]); }
  const hoop = [[rod([0, 0, 0], [0, 3, 0], 0.08, 8), 0x3b5f7a], [rod([0, 2.95, 0], [1.15, 3.2, 0], 0.06, 6), 0x3b5f7a], [at(new THREE.BoxGeometry(0.05, 1.05, 1.8), 1.2, 3.45, 0), 0xf1f1ec], [at(new THREE.BoxGeometry(0.06, 0.45, 0.6), 1.2, 3.3, 0), 0xd06a3a], [at(new THREE.TorusGeometry(0.225, 0.018, 6, 16), 1.47, 3.05, 0, { rx: Math.PI / 2 }), 0xd8571f]];
  const goal = [[rod([0, 0, -3.6], [0, 2.4, -3.6], 0.06, 8), 0xf1f1ec], [rod([0, 0, 3.6], [0, 2.4, 3.6], 0.06, 8), 0xf1f1ec], [rod([0, 2.4, -3.66], [0, 2.4, 3.66], 0.06, 8), 0xf1f1ec], ...[-3.6, 3.6].flatMap((z) => [[rod([0, 2.4, z], [-1.5, 0, z], 0.03, 6), 0xd9dcd8], [rod([0, 0.03, z], [-1.5, 0.03, z], 0.03, 6), 0xd9dcd8]]), [rod([-1.5, 0.03, -3.6], [-1.5, 0.03, 3.6], 0.03, 6), 0xd9dcd8]];
  const netPosts = [[at(new THREE.CylinderGeometry(0.05, 0.05, 1.12, 8), 0, 0.56, 0.5), 0x54616a], [at(new THREE.CylinderGeometry(0.05, 0.05, 1.12, 8), 0, 0.56, -0.5), 0x54616a]];
  // 溜滑梯：平台、屋頂、梯子和滑道
  const slide = [[at(roundBox(1.4, 0.12, 1.4, 0.03, 1), 0, 1.45, 0), 0xe0a83a], [at(new THREE.ConeGeometry(1.25, 0.7, 4, 1).rotateY(Math.PI / 4), 0, 3.25, 0), 0xc4473a], [at(roundBox(2.6, 0.06, 0.62, 0.02, 1), -1.75, 0.8, 0, { rz: 0.5 }), 0x3f8fc0], ...[1, -1].map((z) => [at(roundBox(2.6, 0.24, 0.05, 0.02, 1), -1.78, 0.92, z * 0.31, { rz: 0.5 }), 0x3577a3])];
  for (const x of [-0.62, 0.62]) for (const z of [-0.62, 0.62]) slide.push([rod([x, 0, z], [x, 2.95, z], 0.05, 7), 0x4d8f6a]);
  for (const z of [-0.66, 0.66]) slide.push([at(roundBox(1.3, 0.55, 0.05, 0.02, 1), 0, 1.85, z), 0x5aa77c]);
  for (let i = 0; i < 5; i++) slide.push([rod([1 - i * 0.07, 0.25 + i * 0.28, -0.35], [1 - i * 0.07, 0.25 + i * 0.28, 0.35], 0.025, 6), 0xe0a83a]);
  for (const z of [-0.36, 0.36]) slide.push([rod([1.05, 0, z], [0.66, 1.5, z], 0.035, 6), 0xe0a83a]);
  const swing = [[rod([0, 2.3, -1.7], [0, 2.3, 1.7], 0.05, 8), 0xc4473a]];
  for (const z of [-1.7, 1.7]) for (const x of [-0.8, 0.8]) swing.push([rod([x, 0, z], [0, 2.3, z], 0.045, 7), 0xc4473a]);
  for (const c of [-0.8, 0.8]) { for (const z of [-0.22, 0.22]) swing.push([rod([0, 2.28, c + z], [0, 0.5, c + z], 0.012, 5), 0x9aa0a3]); swing.push([at(roundBox(0.24, 0.04, 0.52, 0.02, 1), 0, 0.48, c), 0x23292c]); }
  // 校門：正面朝 +x。一側是掛校名的矮牆，中間是拉門
  const gate = [[at(roundBox(0.36, 1.75, 4, 0.05, 1), 0, 0.875, -4.4), 0xa7604a], [at(roundBox(0.46, 0.1, 4.1, 0.03, 1), 0, 1.8, -4.4), 0xd6d2c8]];
  for (const z of [-2.15, 4.35]) gate.push([at(roundBox(0.6, 2.7, 0.6, 0.05, 1), 0, 1.35, z), 0xa7604a], [at(roundBox(0.76, 0.14, 0.76, 0.04, 1), 0, 2.77, z), 0xd6d2c8]);
  gate.push([at(roundBox(0.3, 1.4, 2, 0.05, 1), 0, 0.7, 5.5), 0xa7604a]);
  for (let z = -1.7; z < 4; z += 0.3) gate.push([at(new THREE.BoxGeometry(0.05, 1.3, 0.04), 0, 0.75, z), 0xb9c0c4]);
  for (const y of [0.16, 0.9, 1.4]) gate.push([at(new THREE.BoxGeometry(0.06, 0.05, 5.9), 0, y, 1.1), 0xb9c0c4]);
  // 停著的車：只留外殼、玻璃和輪子
  const s = carShape({ style: 'sedan', fine: false });
  const wheel = wheelParts(WHEEL.radius, WHEEL.width, { spokes: 0, seg: 14 }); // 停著的車很多，輪子用簡單的
  const tint = (parts, c) => parts.map(([g]) => [g, c]);
  const rest = [...s.trim, ...s.plate, ...tint(s.glass, 0x12181b), ...tint(s.head, 0xd9dcd8), ...tint(s.tail, 0x7a1812)];
  for (const x of AXLES) for (const z of [-WHEEL.z, WHEEL.z]) for (const [g, c] of wheel) rest.push([at(g.clone(), x, WHEEL.radius, z), c]);
  const cap = small ? 16 : 48;
  const t = truckParts();
  const still = (t) => [...t.rest, ...tint(t.head, 0xd9dcd8), ...tint(t.tail, 0x7a1812), ...t.spots.flatMap(([x, y, z]) => wheelParts(0.3, 0.18, { spokes: 0, seg: 12 }).map(([g, c]) => [at(g.clone(), x, y, z), c]))];
  const [cargo, van] = [still(t), vanParts()];
  return [
    { kind: 'parked', part: 'paint', cap, cast: 2, tint: true, near: 0.8, material: finish.paint(0xffffff, { vertexColors: true, metalness: 0.4, roughness: 0.32 }), geometry: fuse(s.paint) },
    { kind: 'parked', part: 'rest', cap, cast: 0, near: 0.8, material: solid, geometry: fuse(rest) },
    { kind: 'parkedtruck', part: 'paint', cap: cap / 4, cast: 2, tint: true, near: 0.8, material: finish.paint(0xffffff, { vertexColors: true, metalness: 0.2, roughness: 0.4 }), geometry: fuse(t.paint) },
    { kind: 'parkedtruck', part: 'rest', cap: cap / 4, cast: 0, near: 0.8, material: solid, geometry: fuse(cargo) },
    { kind: 'parked', part: 'plate', cap, cast: 0, near: 0.4, material: plateMaterial(true), geometry: plateShape('car') },
    { kind: 'parkedtruck', part: 'plate', cap: cap / 4, cast: 0, near: 0.4, material: plateMaterial(true), geometry: plateShape('truck') },
    { kind: 'parkedvan', part: 'paint', cap: cap / 4, cast: 2, tint: true, near: 0.8, material: finish.paint(0xffffff, { vertexColors: true, metalness: 0.3, roughness: 0.35 }), geometry: fuse(van.paint) },
    { kind: 'parkedvan', part: 'rest', cap: cap / 4, cast: 0, near: 0.8, material: solid, geometry: fuse(still(van)) },
    { kind: 'parkedvan', part: 'plate', cap: cap / 4, cast: 0, near: 0.4, material: plateMaterial(true), geometry: plateShape('truck') },
    { kind: 'fuel', cap: 4, cast: 1, material: solid, geometry: fuse(fuel) },
    { kind: 'fuelsign', cap: 4, cast: 1, material: solid, geometry: fuse([[at(new THREE.BoxGeometry(0.2, 4.2, 0.12), 0, 2.1, -0.42), 0x8d9598], [at(new THREE.BoxGeometry(0.2, 4.2, 0.12), 0, 2.1, 0.42), 0x8d9598], [at(new THREE.BoxGeometry(0.24, 3.3, 1.14), 0, 3.35, 0), 0x1d6b57]]) },
    { kind: 'fuelsign', part: 'face', cap: 4, cast: 0, material: finish.add(new THREE.MeshStandardMaterial({ map: priceBoard(), roughness: 0.4 }), 0.3), geometry: (() => { const a = new THREE.PlaneGeometry(1.1, 3.25).rotateY(Math.PI / 2).translate(0.125, 3.35, 0); const b = new THREE.PlaneGeometry(1.1, 3.25).rotateY(-Math.PI / 2).translate(-0.125, 3.35, 0); return fuse([[a, 0xffffff], [b, 0xffffff]], { uv: true }); })() },
    { kind: 'hoop', cap: 12, cast: 1, material: solid, geometry: fuse(hoop) },
    { kind: 'goal', cap: 4, cast: 1, material: solid, geometry: fuse(goal) },
    { kind: 'net', cap: 6, cast: 0, material: solid, geometry: fuse(netPosts) },
    { kind: 'net', part: 'mesh', cap: 6, cast: 0, material: new THREE.MeshLambertMaterial({ map: net(), side: THREE.DoubleSide, alphaTest: 0.4 }), geometry: new THREE.PlaneGeometry(1, 0.6).rotateY(Math.PI / 2).translate(0, 0.78, 0) },
    { kind: 'slide', cap: 4, cast: 1, material: solid, geometry: fuse(slide) },
    { kind: 'swing', cap: 4, cast: 1, material: solid, geometry: fuse(swing) },
    { kind: 'gate', cap: 4, cast: 1, material: solid, geometry: fuse(gate) },
    ...pointShapes(small),
  ];
}
