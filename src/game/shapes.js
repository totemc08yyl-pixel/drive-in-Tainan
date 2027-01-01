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

// 給遠處用的簡化版：同一個小方格（邊長 cell 公尺）裡的頂點併成一點，併完變成一條線或一個點的三角形就不要了
export function simplify(geometry, cell) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const p = g.attributes.position.array;
  const spots = new Map();
  const at = new Uint32Array(p.length / 3);
  for (let i = 0; i < at.length; i++) {
    const key = [0, 1, 2].map((k) => Math.round(p[i * 3 + k] / cell)).join();
    if (!spots.has(key)) spots.set(key, [0, 0, 0, 0, spots.size]);
    const s = spots.get(key);
    for (let k = 0; k < 3; k++) s[k] += p[i * 3 + k];
    s[3]++;
    at[i] = s[4];
  }
  const middle = [...spots.values()];
  const keep = [];
  const seen = new Set();
  for (let t = 0; t < at.length; t += 3) {
    const [a, b, c] = [at[t], at[t + 1], at[t + 2]];
    if (a === b || b === c || a === c) continue;
    // 完全重疊的三角形只留一個；正反面是不同的兩個
    const low = Math.min(a, b, c);
    const key = (a === low ? [a, b, c] : b === low ? [b, c, a] : [c, a, b]).join();
    if (!seen.has(key)) { seen.add(key); keep.push(t, t + 1, t + 2); }
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(g.attributes)) {
    const size = attribute.itemSize;
    const a = new Float32Array(keep.length * size);
    keep.forEach((i, n) => { for (let k = 0; k < size; k++) { const s = middle[at[i]]; a[n * size + k] = name === 'position' ? s[k] / s[3] : attribute.array[i * size + k]; } });
    out.setAttribute(name, new THREE.BufferAttribute(a, size));
  }
  return out;
}

