// 粒子：排氣、急煞的輪胎煙、偏離道路的塵土、碰撞火花和飄落的樹葉。全部用同一次繪製畫完。
import * as THREE from 'three';
import { to3 } from './geometry.js';

const vertexShader = /* glsl */`
attribute vec4 tint;
attribute vec3 look;
uniform float scale;
uniform vec3 bright;
varying vec4 vTint;
varying vec2 vLook;
#include <fog_pars_vertex>
void main() {
  vTint = vec4(tint.rgb * (look.y > 0.5 && look.y < 1.5 ? vec3(1.0) : bright), tint.a);
  vLook = look.yz;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp(look.x * scale / -mvPosition.z, 0.0, 420.0);
  #include <fog_vertex>
}`;
const fragmentShader = /* glsl */`
varying vec4 vTint;
varying vec2 vLook; // x：種類（0 煙、1 火花、2 樹葉），y：角度
#include <fog_pars_fragment>
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float s = sin(vLook.y), c = cos(vLook.y);
  p = mat2(c, -s, s, c) * p;
  float a;
  if (vLook.x < 0.5) {
    float r = length(p);
    // 邊緣不規則，像一團煙
    float edge = 0.72 + 0.16 * sin(atan(p.y, p.x) * 3.0 + vLook.y) + 0.1 * sin(atan(p.y, p.x) * 7.0);
    a = smoothstep(edge, 0.0, r);
  } else if (vLook.x < 1.5) a = smoothstep(1.0, 0.0, length(p));
  else a = step(length(p * vec2(1.0, 2.4)), 0.95);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vTint.rgb, vTint.a * a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Particles {
  constructor(scene, max = 320) {
    this.max = max;
    this.list = [];
    this.position = new Float32Array(max * 3);
    this.tint = new Float32Array(max * 4);
    this.look = new Float32Array(max * 3);
    const g = this.geometry = new THREE.BufferGeometry();
    for (const [name, array, size] of [['position', this.position, 3], ['tint', this.tint, 4], ['look', this.look, 3]]) g.setAttribute(name, new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), scale: { value: 600 }, bright: { value: new THREE.Vector3(1, 1, 1) } } });
    const points = new THREE.Points(g, this.material);
    points.frustumCulled = false;
    points.renderOrder = 8;
    scene.add(points);
    this.owed = {};
    this.setLevel({ rich: true });
  }

  setBright(v) { this.material.uniforms.bright.value.setScalar(v); }
  setLevel({ rich }) { this.share = rich ? 1 : 0.35; this.limit = rich ? this.max : 70; }
  clear() { this.list.length = 0; }

  emit(p, v, o) {
    if (this.list.length >= this.limit) this.list.shift();
    this.list.push({ p, v, age: 0, life: 1, size: 0.2, grow: 0, alpha: 0.3, color: [0.8, 0.8, 0.8], drag: 1, fall: 0, kind: 0, angle: Math.random() * 7, spin: 0, ...o });
  }

  // 每秒 rate 個；不足一個的先記著
  #every(name, rate, dt, make) {
    const n = (this.owed[name] ?? 0) + rate * this.share * dt;
    for (let i = 0; i < Math.floor(n); i++) make();
    this.owed[name] = n % 1;
  }

  burst({ x, y, z }, speed) {
    const n = Math.round(Math.min(40, 6 + speed) * this.share);
    for (let i = 0; i < n; i++) { const a = Math.random() * 7; const s = 1.5 + Math.random() * 4; this.emit(to3(x, y, z + 0.5), [Math.cos(a) * s, 1 + Math.random() * 3, Math.sin(a) * s], { life: 0.35 + Math.random() * 0.4, size: 0.05, alpha: 1, color: [3, 1.5, 0.4], fall: 9, kind: 1, drag: 0.6 }); }
    for (let i = 0; i < n / 3; i++) this.emit(to3(x, y, z + 0.4), [Math.random() - 0.5, 0.6, Math.random() - 0.5], { life: 1.1, size: 0.5, grow: 1.4, alpha: 0.22, color: [0.62, 0.59, 0.54] });
  }

  // trees：附近行道樹的位置 [x, y]
  update(dt, { car, z, moto, off, trees, height, wet }) {
    this.material.uniforms.scale.value = height * 0.9;
    if (dt > 0) {
      const [c, s] = [Math.cos(car.heading), Math.sin(car.heading)];
      const spot = (a, b, h) => to3(car.x + c * a - s * b, car.y + s * a + c * b, z + h);
      const speed = Math.abs(car.speed);
      const push = [c * car.speed, 0, -s * car.speed];
      const jitter = (k) => (Math.random() - 0.5) * k;
      // 資料座標 b 正值是左邊
      const pipe = moto ? [-0.85, -0.16, 0.32] : [-2.3, Math.random() < 0.5 ? 0.5 : -0.5, 0.28];
      this.#every('exhaust', speed < 2 ? 7 : 5 + car.throttle * 12, dt, () => this.emit(spot(...pipe), [push[0] * 0.55 - c * 0.7 + jitter(0.3), 0.15 + Math.random() * 0.2, push[2] * 0.55 + s * 0.7 + jitter(0.3)], { life: 0.9, size: 0.1, grow: 0.55, alpha: 0.1, color: [0.55, 0.57, 0.6], drag: 2 }));
      const slip = car.braking && speed > 7 && car.brake > 0.85;
      const rear = moto ? [[-0.65, 0]] : [[-1.32, 0.78], [-1.32, -0.78]];
      if (slip) this.#every('skid', 34, dt, () => { const w = rear[Math.floor(Math.random() * rear.length)]; this.emit(spot(...w, 0.08), [push[0] * 0.25 + jitter(0.8), 0.35 + Math.random() * 0.5, push[2] * 0.25 + jitter(0.8)], { life: 1.2, size: 0.3, grow: 1.5, alpha: 0.2, color: [0.74, 0.75, 0.76], drag: 1.8 }); });
      if (wet && speed > 5) this.#every('spray', speed * 3.2, dt, () => { const w = rear[Math.floor(Math.random() * rear.length)]; this.emit(spot(w[0] - 0.3, w[1], 0.12), [push[0] * 0.45 + jitter(1.2), 0.5 + Math.random() * 0.9, push[2] * 0.45 + jitter(1.2)], { life: 0.45 + Math.random() * 0.3, size: 0.3, grow: 1.5, alpha: 0.13, color: [0.72, 0.77, 0.8], fall: 1.5 }); });
      if (off && !wet && speed > 2.5) this.#every('dust', 8 + speed * 2.2, dt, () => { const w = rear[Math.floor(Math.random() * rear.length)]; this.emit(spot(...w, 0.1), [push[0] * 0.2 + jitter(1), 0.4 + Math.random() * 0.8, push[2] * 0.2 + jitter(1)], { life: 1.6, size: 0.4, grow: 1.7, alpha: 0.24, color: [0.6, 0.52, 0.4], drag: 1.5 }); });
      if (trees.length) this.#every('leaf', 5, dt, () => { const t = trees[Math.floor(Math.random() * trees.length)]; const green = Math.random(); this.emit(to3(t[0] + jitter(3.4), t[1] + jitter(3.4), 3.2 + Math.random()), [0.7 + jitter(0.6), -0.5, 0.3 + jitter(0.6)], { life: 5, size: 0.085, alpha: 0.95, color: green < 0.6 ? [0.11, 0.17, 0.05] : [0.36, 0.25, 0.06], drag: 0, kind: 2, spin: jitter(6) }); });
    }
    let n = 0;
    for (const q of this.list) {
      q.age += dt;
      if (q.age >= q.life || (q.kind === 2 && q.p[1] < 0.03)) continue;
      const k = Math.exp(-q.drag * dt);
      for (let i = 0; i < 3; i++) { q.v[i] *= k; q.p[i] += q.v[i] * dt; }
      q.v[1] -= q.fall * dt;
      if (q.kind === 2) { q.p[0] += Math.sin(q.age * 2.3 + q.spin) * dt * 0.5; q.angle += q.spin * dt; }
      if (q.kind === 1 && q.p[1] < 0.03) { q.p[1] = 0.03; q.v[1] *= -0.4; }
      const t = q.age / q.life;
      this.position.set(q.p, n * 3);
      this.tint.set([...q.color, q.alpha * (q.kind === 0 ? Math.min(1, t * 8) * (1 - t) : 1 - t ** 4)], n * 4);
      this.look.set([q.size + q.grow * q.age, q.kind, q.angle], n * 3);
      this.list[n++] = q;
    }
    this.list.length = n;
    this.geometry.setDrawRange(0, n);
    for (const a of Object.values(this.geometry.attributes)) { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
  }
}
