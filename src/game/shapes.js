// 組合造型用的小工具：圓角方塊、順著斷面拉出的曲面，以及把很多零件併成一個幾何。
import * as THREE from 'three';

// 圓角方塊：頂點都擠到八個角，再推成球面
export function roundBox(w, h, d, r, seg = 2) {
  const g = new THREE.BoxGeometry(1, 1, 1, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1);
  const { position: p, normal: n } = g.attributes;
  const v = new THREE.Vector3();
  const inner = [w / 2 - r, h / 2 - r, d / 2 - r];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const s = [Math.sign(v.x), Math.sign(v.y), Math.sign(v.z)];
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, s[0] * inner[0] + v.x * r, s[1] * inner[1] + v.y * r, s[2] * inner[2] + v.z * r);
  }
  return g;
}

// 順著 x 方向的斷面拉出曲面。rings 是一圈圈的點，每圈點數相同；close 會把每圈頭尾接起來
export function loft(rings, { close = true, caps = true } = {}) {
  const m = rings[0].length;
  const pos = rings.flat(2);
  const index = [];
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < (close ? m : m - 1); j++) {
    const [a, b, c, d] = [i * m + j, i * m + ((j + 1) % m), (i + 1) * m + j, (i + 1) * m + ((j + 1) % m)];
    index.push(a, b, d, a, d, c);
  }
  if (caps) for (const [i, flip] of [[0, true], [rings.length - 1, false]]) {
    const center = pos.length / 3;
    const mid = [0, 1, 2].map((k) => rings[i].reduce((s, p) => s + p[k], 0) / m);
    pos.push(...mid);
    for (let j = 0; j < m; j++) { const [a, b] = [i * m + j, i * m + ((j + 1) % m)]; index.push(...(flip ? [center, b, a] : [center, a, b])); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
// 橢圓斷面，power 越大越方
export const oval = (x, y, halfH, halfW, n = 14, power = 2.6) => Array.from({ length: n }, (_, i) => {
  const a = -(i / n) * Math.PI * 2;
  const f = (v) => Math.sign(v) * Math.abs(v) ** (2 / power);
  return [x, y + f(Math.sin(a)) * halfH, f(Math.cos(a)) * halfW];
});

const pose = new THREE.Object3D();
// 擺放零件：位置、旋轉、縮放，都直接套進幾何
export function at(g, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
  pose.position.set(x, y, z);
  pose.rotation.set(rx, ry, rz);
  if (Array.isArray(s)) pose.scale.set(...s); else pose.scale.setScalar(s);
  pose.updateMatrix();
  return g.applyMatrix4(pose.matrix);
}
// 兩點之間的圓桿
export function rod(a, b, r, n = 7) {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const d = q.clone().sub(p);
  const g = new THREE.CylinderGeometry(r, r, d.length(), n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
}

// 把 [幾何, 顏色] 併成一個，顏色存進頂點
export function fuse(parts, { uv = false } = {}) {
  const flat = parts.map(([g, color]) => ({ g: g.index ? g.toNonIndexed() : g, c: new THREE.Color(color) }));
  const total = flat.reduce((n, { g }) => n + g.attributes.position.count, 0);
  const out = new THREE.BufferGeometry();
  const fill = (name, size, get) => { const a = new Float32Array(total * size); let k = 0; for (const f of flat) { const part = get(f); a.set(part, k); k += part.length; } out.setAttribute(name, new THREE.BufferAttribute(a, size)); };
  fill('position', 3, ({ g }) => g.attributes.position.array);
  fill('normal', 3, ({ g }) => g.attributes.normal.array);
  fill('color', 3, ({ g, c }) => { const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i); return a; });
  if (uv) fill('uv', 2, ({ g }) => g.attributes.uv.array);
  return out;
}

// 速克達。車頭朝 +x，原點在兩輪中間的地面；paint 是烤漆件，rest 是其他
// detail 小於 1 時減少分段，給大量停放的車用
export function scooterParts({ wheelbase = 1.3, wheels = true, detail = 1 } = {}) {
  const seg = (n) => Math.max(5, Math.round(n * detail));
  const round = detail < 1 ? 1 : 2;
  const [dark, grey, metal, seat] = [0x1b1e20, 0x3a3f42, 0xa9afb2, 0x24211f];
  const half = wheelbase / 2;
  const rear = loft([[-0.1, 0.5, 0.13, 0.1], [-0.2, 0.55, 0.19, 0.145], [-0.42, 0.59, 0.17, 0.165], [-0.62, 0.64, 0.13, 0.15], [-0.78, 0.69, 0.085, 0.115], [-0.86, 0.71, 0.04, 0.06]].map(([x, y, h, w]) => oval(x, y, h, w, seg(14))));
  const apron = loft([[0.36, 0.38, 0.03, 0.17], [0.4, 0.5, 0.035, 0.21], [0.45, 0.68, 0.05, 0.225], [0.47, 0.84, 0.08, 0.2], [0.45, 0.96, 0.07, 0.15], [0.42, 1.02, 0.02, 0.09]].map(([x, y, thick, w]) => Array.from({ length: seg(14) }, (_, i) => { const a = (i / seg(14)) * Math.PI * 2; const f = (v) => Math.sign(v) * Math.abs(v) ** 0.75; return [x + f(Math.cos(a)) * thick + (1 - Math.abs(Math.sin(a))) * 0.03, y, f(Math.sin(a)) * w]; })));
  const paint = [
    [rear, 0xffffff], [apron, 0xffffff],
    [at(roundBox(0.52, 0.09, 0.32, 0.035, round), 0.12, 0.33, 0), 0xffffff],
    [at(new THREE.SphereGeometry(0.2, seg(14), seg(8), 0, Math.PI * 2, 0, 1.35), half, 0.25, 0, { s: [1.3, 1.05, 0.42] }), 0xffffff],
    [at(new THREE.SphereGeometry(0.13, seg(14), seg(10)), 0.42, 1.0, 0, { s: [1, 0.75, 1.35] }), 0xffffff],
  ];
  const rest = [
    [at(roundBox(0.74, 0.12, 0.29, 0.05, round), -0.4, 0.795, 0, { rz: 0.03 }), seat],
    [at(roundBox(0.5, 0.02, 0.27, 0.009, 1), 0.12, 0.38, 0), dark],
    [rod([0.4, 1.03, -0.33], [0.4, 1.03, 0.33], 0.018), grey], [rod([0.39, 1.03, -0.36], [0.39, 1.03, -0.24], 0.027), dark], [rod([0.39, 1.03, 0.24], [0.39, 1.03, 0.36], 0.027), dark],
    [rod([half - 0.02, 0.28, -0.07], [0.46, 0.72, -0.06], 0.022), metal], [rod([half - 0.02, 0.28, 0.07], [0.46, 0.72, 0.06], 0.022), metal],
    [at(roundBox(0.5, 0.17, 0.13, 0.05, round), -0.52, 0.28, -0.1), grey], [at(new THREE.CapsuleGeometry(0.055, 0.34, seg(4) >> 1, seg(10)).rotateZ(Math.PI / 2), -0.62, 0.3, 0.15, { rz: -0.12 }), metal],
    [at(new THREE.SphereGeometry(0.075, seg(12), seg(8)), 0.53, 0.99, 0, { s: [0.55, 0.8, 1.15] }), 0xf6f3e4],
    [at(roundBox(0.05, 0.07, 0.19, 0.02, round), -0.86, 0.7, 0), 0x8f1a14], [at(new THREE.BoxGeometry(0.012, 0.14, 0.24), -0.9, 0.53, 0, { rz: -0.2 }), 0xf4f4f0],
    [rod([-0.86, 0.62, 0], [-0.9, 0.46, 0], 0.03), dark], [rod([-0.05, 0.3, 0.12], [-0.02, 0.02, 0.26], 0.013), metal],
  ];
  for (const z of [-1, 1]) rest.push([rod([0.4, 1.04, z * 0.25], [0.34, 1.2, z * 0.33], 0.009, 5), dark], [at(new THREE.SphereGeometry(0.065, seg(10), seg(8)), 0.33, 1.23, z * 0.35, { s: [0.35, 0.75, 1] }), dark]);
  if (wheels) for (const x of [half, -half]) rest.push(...wheelParts(0.25, 0.1, { spokes: 5, seg: seg(26) }).map(([g, c]) => [g.translate(x, 0.25, 0), c]));
  return { paint, rest };
}

// 輪子：圓弧胎面的輪胎加上有輻條的輪圈，軸向是 z
export function wheelParts(radius, width, { spokes = 5, rim = 0xb4babd, seg = 26 } = {}) {
  const hub = radius * 0.64;
  const w = width / 2;
  const profile = [[hub, -w * 0.8], [radius * 0.86, -w], [radius * 0.965, -w * 0.86], [radius, -w * 0.5], [radius, w * 0.5], [radius * 0.965, w * 0.86], [radius * 0.86, w], [hub, w * 0.8]];
  const tyre = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg).rotateX(Math.PI / 2);
  const well = new THREE.LatheGeometry([[hub * 1.03, -w * 0.8], [hub * 0.92, -w * 0.55], [hub * 0.9, w * 0.55], [hub * 1.03, w * 0.8]].map(([r, y]) => new THREE.Vector2(r, y)), seg).rotateX(Math.PI / 2);
  const parts = [[tyre, 0x17191a], [well, rim], [new THREE.CylinderGeometry(hub * 0.9, hub * 0.9, width * 0.25, seg).rotateX(Math.PI / 2), 0x2a2d2f], [new THREE.CylinderGeometry(hub * 0.24, hub * 0.24, width * 0.92, 12).rotateX(Math.PI / 2), rim]];
  for (let i = 0; i < spokes; i++) parts.push([roundBox(hub * 0.78, hub * 0.2, width * 0.8, Math.min(0.012, hub * 0.05), 1).translate(hub * 0.52, 0, 0).rotateZ((i / spokes) * Math.PI * 2), rim]);
  return parts;
}
