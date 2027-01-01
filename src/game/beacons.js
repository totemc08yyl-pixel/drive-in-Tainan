// 夜裡高樓、煙囪和通訊塔頂的紅色警示燈，慢慢明暗。只在晚上出現，一次畫完。
import * as THREE from 'three';
import { to3 } from './geometry.js';

export const HIGH_M = 55;
// 屋頂上離得最遠的兩個角，往中間縮一點
export function roofLights(p, height) {
  if (height < HIGH_M) return [];
  let best = [0, p[0], p[0]];
  for (const a of p) for (const b of p) { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > best[0]) best = [d, a, b]; }
  const [, a, b] = best;
  const at = (k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, height + 1.4];
  return [at(0.06), at(0.94)];
}

export class Beacons {
  constructor(parent, { max = 400 } = {}) {
    Object.assign(this, { tiles: new Map(), dirty: false, max, night: false });
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    this.geometry.setDrawRange(0, 0);
    this.clock = { value: 0 };
    this.ratio = { value: 1 };
    const material = new THREE.ShaderMaterial({
      uniforms: { clock: this.clock, ratio: this.ratio }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float clock, ratio;
        varying float on;
        void main() {
          vec4 at = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * at;
          gl_PointSize = clamp(2200.0 / max(1.0, -at.z), 8.0, 26.0) * ratio;
          // 每棟的節奏稍微錯開，約兩秒一次
          on = 0.25 + 0.75 * smoothstep(-0.2, 0.7, sin(clock * 3.0 + floor(position.x / 60.0) * 1.7 + floor(position.z / 60.0)));
        }`,
      fragmentShader: `varying float on;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float glow = smoothstep(1.0, 0.0, d);
          gl_FragColor = vec4((vec3(1.0, 0.09, 0.05) * glow * glow * 0.9 + vec3(1.0, 0.5, 0.42) * smoothstep(0.34, 0.12, d)) * on, 1.0);
        }`,
    });
    this.points = new THREE.Points(this.geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    this.points.visible = false;
    parent.add(this.points);
  }

  set(key, spots) { if (spots.length) { this.tiles.set(key, spots); this.dirty = true; } else this.drop(key); }
  drop(key) { if (this.tiles.delete(key)) this.dirty = true; }

  update(clock, night, ratio = 1) {
    this.clock.value = clock % 1000;
    this.ratio.value = ratio;
    if (this.dirty) {
      this.dirty = false;
      const { position } = this.geometry.attributes;
      const all = [...this.tiles.values()].flat().slice(0, this.max);
      all.forEach((p, i) => position.setXYZ(i, ...to3(...p)));
      position.needsUpdate = true;
      this.geometry.setDrawRange(0, all.length);
    }
    this.points.visible = night && this.geometry.drawRange.count > 0;
  }
}
