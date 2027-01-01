// 海面、沙灘、浪花、防波堤的消波塊，以及過河橋的護欄。每一公里一格，開到附近才建。
import * as THREE from 'three';
import { Flat, shift, to3 } from './geometry.js';
import { pairs } from './tiles.js';
import { fuse } from './shapes.js';

const Y = { sea: -0.038, sand: -0.03, foam: -0.024 };

// 護欄：水泥矮牆，[x1, y1, x2, y2]
export function railMesh(rails, origin, material) {
  const pos = [];
  const v = (p, h) => to3(p[0] - origin[0], p[1] - origin[1], h);
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (const [x1, y1, x2, y2] of rails) {
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const n = [(-(y2 - y1) / len) * 0.1, ((x2 - x1) / len) * 0.1];
    const [a, b, c, d] = [[x1 + n[0], y1 + n[1]], [x2 + n[0], y2 + n[1]], [x2 - n[0], y2 - n[1]], [x1 - n[0], y1 - n[1]]];
    quad(v(a, -0.05), v(b, -0.05), v(b, 0.85), v(a, 0.85));
    quad(v(c, -0.05), v(d, -0.05), v(d, 0.85), v(c, 0.85));
    quad(v(a, 0.85), v(b, 0.85), v(c, 0.85), v(d, 0.85));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.position.set(...to3(...origin));
  m.castShadow = m.receiveShadow = true;
  return m;
}

// 消波塊：四隻腳
const tetrapod = () => {
  const legs = [[0, 1, 0], [0.94, -0.33, 0], [-0.47, -0.33, 0.816], [-0.47, -0.33, -0.816]];
  const up = new THREE.Vector3(0, 1, 0);
  return fuse(legs.map(([x, y, z], i) => [new THREE.CylinderGeometry(0.24, 0.42, 1.15, 8).translate(0, 0.5, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(x, y, z).normalize())), i ? 0xa3a299 : 0xb1b0a7]));
};

export class Coast {
  constructor(parent, look, { small = false, sight = 600 } = {}) {
    Object.assign(this, { parent, look, sight, cells: null, built: new Map(), at: null });
    this.blocks = new THREE.InstancedMesh(tetrapod(), new THREE.MeshLambertMaterial({ vertexColors: true }), small ? 50 : 160);
    Object.assign(this.blocks, { count: 0, frustumCulled: false, castShadow: !small, receiveShadow: true });
    parent.add(this.blocks);
  }

  set({ cell, cells }) {
    Object.assign(this, { size: cell, cells: new Map(Object.entries(cells)), at: null, stones: new Map() });
    // 防波堤兩側排消波塊
    for (const [key, c] of this.cells) {
      const list = [];
      for (const r of c.rocks ?? []) {
        const line = pairs(r);
        for (let i = 1; i < line.length; i++) {
          const [a, b] = [line[i - 1], line[i]];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
          for (let s = 0; s < len; s += 2.3) for (const [side, h] of [[3, 0.55], [-3, 0.55], [4.4, 0.25], [-4.4, 0.25]]) { const k = Math.sin(s * 12.9 + a[0] * 3.1 + side * 7.7); list.push([a[0] + u[0] * (s + k * 0.5) - u[1] * (side + k * 0.35), a[1] + u[1] * (s + k * 0.5) + u[0] * (side + k * 0.35), h, k * 9]); }
        }
      }
      if (list.length) this.stones.set(key, list);
    }
  }

  update(x, y) {
    if (!this.cells || (this.at && Math.hypot(x - this.at[0], y - this.at[1]) < 25)) return;
    this.at = [x, y];
    const far = (k) => { const [i, j] = k.split('_').map(Number); return Math.hypot(Math.max(i * this.size - x, 0, x - (i + 1) * this.size), Math.max(j * this.size - y, 0, y - (j + 1) * this.size)); };
    const reach = this.sight + 150;
    const c = (v) => Math.floor(v / this.size);
    const stones = [];
    for (let i = c(x - reach); i <= c(x + reach); i++) for (let j = c(y - reach); j <= c(y + reach); j++) {
      const key = `${i}_${j}`;
      const data = this.cells.get(key);
      if (!data || far(key) > reach) continue;
      if (!this.built.has(key)) this.built.set(key, this.#build([i, j], data));
      for (const s of this.stones.get(key) ?? []) { const d = Math.hypot(s[0] - x, s[1] - y); if (d < 260) stones.push([d, s]); }
    }
    for (const [key, g] of this.built) if (far(key) > reach + 300) { g.removeFromParent(); g.traverse((m) => m.geometry?.dispose()); this.built.delete(key); }
    stones.sort((a, b) => a[0] - b[0]);
    const pose = new THREE.Object3D();
    this.blocks.count = Math.min(stones.length, this.blocks.instanceMatrix.count);
    for (let i = 0; i < this.blocks.count; i++) { const [sx, sy, h, turn] = stones[i][1]; pose.position.set(...to3(sx, sy, h)); pose.rotation.set(Math.sin(turn) * 0.5, turn, Math.cos(turn) * 0.4); pose.scale.setScalar(1.25); pose.updateMatrix(); this.blocks.setMatrixAt(i, pose.matrix); }
    this.blocks.instanceMatrix.needsUpdate = true;
  }

  #build([i, j], data) {
    const group = new THREE.Group();
    const s = this.size;
    const origin = [(i + 0.5) * s, (j + 0.5) * s];
    const { look } = this;
    const [sea, sand, foam] = [new Flat(origin, Y.sea, look.sea), new Flat(origin, Y.sand, look.sand), new Flat(origin, Y.foam, look.foam)];
    if (data.sea === 1) sea.polygon([[i * s, j * s], [(i + 1) * s, j * s], [(i + 1) * s, (j + 1) * s], [i * s, (j + 1) * s]]);
    else for (const p of data.sea ?? []) sea.polygon(pairs(p));
    for (const p of data.sand ?? []) sand.polygon(pairs(p));
    for (const p of data.foam ?? []) { const line = pairs(p); foam.ribbon(shift(line, -1.6), 0.9); foam.ribbon(shift(line, -5.5), 0.35); }
    for (const f of [sea, sand, foam]) { const m = f.mesh(); if (m) group.add(m); }
    // 堤身：上面平、兩側斜
    const pos = [];
    const v = (q, h) => to3(q[0] - origin[0], q[1] - origin[1], h);
    for (const r of data.rocks ?? []) {
      const line = pairs(r);
      const rows = [[3.4, -0.05], [1.9, 1.15], [-1.9, 1.15], [-3.4, -0.05]].map(([w, h]) => shift(line, w).map((q) => v(q, h)));
      for (let k = 1; k < line.length; k++) for (let m = 0; m < 3; m++) { const [a, b, c, d] = [rows[m][k - 1], rows[m + 1][k - 1], rows[m + 1][k], rows[m][k]]; pos.push(...a, ...b, ...c, ...a, ...c, ...d); }
    }
    if (pos.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, look.concrete); m.position.set(...to3(...origin)); m.castShadow = m.receiveShadow = true; group.add(m); }
    this.parent.add(group);
    return group;
  }
}
