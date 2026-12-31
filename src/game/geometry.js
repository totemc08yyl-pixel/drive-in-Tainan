// 平面與牆面的幾何工具。資料座標 x 向東、y 向北；Three.js 的 y 向上，所以北方是 -z。
import * as THREE from 'three';

export const to3 = (x, y, h = 0) => [x, h, -y];
// 貼地的面。layer 越大越優先顯示，避免遠處的平面互相閃爍
export const flatMaterial = (color, layer) => new THREE.MeshLambertMaterial({ color, polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 4 });

export class Flat {
  constructor(origin, y, material) { Object.assign(this, { origin, y, material, pos: [], index: [] }); }

  #push(p) { this.pos.push(...to3(p[0] - this.origin[0], p[1] - this.origin[1], this.y + (p[2] ?? 0))); }

  ribbon(points, half) {
    if (points.length < 2) return;
    const start = this.pos.length / 3;
    const left = shift(points, half);
    const right = shift(points, -half);
    points.forEach((_, i) => {
      this.#push(left[i]);
      this.#push(right[i]);
      if (!i) return;
      const k = start + i * 2;
      this.index.push(k - 2, k - 1, k + 1, k - 2, k + 1, k);
    });
  }

  disc([x, y, z = 0], r) {
    const start = this.pos.length / 3;
    const n = 20;
    this.#push([x, y, z]);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.#push([x + Math.cos(a) * r, y + Math.sin(a) * r, z]);
      this.index.push(start, start + 1 + i, start + 1 + ((i + 1) % n));
    }
  }

  polygon(points) {
    const start = this.pos.length / 3;
    for (const p of points) this.#push(p);
    for (const t of triangles(points)) this.index.push(...t.map((i) => start + i));
  }

  mesh() {
    if (!this.index.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(this.index);
    const m = new THREE.Mesh(g, this.material);
    m.position.set(...to3(...this.origin));
    m.receiveShadow = true;
    return m;
  }
}

// 路面字：一張貼圖上有幾格字，每次貼一格。u 是閱讀方向（行車方向）
export class Decals {
  constructor(origin, y, material, cells) { Object.assign(this, { origin, y, material, cells, pos: [], uv: [] }); }

  add([x, y, z = 0], [ux, uy], halfWide, halfLong, cell) {
    const at = (a, d) => to3(x + ux * a - uy * d - this.origin[0], y + uy * a + ux * d - this.origin[1], this.y + z);
    const [u0, u1] = [cell / this.cells, (cell + 1) / this.cells];
    const q = [[at(-halfLong, halfWide), [u0, 0]], [at(-halfLong, -halfWide), [u1, 0]], [at(halfLong, -halfWide), [u1, 1]], [at(halfLong, halfWide), [u0, 1]]];
    for (const k of [0, 1, 2, 0, 2, 3]) { this.pos.push(...q[k][0]); this.uv.push(...q[k][1]); }
  }

  mesh() {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const m = new THREE.Mesh(g, this.material);
    m.position.set(...to3(...this.origin));
    m.receiveShadow = true;
    return m;
  }
}

// 牆與屋頂，可帶貼圖座標與顏色
export class Solid {
  constructor(origin, material) { Object.assign(this, { origin, material, pos: [], nor: [], uv: [], col: [] }); }

  vertex(p, h, n, u, v, c) {
    this.pos.push(...to3(p[0] - this.origin[0], p[1] - this.origin[1], h));
    this.nor.push(...n);
    this.uv.push(u, v);
    this.col.push(c.r, c.g, c.b);
  }

  // 把外框拉高成一棟；cell 是貼圖一格的寬度，沒有貼圖需求時省略
  prism(raw, bottom, top, color, { cell = 0, rows = 0, roof = 0.82 } = {}) {
    const points = signedArea(raw) > 0 ? raw : [...raw].reverse();
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len < 0.01) return;
      const n = [(q[1] - p[1]) / len, 0, (q[0] - p[0]) / len];
      const u = !cell || len < cell / 2 ? 0 : Math.max(1, Math.round(len / cell));
      const quad = [[p, bottom, 0, 0], [q, bottom, u, 0], [q, top, u, rows], [p, top, 0, rows]];
      for (const k of [0, 1, 2, 0, 2, 3]) this.vertex(quad[k][0], quad[k][1], n, quad[k][2], quad[k][3], color);
    });
    const c = color.clone().multiplyScalar(roof);
    for (const t of triangles(points)) for (const i of t) this.vertex(points[i], top, [0, 1, 0], 0, 0, c);
  }

  mesh() {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    for (const [name, data, size] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['color', this.col, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    const m = new THREE.Mesh(g, this.material);
    m.position.set(...to3(...this.origin));
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

const signedArea = (pts) => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
function triangles(points) {
  return THREE.ShapeUtils.triangulateShape(points.map((p) => new THREE.Vector2(...p)), []).map((t) => (signedArea(t.map((i) => points[i])) > 0 ? t : [t[0], t[2], t[1]]));
}

// 折線往左平移 d 公尺，轉角用斜接，太尖的角限制長度
export function shift(points, d) {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const n1 = normal(a, i ? p : b);
    const n2 = normal(i < points.length - 1 ? p : a, b);
    const m = [n1[0] + n2[0], n1[1] + n2[1]];
    const len2 = m[0] ** 2 + m[1] ** 2;
    const k = len2 < 0.5 ? 1 : 2 / len2;
    const use = len2 < 0.5 ? n1 : m;
    return [p[0] + use[0] * k * d, p[1] + use[1] * k * d, p[2] ?? 0];
  });
}
function normal(a, b) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
}

export const lengths = (points) => { const c = [0]; for (let i = 1; i < points.length; i++) c.push(c[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])); return c; };
export function cut(points, cum, from, to) {
  const at = (s) => {
    const i = Math.max(1, cum.findIndex((c) => c >= s - 1e-6));
    const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return [0, 1, 2].map((k) => (points[i - 1][k] ?? 0) + ((points[i][k] ?? 0) - (points[i - 1][k] ?? 0)) * t);
  };
  return [at(from), ...points.filter((_, i) => cum[i] > from + 0.01 && cum[i] < to - 0.01), at(to)];
}

export function canvasTexture(w, h, paint, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