// 速克達。車頭朝 +x，原點在兩輪中間的地面。front 是會跟著把手轉的部分，paint 是烤漆件，rest 是其他
// detail 小於 1 時減少分段，給大量停放的車用
export const SCOOTER = { radius: 0.25, width: 0.1, stem: 0.42 };
export function scooterShape({ wheelbase = 1.3, detail = 1 } = {}) {
  const seg = (n) => Math.max(5, Math.round(n * detail));
  const round = detail < 1 ? 1 : 2;
  const ball = (r) => new THREE.SphereGeometry(r, seg(18), seg(12));
  const [dark, grey, metal, seat] = [0x1b1e20, 0x3a3f42, 0xa9afb2, 0x24211f];
  const half = wheelbase / 2;
  const rear = loft([[-0.08, 0.5, 0.13, 0.1], [-0.2, 0.55, 0.19, 0.145], [-0.42, 0.59, 0.17, 0.165], [-0.62, 0.64, 0.13, 0.15], [-0.78, 0.69, 0.085, 0.115], [-0.86, 0.71, 0.04, 0.06]].reverse().map(([x, y, h, w]) => oval(x, y, h, w, seg(18))));
  const apron = loft([[0.36, 0.38, 0.03, 0.17], [0.4, 0.5, 0.035, 0.21], [0.45, 0.68, 0.05, 0.225], [0.47, 0.84, 0.08, 0.2], [0.45, 0.93, 0.07, 0.15], [0.42, 0.98, 0.02, 0.09]].reverse().map(([x, y, thick, w]) => Array.from({ length: seg(18) }, (_, i) => { const q = (i / seg(18)) * Math.PI * 2; const f = (v) => Math.sign(v) * Math.abs(v) ** 0.75; return [x + f(Math.cos(q)) * thick + (1 - Math.abs(Math.sin(q))) * 0.03, y, f(Math.sin(q)) * w]; })));
  const paint = [[rear, 0xffffff], [apron, 0xffffff], [at(roundBox(0.52, 0.09, 0.32, 0.035, round), 0.12, 0.33, 0), 0xffffff]];
  const rest = [
    [at(roundBox(0.74, 0.12, 0.29, 0.05, round), -0.4, 0.795, 0, { rz: 0.03 }), seat],
    [at(roundBox(0.5, 0.02, 0.27, 0.009, 1), 0.12, 0.38, 0), dark],
    [at(roundBox(0.5, 0.17, 0.13, 0.05, round), -0.52, 0.28, -0.1), grey], [at(new THREE.CapsuleGeometry(0.055, 0.34, seg(4) >> 1, seg(12)).rotateZ(Math.PI / 2), -0.62, 0.3, 0.15, { rz: -0.12 }), metal],
    [at(new THREE.BoxGeometry(0.012, 0.14, 0.24), -0.9, 0.53, 0, { rz: -0.2 }), 0xf4f4f0], [rod([-0.8, 0.64, 0], [-0.88, 0.55, 0], 0.028), dark],
    [rod([-0.55, 0.3, 0.12], [-0.7, 0.62, 0.12], 0.022), metal], [rod([-0.55, 0.3, -0.12], [-0.7, 0.62, -0.12], 0.022), metal],
  ];
  const front = {
    paint: [[at(new THREE.SphereGeometry(0.2, seg(18), seg(8), 0, Math.PI * 2, 0, 1.35), half, 0.25, 0, { s: [1.46, 1.3, 0.5] }), 0xffffff], [at(ball(0.13), 0.42, 1.0, 0, { s: [1, 0.75, 1.35] }), 0xffffff]],
    rest: [
      [rod([0.4, 1.03, -0.33], [0.4, 1.03, 0.33], 0.016), grey], [rod([0.39, 1.03, -0.36], [0.39, 1.03, -0.24], 0.024), dark], [rod([0.39, 1.03, 0.24], [0.39, 1.03, 0.36], 0.024), dark],
      [rod([half - 0.02, 0.28, -0.07], [0.46, 0.72, -0.06], 0.022), metal], [rod([half - 0.02, 0.28, 0.07], [0.46, 0.72, 0.06], 0.022), metal],
    ],
  };
  for (const z of [-1, 1]) front.rest.push([rod([0.4, 1.04, z * 0.25], [0.34, 1.2, z * 0.33], 0.009, 5), dark], [at(ball(0.065), 0.345, 1.23, z * 0.35, { s: [0.3, 0.75, 1] }), dark], [rod([0.41, 1.05, z * 0.2], [0.45, 1.05, z * 0.34], 0.007, 5), metal]);
  const amber = (z) => [[at(ball(0.045), -0.83, 0.69, z * 0.1, { s: [0.8, 0.55, 0.8] }), 0xffffff]];
  return {
    paint, rest, front,
    head: [[at(ball(0.075), 0.53, 0.99, 0, { s: [0.55, 0.8, 1.15] }), 0xffffff]], tail: [[at(roundBox(0.05, 0.06, 0.13, 0.02, round), -0.87, 0.72, 0), 0xffffff]],
    left: amber(-1), right: amber(1), leftFront: [[at(ball(0.035), 0.5, 1.0, -0.13, { s: [0.7, 0.6, 1] }), 0xffffff]], rightFront: [[at(ball(0.035), 0.5, 1.0, 0.13, { s: [0.7, 0.6, 1] }), 0xffffff]],
  };
}
// 停在路邊的速克達：全部併成烤漆件和其他件兩組
export function scooterParts({ wheelbase = 1.3, wheels = true, detail = 1 } = {}) {
  const s = scooterShape({ wheelbase, detail });
  const tint = (parts, c) => parts.map(([g]) => [g, c]);
  const rest = [...s.rest, ...s.front.rest, ...tint(s.head, 0xf6f3e4), ...tint(s.tail, 0x8f1a14), ...tint([...s.left, ...s.right, ...s.leftFront, ...s.rightFront], 0xb86a12), [rod([-0.05, 0.3, 0.12], [-0.02, 0.02, 0.26], 0.013), 0xa9afb2]];
  if (wheels) for (const x of [wheelbase / 2, -wheelbase / 2]) rest.push(...wheelParts(SCOOTER.radius, SCOOTER.width, { spokes: 5, seg: Math.round(26 * detail) }).map(([g, c]) => [g.translate(x, SCOOTER.radius, 0), c]));
  return { paint: [...s.paint, ...s.front.paint], rest };
}

