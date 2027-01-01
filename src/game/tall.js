// 高壓電塔和電線、煙囪、水塔、通訊塔。塔很高，比路邊的房子看得更遠，所以用自己的霧。
import * as THREE from 'three';
import { Obstacles, rect } from './collision.js';
import { to3 } from './geometry.js';
import { BASE, HANG, pylon, SHAPES } from './tall-shapes.js';

const NEAR = 330; // 這個距離內畫完整的鐵塔
const CELL = 500;
const DEG = Math.PI / 180;

// 越遠越淡，最後透明。低處和路邊的景物一樣被霧蓋住
export function hazy(material, reach, thin) {
  material.transparent = true;
  material.onBeforeCompile = (s) => {
    s.uniforms.reach = reach;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
        vAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
      #else
        vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 reach;\nvarying vec3 vAt;').replace('#include <fog_fragment>', `
        float away = distance(vAt.xz, cameraPosition.xz);
        float mist = smoothstep(fogNear, fogFar, vFogDepth);
        float clear = smoothstep(6.0, 26.0, vAt.y);
        float k = away / (fogFar > reach.x * 0.9 ? reach.y : reach.y * 0.5);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, mix(mist, min(mist, 0.25 + k * 0.5), clear));
        gl_FragColor.a *= ${thin ? '(1.0 - smoothstep(0.0, 0.85, k)) * 0.85 * mix(1.0 - mist, 1.0, clear)' : '(1.0 - smoothstep(0.55, 1.0, k)) * mix(1.0 - mist * mist, 1.0, clear)'};`);
  };
  material.customProgramCacheKey = () => `tall${thin}`;
  return material;
}

// 塔腳和高物的障礙物，依分塊分好：{分塊: Obstacles}
export function tallObstacles({ t, o }) {
  const out = new Map();
  const add = (x, y, shape, kind) => { const key = `${Math.floor(x / CELL)}_${Math.floor(y / CELL)}`; if (!out.has(key)) out.set(key, new Obstacles()); out.get(key).add(shape, { kind }); };
  for (let i = 0; i < t.length; i += 4) { const k = t[i + 3]; if (k) add(t[i], t[i + 1], rect(t[i], t[i + 1], t[i + 2] * DEG, BASE[k] * 2 + 0.4, BASE[k] * 2 + 0.4), 'pole'); }
  for (const [kind, x, y, r] of o) { const w = kind === 'water' ? r * 1.1 : r * 2; add(x, y, rect(x, y, 0, w, w), kind === 'mast' ? 'pole' : 'building'); }
  return out;
}

export class Tall {
  constructor(parent, data, { small = false, sight = 650, hills = null } = {}) {
    Object.assign(this, { data, small, hills, at: null, seen: -1 });
    this.reach = small ? 1300 : 2000;
    this.walls = tallObstacles(data);
    this.grid = new Map();
    const put = (x, y, item) => { const k = `${Math.floor(x / CELL)}_${Math.floor(y / CELL)}`; if (!this.grid.has(k)) this.grid.set(k, { t: [], o: [] }); this.grid.get(k)[item[0]].push(item[1]); };
    for (let i = 0; i < data.t.length / 4; i++) put(data.t[i * 4], data.t[i * 4 + 1], ['t', i]);
    data.o.forEach((v, i) => put(v[1], v[2], ['o', i]));
    this.spans = Array.from({ length: data.t.length / 4 }, () => []);
    for (let i = 0; i < data.s.length; i += 3) { this.spans[data.s[i]].push(i); this.spans[data.s[i + 1]].push(i); }

    const reach = { value: new THREE.Vector2(sight, this.reach) };
    const steel = hazy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), reach, false);
    this.group = new THREE.Group();
    parent.add(this.group);
    const mesh = (geometry, max, shadow) => { const m = new THREE.InstancedMesh(geometry, steel, max); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.renderOrder = 1; this.group.add(m); return m; };
    this.near = [1, 2, 3, 4].map((k) => mesh(pylon(k, small), 24, true));
    this.far = [1, 2, 3, 4].map((k) => mesh(pylon(k, true), 160, false));
    this.other = Object.fromEntries(Object.entries(SHAPES).map(([k, make]) => [k, mesh(make(), 16, true)]));
    this.steps = small ? 6 : 10;
    this.room = small ? 24000 : 60000; // 線段端點上限
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.room * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.wire = new THREE.LineSegments(g, hazy(new THREE.LineBasicMaterial({ color: 0x2c3236 }), reach, true));
    this.wire.frustumCulled = false;
    this.wire.renderOrder = 2;
    this.group.add(this.wire);
  }

  // 遠處比這裡高的地面，和 hills.js 的抬高方式一致
  #ground(x, y, d, here) {
    if (!this.hills) return 0;
    const k = Math.max(0, Math.min(1, (d - 500) / 1200));
    return this.hills.height(x, y) + Math.max(0, this.hills.base(x, y) - here - 4) * k * k * (3 - 2 * k);
  }

  update(x, y, force = false) {
    const changed = this.hills?.changed ?? 0;
    if (!force && this.at && changed === this.seen && Math.hypot(x - this.at[0], y - this.at[1]) < 60) return;
    this.at = [x, y];
    this.seen = changed;
    const here = this.hills?.base(x, y) ?? 0;
    const { t, s, o } = this.data;
    const found = [];
    const others = [];
    const c = (v) => Math.floor(v / CELL);
    for (let i = c(x - this.reach); i <= c(x + this.reach); i++) for (let j = c(y - this.reach); j <= c(y + this.reach); j++) {
      const cell = this.grid.get(`${i}_${j}`);
      if (!cell) continue;
      for (const n of cell.t) { const d = Math.hypot(t[n * 4] - x, t[n * 4 + 1] - y); if (d < this.reach) found.push([d, n]); }
      for (const n of cell.o) { const d = Math.hypot(o[n][1] - x, o[n][2] - y); if (d < this.reach) others.push([d, n]); }
    }
    found.sort((a, b) => a[0] - b[0]);
    const count = { near: [0, 0, 0, 0], far: [0, 0, 0, 0] };
    const pose = new THREE.Object3D();
    const level = new Map();
    const high = (n) => { if (!level.has(n)) { const [a, b] = [t[n * 4], t[n * 4 + 1]]; level.set(n, this.#ground(a, b, Math.hypot(a - x, b - y), here)); } return level.get(n); };
    for (const [d, n] of found) {
      const k = t[n * 4 + 3];
      if (!k) continue;
      let set = d < NEAR ? 'near' : 'far';
      if (set === 'near' && count.near[k - 1] >= 24) set = 'far';
      const m = this[set][k - 1];
      if (count[set][k - 1] >= m.instanceMatrix.count) continue;
      pose.position.set(...to3(t[n * 4], t[n * 4 + 1], high(n)));
      pose.rotation.y = t[n * 4 + 2] * DEG;
      pose.scale.setScalar(1);
      pose.updateMatrix();
      m.setMatrixAt(count[set][k - 1]++, pose.matrix);
    }
    for (const set of ['near', 'far']) this[set].forEach((m, i) => { m.count = count[set][i]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; });
    for (const m of Object.values(this.other)) m.count = 0;
    for (const [d, n] of others) {
      const [kind, ox, oy, r, h] = o[n];
      const m = this.other[kind];
      if (m.count >= 16) continue;
      pose.position.set(...to3(ox, oy, this.#ground(ox, oy, d, here)));
      pose.rotation.y = n;
      pose.scale.set(r, h, r);
      pose.updateMatrix();
      m.setMatrixAt(m.count++, pose.matrix);
      m.instanceMatrix.needsUpdate = true;
    }
    for (const m of Object.values(this.other)) m.visible = m.count > 0;
    // 煙囪和高塔頂的警示燈
    this.onTops?.(others.filter(([, n]) => o[n][4] >= 45).map(([d, n]) => [o[n][1], o[n][2], this.#ground(o[n][1], o[n][2], d, here) + o[n][4] + 0.8]));
    this.#wires(found, high);
  }

  // 兩座塔之間的電線，中間自然下垂
  #wires(found, high) {
    const { t, s } = this.data;
    const pos = this.wire.geometry.attributes.position;
    const a = pos.array;
    const done = new Set();
    let n = 0;
    for (const [d, from] of found) for (const i of this.spans[from]) {
      if (done.has(i)) continue;
      done.add(i);
      const [p, q] = [s[i], s[i + 1]];
      const [px, py, qx, qy] = [t[p * 4], t[p * 4 + 1], t[q * 4], t[q * 4 + 1]];
      const len = Math.hypot(qx - px, qy - py);
      const dir = Math.atan2(qy - py, qx - px);
      const end = (k) => { const turn = t[k * 4 + 2] * DEG; return { w: [-Math.sin(turn), Math.cos(turn)], flip: Math.cos(dir - turn) < 0 ? -1 : 1, hang: HANG[t[k * 4 + 3]], z: high(k) }; };
      const [e, f] = [end(p), end(q)];
      const steps = d > 900 ? Math.ceil(this.steps / 2) : this.steps;
      const draw = (side, lp, zp, lq, zq, slack) => {
        if (n + steps * 2 > this.room) return;
        const [x0, y0, x1, y1] = [px + e.w[0] * e.flip * side * lp, py + e.w[1] * e.flip * side * lp, qx + f.w[0] * f.flip * side * lq, qy + f.w[1] * f.flip * side * lq];
        const sag = Math.min(len * len * 5.5e-5, Math.min(zp, zq) * 0.36) * slack;
        let last = null;
        for (let k = 0; k <= steps; k++) {
          const v = k / steps;
          const now = to3(x0 + (x1 - x0) * v, y0 + (y1 - y0) * v, e.z + zp + (f.z + zq - e.z - zp) * v - 4 * sag * v * (1 - v));
          if (last) { a.set(last, n * 3); a.set(now, n * 3 + 3); n += 2; }
          last = now;
        }
      };
      for (const [side, bit] of [[1, 1], [-1, 2]]) if (s[i + 2] & bit) for (let k = 0; k < 3; k++) draw(side, ...e.hang.arms[k], ...f.hang.arms[k], 1);
      draw(0, 0, e.hang.top, 0, f.hang.top, 0.6);
    }
    this.wire.geometry.setDrawRange(0, n);
    this.wire.visible = n > 0;
    pos.clearUpdateRanges();
    pos.addUpdateRange(0, n * 3);
    pos.needsUpdate = true;
  }
}
