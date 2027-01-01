// 雨：斜斜落下的雨絲和地上濺起的水花。位置全部在顯示卡上算，跟著鏡頭走，不佔處理器時間。
// 只影響畫面和聲音，輪胎抓地力和煞車距離不變。
import * as THREE from 'three';
import { seeded } from './textures.js';

const BOX = 26; // 雨絲分布的範圍，邊長公尺
const streakVertex = /* glsl */`
attribute vec4 seed; // xyz 是位置，w 是哪一端
uniform float time;
uniform vec3 drift, dry; // dry：車子中心的 x、z 和半徑，車裡不下雨
varying float vFade;
void main() {
  vec3 box = vec3(${BOX.toFixed(1)}, 14.0, ${BOX.toFixed(1)});
  float speed = 9.0 + fract(seed.x * 17.0) * 3.0;
  vec3 p = seed.xyz * box + vec3(drift.x, -speed, drift.z) * time;
  p = mod(p - cameraPosition, box) - box * 0.5 + cameraPosition;
  p += vec3(drift.x, -speed, drift.z) * 0.045 * seed.w;
  float d = distance(p, cameraPosition);
  vFade = smoothstep(0.8, 2.5, d) * (1.0 - smoothstep(9.0, 13.0, d)) * step(dry.z, distance(p.xz, dry.xy));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const streakFragment = /* glsl */`
uniform vec3 color;
varying float vFade;
void main() { if (vFade < 0.01) discard; gl_FragColor = vec4(color, vFade * 0.34); }`;
const splashVertex = /* glsl */`
attribute vec4 seed;
uniform float time, scale;
uniform vec3 drift, dry, ground; // ground：前方中心的 x、z 和路面高度
varying float vAge;
void main() {
  float turn = time * 2.6 + seed.z;
  vAge = fract(turn);
  vec2 spot = fract(seed.xy + fract(floor(turn) * vec2(0.618, 0.382))) - 0.5;
  vec3 p = vec3(ground.x + spot.x * 30.0, ground.z + 0.09, ground.y + spot.y * 30.0);
  if (distance(p.xz, dry.xy) < dry.z) vAge = 1.0;
  vec4 eye = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * eye;
  gl_PointSize = clamp((0.05 + vAge * 0.13) * scale / -eye.z, 0.0, 40.0);
}`;
const splashFragment = /* glsl */`
uniform vec3 color;
varying float vAge;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  p.y *= 2.4; // 貼地的圓圈看起來是扁的
  float r = length(p);
  float a = smoothstep(0.25, 0.1, abs(r - 0.72)) * (1.0 - vAge);
  if (a < 0.02) discard;
  gl_FragColor = vec4(color, a * 0.5);
}`;

export class Rain {
  constructor(scene, { small }) {
    const random = seeded(88);
    const u = this.uniforms = { time: { value: 0 }, drift: { value: new THREE.Vector3(1.4, 0, 0.6) }, dry: { value: new THREE.Vector3(0, 0, 0) }, ground: { value: new THREE.Vector3() }, color: { value: new THREE.Color(0xc8d2d8) }, scale: { value: 600 } };
    const make = (vertexShader, fragmentShader) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: u, transparent: true, depthWrite: false, toneMapped: false });
    const geometry = (rows) => { const g = new THREE.BufferGeometry(); g.setAttribute('seed', new THREE.Float32BufferAttribute(rows, 4)); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((rows.length / 4) * 3), 3)); return g; };
    const drops = [];
    for (let i = 0; i < (small ? 700 : 2000); i++) { const s = [random(), random(), random()]; drops.push(...s, 0, ...s, 1); }
    const rings = [];
    for (let i = 0; i < (small ? 110 : 320); i++) rings.push(random(), random(), random(), 0);
    this.object = new THREE.Group();
    this.object.add(new THREE.LineSegments(geometry(drops), make(streakVertex, streakFragment)), new THREE.Points(geometry(rings), make(splashVertex, splashFragment)));
    for (const o of this.object.children) { o.frustumCulled = false; o.renderOrder = 9; }
    this.object.visible = false;
    scene.add(this.object);
  }

  // dark 是夜晚的程度
  set(on, dark) { this.object.visible = on; this.uniforms.color.value.setHex(0xd2dade).multiplyScalar(1 - dark * 0.62); }

  update(dt, { car, z, inside, moto, height }) {
    if (!this.object.visible) return;
    const u = this.uniforms;
    u.time.value = (u.time.value + dt) % 600;
    const [c, s] = [Math.cos(car.heading), Math.sin(car.heading)];
    u.dry.value.set(car.x, -car.y, moto ? (inside ? 0.9 : 0.5) : 2.1);
    u.ground.value.set(car.x + c * 9, -(car.y + s * 9), z);
    u.scale.value = height * 0.9;
  }
}