// 騎士。arms 在第一人稱時要留著，其他要藏起來
export function riderShape({ detail = 1, coat = 0x37485c, legs = 0x22282b } = {}) {
  const n = Math.max(6, Math.round(14 * detail));
  const [skin, glove, shoe] = [0xd0a183, 0x1b1d1f, 0x2b2623];
  const limb = (a, b, r0, r1, c) => { const g = rod(a, b, 1, n); return [[g, c]].map(([, color]) => { const len = Math.hypot(...a.map((v, i) => b[i] - v)); const cap = new THREE.CapsuleGeometry((r0 + r1) / 2, len, 3, n); const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]; cap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize())); return [cap.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2), color]; })[0]; };
  const torso = loft([[-0.33, 0.82, 0.15, 0.17], [-0.32, 0.95, 0.125, 0.16], [-0.28, 1.12, 0.13, 0.175], [-0.23, 1.28, 0.13, 0.2], [-0.2, 1.37, 0.1, 0.17], [-0.18, 1.43, 0.05, 0.07]].map(([x, y, thick, w]) => Array.from({ length: n + 4 }, (_, i) => { const a = -(i / (n + 4)) * Math.PI * 2; return [x + Math.cos(a) * thick, y, Math.sin(a) * w]; })));
  const body = [[torso, coat], [at(new THREE.SphereGeometry(0.1, n, n), -0.13, 1.51, 0, { s: [1, 1.15, 0.9] }), skin], [rod([-0.18, 1.4, 0], [-0.14, 1.48, 0], 0.05, n), skin]];
  const arms = [];
  for (const z of [-1, 1]) {
    body.push(limb([-0.3, 0.88, z * 0.1], [0.08, 0.86, z * 0.13], 0.085, 0.07, legs), limb([0.08, 0.86, z * 0.13], [0.14, 0.5, z * 0.13], 0.065, 0.05, legs), [at(roundBox(0.25, 0.09, 0.1, 0.035, 1), 0.19, 0.43, z * 0.13), shoe]);
    arms.push(limb([-0.2, 1.33, z * 0.19], [0.02, 1.12, z * 0.29], 0.055, 0.045, coat), limb([0.02, 1.12, z * 0.29], [0.33, 1.06, z * 0.3], 0.043, 0.036, coat), [at(new THREE.SphereGeometry(0.047, n, 8), 0.385, 1.045, z * 0.3, { s: [1.15, 0.85, 1.2] }), glove]);
  }
  return {
    body, arms,
    helmet: [[at(new THREE.SphereGeometry(0.155, n + 6, n, 0, Math.PI * 2, 0, 2.05), -0.14, 1.55, 0, { rz: 0.2, s: [1.08, 1.02, 0.95] }), 0xffffff]],
    visor: [[at(new THREE.SphereGeometry(0.16, n + 4, 8, Math.PI - 1.15, 2.3, 1.2, 0.72), -0.135, 1.545, 0, { s: [1.08, 1.02, 0.97] }), 0xffffff]],
  };
}

// 輪子：圓弧胎面的輪胎加上有輻條的輪圈，軸向是 z
export function wheelParts(radius, width, { spokes = 5, rim = 0xb4babd, seg = 26, bar = 0.2 } = {}) {
  const hub = radius * 0.64;
  const w = width / 2;
  const profile = [[hub, -w * 0.8], [radius * 0.86, -w], [radius * 0.965, -w * 0.86], [radius, -w * 0.5], [radius, w * 0.5], [radius * 0.965, w * 0.86], [radius * 0.86, w], [hub, w * 0.8]];
  const tyre = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg).rotateX(Math.PI / 2);
  const well = new THREE.LatheGeometry([[hub * 1.03, -w * 0.8], [hub * 0.92, -w * 0.55], [hub * 0.9, w * 0.55], [hub * 1.03, w * 0.8]].map(([r, y]) => new THREE.Vector2(r, y)), seg).rotateX(Math.PI / 2);
  const parts = [[tyre, 0x17191a], [well, rim], [new THREE.CylinderGeometry(hub * 0.9, hub * 0.9, width * 0.25, seg).rotateX(Math.PI / 2), 0x2a2d2f], [new THREE.CylinderGeometry(hub * 0.24, hub * 0.24, width * 0.92, 12).rotateX(Math.PI / 2), rim]];
  for (let i = 0; i < spokes; i++) parts.push([roundBox(hub * 0.78, hub * bar, width * 0.8, Math.min(0.012, hub * 0.05), 1).translate(hub * 0.52, 0, 0).rotateZ((i / spokes) * Math.PI * 2), rim]);
  return parts;
}
